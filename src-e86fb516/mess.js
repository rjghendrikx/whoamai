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
  // Rows of key widths, in keys; a negative number is a gap.
  const ROWS = [[1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1], [...Array(13).fill(1), 2, -0.5, 1, 1, 1, 1], [1.5, ...Array(12).fill(1), 1.5, -0.5, 1, 1, 1, 1], [1.75, ...Array(11).fill(1), 2.25, -0.5, 1, 1, 1, 1], [2.25, ...Array(10).fill(1), 2.75, -0.5, 1, 1, 1, 1], [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25, -0.5, 2, 1, 1]];
  const keyboard = (fine, ...at) => {
    const t = thing(...at), u = 0.05; t.soft(1.04, 0.045, 0.4, BEIGE, 0, 0.022, 0);
    ROWS.forEach((row, k) => { let x = -0.4875; for (const w of row) { if (w > 0) { const size = [w * u - 0.007, 0.028, u - 0.008], color = w === 1 && x < 0.26 && k ? PALE : '#97957f'; t.put(fine ? new RoundedBoxGeometry(...size, 2, 0.008) : new THREE.BoxGeometry(...size), color, x + w * u / 2, 0.056 - k * 0.001, -0.142 + k * u + (k ? 0.012 : 0)); } x += Math.abs(w) * u; } });
    for (let i = 0; i < 3; i++) t.light(0.012, 0.006, '#4dff6a', 0.36 + i * 0.045, 0.046, -0.178);
  };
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
  keyboard(false, -2.1, low, 1.35, 1.0);
  { const t = thing(-2.55, low, 0.45, 0.5); t.soft(0.36, 0.09, 0.4, PALE, 0, 0.045, 0); for (let i = 0; i < 12; i++) t.box(0.032, 0.02, 0.026, DARK, 0.05 + (i % 3) * 0.045, 0.095, -0.06 + Math.floor(i / 3) * 0.045); t.soft(0.09, 0.07, 0.42, BEIGE, -0.11, 0.12, 0); t.light(0.03, 0.02, '#ff2a1a', 0.12, 0.096, -0.15); } // the phone
  { const t = thing(-1.72, low, 1.95), bowl = [[0, 0.01], [0.09, 0.01], [0.17, 0.08], [0.18, 0.08], [0.1, 0], [0, 0]].map((p) => new THREE.Vector2(...p)); // the bowl, and there is a spoon
    t.put(new THREE.LatheGeometry(bowl, 32), '#c4cbb8'); t.put(new THREE.CircleGeometry(0.135, 28).rotateX(-Math.PI / 2), '#8a7a4c', 0, 0.05, 0); t.put(new THREE.BoxGeometry(0.02, 0.008, 0.24).rotateX(0.25), METAL, 0.05, 0.09, 0.12); t.put(new THREE.SphereGeometry(0.035, 12, 8).scale(0.8, 0.25, 1.2), METAL, 0.05, 0.058, -0.01); }
  board(0.36, 0.42, -1.98, low, 0.42, -0.3).light(0.02, 0.06, '#ff2a1a', 0.1, 0.05, 0.1); note(-2.05, low + 0.004, 1.98, 0.3);
  // The keyboard and the mouse you would use, each on its lead.
  keyboard(true, -0.05, top, 0.56, 0.05, 0.04);
  wire([[0.12, top + 0.03, 0.37], [0.2, top + 0.012, 0.22], [0.42, top + 0.012, 0.16], [0.5, top + 0.012, -0.1], [0.56, top + 0.02, -0.7]], 0.009, '#6d6f5c');
  wire([[0.65, top + 0.03, 0.45], [0.6, top + 0.012, 0.3], [0.68, top + 0.012, 0.2], [0.58, top + 0.012, 0.02], [0.57, top + 0.02, -0.7]], 0.007, '#6d6f5c');
  // What makes a grey box a computer: buttons, slots, vents, a note stuck to the edge.
  { const t = thing(0, 0, 0); for (let i = 0; i < 4; i++) t.box(0.03, 0.014, 0.012, '#8f8d78', 0.16 + i * 0.05, -0.387, 0.05); t.box(0.055, 0.03, 0.014, '#8f8d78', 0.4, -0.387, 0.05); t.put(new THREE.BoxGeometry(0.012, 0.008, 0.004), '#7dff8a', 0.35, -0.387, 0.05, lights, 2);
    for (let i = 0; i < 9; i++) t.box(0.5, 0.006, 0.014, '#4c4d40', 0, 0.392, -0.2 - i * 0.03); t.put(new THREE.BoxGeometry(0.13, 0.13, 0.003).rotateZ(0.07), YELLOW, -0.45, -0.36, 0.05); }
  { const t = thing(0.84, top, -0.35, 0.06); t.box(0.34, 0.004, 0.004, '#6d6c5a', 0, 0.72, 0.452); t.box(0.2, 0.012, 0.01, DARK, 0, 0.5, 0.452); t.box(0.05, 0.03, 0.014, '#8f8d78', 0.1, 0.44, 0.452); t.put(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 20).rotateX(Math.PI / 2), PALE, -0.11, 0.3, 0.454); for (let i = 0; i < 7; i++) t.box(0.26, 0.008, 0.01, '#4c4d40', 0, 0.08 + i * 0.022, 0.449); }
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

// The light under the door, and whoever stands in it. `visit(v)`: 0 nobody, 1 two feet right behind the door.
export function doorstep() {
  const draw = (feet) => { const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'), px = x.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const u = i / 255 * 2 - 1, v = j / 255, side = Math.max(0, 1 - Math.max(0, Math.abs(u) - 0.42 - v * 0.1) / (0.02 + v * 0.45)), foot = feet ? [-0.17, 0.13].reduce((s, at) => s * (1 - Math.max(0, Math.min(1, (0.1 + v * 0.05 - Math.abs(u - at * (1 + v * 0.8))) / (0.02 + v * 0.16)))), 1) : 1, a = side * foot * (v < 0.03 ? 1 : 0.55 * (1 - v) ** 2.6);
      px.data.set([255 * a, 226 * a, 160 * a, 255], (j * 256 + i) * 4); }
    x.putImageData(px, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [empty, stood] = [false, true].map((feet) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: draw(feet), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(0, 0.012, 0.68); return m; });
  const wood = new THREE.MeshStandardMaterial({ color: '#2b2f27', roughness: 0.8 }), piece = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); m.position.set(0, y, z); return m; };
  const door = new THREE.Group(); door.add(empty, stood, piece(0.98, 2.1, 0.05, 1.075, 0), piece(0.7, 0.72, 0.02, 0.55, 0.03), piece(0.7, 0.72, 0.02, 1.5, 0.03));
  const visit = (v) => { empty.material.opacity = 1 - v; stood.material.opacity = v; }; visit(0);
  return { door, visit };
}
