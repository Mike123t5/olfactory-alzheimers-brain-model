import * as THREE from 'three';
import { createBrain, REGIONS, NEIGHBOURS } from './brain-core.js';

const stageA = document.getElementById('stage-a');
const stageB = document.getElementById('stage-b');
await stageA.ready;

const A = createBrain();
stageA.setObject(A.model);
A.model.traverse((o) => { if (o.isMesh) o.castShadow = false; });

const camera = stageA._camera;
const controls = stageA._controls;
const renderer = stageA._renderer;
const baseLoop = stageA._loop;
// look slightly below the brain's centre so the ventral surface — where every
// region sits — rides above the bottom HUD instead of behind it
controls.target.y -= 0.021;
controls.update();
const target = controls.target.clone();
const baseDist = camera.position.distanceTo(target);

/* ---------- camera presets ---------- */
const CLIP = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.026);
renderer.localClippingEnabled = true;
const PRESETS = {
  lateral: { dir: [1.05, 0.44, 0.78], k: 0.8, clip: false },
  ventral: { dir: [0.02, -1, 0.30], k: 0.74, clip: false },
  coronal: { dir: [0.05, 0.12, 1], k: 0.62, clip: true },
};
let preset = 'lateral';
function setPreset(name, instant) {
  preset = name;
  const p = PRESETS[name] || PRESETS.lateral;
  controls.autoRotate = false;
  const dir = new THREE.Vector3(...p.dir).normalize().multiplyScalar(baseDist * p.k);
  camFly.from.copy(camera.position);
  camFly.to.copy(target).add(dir);
  camFly.t = instant ? 1 : 0;
  renderer.clippingPlanes = p.clip ? [CLIP] : [];
  if (stageB && stageB._renderer) stageB._renderer.clippingPlanes = renderer.clippingPlanes;
}
const camFly = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 };

/* ---------- state ---------- */
const state = { level: 0, targetLevel: 0, selected: null, hover: null, compare: false };
const clock = new THREE.Clock();

let B = null;
function ensureCompare() {
  if (B || !stageB) return;
  stageB.style.display = 'block';
  stageB.ready.then(() => {
    B = createBrain();
    stageB.setObject(B.model);
    B.model.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    stageB._controls.enabled = false;
    stageB._renderer.localClippingEnabled = true;
    stageB._renderer.clippingPlanes = renderer.clippingPlanes;
    const bar = stageB.shadowRoot.querySelector('style');
    if (bar) bar.textContent += '\n.bar,[part="toolbar"],footer,.toolbar{display:none!important}';
    stageB.shadowRoot.querySelectorAll('button').forEach((b) => { b.style.display = 'none'; });
  });
}

function frame() {
  const t = clock.getElapsedTime();
  state.level += (state.targetLevel - state.level) * 0.05;
  if (camFly.t < 1) {
    camFly.t = Math.min(1, camFly.t + 0.05);
    const e = 1 - Math.pow(1 - camFly.t, 3);
    camera.position.lerpVectors(camFly.from, camFly.to, e);
    controls.target.copy(target);
  }
  const focus = state.selected || state.hover;
  A.apply(state.compare ? 1 : state.level, t, focus);
  if (B) {
    B.apply(0, t, focus);
    stageB._camera.position.copy(camera.position);
    stageB._camera.quaternion.copy(camera.quaternion);
    stageB._camera.zoom = camera.zoom;
    stageB._camera.updateProjectionMatrix();
    stageB._controls.target.copy(controls.target);
  }
  baseLoop();
  layoutLabels();
}
renderer.setAnimationLoop(frame);

/* ---------- labels ---------- */
const labelHost = document.getElementById('labels');
const labelEls = {};
for (const r of REGIONS) {
  const el = document.createElement('button');
  el.className = 'label';
  el.type = 'button';
  el.innerHTML = `<i style="background:#${new THREE.Color(r.color).getHexString()}"></i><span>${r.label}</span>`;
  el.addEventListener('click', () => select(r.id));
  el.addEventListener('mouseenter', () => { state.hover = r.id; });
  el.addEventListener('mouseleave', () => { state.hover = null; });
  labelHost.appendChild(el);
  labelEls[r.id] = el;
}
const v3 = new THREE.Vector3();
function layoutLabels() {
  const rect = stageA.getBoundingClientRect();
  if (!rect.width) return;
  const camDist = camera.position.distanceTo(controls.target);
  for (const r of REGIONS) {
    const g = A.runtime[r.id].groups[1];
    g.getWorldPosition(v3);
    const far = camera.position.distanceTo(v3) > camDist;
    v3.project(camera);
    const el = labelEls[r.id];
    el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * rect.width}px, ${(-v3.y * 0.5 + 0.5) * rect.height}px)`;
    const active = state.selected === r.id || state.hover === r.id;
    const linked = state.selected && NEIGHBOURS[state.selected].includes(r.id);
    el.style.opacity = active ? 1 : state.selected && !linked ? 0.18 : far ? 0.3 : 0.72;
    el.classList.toggle('on', !!active);
    el.classList.toggle('linked', !!linked);
  }
}

/* ---------- picking ---------- */
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
function hit(ev) {
  const rect = renderer.domElement.getBoundingClientRect();
  ptr.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ptr.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(A.pickables, false)[0];
  return h ? h.object.userData.region : null;
}
const canvas = renderer.domElement;
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const id = hit(e);
  state.hover = id;
  canvas.style.cursor = id ? 'pointer' : '';
});
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6;
  down = null;
  if (!moved) select(hit(e));
});

function select(id) {
  state.selected = id;
  window.dispatchEvent(new CustomEvent('region-select', { detail: id }));
}

/* ---------- high-res figure export ---------- */
async function exportFigure() {
  const W = 1280, H = 1440, PAD = 0;
  const off = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  off.setPixelRatio(1);
  off.setSize(W, H);
  off.localClippingEnabled = true;
  off.clippingPlanes = renderer.clippingPlanes;
  const cam = camera.clone();
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
  const shots = [];
  const t = clock.getElapsedTime();
  for (const level of [0, 1]) {
    A.apply(level, t, state.selected);
    off.render(stageA._scene, cam);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(off.domElement, 0, 0);
    shots.push(c);
  }
  off.dispose();

  const out = document.createElement('canvas');
  out.width = W * 2 + PAD;
  out.height = H + 190;
  const x = out.getContext('2d');
  x.fillStyle = '#070a10';
  x.fillRect(0, 0, out.width, out.height);
  x.drawImage(shots[0], 0, 150);
  x.drawImage(shots[1], W + PAD, 150);
  x.fillStyle = '#e8edf5';
  x.font = '600 44px "IBM Plex Sans", Helvetica, sans-serif';
  x.fillText('Olfactory training and the Alzheimer\'s brain', 48, 68);
  x.fillStyle = '#8d9aaf';
  x.font = '400 26px "IBM Plex Mono", monospace';
  x.fillText('WEEK 0  ·  UNTRAINED / AD PROGRESSION', 48, 122);
  x.fillText('WEEK 12  ·  AFTER OLFACTORY TRAINING', W + PAD + 48, 122);
  x.fillStyle = '#5d6a7d';
  x.font = '400 22px "IBM Plex Sans", sans-serif';
  x.fillText('Illustrative model. Region behaviour reflects general directions reported in olfactory-training trials in MCI / early AD — not measured patient data.', 48, out.height - 22);
  let lx = 48;
  x.font = '400 24px "IBM Plex Sans", sans-serif';
  for (const r of REGIONS) {
    x.fillStyle = '#' + new THREE.Color(r.color).getHexString();
    x.beginPath();
    x.arc(lx + 8, out.height - 68, 8, 0, 6.284);
    x.fill();
    x.fillStyle = '#cdd6e3';
    x.fillText(r.label, lx + 26, out.height - 60);
    lx += 36 + x.measureText(r.label).width;
  }
  A.apply(state.level, t, state.selected);

  const a = document.createElement('a');
  a.download = 'olfactory-training-brain_week0-week12.png';
  a.href = out.toDataURL('image/png');
  a.click();
}

/* ---------- stage chrome (hidden in presentation mode) ---------- */
const chromeHide = document.createElement('style');
chromeHide.textContent = '.note,.toolbar{display:none!important}';
function setChrome(on) {
  if (on) chromeHide.remove();
  else stageA.shadowRoot.appendChild(chromeHide);
}

/* ---------- public API ---------- */
window.BRAIN = {
  regions: REGIONS.map((r) => ({
    id: r.id, label: r.label, color: '#' + new THREE.Color(r.color).getHexString(),
    short: r.short, role: r.role, ad: r.ad, trained: r.trained,
    linked: NEIGHBOURS[r.id].map((n) => REGIONS.find((q) => q.id === n).label),
  })),
  select,
  setLevel: (x) => { state.targetLevel = Math.max(0, Math.min(1, x)); },
  getLevel: () => state.targetLevel,
  setPreset,
  getPreset: () => preset,
  setCompare(on) {
    state.compare = on;
    document.body.dataset.compare = on ? 'on' : 'off';
    if (on) { ensureCompare(); setPreset(preset); }
    else if (stageB) stageB.style.display = 'none';
  },
  exportFigure,
  setChrome,
};
setPreset('lateral', true);
window.dispatchEvent(new Event('brain-ready'));
