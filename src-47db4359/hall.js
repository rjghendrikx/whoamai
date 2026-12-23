// The hall of mirrors: a desk at night, and behind its screen a wall of 200 screens, one per possible next piece.
// Every place has a glass you can fly through; behind it hangs the next place, seen from exactly where you will arrive.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { t } from './lang.js';
import { mess } from './mess.js';

const PITCH = [1, 0.8], GLASS = [0.8, 0.6], CELL = [256, 192], RADIUS = 14;
const FONT = '"Barlow Condensed", sans-serif';
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const show = (w) => (w === '<|endoftext|>' ? t('end', 'einde') : w.trim() || '↵');

// Glass ----------------------------------------------------------------------
// One shader for all screens. `power` 1..0 is the old tube switching off: the image falls to a line, the line to a dot.
const glassMaterial = (extra) => new THREE.ShaderMaterial({
  uniforms: { image: { value: null }, mirror: { value: null }, portal: { value: null }, time: { value: 0 }, through: { value: 0 }, cover: { value: new THREE.Vector2(1, 1) },
    chosen: { value: -1 }, grid: { value: new THREE.Vector2(1, 1) }, gain: { value: 1 }, depth: { value: 1.3 }, ...extra },
  vertexShader: `
    attribute float cell, power, lit; uniform vec2 grid; varying vec2 v, tile; varying float vPower, vLit, vCell;
    void main() {
      v = uv; vPower = power; vLit = lit; vCell = cell;
      tile = vec2(mod(cell, grid.x), grid.y - 1.0 - floor(cell / grid.x));
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p;
    }`,
  fragmentShader: `
    uniform sampler2D image, mirror, portal; uniform float time, through, chosen, gain, depth; uniform vec2 cover, grid;
    varying vec2 v, tile; varying float vPower, vLit, vCell;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    void main() {
      bool portalHere = abs(vCell - chosen) < 0.5 && through > 0.0;
      // The quad is wider than the glass: around it lies the rim that catches the light of the picture.
      vec2 g = (v - 0.5) * 1.14, a = vec2(1.333, 1.0);
      float edge = box(g * a, 0.5 * a, 0.11 * (portalHere ? 1.0 - smoothstep(0.5, 1.0, through) : 1.0));
      vec2 c = g * (1.0 + (portalHere ? 1.0 - through : 1.0) * 0.16 * dot(g, g)); // bulge
      float on = smoothstep(0.0, 0.15, vPower), tall = smoothstep(0.35, 1.0, vPower), wide = smoothstep(0.05, 0.4, vPower);
      vec2 s = vec2(c.x / max(wide, 0.02), c.y / max(tall, 0.012)) + 0.5;
      float inside = step(abs(s.x - 0.5), 0.5) * step(abs(s.y - 0.5), 0.5);
      vec3 phosphor = vec3(0.70, 0.98, 0.72);
      float text = texture2D(image, (tile + clamp(s, 0.004, 0.996)) / grid).r;
      vec3 back = texture2D(mirror, s).rgb;
      float deep = dot(back, vec3(0.3, 0.6, 0.1));
      float line = 0.86 + 0.14 * sin(s.y * 420.0), hum = 0.97 + 0.03 * sin(time * 9.0 + vCell * 2.4), snow = hash(floor(s * vec2(150.0, 112.0)) + floor(time * 18.0) + vCell);
      vec3 color = phosphor * (0.05 + 0.03 * snow) + vec3(0.42, 0.72, 0.42) * deep * depth + phosphor * text * (1.0 + 0.9 * max(vLit, 0.0));
      color += vec3(0.07, 0.13, 0.075) * max(vLit, 0.0);
      color *= 1.0 + min(vLit, 0.0);
      color *= line * hum * (1.0 - 0.9 * dot(c, c)) * mix(3.5, 1.0, tall);
      if (portalHere) {
        vec3 beyond = texture2D(portal, g * cover + 0.5).rgb;
        color = mix(color, beyond * mix(line, 1.0, smoothstep(0.1, 0.7, through)), smoothstep(0.0, 0.28, through));
      }
      color *= on * inside;
      color += vec3(0.010, 0.016, 0.012) + vec3(0.05, 0.07, 0.055) * smoothstep(0.42, 0.0, length(g - vec2(-0.24, 0.3))) * (portalHere ? 1.0 - through : 1.0); // the room in the glass
      vec3 rim = phosphor * (0.05 + 0.16 * smoothstep(0.075, 0.0, edge)) * (0.25 + 0.75 * on) * (0.5 + 0.5 * vLit) * (0.6 + 0.8 * v.y);
      color = mix(color, rim, smoothstep(-0.004, 0.004, edge));
      if (edge > 0.075) discard;
      gl_FragColor = vec4(color * gain, 1.0);
    }`,
});
const quad = () => new THREE.PlaneGeometry(GLASS[0] * 1.14, GLASS[1] * 1.14);
const plastic = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });

// A place: a scene, where you stand, and per glass where it hangs. ------------
class Place {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.01, 90);
  home = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  mirrors = [0, 1].map(() => new THREE.WebGLRenderTarget(640, 400, { type: THREE.HalfFloatType }));
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.settle(); this.stand(); }
  stand() { this.camera.position.copy(this.home.position); this.camera.quaternion.copy(this.home.quaternion); this.camera.updateMatrixWorld(); }
  // Where the view is filled by glass k, and how its picture has to lie to match what waits behind it.
  door(k) {
    const { position, quaternion } = this.glass(k), tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)), { aspect } = this.camera, [w, h] = this.size;
    const d = Math.min(h / 2 / tan, w / 2 / tan / aspect) * 0.985;
    this.material.uniforms.cover.value.set(w / (2 * d * tan * aspect), h / (2 * d * tan));
    return { d, position: position.clone().add(new THREE.Vector3(0, 0, d).applyQuaternion(quaternion)), quaternion, at: position };
  }
  // t: 0 at home, 1 in the glass. The distance shrinks by the same factor every moment, so the zoom feels steady.
  travel(k, t) {
    const door = this.door(k), far = this.home.position.distanceTo(door.at), d = far * (door.d / far) ** t, s = (d - door.d) / (far - door.d);
    this.camera.position.lerpVectors(door.position, this.home.position, s);
    this.camera.quaternion.slerpQuaternions(door.quaternion, this.home.quaternion, s ** 0.8);
    this.camera.updateMatrixWorld();
    this.material.uniforms.chosen.value = k; this.material.uniforms.through.value = Math.max(0.0001, t);
  }
  arrive() { this.material.uniforms.through.value = 0; this.material.uniforms.chosen.value = -1; this.stand(); }
}

export class Wall extends Place {
  constructor(tall) {
    super();
    this.size = GLASS;
    const n = 200, cols = this.cols = tall ? 10 : 20, rows = this.rows = n / cols;
    this.count = n;
    this.canvas = Object.assign(document.createElement('canvas'), { width: cols * CELL[0], height: rows * CELL[1] });
    this.image = new THREE.CanvasTexture(this.canvas);
    this.image.anisotropy = 8;
    const glass = quad();
    this.power = new Float32Array(n).fill(1); this.lit = new Float32Array(n); this.goal = { power: new Float32Array(n).fill(1), lit: new Float32Array(n), wait: new Float32Array(n) };
    glass.setAttribute('cell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1));
    for (const name of ['power', 'lit']) glass.setAttribute(name, new THREE.InstancedBufferAttribute(this[name], 1));
    this.material = glassMaterial({ image: { value: this.image }, grid: { value: new THREE.Vector2(cols, rows) } });
    this.screens = new THREE.InstancedMesh(glass, this.material, n);
    const frame = new THREE.Shape(); // the casing, with a hole for the glass
    const rect = (path, w, h, r) => { path.moveTo(-w + r, -h); path.lineTo(w - r, -h); path.quadraticCurveTo(w, -h, w, -h + r); path.lineTo(w, h - r); path.quadraticCurveTo(w, h, w - r, h); path.lineTo(-w + r, h); path.quadraticCurveTo(-w, h, -w, h - r); path.lineTo(-w, -h + r); path.quadraticCurveTo(-w, -h, -w + r, -h); return path; };
    rect(frame, 0.485, 0.385, 0.05); frame.holes.push(rect(new THREE.Path(), 0.437, 0.327, 0.07));
    const front = new THREE.ExtrudeGeometry(frame, { depth: 0.07, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
    const back = new THREE.BoxGeometry(0.9, 0.7, 0.3).toNonIndexed().translate(0, 0, -0.17);
    this.cases = new THREE.InstancedMesh(mergeGeometries([front.index ? front.toNonIndexed() : front, back]), plastic('#34382c', 0.55), n);
    const m = new THREE.Object3D();
    this.places = Array.from({ length: n }, (_, i) => {
      const angle = ((i % cols) - (cols - 1) / 2) * (PITCH[0] / RADIUS), y = ((rows - 1) / 2 - Math.floor(i / cols)) * PITCH[1];
      m.position.set(Math.sin(angle) * RADIUS, y, -Math.cos(angle) * RADIUS); m.rotation.y = -angle; m.updateMatrix();
      this.screens.setMatrixAt(i, m.matrix);
      this.cases.setMatrixAt(i, m.matrix);
      return { position: m.position.clone(), quaternion: m.quaternion.clone() };
    });
    // A wet floor: the same wall upside down, under a dark half-clear sheet.
    const ground = -(rows / 2) * PITCH[1] - 0.12, below = this.material.clone();
    Object.assign(below.uniforms, { image: this.material.uniforms.image, time: this.material.uniforms.time }); below.uniforms.gain.value = 0.4; below.side = THREE.DoubleSide;
    this.below = below;
    const reflection = new THREE.InstancedMesh(glass, below, n);
    reflection.instanceMatrix = this.screens.instanceMatrix; reflection.scale.y = -1; reflection.position.y = 2 * ground; reflection.raycast = () => {}; reflection.frustumCulled = false;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#030604', transparent: true, opacity: 0.55, depthWrite: false }));
    floor.position.y = ground; floor.renderOrder = 2; floor.raycast = () => {};
    this.screens.frustumCulled = this.cases.frustumCulled = false; this.cases.raycast = () => {};
    this.scene.background = new THREE.Color('#010302'); this.scene.fog = new THREE.Fog('#010302', 18, 40);
    const glow = new THREE.PointLight('#c3d6b4', 26, 0, 1.6); glow.position.set(0, 1, -4);
    this.scene.add(this.cases, this.screens, reflection, floor, glow, new THREE.HemisphereLight('#8b9a80', '#0a0f0a', 0.35));
  }
  settle() { // stand back until the corners fit, with room for the sentence under the wall
    const cam = this.camera, half = [(this.cols / 2) * (PITCH[0] / RADIUS), (this.rows / 2) * PITCH[1]], v = new THREE.Vector3(), low = half[1] * 0.17;
    for (let z = -6; z < 40; z += 0.25) {
      this.home.position.set(0, -low, z); this.stand();
      v.set(Math.sin(half[0]) * RADIUS, half[1], -Math.cos(half[0]) * RADIUS).project(cam);
      if (Math.abs(v.x) < 0.97 && v.y < 0.95) break;
    }
  }
  glass(k) { return this.places[k]; }
  // words[i]: what stands on screen i; null leaves it dark. `before`: the end of the sentence so far.
  write(words, before) {
    const c = this.canvas.getContext('2d'), [w, h] = CELL, changed = words.map((x, i) => x !== this.words?.[i]);
    c.fillStyle = '#000'; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    c.textAlign = 'center';
    const tail = before.replaceAll('\n', ' ').split(' ').slice(-4).join(' ');
    words.forEach((word, i) => {
      if (word === null) return;
      const x = (i % this.cols + 0.5) * w, y = Math.floor(i / this.cols) * h, text = show(word);
      c.fillStyle = '#6f6f6f'; c.font = `500 25px ${FONT}`; c.fillText(`…${tail}`, x, y + 42, w - 34);
      c.fillStyle = '#fff'; let size = 104; c.font = `600 ${size}px ${FONT}`;
      const wide = c.measureText(text).width; if (wide > w - 30) c.font = `600 ${size *= (w - 30) / wide}px ${FONT}`;
      c.fillText(text, x, y + 104 + size * 0.34);
    });
    this.words = words; this.image.needsUpdate = true;
    return changed;
  }
  // Every screen gets its own moment, `delay(i)` seconds from now.
  power_(on, delay) { for (let i = 0; i < this.count; i++) { this.goal.power[i] = this.words[i] !== null && on(i) ? 1 : 0; this.goal.wait[i] = delay(i); } }
  dark() { this.power.fill(0); this.goal.power.fill(0); }
  light(same) { for (let i = 0; i < this.count; i++) this.goal.lit[i] = same ? (same(i) ? 1 : -0.62) : 0; }
  tick(dt, t) {
    const { power, lit, wait } = this.goal;
    for (let i = 0; i < this.count; i++) {
      if ((wait[i] -= dt) <= 0) { const d = power[i] - this.power[i]; this.power[i] += Math.sign(d) * Math.min(Math.abs(d), dt * (d < 0 ? 3.2 : 4)); }
      this.lit[i] += (lit[i] - this.lit[i]) * Math.min(1, dt * 12);
    }
    this.screens.geometry.attributes.power.needsUpdate = this.screens.geometry.attributes.lit.needsUpdate = true;
    this.material.uniforms.time.value = t;
  }
  // The wall, shown on the wall: what stood here a moment ago fills every screen behind its word.
  reflect(renderer) {
    const [now, last] = this.mirrors; this.mirrors.reverse();
    this.material.uniforms.mirror.value = this.below.uniforms.mirror.value = last.texture;
    const pose = [this.camera.position.clone(), this.camera.quaternion.clone()], { through } = this.material.uniforms, was = through.value;
    this.stand(); through.value = 0;
    renderer.setRenderTarget(now); renderer.render(this.scene, this.camera); renderer.setRenderTarget(null);
    through.value = was; this.camera.position.copy(pose[0]); this.camera.quaternion.copy(pose[1]); this.camera.updateMatrixWorld();
  }
}

// The room -------------------------------------------------------------------
function paper(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function monitor(color) { // front at z = 0, glass 0.8 x 0.6, belly behind
  const g = new THREE.Group(), shell = plastic(color, 0.55), rounded = (w, h, d, r, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), shell); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const outline = new THREE.Shape().moveTo(-0.52, -0.44).lineTo(0.52, -0.44).lineTo(0.52, 0.41).lineTo(-0.52, 0.41).lineTo(-0.52, -0.44);
  outline.holes.push(new THREE.Path().moveTo(-0.435, -0.325).lineTo(-0.435, 0.325).lineTo(0.435, 0.325).lineTo(0.435, -0.325).lineTo(-0.435, -0.325));
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.1, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4 }), shell);
  front.position.z = -0.08; front.castShadow = true; g.add(front);
  rounded(1.0, 0.8, 0.3, 0.06, 0, -0.01, -0.25);
  rounded(0.78, 0.62, 0.42, 0.1, 0, -0.02, -0.5);
  rounded(0.3, 0.12, 0.3, 0.04, 0, -0.5, -0.2); rounded(0.62, 0.05, 0.56, 0.02, 0, -0.575, -0.2);
  return g;
}
export class Room extends Place {
  constructor() {
    super();
    const s = this.scene, add = (geometry, material, x, y, z, turn = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; s.add(m); return m; };
    const r = random(23), BEIGE = '#b9b69a', DARK = plastic('#1d201b', 0.7), PLASTIC = plastic(BEIGE, 0.55), TOP = -0.6;
    s.background = new THREE.Color('#030503'); s.fog = new THREE.Fog('#030503', 3.5, 9);
    const boards = paper(1024, 1024, (c) => { for (let i = 0; i < 12; i++) { const v = 40 + r() * 18; c.fillStyle = `rgb(${v + 12},${v + 6},${v - 10})`; c.fillRect(0, i * 86, 1024, 84);
      c.strokeStyle = 'rgba(8,8,2,.45)'; for (let k = 0; k < 9; k++) { const y = i * 86 + r() * 80; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(300, y + r() * 14 - 7, 700, y + r() * 14 - 7, 1024, y); c.stroke(); } } });
    boards.wrapS = boards.wrapT = THREE.RepeatWrapping; boards.repeat.set(2.2, 2.2);
    add(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: boards, roughness: 0.62 }), 0, -2, 0);
    const plaster = paper(512, 512, (c) => { c.fillStyle = '#4a5144'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${r() > 0.5 ? '90,98,80' : '30,36,28'},${r() * 0.12})`; c.beginPath(); c.ellipse(r() * 512, r() * 512, 5 + r() * 60, 5 + r() * 30, r() * 3, 0, 7); c.fill(); } });
    add(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.95 }), 0, 1, -1.9);
    const desk = plastic('#3b4238', 0.45);
    add(new RoundedBoxGeometry(3.6, 0.06, 1.5, 2, 0.02), desk, 0.2, TOP - 0.03, 0.1);
    add(new RoundedBoxGeometry(1.2, 0.06, 2.4, 2, 0.02), desk, 2.1, TOP - 0.03, 1.0);
    for (const [x, z] of [[-1.5, -0.55], [-1.5, 0.75], [1.9, -0.55], [2.6, 2.1]]) add(new THREE.BoxGeometry(0.07, 1.4, 0.07), DARK, x, TOP - 0.7, z);
    // The monitor you will enter. Its glass is the first door.
    const main = monitor(BEIGE); s.add(main);
    this.size = GLASS; this.material = glassMaterial(); this.material.uniforms.depth.value = 0;
    const pane = (cell, on) => { const g = quad(); for (const [name, v] of [['cell', cell], ['power', 1], ['lit', 0]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(4).fill(v), 1)); const m = new THREE.Mesh(g, this.material); m.position.z = 0.015; on.add(m); return m; };
    this.pane = pane(0, s);
    this.canvas = Object.assign(document.createElement('canvas'), { width: 2048, height: 768 }); this.material.uniforms.grid.value.set(2, 1); // the sentence left, the numbers right
    this.material.uniforms.image.value = this.image = new THREE.CanvasTexture(this.canvas); this.image.anisotropy = 8;
    // A second machine, older, with the numbers under the text. Its glass is the last door. Turned so the way in passes the tower.
    const second = monitor('#a9a78e'); second.position.set(1.62, 0.02, -0.25); second.rotation.y = -0.4; s.add(second);
    this.panes = [this.pane, pane(1, second)]; second.updateMatrixWorld();
    add(new RoundedBoxGeometry(0.42, 0.95, 0.9, 3, 0.02), PLASTIC, 0.84, TOP + 0.475, -0.35, 0.06);
    for (const [y, c] of [[0.15, '#23261f'], [0.02, '#23261f']]) add(new THREE.BoxGeometry(0.32, 0.05, 0.01), plastic(c), 0.87, y - 0.05, 0.105, 0.06);
    // Keyboard: every key its own block, a few pressed by habit.
    add(new RoundedBoxGeometry(1.02, 0.05, 0.38, 3, 0.02), PLASTIC, -0.05, TOP + 0.03, 0.56, 0.05).rotation.x = 0.05;
    const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.046, 0.03, 0.046, 2, 0.008), plastic('#c9c6ab', 0.5), 16 * 5), m = new THREE.Object3D();
    for (let i = 0; i < 80; i++) { const x = (i % 16) * 0.058 - 0.435, z = Math.floor(i / 16) * 0.06 - 0.12, a = 0.05; m.position.set(-0.05 + x * Math.cos(a) + z * Math.sin(a), TOP + 0.066 - z * 0.05, 0.56 - x * Math.sin(a) + z * Math.cos(a)); m.rotation.set(0.05, a, 0); m.updateMatrix(); keys.setMatrixAt(i, m.matrix); keys.setColorAt(i, new THREE.Color(i % 16 > 12 || i % 16 === 0 ? '#8f8d78' : '#c9c6ab')); }
    s.add(keys);
    add(new RoundedBoxGeometry(0.12, 0.05, 0.2, 4, 0.024), PLASTIC, 0.68, TOP + 0.025, 0.55, -0.3);
    for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.42, 0.004, 0.56), plastic('#8c8d78', 0.9), -1.12 + r() * 0.12, TOP + 0.004 + i * 0.005, 0.32 + r() * 0.1, r() * 0.9 - 0.2);
    for (const [x, z] of [[0.55, 0.28], [-0.82, 0.66]]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.004, 40), new THREE.MeshStandardMaterial({ color: '#9aa79a', roughness: 0.15, metalness: 0.9 }), x, TOP + 0.03, z);
    add(new THREE.CylinderGeometry(0.075, 0.065, 0.15, 28), plastic('#2a3029', 0.35), -0.8, TOP + 0.075, 0.2); add(new THREE.TorusGeometry(0.045, 0.012, 8, 20), plastic('#2a3029', 0.35), -0.885, TOP + 0.08, 0.2);
    add(new RoundedBoxGeometry(0.6, 0.12, 0.45, 2, 0.02), DARK, -1.05, TOP + 0.06, -0.3, 0.3);
    for (const [x, y, z, c] of [[-0.87, TOP + 0.06, -0.08, '#ff2a1a'], [0.98, -0.32, 0.11, '#7dff8a']]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(5) })); l.position.set(x, y, z); s.add(l);
      const p = new THREE.PointLight(c, 0.03, 0.8); p.position.set(x, y + 0.03, z + 0.04); s.add(p); }
    const cable = plastic('#23261f', 0.45), pale = plastic('#77786a', 0.5);
    for (let i = 0; i < 13; i++) { const x = -1.6 + r() * 3.4, z = 0.95 + r() * 1.7, end = [0.2, -0.3, 1.2, -1.2][i % 4];
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[end, TOP - 0.2, -0.75], [end + r() * 0.5 - 0.2, -1.6, -0.7], [x, -1.97, z - 0.9], [x + r() - 0.5, -1.96, z], [x + 1.4 * r() - 0.7, -1.97, z + 0.9], [x + 3 * r() - 1.5, -1.97, 4]].map((p) => new THREE.Vector3(...p))), 60, 0.012 + r() * 0.012, 7), i % 5 ? cable : pale, 0, 0, 0); }
    s.add(...mess(TOP, -2, r)); // last in the row of random numbers, so the rest stays where it was
    // An empty chair.
    add(new RoundedBoxGeometry(0.72, 0.1, 0.66, 4, 0.05), DARK, -0.35, -1.05, 1.5, 0.5); const rest = add(new RoundedBoxGeometry(0.66, 0.75, 0.09, 4, 0.045), DARK, -0.55, -0.55, 1.85, 0.5); rest.rotation.x = 0.12;
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 12), DARK, -0.35, -1.5, 1.5); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.42, 0.04, 0.06).translate(0.2, 0, 0), DARK, -0.35, -1.92, 1.5, i * 1.257);
    // The screen is the lamp.
    const lamp = this.lamp = new THREE.SpotLight('#d3f2cd', 3.4, 7, 1.3, 1, 1.35); lamp.position.set(0, 0.05, 0.06); lamp.target.position.set(0, -0.75, 1.6); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.normalBias = 0.02; lamp.shadow.camera.near = 0.05;
    const next = new THREE.SpotLight('#8fd0b4', 1.5, 5, 1.1, 1, 1.6); next.position.set(1.57, 0.05, -0.17); next.target.position.set(0.5, -0.7, 1.2);
    // The lamp over the desk: green on what lies under it, and black where it does not reach.
    const high = new THREE.SpotLight('#bcdcae', 25, 9, 0.7, 1, 1.7); high.position.set(0.05, 3.4, 1.0); high.target.position.set(0.05, TOP, 0.55); high.castShadow = true; high.shadow.mapSize.set(2048, 2048); high.shadow.radius = 6; high.shadow.normalBias = 0.02;
    this.next = next; this.wake(0);
    s.add(lamp, lamp.target, next, next.target, high, high.target, new THREE.HemisphereLight('#8f9a78', '#0c100a', 0.32));
  }
  settle() {
    const wide = this.camera.aspect > 1, at = new THREE.Vector3(wide ? 0.32 : 0.05, wide ? -0.33 : -0.3, 0.1);
    this.home.position.set(wide ? -1.35 : -0.85, wide ? 2.45 : 2.6, wide ? 2.95 : 3.6);
    this.home.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.home.position, at, new THREE.Vector3(0, 1, 0)));
  }
  glass(k) { const p = this.panes[k]; return { position: p.getWorldPosition(new THREE.Vector3()), quaternion: p.getWorldQuaternion(new THREE.Quaternion()) }; }
  // 0: the sentence is the lamp and the numbers glow faintly. 1: the other way round.
  wake(v) {
    v = this.woke = Math.min(1, Math.max(0, v)); this.dim = 1 - 0.6 * v; this.next.intensity = 0.7 + 2.6 * v;
    this.panes.forEach((p, k) => { p.geometry.attributes.lit.array.fill(k ? -0.55 + 0.75 * v : -0.6 * v); p.geometry.attributes.lit.needsUpdate = true; });
  }
  write(text, cursor) {
    if (this.now === text + cursor) return; this.now = text + cursor;
    const c = this.canvas.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 768); c.fillStyle = '#fff'; c.font = `500 82px ${FONT}`;
    let x = 84, y = 178; for (const w of text.split(/(?=\s)/)) { const wide = c.measureText(w).width; if (w.includes('\n')) { x = 84; y += 104; c.fillText(w.trim(), x, y); x += c.measureText(w.trim()).width; continue; } if (x + wide > 950) { x = 84; y += 104; } c.fillText(x === 84 ? w.trimStart() : w, x, y); x += c.measureText(x === 84 ? w.trimStart() : w).width; }
    if (cursor) c.fillRect(x + 14, y - 62, 40, 74);
    this.image.needsUpdate = true;
  }
  tick(dt, t) {
    this.material.uniforms.time.value = t; this.lamp.intensity = (3.4 + Math.sin(t * 9) * 0.1) * this.dim;
    const top = Math.floor(t / 1.7); if (top === this.top || !this.rows) return; this.top = top; // a new line now and then
    const c = this.canvas.getContext('2d'); c.fillStyle = '#000'; c.fillRect(1024, 0, 1024, 768); c.font = `500 40px ${FONT}`;
    for (let i = 0; i < 13; i++) { c.fillStyle = i === 12 ? '#fff' : '#8a8a8a'; c.fillText(this.rows[(top + i) % this.rows.length], 1024 + 96, 110 + i * 49); }
    this.image.needsUpdate = true;
  }
  reflect() {}
}
