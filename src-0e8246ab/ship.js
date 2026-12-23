// The hold the machine stands in: hull, deck, gantry, an operator's station whose screens show what the machine says, and the EMP.
// Nothing here belongs to the machine itself. Everything static is merged into a handful of meshes.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR_Y } from './parts.js';
import { word, percent } from './data.js';
import { createScreens } from './screens.js';
import { bend, GLSL } from './bend.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const F = FLOOR_Y, HULL = { r: 9, y: 1.2, z: 0.8 }, LENGTH = 68, END = 33, NEAR = 16.5; // it goes on round the bend, out of sight; NEAR is the stretch around the machine
const DARK = 0.02; // what is left of the picture when the power is gone
const place = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d, Math.ceil(w / 1.5)); // long things bend
const tube = (r, h, seg = 12) => new THREE.CylinderGeometry(r, r, h, seg, Math.ceil(h / 1.5));

// A bicycle saddle, its nose towards +x: broad and a little raised at the back, narrow in front.
function saddle() {
  const g = new THREE.SphereGeometry(1, 20, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), back = THREE.MathUtils.smoothstep(-x, -0.35, 0.75); p.setXYZ(i, 0.27 * x, 0.05 * p.getY(i) + 0.03 * back, (0.045 + 0.1 * back) * p.getZ(i)); }
  g.computeVertexNormals(); return g;
}
// Geometry per material, each piece with its own paint, merged into one mesh.
class Batch {
  parts = [];
  add(geometry, color, matrix) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(color);
    if (matrix) g.applyMatrix4(matrix);
    const paint = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < paint.length; i += 3) c.toArray(paint, i);
    g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
    this.parts.push(g);
    return this;
  }
  mesh(material) { return new THREE.Mesh(mergeGeometries(this.parts), material); }
}
// A piece of a ring around the hull's axis: angle 0 is the back wall, a quarter turn the ceiling.
function arc(outer, inner, depth, a0, a1, segments = 28) {
  const s = new THREE.Shape();
  s.absarc(0, 0, outer, a0, a1, false); s.absarc(0, 0, inner, a1, a0, true);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segments }).translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
}
const onHull = (a, r = HULL.r) => [HULL.y + Math.sin(a) * r, HULL.z - Math.cos(a) * r];

export function createShip({ painted, noise, letters, WAVE, cols, rows }) {
  const g = new THREE.Group(), rnd = noise(11);
  const IRON = '#1b2024', CASE = '#4d4c42', iron = new Batch(), paint = new Batch(), rubber = new Batch(), lights = new Batch();
  const hang = (a, b, sag, r) => rubber.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.3).setY(Math.min(a.y, b.y) - sag), a.clone().lerp(b, 0.7).setY(Math.min(a.y, b.y) - sag * 0.8), b]), 20, r, 5), '#0b0d0e');
  const run = (points, r) => rubber.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), points.length * 7, r, 5), '#0b0d0e');

  // Hull: plates on ribs, as before, but half as wide again, so the wall stands back in the haze.
  const plates = painted(512, 512, (c, r) => {
    c.fillStyle = '#23282c'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      const rust = r() > 0.72;
      c.fillStyle = rust ? `rgba(${80 + r() * 50}, ${44 + r() * 20}, 24, ${r() * 0.14})` : `rgba(${10 + r() * 50}, ${16 + r() * 52}, ${22 + r() * 56}, ${r() * 0.16})`;
      c.beginPath(); c.ellipse(r() * 512, r() * 512, 4 + r() * 30, 3 + r() * 60, 0, 0, 7); c.fill();
    }
    for (let i = 0; i < 5; i++) { const x = r() * 380, y = r() * 380, w = 60 + r() * 120, h = 50 + r() * 110; c.fillStyle = `rgba(${40 + r() * 20}, ${46 + r() * 20}, 52, .5)`; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(6,8,10,.7)'; c.lineWidth = 3; c.strokeRect(x, y, w, h); }
    c.strokeStyle = 'rgba(5,7,9,.9)'; c.lineWidth = 6; c.strokeRect(0, 0, 512, 512);
    c.fillStyle = '#0d1013'; for (let i = 0; i < 12; i++) for (const e of [16, 496]) { c.beginPath(); c.arc(24 + i * 42, e, 5, 0, 7); c.fill(); }
  }, [16, 6]);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(HULL.r, HULL.r, LENGTH, 48, 48, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI * 0.32),
    new THREE.MeshStandardMaterial({ map: plates, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.5 }));
  hull.position.set(0, HULL.y, HULL.z); hull.receiveShadow = true; g.add(hull);
  // Frames: a deep web with a flange, fewer and heavier than the old hoops.
  for (let x = -END; x <= END; x += 3.3) {
    iron.add(arc(HULL.r - 0.03, HULL.r - 0.75, 0.14, -0.5, 2.14), IRON, place(x, HULL.y, HULL.z));
    iron.add(arc(HULL.r - 0.72, HULL.r - 0.8, 0.5, -0.5, 2.14), IRON, place(x, HULL.y, HULL.z));
  }
  for (const [a, r, inset] of [[-0.05, 0.3, 0.55], [0.03, 0.12, 0.3], [0.62, 0.2, 0.45], [0.7, 0.11, 0.3], [1.25, 0.16, 0.4]]) { // pipes along the wall
    const [y, z] = onHull(a, HULL.r - inset);
    iron.add(tube(r, LENGTH, 12).rotateZ(Math.PI / 2), IRON, place(0, y, z));
  }
  // The far end: a bulkhead with a round hatch and a cold light over it. All of it faces inward only, so it is not in the way of
  // someone who turns the view until they stand behind it.
  const inward = (geometry, x, y, z) => geometry.rotateY(-Math.PI / 2).translate(x, y, z);
  const wall = new THREE.Mesh(inward(new THREE.CircleGeometry(HULL.r, 40), END + 0.3, HULL.y, HULL.z), Object.assign(hull.material.clone(), { side: THREE.FrontSide }));
  g.add(wall);
  iron.add(inward(new THREE.RingGeometry(1.55, 1.95, 32), END + 0.2, -0.6, -2.4), IRON).add(inward(new THREE.CircleGeometry(1.55, 32), END + 0.25, -0.6, -2.4), '#06080a')
    .add(inward(new THREE.PlaneGeometry(3.3, 0.12), END + 0.15, -0.6, -2.4), IRON).add(inward(new THREE.PlaneGeometry(0.12, 3.3), END + 0.15, -0.6, -2.4), IRON);
  lights.add(inward(new THREE.PlaneGeometry(1.5, 0.08), END + 0.15, 1.75, -2.4), new THREE.Color('#9ccfff').multiplyScalar(2.2));

  // Deck: worn plates, with a grating under the machine that is lit from below.
  const deck = painted(512, 512, (c, r) => {
    c.fillStyle = '#16191b'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#0e1112'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#121516'; c.fillRect(256, 256, 256, 256);
    for (let i = 0; i < 500; i++) { c.fillStyle = r() > 0.8 ? `rgba(86, 50, 28, ${r() * 0.12})` : `rgba(${r() * 60}, ${r() * 66}, ${r() * 70}, ${r() * 0.14})`; c.beginPath(); c.ellipse(r() * 512, r() * 512, 6 + r() * 70, 3 + r() * 14, 0, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(120,130,134,.07)'; c.lineWidth = 1; for (let i = 0; i < 90; i++) { const x = r() * 512, y = r() * 512; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + r() * 90, y + (r() - 0.5) * 8); c.stroke(); } // scuffs along the walk
    c.strokeStyle = 'rgba(3,4,5,.95)'; c.lineWidth = 5; for (const k of [0, 256]) { c.strokeRect(k, 0, 256, 512); c.strokeRect(0, k, 512, 256); }
    c.fillStyle = 'rgba(2,3,4,.9)'; for (let i = 0; i < 8; i++) for (const e of [14, 242, 270, 498]) { c.beginPath(); c.arc(16 + i * 32 + (i > 3 ? 16 : 0), e, 3, 0, 7); c.fill(); }
  }, [14, 14]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 60, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: deck, roughness: 0.8, metalness: 0.3 }));
  floor.position.y = F; floor.receiveShadow = true; g.add(floor);
  const grid = (bar, hole) => painted(128, 128, (c) => { c.fillStyle = bar; c.fillRect(0, 0, 128, 128); c.fillStyle = hole; for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) c.fillRect(6 + x * 64, 6 + y * 32, 52, 18); }, [58, 4]);
  const grate = new THREE.Mesh(new THREE.PlaneGeometry(2 * END, 4.6, 48, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: grid('#171c1d', '#020304'), roughness: 0.72, metalness: 0.25, emissiveMap: grid('#000', '#fff'), emissive: '#0f5a40', emissiveIntensity: 0.16 }));
  grate.position.y = F + 0.012; grate.receiveShadow = true; g.add(grate);
  for (const z of [-2.36, 2.36]) iron.add(box(2 * END, 0.09, 0.12), '#2a2f31', place(0, F + 0.045, z));

  // Along the back wall: a raised step with what a crew leaves standing, and a gantry over it.
  const STEP = F + 0.4;
  paint.add(box(2 * END, 0.4, 3.4), '#1d2224', place(0, F + 0.2, -6.2));
  paint.add(box(2 * END, 0.05, 0.1), '#6f5a1c', place(0, STEP - 0.02, -4.5)); // worn yellow along the edge
  const WALK = 2.75;
  iron.add(box(2 * END, 0.08, 1.3), IRON, place(0, WALK, -6.9));
  for (const y of [0.55, 1.05]) iron.add(box(2 * END, 0.05, 0.05), y > 1 ? '#5d4d1c' : IRON, place(0, WALK + y, -6.28));
  for (let x = -END + 0.6; x < END; x += 1.65) iron.add(box(0.05, 1.05, 0.05), IRON, place(x, WALK + 0.52, -6.28));
  for (let x = -END; x <= END; x += 3.3) iron.add(box(0.1, 0.1, 1.9), IRON, place(x, WALK - 0.6, -7.2, 0.7));
  for (const z of [-6.45, -5.95]) iron.add(box(0.06, WALK - STEP, 0.06), IRON, place(4, (WALK + STEP) / 2, z, 0, Math.PI / 2)); // a ladder up
  for (let y = STEP + 0.3; y < WALK; y += 0.32) iron.add(box(0.04, 0.04, 0.5), IRON, place(4, y, -6.2));
  // A lying tank and two standing ones: the big shapes at the left.
  const TANK = '#3a2a24', tank = [-13, STEP + 1.42, -6.3];
  paint.add(tube(1.2, 4.2, 28).rotateZ(Math.PI / 2), TANK, place(...tank));
  for (const s of [-1, 1]) paint.add(new THREE.SphereGeometry(1.2, 24, 12).scale(0.45, 1, 1), TANK, place(tank[0] + s * 2.1, tank[1], tank[2]));
  for (const s of [-1.3, 0, 1.3]) iron.add(new THREE.TorusGeometry(1.22, 0.05, 6, 28).rotateY(Math.PI / 2), IRON, place(tank[0] + s, tank[1], tank[2]));
  for (const s of [-1.3, 1.3]) iron.add(box(0.3, 0.5, 2), IRON, place(tank[0] + s, STEP + 0.2, tank[2]));
  for (const [x, h] of [[-7.5, 3.9], [-6.4, 3.3]]) {
    paint.add(tube(0.48, h, 20), '#2c3a37', place(x, STEP + h / 2, -6.5));
    paint.add(new THREE.SphereGeometry(0.48, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), '#2c3a37', place(x, STEP + h, -6.5));
    iron.add(tube(0.07, WALK + 2.2 - STEP - h, 8), IRON, place(x, (STEP + h + WALK + 2.2) / 2, -6.5));
  }

  // Screens. `data` ones show what the machine says (drawn below); the rest run the letters the code view is made of.
  const ATLAS = [1024, 512], screens = { code: [], data: [] };
  function monitor(matrix, w, h, kind, depth = 0.5, color = CASE) {
    paint.add(box(w + 0.16, h + 0.16, depth), color, matrix.clone().multiply(place(0, 0, -depth / 2)));
    const face = matrix.clone().multiply(place(0, 0, 0.006));
    if (kind === 'code') screens.code.push(face.multiply(new THREE.Matrix4().makeScale(w, h, 1)));
    else if (kind === 'dead') iron.add(new THREE.PlaneGeometry(w, h), '#050708', face);
    else {
      const [x, y, sw, sh] = kind, p = new THREE.PlaneGeometry(w, h).toNonIndexed().applyMatrix4(face), uv = p.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * sw) / ATLAS[0], 1 - (y + (1 - uv.getY(i)) * sh) / ATLAS[1]);
      screens.data.push(p);
    }
  }
  const MAIN = [0, 0, 512, 384], BLOCKS = [512, 0, 384, 288], ODDS = [512, 288, 288, 216];
  // On the step: a tall cabinet, a low desk with three small ones, and a pile that no longer works.
  paint.add(box(1.5, 3, 0.9), '#262c2e', place(-9.6, STEP + 1.5, -5.9, 0, 0.08));
  monitor(place(-9.57, STEP + 2.05, -5.43, 0, 0.08), 1.05, 0.8, 'code', 0.1, '#15191a');
  for (let i = 0; i < 4; i++) iron.add(box(1.2, 0.05, 0.04), '#0c0e0f', place(-9.58, STEP + 0.4 + i * 0.22, -5.44, 0, 0.08));
  [[-8.9, 0, -3.6, 0.5, 'dead'], [-8.1, 0, -4.1, 0.1, 'dead'], [-8.6, 0.86, -3.9, 0.3, 'code']].forEach(([x, y, z, turn, kind]) => monitor(place(x, F + 0.43 + y, z, 0.04, turn, y ? 0 : 0.03), 0.84, 0.66, kind, 0.7));
  // On the open deck at the right: a hatch with a worn yellow edge.
  paint.add(box(2.6, 0.03, 2.6), '#5d4d1c', place(9.4, F + 0.015, 2.6)).add(box(2.4, 0.04, 2.4), '#1a1e20', place(9.4, F + 0.02, 2.6));
  // The way through, as in the tunnel at CERN: a painted line on the deck, and lamps that run on round the bend.
  paint.add(box(2 * END, 0.012, 0.09), '#8f9a98', place(0, F + 0.008, 4.3));
  for (let x = 15; x < END; x += 2.6) { iron.add(box(1.3, 0.1, 0.24), IRON, place(x, 2.6, -5.9)); lights.add(box(1.1, 0.05, 0.14), new THREE.Color('#bfe0ff').multiplyScalar(1.3), place(x, 2.53, -5.9)); }
  for (let x = 13.5; x < END; x += 4.6) paint.add(tube(0.62, 3.6, 28).rotateZ(Math.PI / 2), '#1f4f80', place(x + 1.8, -0.9, -4.9)).add(box(0.5, 0.9, 0.7), '#5d4d1c', place(x + 1.8, F + 0.75, -4.9)) && iron.add(tube(0.5, 1, 24).rotateZ(Math.PI / 2), '#8a9296', place(x + 4.1, -0.9, -4.9));
  { // Whoever works in that tunnel goes by bicycle. The operator left it beside the desk, half behind the machine, with the lamp on.
    const on = (x, y, z, ...turn) => place(0.25, F + 1.25, -5.5, -0.12, -0.1).multiply(place(x, y, z, ...turn)), FRAME = '#2b3a40', METAL = '#5b6163', DARK_ = '#0c0e10', w = 0.56;
    const bar = (a, b, r = 0.035, color = FRAME) => { const p = new THREE.Vector3(...a, 0), q = new THREE.Vector3(...b, 0), d = q.clone().sub(p); paint.add(new THREE.CylinderGeometry(r, r, d.length(), 8), color, on((p.x + q.x) / 2, (p.y + q.y) / 2, 0, 0, 0, Math.atan2(-d.x, d.y))); };
    const rear = [-0.9, w], front = [0.92, w], pedal = [-0.12, 0.5], seat = [-0.42, 1.35], head = [0.62, 1.38];
    for (const [x, y] of [rear, front]) { rubber.add(new THREE.TorusGeometry(w - 0.03, 0.035, 8, 32), DARK_, on(x, y, 0)); iron.add(new THREE.TorusGeometry(w - 0.08, 0.018, 6, 32), METAL, on(x, y, 0)).add(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10).rotateX(Math.PI / 2), METAL, on(x, y, 0));
      for (let k = 0; k < 8; k++) iron.add(box(2 * (w - 0.08), 0.008, 0.008), '#2c3133', on(x, y, 0, 0, 0, k * Math.PI / 8)); }
    bar(rear, pedal); bar(rear, seat, 0.025); bar(pedal, seat); bar(pedal, head); bar(seat, head); bar([0.56, 1.62], front, 0.03); bar(seat, [-0.48, 1.55], 0.025, DARK_); bar(pedal, [0.06, 0.3], 0.02, DARK_); bar([-0.3, 0.45], [-0.5, 0.02], 0.02, DARK_);
    paint.add(saddle(), DARK_, on(-0.5, 1.6, 0)); iron.add(new THREE.TorusGeometry(0.15, 0.025, 6, 20), METAL, on(pedal[0], pedal[1], 0.06)); paint.add(tube(0.028, 0.8, 8).rotateX(Math.PI / 2), DARK_, on(0.52, 1.66, 0));
    lights.add(new THREE.SphereGeometry(0.035, 8, 6), new THREE.Color('#ff3a22'), on(-1.12, 1.0, 0));
    iron.add(new THREE.CylinderGeometry(0.1, 0.06, 0.16, 14).rotateZ(-Math.PI / 2), '#2d2a22', on(0.78, 1.3, 0)); lights.add(new THREE.SphereGeometry(0.075, 12, 8), new THREE.Color('#ffc588').multiplyScalar(0.9), on(0.87, 1.3, 0));
  }
  // A hoist on its beam at the right: it took the shell off the machine.
  iron.add(box(0.22, 0.3, 5), IRON, place(8.6, 4.7, -5.2)).add(box(0.5, 0.36, 0.6), '#5d4d1c', place(8.6, 4.4, -3.6)).add(tube(0.025, 2.6, 6), IRON, place(8.6, 2.95, -3.6))
    .add(box(0.3, 0.42, 0.16), '#5d4d1c', place(8.6, 1.5, -3.6)).add(new THREE.TorusGeometry(0.13, 0.035, 6, 14, 4.4), IRON, place(8.6, 1.17, -3.6, 0, 0, -0.6));

  // The operator's station: a chair with its back to you, and screens hung around it at different heights.
  // It stands on a platform of its own, so the operator looks out over the machine.
  const UP = F + 1.25, station = place(-3.7, UP, -5.3, 0, -0.22), at = (...a) => station.clone().multiply(place(...a));
  iron.add(box(4.6, 0.12, 3.6), '#22282a', at(0, -0.06, 0.15)).add(box(4.6, 0.05, 0.06), '#5d4d1c', at(0, -0.03, 1.97));
  iron.add(box(3.7, 0.12, 1.5), '#22282a', place(0.1, UP - 0.06, -5.5)); // room for the bicycle
  for (const x of [-2.1, 2.1]) for (const z of [-1.5, 1.8]) iron.add(box(0.12, 1.25, 0.12), IRON, at(x, -0.72, z));
  for (let i = 0; i < 4; i++) iron.add(box(0.36, 0.05, 1.1), '#22282a', at(-2.5 - i * 0.36, -0.3 - i * 0.3, 1.2));
  const SEAT = '#2a1612';
  iron.add(new THREE.CylinderGeometry(0.55, 0.62, 0.08, 16), IRON, at(0, 0.16, 1)).add(tube(0.09, 0.6, 8), '#3a4144', at(0, 0.48, 1));
  paint.add(box(0.8, 0.16, 0.74), SEAT, at(0, 0.82, 1)).add(box(0.74, 1.15, 0.14), SEAT, at(0, 1.5, 1.42, 0.16)).add(box(0.38, 0.24, 0.13), SEAT, at(0, 2.2, 1.52, 0.16));
  for (const s of [-1, 1]) iron.add(box(0.08, 0.06, 0.6), IRON, at(s * 0.44, 1.14, 1.05)).add(box(0.06, 0.3, 0.06), IRON, at(s * 0.44, 0.98, 1.25));
  paint.add(box(3, 0.1, 0.9), '#2a3032', at(0, 1.05, -0.2));
  for (const s of [-1, 1]) { iron.add(box(0.12, 1, 0.7), IRON, at(s * 1.35, 0.55, -0.2)); iron.add(box(0.14, 3.9, 0.14), IRON, at(s * 1.75, 1.95, -0.85)); }
  iron.add(box(3.64, 0.14, 0.14), IRON, at(0, 3.85, -0.85)).add(box(3.5, 0.08, 0.08), IRON, at(0, 2.9, -0.85));
  paint.add(box(0.7, 0.05, 0.26), CASE, at(-0.35, 1.13, 0.02, 0.06)).add(box(0.5, 0.05, 0.24), CASE, at(0.55, 1.13, 0, 0.06, -0.2));
  monitor(at(0, 2.2, -0.6, -0.03), 1.3, 0.975, MAIN);
  monitor(at(-1.3, 2.75, -0.4, 0.08, 0.4), 0.96, 0.72, BLOCKS);
  monitor(at(1.2, 1.72, -0.35, -0.05, -0.42), 0.8, 0.6, ODDS);
  monitor(at(1.25, 2.9, -0.45, 0.2, -0.36), 0.66, 0.5, 'code');
  monitor(at(-1.22, 1.62, -0.3, -0.05, 0.45), 0.56, 0.84, 'code', 0.4);
  monitor(at(0.1, 3.38, -0.6, 0.25), 0.6, 0.45, 'dead');
  // The work lamp hangs where the one warm light of the hold already was, over the far end of the machine.
  const LAMP = new THREE.Vector3(7.4, 2.9, -2.4), WARM = new THREE.Color('#ffb070');
  iron.add(new THREE.ConeGeometry(0.34, 0.26, 16, 1, true), '#2d2a22', place(LAMP.x, LAMP.y + 0.14, LAMP.z)).add(tube(0.015, 5, 5), IRON, place(LAMP.x, LAMP.y + 2.75, LAMP.z));
  const dot = (x, y, z, color, r = 0.07) => lights.add(new THREE.SphereGeometry(r, 10, 6), color, place(x, y, z));
  dot(...LAMP.toArray(), WARM.clone().multiplyScalar(2.5));
  for (const x of [-14.6, 14.6]) { dot(x, WALK + 1.7, -7.3, WARM.clone().multiplyScalar(1.8), 0.06); iron.add(box(0.05, 0.5, 0.05), IRON, place(x, WALK + 1.95, -7.3)); } // two more, far off on the gantry
  for (const [x, c] of [[-9.2, '#ff6a3a'], [-9.95, '#7df0a6']]) dot(x, STEP + 2.75, -5.41, new THREE.Color(c).multiplyScalar(1.6), 0.025);

  // Cable looms: under the roof, down to the station, and over the deck to the step.
  for (let i = 0; i < 6; i++) {
    const x = -15 + i * 6.3 + rnd() * 1.4, [y, z] = onHull(1.05 + rnd() * 0.25, HULL.r - 0.9);
    for (let k = 0; k < 3; k++) hang(new THREE.Vector3(x + k * 0.1, y, z + k * 0.12), new THREE.Vector3(x + 3.3 + rnd() * 3, y + rnd() * 0.3, z + k * 0.12), 0.8 + rnd() * 1.3 + k * 0.25, 0.035 + rnd() * 0.03);
  }
  const roof = onHull(0.95, HULL.r - 0.8);
  for (const [dx, r] of [[-1.75, 0.05], [1.9, 0.07], [1.6, 0.04]]) hang(new THREE.Vector3(-3.5 + dx, UP + 3.85, -6.1 + dx * 0.22), new THREE.Vector3(-3.1 + dx * 2.2, roof[0], roof[1]), 0.4 + rnd(), r);
  run([[-1.2, F + 0.07, -4.2], [-1.6, F + 0.07, -3.5], [-0.9, F + 0.07, -3.2], [-0.4, F + 0.07, -3.6], [1.2, F + 0.07, -3.1], [3.4, F + 0.07, -4.3], [3.7, STEP + 0.07, -5.2]], 0.07);
  run([[-5.6, F + 0.06, -4.0], [-8.0, F + 0.06, -4.6], [-9.2, F + 0.06, -4.3], [-10.4, STEP + 0.06, -5.0], [-11.5, STEP + 0.06, -5.2]], 0.06);

  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.8 });
  const worn = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.3 });
  const props = paint.mesh(worn); props.castShadow = props.receiveShadow = true;
  const bulbs = lights.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
  g.add(iron.mesh(steel), props, rubber.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 })), bulbs);

  const glass = new THREE.ShaderMaterial({
    uniforms: { map: { value: letters }, time: { value: 0 } },
    vertexShader: `${GLSL} varying vec2 v; varying float n; void main() { v = uv; vec4 p = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); n = floor(p.x * 7.0 + p.y * 31.0); gl_Position = projectionMatrix * viewMatrix * bent(modelMatrix * instanceMatrix * vec4(position, 1.0)); }`,
    fragmentShader: `uniform sampler2D map; uniform float time; varying vec2 v; varying float n; ${WAVE}
      void main() { vec2 at = vec2(v.x, 1.0 - v.y) * vec2(20.0, 13.0), id = floor(at); float col = id.x + n * 20.0; vec2 w = wave(col, id.y, time);
        float ink = texture2D(map, (vec2(col, -id.y - 1.0 + n) + vec2(fract(at.x), 1.0 - fract(at.y))) / vec2(${cols}.0, ${rows}.0)).r, d = distance(v, vec2(0.5));
        gl_FragColor = vec4((vec3(0.1, 0.62, 0.26) * w.x + vec3(0.7, 1.0, 0.8) * w.y) * ink * step(0.3, h(col + 3.0)) * 0.9 + vec3(0.004, 0.03, 0.014) * (1.4 - d), 1.0); }`,
  });
  const running = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glass, screens.code.length);
  screens.code.forEach((m, i) => running.setMatrixAt(i, m));
  // What the machine says now, drawn for the three screens of the station.
  const sheet = Object.assign(document.createElement('canvas'), { width: ATLAS[0], height: ATLAS[1] }), pen = sheet.getContext('2d'), map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const telling = new THREE.Mesh(mergeGeometries(screens.data), new THREE.MeshBasicMaterial({ map }));
  g.add(running, telling);
  const GREEN = '#7df0a6', AMBER = '#ffb557', DIM = '#12402a', FONT = (px) => `600 ${px}px "Barlow Condensed", sans-serif`;
  function draw(now) {
    pen.fillStyle = '#020a06'; pen.fillRect(0, 0, ...ATLAS);
    const { run: r, answer, upto } = now ?? {}, last = upto ?? 11, on = (b) => r && b <= last;
    const fit = (text, x, y, px, max) => { do pen.font = FONT(px); while (pen.measureText(text).width > max && (px -= 4) > 16); pen.fillText(text, x, y); };
    { // the guess, large, and how sure; below it the twelve blocks, lit as far as the light has come
      const [x, y, w, h] = MAIN, guess = r && (last === 11 ? r.top[0][0] : r.lens[last]);
      pen.textAlign = 'center';
      if (r) { pen.fillStyle = guess === answer ? AMBER : GREEN; fit(word(guess), x + w / 2, y + h * 0.46, 150, w - 50); if (last === 11) { pen.fillStyle = GREEN; fit(percent(r.top[0][1]), x + w / 2, y + h * 0.72, 76, w - 50); } }
      else { pen.fillStyle = DIM; pen.fillRect(x + w / 2 - 50, y + h * 0.46, 100, 12); }
      for (let b = 0; b < 12; b++) { pen.fillStyle = on(b) ? GREEN : DIM; pen.fillRect(x + 34 + b * 37.5, y + h - 52, 26, 26); }
    }
    { // after every block: how likely the real answer is there
      const [x, y, , h] = BLOCKS;
      for (let b = 0; b < 12; b++) {
        const p = on(b) ? r.track[b] : 0, tall = 6 + p * (h - 60);
        pen.fillStyle = !on(b) ? DIM : r.lens[b] === answer ? AMBER : GREEN; pen.fillRect(x + 26 + b * 28.5, y + h - 28 - tall, 19, tall);
      }
    }
    { // the five likeliest next pieces
      const [x, y, w] = ODDS;
      pen.textAlign = 'left';
      for (let i = 0; i < 5; i++) {
        const [piece, p] = r && last === 11 ? r.top[i] ?? ['', 0] : ['', 0], row = y + 22 + i * 37;
        pen.fillStyle = !piece ? DIM : piece === answer ? AMBER : GREEN;
        if (piece) fit(word(piece), x + 16, row + 24, 30, 96);
        pen.fillRect(x + 120, row + 4, 4 + p * (w - 140), 22);
      }
    }
    map.needsUpdate = true;
  }
  draw(null);

  // Light. The three green ones and the warm one stand where they stood, so the machine is lit as it was.
  const green = [-5, 0, 5].map((x) => { const l = new THREE.PointLight('#58ff9a', 9, 7, 1.8); l.position.set(x, 0.6, -3.2); g.add(l); return l; });
  const lamp = new THREE.PointLight('#ff9d5a', 14, 8, 1.9); lamp.position.copy(LAMP); g.add(lamp);
  // The one thing that stays on without power: the emergency light halfway up the ladder, clear of the sentence on a wide and on a narrow screen.
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), new THREE.MeshBasicMaterial({ fog: false }));
  ember.position.set(4.42, 1.5, -5.9); g.add(ember);
  for (const m of g.children) m.raycast = () => {};

  const far = createScreens({ letters, WAVE, cols, rows, noise, HULL }); g.add(far.group);

  // EMP ------------------------------------------------------------------------
  // A charge builds in the grating, one front of cold light runs the length of the hold, and behind it the picture goes out: lit surfaces at
  // once, lamps and screens a moment later. It is one pass over the finished picture, so the machine itself is not touched.
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, from: { value: new THREE.Vector2() }, along: { value: new THREE.Vector2(1, 0) }, aspect: { value: 1 }, front: { value: -9 }, flash: { value: 0 }, power: { value: 1 }, glass: { value: 0 }, rest: { value: 0 } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 from, along; uniform float aspect, front, flash, power, glass, rest; varying vec2 v;
      void main() {
        vec3 c = texture2D(tDiffuse, v).rgb;
        vec2 p = vec2(v.x * aspect, v.y) - from; float across = dot(p, vec2(-along.y, along.x));
        float behind = front - dot(p, along) - 0.16 * across * across, light = dot(c, vec3(0.3, 0.55, 0.15)), bright = smoothstep(0.15, 0.7, light);
        float k = behind > 0.0 ? exp(-behind / mix(0.05, 0.3, bright)) : 1.0;
        k = mix(${DARK}, 1.0, k * power);
        k = mix(k, 1.0, max(rest, glass * smoothstep(0.1, 0.4, light))); // coming back: what gives light first
        float edge = exp(-behind * behind / 0.0016) + 0.35 * exp(-max(behind, 0.0) / 0.09) * step(0.0, behind);
        gl_FragColor = vec4(c * k + (vec3(0.5, 0.7, 1.0) * 0.4 + c * 1.5) * edge * flash, 1.0);
      }`,
  });
  pass.enabled = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)'), CHARGE = 1.3, SWEEP = 0.9, SETTLE = 0.6, HOLD = 2, COLD = new THREE.Color('#bfe0ff'), LIVE = new THREE.Color('#0f5a40');
  const pulse = green[0], calm = { position: pulse.position.clone(), color: pulse.color.clone(), intensity: pulse.intensity, distance: pulse.distance };
  const emp = { phase: 'idle', t: 0, frozen: false, done: null, promise: null, back: null, span: [0, 1] };
  let watch = null, drawn = '', charge = 0;
  const u = pass.uniforms, P = new THREE.Vector3(), Q = new THREE.Vector3(), toScreen = (v, camera) => { v.z += bend(v.x); v.project(camera); return [(v.x + 1) / 2 * camera.aspect, (v.y + 1) / 2]; };
  const mark = (phase) => { emp.phase = phase; if (phase === 'idle') delete document.documentElement.dataset.emp; else document.documentElement.dataset.emp = phase; };
  // Where the front is on screen: measured along the rail as the camera sees it, bent a little, as a wave from far off would be.
  const depth = (x, y) => { const px = x - u.from.value.x, py = y - u.from.value.y, a = u.along.value, across = -px * a.y + py * a.x; return px * a.x + py * a.y + 0.16 * across * across; };
  function sight(camera) {
    camera.getWorldDirection(P).multiplyScalar(12).add(camera.position); Q.copy(P); P.x -= 0.5; Q.x += 0.5;
    const a = toScreen(P, camera), b = toScreen(Q, camera), d = new THREE.Vector2(b[0] - a[0], b[1] - a[1]);
    u.aspect.value = camera.aspect; u.from.value.set(a[0], a[1]); u.along.value.copy(d.length() > 1e-4 ? d.normalize() : d.set(1, 0));
    const corners = [[0, 0], [camera.aspect, 0], [0, 1], [camera.aspect, 1]].map(([x, y]) => depth(x, y));
    emp.span = [Math.min(...corners) - 0.06, Math.max(...corners) + 0.1];
  }
  // The point of the rail the front is at, so the light that travels with it is in the right place.
  function railAt(front, camera) {
    let best = -NEAR, least = Infinity;
    for (let x = -NEAR; x <= NEAR; x += 0.5) { P.set(x, 0, 0).applyMatrix4(camera.matrixWorldInverse); if (P.z > -0.1) continue; const s = Math.abs(depth(...toScreen(P.set(x, 0, 0), camera)) - front); if (s < least) { least = s; best = x; } }
    return best;
  }
  function left(camera) { // how much of the picture the pass leaves where the standby light is
    if (emp.phase === 'idle') return 1;
    const behind = u.front.value < -8 ? 0 : u.front.value - depth(...toScreen(P.copy(ember.position), camera));
    return lerp(lerp(DARK, 1, (behind > 0 ? Math.exp(-behind / 0.3) : 1) * u.power.value), 1, Math.max(u.rest.value, u.glass.value));
  }
  function settle() { // the light that carried the pulse is a green one again
    pulse.position.copy(calm.position); pulse.color.copy(calm.color); pulse.intensity = calm.intensity; pulse.distance = calm.distance; charge = 0;
  }
  function reset() { mark('idle'); emp.t = 0; emp.frozen = false; emp.promise = null; pass.enabled = false; u.power.value = 1; u.flash.value = 0; u.front.value = -9; u.glass.value = u.rest.value = 0; settle(); }
  function advance(dt, camera) {
    if (emp.phase === 'idle') return;
    if (!emp.frozen) emp.t += dt;
    const t = emp.t, plain = still.matches;
    pass.enabled = true;
    if (emp.phase === 'recover') {
      // Screens and lamps first, then the light on the steel.
      u.front.value = 9; u.flash.value = 0; u.power.value = 0;
      u.glass.value = plain ? smoothstep(t, 0, 0.8) : smoothstep(t, 0.25, 1.1); u.rest.value = plain ? smoothstep(t, 0, 0.8) : smoothstep(t, 0.9, 2.3) ** 2;
      if (u.rest.value >= 1) { const done = emp.done; reset(); done?.(); }
      return;
    }
    if (plain) { // no charge, no flash: the light just goes
      u.front.value = -9; u.flash.value = 0; u.power.value = 1 - smoothstep(t, 0, 1.4);
      mark(t < 1.4 ? 'charge' : 'dark');
      if (t >= 1.4 + HOLD) emp.done?.();
      return;
    }
    sight(camera);
    const [a, b] = emp.span, going = clamp((t - CHARGE) / SWEEP, 0, 1), front = lerp(a, b, going), over = t - CHARGE - SWEEP;
    charge = t < CHARGE ? smoothstep(t, 0, CHARGE) ** 2 : Math.max(0, 1 - going * 5);
    u.front.value = t < CHARGE ? -9 : front; u.flash.value = t < CHARGE || over > 0 ? 0 : Math.sin(Math.PI * Math.min(1, going * 1.15 + 0.08)) ** 0.5;
    u.power.value = t < CHARGE ? 1 - 0.3 * charge : 1 - smoothstep(over, 0, SETTLE); // the charge drains the lights a little, then nothing is left
    // The first green light becomes the pulse: it gathers at the head of the rail and runs through the rings.
    const x = t < CHARGE ? -NEAR * 0.55 : railAt(front, camera), strength = t < CHARGE ? charge * 0.5 : over > 0 ? 0 : u.flash.value;
    pulse.position.set(lerp(calm.position.x, x, Math.min(1, t * 4)), lerp(calm.position.y, 0.1, Math.min(1, t * 4)), lerp(calm.position.z, 0, Math.min(1, t * 4)));
    pulse.color.copy(calm.color).lerp(COLD, Math.min(1, t * 3)); pulse.intensity = lerp(calm.intensity, 38, strength) * (over > 0 ? 0 : 1); pulse.distance = lerp(calm.distance, 11, Math.min(1, t * 3));
    mark(t < CHARGE ? 'charge' : over < SETTLE ? 'pulse' : 'dark');
    if (over >= SETTLE + HOLD) emp.done?.();
  }

  const api = {
    group: g, pass, wall: far.words,
    // main.js tells where to look and what the machine says: () => ({ camera, inside, said, run, answer, upto })
    watch(fn) { watch = fn; },
    tick(t, seen, dt) {
      const now = watch?.();
      glass.uniforms.time.value = t;
      if (now) {
        if (now.inside && emp.phase !== 'idle') { const done = emp.done; reset(); done?.(); } // on the way in the ship is whole again
        const shown = now.said && now.run ? now : null, key = shown ? `${now.upto}|${now.answer}|${now.run.lens.join()}|${now.run.top.join()}` : '';
        if (key !== drawn) { drawn = key; draw(shown); far.say(shown && (shown.upto ?? 11) === 11 ? shown.run : null, shown?.answer); }
        far.tick(t, dt, 1 - 0.8 * seen);
        advance(dt, now.camera);
      }
      // Seen as code the room steps back, so the machine keeps its shape; warm light would read as the red of a ring there.
      grate.material.emissive.copy(LIVE).lerp(COLD, charge); grate.material.emissiveIntensity = (0.16 - 0.12 * seen) * (1 + 2.2 * charge);
      hull.material.color.setScalar(1 - 0.75 * seen); wall.material.color.copy(hull.material.color); floor.material.color.setScalar(0.34 * (1 - 0.6 * seen)); worn.color.setScalar(1 - 0.6 * seen);
      bulbs.material.color.setScalar(1 - 0.8 * seen); telling.material.color.setScalar(1 - 0.45 * seen);
      // The standby light: faint while there is power, the only light when there is none. It is made brighter by as much as the pass takes away.
      const k = now ? left(now.camera) : 1;
      ember.material.color.set('#ff4a2a').multiplyScalar(lerp(0.3, 1.7 + 0.4 * Math.sin(t * 2.1), 1 - k) / k);
    },
    // The pulse. Resolves when the hold has been dark for two seconds; it stays dark until recover().
    emp() {
      if (emp.promise) return emp.promise;
      const waiting = emp.done; emp.done = null; waiting?.(); // a recovery that was under way ends here
      emp.t = 0; emp.frozen = false; mark('charge'); u.glass.value = u.rest.value = 0;
      return (emp.promise = new Promise((resolve) => { emp.done = () => { emp.done = null; resolve(); }; }));
    },
    // The ship comes back to life, screens first. Also ends a pulse that is still running.
    recover() {
      if (emp.phase === 'idle') return Promise.resolve();
      if (emp.phase === 'recover') return emp.back;
      const waiting = emp.done; emp.done = null; waiting?.();
      settle(); emp.t = 0; emp.frozen = false; mark('recover'); emp.promise = null;
      return (emp.back = new Promise((resolve) => { emp.done = () => { emp.done = null; resolve(); }; }));
    },
    // For looking at one moment of the pulse: seconds since it began, held there.
    pose(seconds) { api.emp(); emp.t = seconds; emp.frozen = true; },
    phase: () => emp.phase,
  };
  return api;
}
