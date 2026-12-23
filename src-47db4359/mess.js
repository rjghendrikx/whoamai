// The mess around the desk in the first room, seen from above: everything somebody took apart and never put back.
// All of it is one mesh with its own paint, plus one for the small lights, so it costs two draws.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BEIGE = '#b9b69a', PALE = '#cfccb2', DARK = '#20251f', BOARD = '#1f4a34', METAL = '#7d857c', PAPER = '#a3a58d', DISC = '#a9b7a6', YELLOW = '#b9ad4e';

// `top` is the height of the desk, `floor` of the floor, `r` a random number that is the same every visit.
export function mess(top, floor, r) {
  const parts = [], lights = [];
  const paint = (geometry, color, matrix, list = parts, bright = 1) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry; g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const c = new THREE.Color(color).multiplyScalar(bright), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
  };
  // A thing has a place and a turn; its parts are given in its own measure.
  const thing = (x, y, z, turn = 0, tilt = 0) => {
    const at = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const put = (geometry, color, px = 0, py = 0, pz = 0, list, bright) => paint(geometry, color, at.clone().multiply(new THREE.Matrix4().makeTranslation(px, py, pz)), list, bright);
    return { put, box: (w, h, d, color, px, py, pz) => put(new THREE.BoxGeometry(w, h, d), color, px, py, pz), soft: (w, h, d, color, px, py, pz) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.3), color, px, py, pz), light: (w, d, color, px, py, pz) => put(new THREE.BoxGeometry(w, 0.012, d), color, px, py, pz, lights, 3.2) };
  };
  const keyboard = (...at) => { const t = thing(...at); t.soft(1, 0.05, 0.38, BEIGE, 0, 0.025, 0); for (let i = 0; i < 80; i++) t.box(0.046, 0.025, 0.046, i % 16 > 12 || i % 16 === 0 ? '#8f8d78' : PALE, (i % 16) * 0.058 - 0.435, 0.06, Math.floor(i / 16) * 0.06 - 0.12); };
  const board = (w, d, ...at) => { const t = thing(...at); t.box(w, 0.012, d, BOARD, 0, 0.006, 0); for (let i = 0; i < 22; i++) { const a = 0.03 + r() * 0.1, b = 0.02 + r() * 0.06; t.box(a, 0.02 + r() * 0.05, b, r() > 0.7 ? METAL : r() > 0.25 ? '#141814' : '#8d8a60', (r() - 0.5) * (w - a), 0.03, (r() - 0.5) * (d - b)); } return t; };
  const disc = (x, y, z) => thing(x, y, z).put(new THREE.RingGeometry(0.02, 0.12, 36).rotateX(-Math.PI / 2), DISC);
  const drive = (...at) => { const t = thing(...at); t.soft(0.3, 0.09, 0.42, PALE, 0, 0.045, 0); t.box(0.26, 0.012, 0.24, DARK, 0, 0.035, 0.32); t.put(new THREE.RingGeometry(0.025, 0.115, 36).rotateX(-Math.PI / 2), DISC, 0, 0.044, 0.32); };
  const note = (...at) => thing(...at).box(0.15, 0.004, 0.15, YELLOW);
  const pad = (n, w, d, x, y, z, turn) => { for (let i = 0; i < n; i++) thing(x + (r() - 0.5) * 0.06, y + i * 0.012 + 0.006, z + (r() - 0.5) * 0.06, turn + (r() - 0.5) * 0.5).box(w, 0.01, d, r() > 0.3 ? PAPER : '#7f8a74'); };
  const wire = (points, thick, color) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 48, thick, 5), color, new THREE.Matrix4());
  const tangle = (x, y, z, size, color, turns = 3) => wire(Array.from({ length: turns * 6 }, (_, i) => { const a = i * 1.05, k = size * (0.6 + r() * 0.5); return [x + Math.cos(a) * k, y + 0.012 + r() * 0.03, z + Math.sin(a) * k * 0.8]; }), 0.009, color);

  // Left, on a low table of its own: the old keyboard, the phone, breakfast.
  const low = top - 0.12;
  thing(-2.25, low - 0.03, 1.05, 0.12).box(1.35, 0.06, 2.3, '#2f362d');
  for (const [x, z] of [[-2.75, 0.1], [-1.75, 0.1], [-2.75, 2], [-1.75, 2]]) thing(x, (low + floor) / 2, z).box(0.06, low - floor, 0.06, DARK);
  keyboard(-2.1, low, 1.35, 1.0);
  { const t = thing(-2.55, low, 0.45, 0.5); t.soft(0.36, 0.09, 0.4, PALE, 0, 0.045, 0); for (let i = 0; i < 12; i++) t.box(0.032, 0.02, 0.026, DARK, 0.05 + (i % 3) * 0.045, 0.095, -0.06 + Math.floor(i / 3) * 0.045); t.soft(0.09, 0.07, 0.42, BEIGE, -0.11, 0.12, 0); t.light(0.03, 0.02, '#ff2a1a', 0.12, 0.096, -0.15); } // the phone
  { const t = thing(-1.72, low, 1.95), bowl = [[0, 0.01], [0.09, 0.01], [0.17, 0.08], [0.18, 0.08], [0.1, 0], [0, 0]].map((p) => new THREE.Vector2(...p)); // the bowl, and there is a spoon
    t.put(new THREE.LatheGeometry(bowl, 32), '#c4cbb8'); t.put(new THREE.CircleGeometry(0.135, 28).rotateX(-Math.PI / 2), '#8a7a4c', 0, 0.05, 0); t.put(new THREE.BoxGeometry(0.02, 0.008, 0.24).rotateX(0.25), METAL, 0.05, 0.09, 0.12); t.put(new THREE.SphereGeometry(0.035, 12, 8).scale(0.8, 0.25, 1.2), METAL, 0.05, 0.058, -0.01); }
  board(0.36, 0.42, -1.98, low, 0.42, -0.3).light(0.02, 0.06, '#ff2a1a', 0.1, 0.05, 0.1); note(-2.05, low + 0.004, 1.98, 0.3);
  // On the desk, between the machines.
  drive(-1.5, top, 0.05, 0.5); disc(0.5, top + 0.036, 0.28); note(1.02, top + 0.004, 0.42, 0.25);
  for (let i = 0; i < 2; i++) { const t = thing(1.14 + i * 0.05, top + i * 0.012, 0.62 + i * 0.06, 0.3 + i * 0.5); t.box(0.17, 0.01, 0.17, ['#4a5a48', '#23291f'][i], 0, 0.006, 0); t.box(0.09, 0.012, 0.05, METAL, 0, 0.007, -0.055); } // floppies
  thing(0.68, top, 0.55, -0.3).box(0.36, 0.008, 0.42, '#12403c', 0, 0.002, 0); // under the mouse
  { const t = thing(1.5, top, 0.3, -0.7); t.put(new THREE.TorusGeometry(0.13, 0.016, 8, 28, Math.PI).rotateX(-Math.PI / 2), '#0e110f', 0, 0.035, 0); for (const s of [-1, 1]) t.put(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20).rotateZ(Math.PI / 2), '#0e110f', s * 0.12, 0.05, 0.03); } // headphones, taken off a moment ago
  thing(1.62, 0.41, -0.6, -0.3).box(0.34, 0.006, 0.26, PAPER); tangle(1.62, 0.42, -0.6, 0.11, '#0e110f', 4); // a coil of cable on the other monitor
  // The lamp over the desk: a long hood on an arm.
  { const t = thing(-0.95, 0.42, -0.55, 0.35); t.soft(1.05, 0.1, 0.2, '#6a181c', 0, 0, 0); t.put(new THREE.CylinderGeometry(0.02, 0.02, 1.75, 10), DARK, 0, -0.8, -0.35); t.put(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 8).rotateX(Math.PI / 2), DARK, 0, 0.06, -0.18); }
  // Right, on the short side: a machine lying open, still switched on.
  { const t = thing(2.1, top, 1.15, -0.25); t.box(0.8, 0.02, 0.7, METAL, 0, 0.01, 0); for (const [w, d, x, z] of [[0.8, 0.02, 0, -0.35], [0.8, 0.02, 0, 0.35], [0.02, 0.7, -0.4, 0], [0.02, 0.7, 0.4, 0]]) t.box(w, 0.16, d, BEIGE, x, 0.08, z); t.light(0.05, 0.02, '#ff7a2a', 0.05, 0.12, 0.22); }
  board(0.6, 0.5, 2.12, top + 0.03, 1.15, -0.25); pad(3, 0.32, 0.44, 1.9, top, 1.88, 0.3);

  const things = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); things.castShadow = things.receiveShadow = true;
  return [things, new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ vertexColors: true }))];
}
