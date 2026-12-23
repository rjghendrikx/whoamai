// Geometry of the machine. Every part is built around the x-axis, centred on x = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const R = 1, RAIL_Y = -1.42, FLOOR_Y = -2.5;
export const NODE_R = 0.6, POD_R = 0.79;

// Shared materials. looks.js recolours them; geometry never changes between looks.
const std = (extra) => new THREE.MeshStandardMaterial(extra);
export const mat = {
  shell: std({ side: THREE.DoubleSide }), rim: std(), steel: std(), attention: std(), feedforward: std(),
  position: std(), bench: std(), glow: std(), accent: std(),
  points: new THREE.PointsMaterial({ size: 0.03, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  // Behind the data of the ring in focus, so nothing else shines through it.
  backdrop: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }),
  guide: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 }),
};

// Collects geometry per material and merges it, so a ring costs a handful of draw calls.
class Kit {
  byMat = new Map();
  add(geometry, name, place) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (place) g.applyMatrix4(place);
    if (!this.byMat.has(name)) this.byMat.set(name, []);
    this.byMat.get(name).push(g);
    return this;
  }
  build(group = new THREE.Group()) {
    for (const [name, list] of this.byMat) {
      const m = new THREE.Mesh(mergeGeometries(list), mat[name]);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
}

function extrudeX(shape, depth, bevel = 0.012) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 40 });
  return g.translate(0, 0, -(depth - 2 * bevel) / 2).rotateY(Math.PI / 2);
}
function ring(outer, inner, depth) {
  const s = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2);
  s.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
  return extrudeX(s, depth);
}
export function arcPanel(outer, inner, depth, a0, a1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, outer, a0, a1, false);
  s.absarc(0, 0, inner, a1, a0, true);
  return extrudeX(s, depth);
}
function toothed(outer, inner, depth, teeth, tooth) {
  const s = new THREE.Shape(), step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) for (const [f, r] of [[0, outer - tooth], [0.22, outer - tooth], [0.32, outer], [0.68, outer], [0.78, outer - tooth]]) {
    const a = (i + f) * step;
    s[i || f ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
  return extrudeX(s, depth);
}
export const polar = (r, a, x = 0) => new THREE.Vector3(x, Math.sin(a) * r, Math.cos(a) * r);
const at = (r, a, x = 0) => new THREE.Matrix4().makeRotationX(Math.PI / 2 - a).setPosition(polar(r, a, x));
const around = (n, fn) => { for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2, i); };
const rod = (r, h, seg = 16) => new THREE.CylinderGeometry(r, r, h, seg).rotateZ(Math.PI / 2);

// Bolts and clamps on the rim: the difference between a hoop and a machine part.
function rim(kit, d, name, { bolts = 18, clamps = 3 } = {}) {
  around(bolts, (a) => kit.add(rod(0.02, d + 0.03, 6), 'steel', new THREE.Matrix4().setPosition(polar(R - 0.055, a))));
  around(clamps, (a) => kit.add(new THREE.BoxGeometry(d * 0.7, 0.06, 0.26), name === 'steel' ? 'rim' : 'steel', at(R + 0.01, a + 0.6)));
}

const build = {
  input(kit, d) {
    kit.add(ring(R, 0.34, d), 'rim').add(rod(0.35, d * 0.7, 48), 'steel').add(ring(0.8, 0.75, d + 0.03), 'steel');
    kit.add(new THREE.BoxGeometry(d + 0.02, 0.07, 0.44), 'accent');
    rim(kit, d, 'rim');
  },
  tokens(kit, d) {
    kit.add(ring(R, 0.88, d), 'rim').add(rod(0.9, d * 0.15, 48), 'steel', new THREE.Matrix4().setPosition(d * 0.35, 0, 0));
    rim(kit, d, 'rim');
  },
  position(kit, d) {
    kit.add(toothed(R, 0.8, d * 0.6, 36, 0.08), 'position').add(ring(0.84, 0.78, d), 'steel');
  },
  attention(kit, d) {
    kit.add(ring(R, 0.88, d), 'attention').add(ring(0.7, 0.68, d * 0.4), 'steel');
    around(12, (a) => kit.add(rod(0.085, d * 0.9), 'steel', new THREE.Matrix4().setPosition(polar(POD_R, a))));
    rim(kit, d, 'attention', { bolts: 24 });
  },
  feedforward(kit, d) {
    kit.add(ring(R, 0.9, d), 'feedforward').add(ring(0.12, 0.06, d * 1.2), 'steel');
    around(6, (a) => kit.add(new THREE.BoxGeometry(0.02, 0.8, 0.02), 'steel', at(0.5, a, d * 0.45)));
    rim(kit, d, 'feedforward', { bolts: 12, clamps: 4 });
  },
  output(kit, d) {
    kit.add(ring(R, 0.9, d), 'rim').add(ring(0.24, 0.1, d), 'steel');
    rim(kit, d, 'rim');
  },
  screen(kit, d) {
    kit.add(ring(R, 0.55, d), 'rim').add(rod(0.56, d * 0.7, 48), 'steel').add(ring(0.62, 0.58, d + 0.04), 'accent');
    rim(kit, d, 'rim');
  },
};

export function buildLayer({ kind, depth }) {
  const kit = new Kit();
  build[kind](kit, depth);
  const h = -R - RAIL_Y;
  kit.add(new THREE.BoxGeometry(depth * 0.5, h, 0.14), 'steel', new THREE.Matrix4().setPosition(0, -R - h / 2 + 0.03, 0));
  return kit.build();
}

export function buildBench(length) {
  const kit = new Kit(), move = (x, y, z) => new THREE.Matrix4().setPosition(x, y, z);
  kit.add(new THREE.BoxGeometry(length, 0.14, 0.3, 24), 'bench', move(0, RAIL_Y - 0.06, 0));
  kit.add(new THREE.BoxGeometry(length + 0.6, 0.12, 2.2, 24), 'bench', move(0, RAIL_Y - 0.2, 0));
  for (const x of [-1, 0, 1]) for (const z of [-0.95, 0.95]) {
    kit.add(new THREE.BoxGeometry(0.14, 0.82, 0.14), 'steel', move(x * length * 0.47, FLOOR_Y + 0.41, z));
  }
  return kit.build();
}

// 3072 neurons spread evenly over a disc. Every feed-forward ring shares the positions.
const NEURONS = 3072;
const disc = new Float32Array(NEURONS * 3);
for (let i = 0; i < NEURONS; i++) {
  polar(Math.sqrt(0.03 + 0.72 * (i / NEURONS)), i * 2.399963).toArray(disc, i * 3);
}
export function buildNeurons() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(disc, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NEURONS * 3), 3));
  const p = new THREE.Points(g, mat.points);
  p.raycast = () => {};
  return p;
}
