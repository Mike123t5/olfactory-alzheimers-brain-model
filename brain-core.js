import * as THREE from 'three';

/* ---------- shared data ---------- */
export const REGIONS = [
  {
    id: 'bulb', label: 'Olfactory bulb', color: 0x4fe3c1,
    make: () => ellipsoid(0.38, 0.26, 1.0, 5), at: [1.1, -2.35, 4.9],
    short: 'Entry point of the training stimulus.',
    role: 'Where the training stimulus lands. Odour molecules activate receptors in the nose; the bulb is the first relay that turns those signals into patterned neural activity.',
    ad: 'Bulb volume and odour sensitivity drop years before memory symptoms — among the earliest measurable changes.',
    trained: 'Repeated, deliberate sniffing of distinct odours drives the strongest activity increase here.',
  },
  {
    id: 'piriform', label: 'Piriform cortex', color: 0x6ea8ff,
    make: () => ellipsoid(0.85, 0.35, 1.15, 5), at: [2.85, -2.55, 2.7],
    short: 'Primary olfactory cortex — builds odour "objects".',
    role: 'Primary olfactory cortex — assembles bulb output into recognisable odour objects and stores odour patterns.',
    ad: 'Loses fidelity early, so familiar smells become hard to name even when they are still detected.',
    trained: 'Sharper odour discrimination and strengthened forward drive into entorhinal cortex.',
  },
  {
    id: 'entorhinal', label: 'Entorhinal cortex', color: 0xb78cff,
    make: () => ellipsoid(0.8, 0.34, 1.2, 5), at: [2.9, -2.7, 0.2], atrophy: 0.78,
    short: 'The olfactory–hippocampal gateway.',
    role: 'The gateway between olfactory cortex and hippocampus — smell-to-memory traffic passes through it.',
    ad: 'Site of the first tau pathology and the earliest measurable cortical thinning in Alzheimer\'s disease.',
    trained: 'Compensatory activation is reported here after training; this relay is the one most likely to benefit.',
  },
  {
    id: 'hippocampus', label: 'Hippocampus', color: 0xff8a52,
    make: () => new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.25, 0.22, -1.3),
        new THREE.Vector3(0.25, 0.85, -2.6), new THREE.Vector3(-0.2, 1.5, -3.6),
        new THREE.Vector3(-0.9, 1.9, -4.3),
      ]), 72, 0.31, 18, false),
    at: [3.6, -2.05, 1.0], atrophy: 0.8,
    short: 'Binds experience — and its smell — into memory.',
    role: 'Binds an experience, including its smell, into a storable memory and consolidates it during sleep.',
    ad: 'Early atrophy site; shrinkage tracks closely with declining episodic memory.',
    trained: 'Trials report increased hippocampal volume and stronger coupling with entorhinal cortex.',
  },
  {
    id: 'amygdala', label: 'Amygdala', color: 0xff5f8d,
    make: () => ellipsoid(0.6, 0.55, 0.6, 5), at: [3.9, -1.9, 1.9],
    short: 'Gives odours their emotional weight.',
    role: 'Tags odours with emotional weight — the reason a smell can trigger a vivid, feeling-laden memory.',
    ad: 'Affected alongside the hippocampus; the emotional salience of cues fades.',
    trained: 'Emotionally distinctive odour sets recruit the amygdala and improve recall of the training cue.',
  },
  {
    id: 'ofc', label: 'Orbitofrontal cortex', color: 0xffd166,
    make: () => ellipsoid(1.15, 0.28, 1.2, 5), at: [2.2, -1.75, 3.8],
    short: 'Naming and judging what a smell means.',
    role: 'Higher-order odour processing: naming, comparing, judging pleasantness and deciding what a smell means.',
    ad: 'Odour identification fails here first — detection can be intact while naming collapses.',
    trained: 'Naming practice during training ("this is clove") recruits orbitofrontal circuitry most strongly.',
  },
];

export const PATHS = [
  ['bulb', 'piriform'], ['bulb', 'ofc'], ['piriform', 'amygdala'],
  ['piriform', 'entorhinal'], ['entorhinal', 'hippocampus'],
  ['amygdala', 'hippocampus'], ['ofc', 'entorhinal'],
];

export const NEIGHBOURS = (() => {
  const m = {};
  for (const r of REGIONS) m[r.id] = [];
  for (const [a, b] of PATHS) { m[a].push(b); m[b].push(a); }
  return m;
})();

/* ---------- geometry helpers ---------- */
function ellipsoid(rx, ry, rz, detail = 4, wobble = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (wobble) {
      // gyral relief: smooth lobar swells plus a ridged (abs-folded) term so
      // the high-frequency sulci reinforce instead of averaging each other out
      const n =
        Math.sin(x * 4.6) * Math.sin(y * 3.9) * Math.sin(z * 3.3) * 0.5 +
        Math.sin(x * 8.5 + 1.2) * Math.sin(z * 7.0) * 0.28 +
        Math.sin((x + z) * 11.5) * Math.sin(y * 9.5 + 0.6) * 0.34 +
        Math.sin((y - z) * 14.0) * 0.16 +
        (Math.abs(Math.sin(x * 6.5 + z * 4.2 + y * 2.0)) - 0.6) * 0.6 +
        (Math.abs(Math.sin(y * 7.4 - x * 5.1 + 0.8)) - 0.6) * 0.45;
      const k = 1 + n * wobble;
      x *= k; y *= k; z *= k;
    }
    p.setXYZ(i, x * rx, y * ry, z * rz);
  }
  g.computeVertexNormals();
  return g;
}
const mesh = (name, geo, mat, pos) => {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  return m;
};
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- brain factory ---------- */
export function createBrain() {
  const S = 0.01; // authored in cm, exported in meters

  const shellMat = new THREE.MeshStandardMaterial({
    name: 'cortex', color: 0xc2d4f2, roughness: 0.32, metalness: 0.04,
    transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
  });
  // ventral bulges share the cortex tone but sit far lower in opacity, so the
  // outer silhouette reads as one brain instead of stacked blobs
  const shellSoftMat = new THREE.MeshStandardMaterial({
    name: 'cortex_ventral', color: 0xc2d4f2, roughness: 0.32, metalness: 0.04,
    transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    name: 'brainstem', color: 0x93a9cf, roughness: 0.5, metalness: 0.04,
    transparent: true, opacity: 0.3, depthWrite: false,
  });

  const model = new THREE.Group();
  model.name = 'brain_model';
  const body = new THREE.Group();
  body.name = 'brain';
  body.scale.setScalar(S);
  model.add(body);

  const shellMeshes = [];
  const addShell = (m) => { shellMeshes.push(m); body.add(m); return m; };
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'R' : 'L';
    addShell(mesh(`hemisphere_${side}`, ellipsoid(3.1, 4.45, 6.5, 16, 0.115), shellMat, [s * 2.45, 1.05, 0]));
    addShell(mesh(`temporal_lobe_${side}`, ellipsoid(1.8, 2.0, 3.6, 10, 0.07), shellSoftMat, [s * 3.7, -2.4, 1.4]));
    addShell(mesh(`orbital_shelf_${side}`, ellipsoid(2.0, 1.3, 2.8, 10, 0.05), shellSoftMat, [s * 1.7, -1.9, 3.6]));
    addShell(mesh(`cerebellum_${side}`, ellipsoid(2.2, 1.9, 2.3, 12, 0.1), shellMat, [s * 1.7, -2.8, -5.3]));
  }
  addShell(mesh('midline_mass', ellipsoid(2.35, 3.0, 5.1, 8, 0.03), shellMat, [0, 0.35, -0.2]));
  addShell(mesh('cerebellar_vermis', ellipsoid(1.5, 1.7, 2.1, 10, 0.06), shellMat, [0, -2.7, -5.3]));
  const stem = mesh('brainstem', new THREE.CapsuleGeometry(1.15, 4.4, 12, 32), stemMat, [0, -3.5, -2.3]);
  stem.rotation.x = -0.32;
  addShell(stem);

  const runtime = {};
  const pickables = [];
  for (const r of REGIONS) {
    const mat = new THREE.MeshStandardMaterial({
      name: r.id + '_tissue', color: new THREE.Color(r.color),
      emissive: new THREE.Color(r.color), emissiveIntensity: 0.2,
      roughness: 0.5, metalness: 0.0, transparent: true, opacity: 0.58,
    });
    const geo = r.make();
    const groups = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.name = `${r.id}_${s > 0 ? 'R' : 'L'}`;
      g.position.set(s * r.at[0], r.at[1], r.at[2]);
      g.scale.x = s;
      const m = mesh(`${r.id}_${s > 0 ? 'R' : 'L'}_mesh`, geo, mat);
      m.userData.region = r.id;
      g.add(m);
      body.add(g);
      groups.push(g);
      pickables.push(m);
    }
    runtime[r.id] = { def: r, mat, groups, phase: Math.random() * 6.28 };
  }

  const centre = (id) => {
    const r = REGIONS.find((x) => x.id === id);
    return new THREE.Vector3(r.at[0], r.at[1], r.at[2]);
  };
  const tracts = [];
  const pulses = [];
  for (const [a, b] of PATHS) {
    for (const s of [-1, 1]) {
      const pa = centre(a).multiply(new THREE.Vector3(s, 1, 1));
      const pb = centre(b).multiply(new THREE.Vector3(s, 1, 1));
      const mid = pa.clone().lerp(pb, 0.5).add(new THREE.Vector3(s * 0.04, 0.06, 0));
      const curve = new THREE.CatmullRomCurve3([pa, mid, pb]);
      const mat = new THREE.MeshBasicMaterial({
        name: `tract_${a}_${b}`, color: 0x8fe6ff, transparent: true, opacity: 0.08,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const tg = new THREE.TubeGeometry(curve, 48, 0.055, 8, false);
      // flatten the cross-section in place so the tract hugs the ventral
      // surface as a ribbon (scaling the mesh would move it off the curve)
      tg.computeBoundingBox();
      const cy = (tg.boundingBox.min.y + tg.boundingBox.max.y) / 2;
      tg.translate(0, -cy, 0);
      tg.scale(1, 0.55, 1);
      tg.translate(0, cy, 0);
      tg.computeVertexNormals();
      const tube = mesh(`tract_${a}_${b}_${s > 0 ? 'R' : 'L'}`, tg, mat);
      body.add(tube);
      tracts.push({ mesh: tube, mat, a, b });
      const col = new THREE.Color(REGIONS.find((r) => r.id === b).color)
        .lerp(new THREE.Color(0xffffff), 0.4);
      for (let i = 0; i < 2; i++) {
        const pm = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 14, 12),
          new THREE.MeshBasicMaterial({
            name: 'pulse_' + b, color: col, transparent: true, opacity: 0.9,
            blending: THREE.AdditiveBlending, depthWrite: false,
          })
        );
        pm.name = `pulse_${a}_${b}_${i}_${s > 0 ? 'R' : 'L'}`;
        body.add(pm);
        pulses.push({ mesh: pm, curve, off: i * 0.5 + Math.random() * 0.15, a, b });
      }
    }
  }

  const v = new THREE.Vector3();
  /** Paint one frame of state onto the materials.
   *  level 0..1 = training progression; focus = selected/hovered region id. */
  function apply(level, t, focus) {
    const w = level;
    const active = focus ? new Set([focus, ...NEIGHBOURS[focus]]) : null;
    for (const id in runtime) {
      const R = runtime[id];
      const sel = focus === id;
      const near = active ? active.has(id) : true;
      const dim = active && !near ? 0.28 : 1;
      const puls = 0.28 * w * (0.5 + 0.5 * Math.sin(t * 1.1 + R.phase));
      R.mat.emissiveIntensity = (lerp(0.1, 0.78, w) + puls + (sel ? 0.5 : 0)) * dim;
      R.mat.opacity = (lerp(0.32, 0.66, w) + (sel ? 0.1 : 0)) * (active && !near ? 0.45 : 1);
      if (R.def.atrophy) {
        const k = lerp(R.def.atrophy, 1, w);
        for (const g of R.groups) g.scale.set(Math.sign(g.scale.x) * k, k, k);
      }
    }
    for (const tr of tracts) {
      const on = !active || (active.has(tr.a) && active.has(tr.b));
      tr.mat.opacity = lerp(0.05, 0.46, w) * (on ? 1 : 0.2);
    }
    for (const p of pulses) {
      const on = w > 0.04 && (!active || (active.has(p.a) && active.has(p.b)));
      p.mesh.visible = on;
      if (!on) continue;
      const u = (t * (0.07 + 0.13 * w) + p.off) % 1;
      p.curve.getPointAt(u, v);
      p.mesh.position.copy(v);
      const fade = Math.sin(u * Math.PI);
      p.mesh.material.opacity = 0.12 + 0.7 * w * fade;
      p.mesh.scale.setScalar(lerp(0.5, 1.05, w) * (0.7 + 0.4 * fade));
    }
  }

  return { model, body, runtime, pickables, apply, shellMeshes };
}
