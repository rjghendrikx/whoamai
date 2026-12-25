import { bend, bendAll } from './bend.js';
import { t, lang } from './lang.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PROMPTS, POSITION, NAMES, word, percent, stretches } from './data.js';
import { ask, canAnswer } from './engine.js';
import { R, NODE_R, POD_R, mat, polar, arcPanel, buildLayer, buildBench, buildNeurons } from './parts.js';
import { createLooks, codePass } from './looks.js';
import { createCard, nameOf } from './card.js';
import { createJourney } from './journey.js';
import { createSheet } from './sheet.js';
import { cable } from './fall.js';

const { damp, lerp, clamp, smoothstep, degToRad } = THREE.MathUtils;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 46rem)');
await Promise.all(['600 40px "Barlow Condensed"', '500 40px "Barlow Condensed"'].map((f) => document.fonts.load(f))).catch(() => {});

// Stage --------------------------------------------------------------------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false; // counted over the whole frame, every pass
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 90);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, enablePan: false, minPolarAngle: 0.75, maxPolarAngle: 1.66,
  minAzimuthAngle: -1.35, maxAzimuthAngle: 1.35, minDistance: 2.5, maxDistance: 40 });

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.5, 0.8);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, vignette: { value: 0.5 }, time: { value: 0 } },
  vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 tint; uniform float vignette, time; varying vec2 v;
    void main() { vec4 c = texture2D(tDiffuse, v); float d = distance(v, vec2(0.5));
      float grain = fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(c.rgb * tint * (1.0 - vignette * smoothstep(0.35, 0.85, d)) * (1.0 + grain * 0.07), 1.0); }`,
});
const stage = new RenderPass(scene, camera);
const words = [...new Set(NAMES.flatMap((n) => [...PROMPTS[n].tokens, ...PROMPTS[n].runs[''].lens]).map(word))].filter((w) => w.length > 1);
const code = { words, pass: codePass(words) }; // seen as code: letters in place of the picture
for (const pass of [stage, code.pass, bloom, grade, new OutputPass()]) composer.addPass(pass);

// The machine --------------------------------------------------------------
const GAP = 0.03, PARTING = 1.7, LIFT = 2.35;
const layers = [
  { id: 'input', kind: 'input', depth: 0.24, after: 0.42 },
  { id: 'tokens', kind: 'tokens', depth: 0.28, after: 0.42 },
  { id: 'position', kind: 'position', depth: 0.26, after: 0.46 },
  // A block is attention plus feed-forward; GPT-2 small stacks twelve. The two rings sit together as one pair, with air to the next pair:
  // the machine is as long as before, the rings are thinner.
  ...Array.from({ length: 12 }, (_, b) => [
    { id: `a${b}`, kind: 'attention', block: b, depth: 0.06, after: 0.015 },
    { id: `m${b}`, kind: 'feedforward', block: b, depth: 0.1, after: b < 11 ? 0.435 : 0.595 },
  ]).flat(),
  { id: 'output', kind: 'output', depth: 0.28, after: 0.42 },
  { id: 'screen', kind: 'screen', depth: 0.24, after: 0 },
];
const byId = Object.fromEntries(layers.map((l) => [l.id, l]));
const shut = (l) => ('block' in l ? 0.13 : l.depth); // under the shell the rings keep their old spacing, so the closed machine is as long as it was
const closedLength = layers.reduce((s, l) => s + shut(l) + GAP, -GAP);
const openLength = layers.reduce((s, l) => s + l.depth + l.after, 0);
{
  let c = -closedLength / 2, o = -openLength / 2;
  for (const l of layers) {
    l.closed = c + shut(l) / 2; c += shut(l) + GAP;
    l.open = o + l.depth / 2; o += l.depth + l.after;
    Object.assign(l, { group: buildLayer(l), part: 0, lift: 0, removable: 'block' in l });
    l.guide = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 96 }, (_, i) => polar(R * 1.14, (i / 96) * Math.PI * 2))), mat.guide);
    l.guide.raycast = () => {};
    l.group.add(l.guide);
    if (['position', 'attention', 'feedforward'].includes(l.kind)) {
      l.backdrop = new THREE.Mesh(new THREE.CircleGeometry(0.89, 64).rotateY(-Math.PI / 2), mat.backdrop);
      l.backdrop.position.x = l.kind === 'position' ? 0.72 : l.depth / 2 + 0.03;
      l.backdrop.raycast = () => {};
      l.group.add(l.backdrop);
    }
    l.group.traverse((x) => { x.userData.layer = l; });
    scene.add(l.group);
  }
}
scene.add(buildBench(openLength + 2 * PARTING + 0.6));

// Shell: panels lift off, the front ones sink to the floor, the rear ones rise out of sight.
const panels = [];
{
  const sections = 4, from = -0.22 * Math.PI, step = (1.44 * Math.PI) / 4, len = closedLength / sections;
  for (let s = 0; s < sections; s++) for (let k = 0; k < 4; k++) {
    const mid = from + (k + 0.5) * step, out = new THREE.Vector3(0, Math.sin(mid), -Math.cos(mid));
    const centre = out.clone().multiplyScalar(R + 0.1);
    const g = arcPanel(R + 0.11, R + 0.05, len - 0.012, from + k * step + 0.008, from + (k + 1) * step - 0.008);
    const m = new THREE.Mesh(g.translate(0, -centre.y, -centre.z), mat.shell);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    panels.push({ m, centre, front: out.z > 0, high: out.y > 0.5, x: (s - 1.5) * len, openX: (s - 1.5) * (openLength / 4) });
  }
}

// Data on the machine ------------------------------------------------------
const looks = createLooks({ scene, renderer, bloom, grade, code }), look = looks.look;
composer.insertPass(looks.ship.pass, 4); // the EMP, over the finished picture

// A see-through plate with drawn text; redraw with .draw(fn).
function plate(w, h, px = 256) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * px), height: Math.round(h * px) }), map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  m.raycast = () => {};
  m.draw = (fn) => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); fn(x, c.width, c.height); map.needsUpdate = true; };
  return m;
}
const FONT = (size, weight = 600) => `${weight} ${size}px "Barlow Condensed", sans-serif`;
function fitText(c, text, x, y, size, max) {
  do c.font = FONT(size); while (c.measureText(text).width > max && (size -= 2) > 10);
  c.fillText(text, x, y);
}

// After every block: a column for how likely the real answer is there, a word per stretch of equal guesses, and an outline of the untouched machine.
const COLUMN_Y = 1.3, COLUMN_H = 0.85;
const columnMat = { glow: new THREE.MeshBasicMaterial({ transparent: true, fog: false }), accent: new THREE.MeshBasicMaterial({ transparent: true, fog: false }) };
const ghostMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75, fog: false });
const guesses = Array.from({ length: 12 }, (_, b) => {
  const column = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1, 0.34).translate(0, 0.5, 0), columnMat.glow), m = plate(1.7, 0.42, 256);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.42), columnMat.glow);
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.4, 1, 0.4).translate(0, 0.5, 0)), ghostMat);
  column.raycast = foot.raycast = ghost.raycast = () => {};
  m.material.depthTest = false; m.renderOrder = 5; // words stay whole, also behind a rib of the hull
  scene.add(column, foot, ghost, m);
  return { m, b, column, foot, ghost, text: '', p: 0, height: 0, stretch: null };
});
// The sentence as page text, with what the machine says at the end of it.
const line = document.getElementById('line'), tag = document.getElementById('tag');
// The streams: one thread per piece, through every ring at the place of its word. Rings read them and add to them; only in an attention
// ring do they meet. The bright one is the last piece, where the guess is made.
const streams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 24).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial(), 40);
streams.raycast = () => {}; streams.frustumCulled = false; scene.add(streams);

// Tokens ring: the pieces themselves. Rebuilt per sentence.
const pieces = new THREE.Group(); byId.tokens.group.add(pieces);
const labels = new THREE.Group(); // words around the attention ring in focus

// Position ring: the 1024 learned positions in their three main directions.
const spiral = new THREE.Group(); byId.position.group.add(spiral);
{
  const pts = POSITION.points.map((p) => new THREE.Vector3(p[2] * 0.62, p[0] * 0.62, p[1] * 0.62));
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 500, 0.011, 6), mat.glow);
  line.raycast = () => {};
  spiral.add(line);
}

// Attention rings: twelve heads outside, the words inside, a beam from the reading word to what it looks at.
const DUMMY = new THREE.Object3D(), COLOR = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), MAX = 40;
const clock = (i, n) => Math.PI / 2 - (i / n) * Math.PI * 2; // first one on top, then clockwise
const nodeAt = (i, n) => polar(NODE_R, clock(i, n));
const lit = () => new THREE.MeshBasicMaterial();
for (const l of layers.filter((x) => x.kind === 'attention')) {
  l.pods = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.052, 0.052, l.depth + 0.05, 16).rotateZ(Math.PI / 2), lit(), 12);
  l.nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 14, 10), lit(), MAX);
  l.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), lit(), MAX);
  l.beams.raycast = () => {};
  for (const m of [l.pods, l.nodes, l.beams]) { m.frustumCulled = false; m.userData.layer = l; l.group.add(m); }
}
for (const l of layers.filter((x) => x.kind === 'feedforward')) l.group.add(l.neurons = buildNeurons());

const bars = new THREE.Group(); byId.output.group.add(bars);
const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), mat.accent);
const pulseLight = new THREE.PointLight('#fff', 0, 4, 1.6);
pulse.add(pulseLight); pulse.raycast = () => {}; scene.add(pulse);

// State --------------------------------------------------------------------
// out: how far each part is out (engine.js); hidden: a ring that is out without showing it; upto: guesses shown up to this block.
const state = { look: 'ship', prompt: 'spoon', sentence: null, open: false, focus: null, head: 11, from: 5, out: {}, hidden: null, hint: null, guess: false, upto: null, hold: true, swap: null, cabled: false, quiet: false };
let explode = 0, flow = 0, drag = null, press = null, fly = null, hovered = null, shown = null, scrubbing = false;
const prompt = () => state.sentence ?? PROMPTS[state.prompt];
const headsIn = (block) => Object.keys(state.out).filter((k) => k[0] === 'h' && +k.slice(1).split('.')[0] === block).map((k) => +k.split('.')[1]);

function paintAttention(l) {
  const p = prompt(), n = p.tokens.length, focused = state.focus === l.id;
  // Out of focus a ring shows the average of its heads; in focus the chosen head.
  const heads = focused ? [state.head] : Array.from({ length: 12 }, (_, h) => h);
  const from = focused ? state.from : n - 1;
  const seen = Array.from({ length: n }, (_, t) => heads.reduce((s, h) => s + p.look(l.block, h, from)[t], 0) / heads.length);
  const glow = new THREE.Color(look.glow), accent = new THREE.Color(look.accent), start = nodeAt(from, n);
  const out = headsIn(l.block);
  for (let h = 0; h < 12; h++) { // a head that is out hangs above its ring
    const gone = out.indexOf(h);
    DUMMY.position.copy(gone < 0 ? polar(POD_R, clock(h, 12)) : new THREE.Vector3(0, 1.28 + gone * 0.3, 0.9));
    DUMMY.quaternion.identity(); DUMMY.scale.setScalar(gone < 0 ? 1 : 2.2); DUMMY.updateMatrix();
    l.pods.setMatrixAt(h, DUMMY.matrix);
  }
  for (let h = 0; h < 12; h++) l.pods.setColorAt(h, out.includes(h) || (focused && h === state.head) ? COLOR.copy(accent).multiplyScalar(out.includes(h) ? 0.75 : 1.8) : COLOR.copy(glow).multiplyScalar(focused ? 0.3 : 0.6));
  for (let i = 0; i < MAX; i++) {
    const w = seen[i] ?? 0, end = nodeAt(i, n), shown = i < n;
    DUMMY.position.copy(end); DUMMY.quaternion.identity(); DUMMY.scale.setScalar(shown ? 0.7 + w * 0.9 : 0); DUMMY.updateMatrix();
    l.nodes.setMatrixAt(i, DUMMY.matrix);
    l.nodes.setColorAt(i, i === from ? accent : COLOR.copy(glow).multiplyScalar(0.35 + w * 1.6));
    const span = end.clone().sub(start), len = span.length(), visible = shown && len > 0.01 && w > 0.02;
    DUMMY.position.copy(start).addScaledVector(span, 0.5);
    DUMMY.quaternion.setFromUnitVectors(UP, visible ? span.normalize() : UP);
    DUMMY.scale.set(...(visible ? [0.003 + w * 0.022, len, 0.003 + w * 0.022] : [0, 0, 0])); DUMMY.updateMatrix();
    l.beams.setMatrixAt(i, DUMMY.matrix);
    l.beams.setColorAt(i, COLOR.copy(glow).multiplyScalar(0.25 + w * 1.5));
  }
  for (const m of [l.pods, l.nodes, l.beams]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}
const bigPoints = mat.points.clone(); bigPoints.size = 0.05;
function paintNeurons(l) {
  const a = prompt().neurons(l.block), attr = l.neurons.geometry.attributes.color, focused = state.focus === l.id;
  l.neurons.material = focused ? bigPoints : mat.points;
  const on = new THREE.Color(look.glow), hot = new THREE.Color(look.accent);
  for (let i = 0; i < a.length; i++) {
    const v = a[i] / 255;
    COLOR.copy(on).lerp(hot, Math.min(1, v * 1.6)).multiplyScalar(v ? (focused ? 0.8 : 0.35) + v * 1.8 : focused ? 0.07 : 0.035).toArray(attr.array, i * 3);
  }
  attr.needsUpdate = true;
}
function paintStreams() {
  const n = prompt().tokens.length, last = xAt(byId.screen), near = byId[state.focus], close = near?.kind === 'attention' ? 0.55 : 1;
  const begin = near?.kind === 'attention' ? xAt(near) - 0.28 : xAt(byId.tokens) + 0.2; // in close-up they start at the ring, clear of its words
  for (let i = 0; i < 40; i++) {
    const end = i === n - 1, from = begin, at = nodeAt(i, n), thick = i >= n ? 0 : (end ? 0.024 : 0.009) * close;
    DUMMY.position.set((from + last) / 2, at.y, at.z); DUMMY.quaternion.identity(); DUMMY.scale.set(i < n ? last - from : 0, thick, thick); DUMMY.updateMatrix();
    streams.setMatrixAt(i, DUMMY.matrix); streams.setColorAt(i, COLOR.set(end ? look.accent : look.glow).multiplyScalar(end ? 1.7 : 0.7));
  }
  streams.instanceMatrix.needsUpdate = streams.instanceColor.needsUpdate = true;
}
function paintLayer(l) { if (l?.pods) paintAttention(l); if (l?.neurons) paintNeurons(l); }

const shared = new Set(Object.values(mat));
function discard(group) {
  for (const c of [...group.children]) {
    group.remove(c); c.geometry.dispose();
    if (!shared.has(c.material)) { c.material.map?.dispose(); c.material.dispose(); }
  }
}
// The pieces hang in the ring as lines of text, in reading order.
function paintPieces() {
  discard(pieces);
  const d = byId.tokens.depth, rows = [[]], H = 0.17;
  const width = (t) => 0.1 + word(t).length * 0.052, total = (row) => row.reduce((s, t) => s + width(t) + 0.03, -0.03);
  for (const t of prompt().tokens) { if (rows.at(-1).length && total([...rows.at(-1), t]) > 1.22) rows.push([]); rows.at(-1).push(t); }
  rows.forEach((row, r) => {
    let z = -total(row) / 2;
    const y = ((rows.length - 1) / 2 - r) * (H + 0.05);
    for (const t of row) {
      const w = width(t), block = new THREE.Mesh(new THREE.BoxGeometry(d * 0.6, H, w), mat.attention), face = plate(w, H, 512);
      block.position.set(-0.02, y, z + w / 2); block.castShadow = true; block.userData.layer = byId.tokens;
      face.draw((c, W, h) => { c.fillStyle = look.holo[1]; c.textAlign = 'center'; fitText(c, word(t), W / 2, h * 0.73, h * 0.72, W * 0.9); });
      face.material.opacity = 1; face.rotation.y = -Math.PI / 2; face.position.set(-0.02 - d * 0.3 - 0.006, y, z + w / 2);
      pieces.add(block, face);
      z += w + 0.03;
    }
  });
}
// Words run along the radius, ending at their node, and are never upside down.
function paintLabels() {
  discard(labels); labels.removeFromParent();
  const l = byId[state.focus];
  if (l?.kind !== 'attention') return;
  const t = prompt().tokens;
  t.forEach((tok, i) => {
    const m = plate(0.34, 0.1, 512), a = clock(i, t.length), left = Math.cos(a) < -0.01;
    m.draw((c, W, H) => { c.fillStyle = i === state.from ? look.holo[2] : look.holo[1]; c.textAlign = left ? 'left' : 'right'; fitText(c, word(tok), left ? 0 : W, H * 0.8, H * 0.95, W); });
    m.material.opacity = 1; m.rotation.set(0, -Math.PI / 2, left ? a + Math.PI : a, 'YXZ');
    m.position.copy(polar(NODE_R - 0.1 - 0.17, a, -0.05));
    labels.add(m);
  });
  l.group.add(labels);
}
function paintResult() {
  const run = shown, all = stretches(run).filter((s) => state.upto === null || s.from <= state.upto);
  if (state.upto !== null) all.at(-1).to = Math.min(all.at(-1).to, state.upto);
  ghostMat.color.set(look.holo[1]);
  columnMat.glow.color.set(look.holo[1]).multiplyScalar(0.62); columnMat.accent.color.set(look.holo[2]).multiplyScalar(0.8);
  let row = 0, x = -Infinity;
  for (const s of all) { // narrow neighbours step up so their words stay apart
    const middle = (s.from + s.to) / 2, wide = 0.5 + word(s.w).length * 0.22;
    row = middle - x < wide ? (row + 1) % 3 : 0; x = middle;
    s.row = row; s.middle = middle;
  }
  for (const g of guesses) {
    const w = run.lens[g.b], s = all.find((q) => q.from === g.b);
    g.text = word(w); g.p = state.upto === null || g.b <= state.upto ? run.track[g.b] : 0; g.base = prompt().runs[''].track[g.b]; g.stretch = s ?? null;
    g.column.material = g.foot.material = w === prompt().answer ? columnMat.accent : columnMat.glow;
    if (s) g.m.draw((c, W, H) => {
      c.textAlign = 'center'; c.font = FONT(82);
      const width = Math.min(W, c.measureText(g.text).width + 40);
      c.fillStyle = look.holo[0]; c.fillRect((W - width) / 2, 0, width, H);
      c.fillStyle = w === prompt().answer ? look.holo[2] : look.holo[1];
      fitText(c, g.text, W / 2, H * 0.76, 82, W - 30);
    });
  }
  paintLine();
  discard(bars);
  run.top.forEach(([w, p], i) => {
    const h = 0.05 + p * 0.55, b = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.13), w === prompt().answer ? mat.accent : mat.glow), a = clock(i, 5);
    b.position.copy(polar(0.25 + h / 2, a)); b.rotation.x = Math.PI / 2 - a; b.userData.layer = byId.output;
    bars.add(b);
  });
}

// The sentence, and what the machine says at its end: whole, or after the block the light is in.
function paintLine() {
  if (!shown) return;
  const [w, p] = state.upto === null || state.upto === 11 ? shown.top[0] : [shown.lens[state.upto], null];
  const lost = state.swap && Object.keys(state.out).length > 0 && prompt(), noun = prompt().answer.trim(), was = lost && percent(lost.runs[''].p);
  const answer = [Object.assign(document.createElement('b'), { textContent: w, className: w === prompt().answer ? 'answer' : '' }),
    Object.assign(document.createElement('small'), { textContent: p === null ? t(`after block ${state.upto + 1}`, `na blok ${state.upto + 1}`) : lost && w === lost.answer ? `${was} → ${percent(p)}` : percent(p) }),
    ...(lost && w !== lost.answer ? [Object.assign(document.createElement('s'), { textContent: noun }), Object.assign(document.createElement('small'), { textContent: `${was} → ${percent(shown.p)}` })] : [])], text = prompt().text, cut = text.toLowerCase().lastIndexOf('there is no');
  line.classList.toggle('bent', !!state.swap);
  if (state.tail) return line.replaceChildren(text, ' ', Object.assign(document.createElement('b'), { className: 'answer drawn', textContent: word(state.tail) }));
  if (!state.swap) return line.replaceChildren(text, ...answer);
  // The word that can be changed, the last words on a line of their own, and the cable between them.
  const last = Object.assign(document.createElement('span'), { className: 'last', textContent: text.slice(cut) }), at = text.indexOf(prompt().answer);
  if (!cut) return line.replaceChildren(last, ...answer);
  const thing = Object.assign(document.createElement(card.swaps() ? 'button' : 'span'), { className: 'thing', textContent: noun, ...(card.swaps() && { type: 'button', title: t('Put something else here', 'Zet er iets anders neer'), onclick: () => card.swapTo() }) });
  const wires = state.cabled ? Object.assign(document.createElement('canvas'), { className: 'wires' }) : '', before = Object.assign(document.createElement('span'), { className: 'before' });
  before.append(text.slice(0, at + 1), thing, text.slice(at + 1 + noun.length, cut));
  const out = Object.keys(state.out).length > 0, scissors = wires && card.snips() ? Object.assign(document.createElement('button'), { type: 'button', id: 'cut', hidden: true, textContent: out ? t('Reconnect', 'Sluit weer aan') : t('✂ Cut', '✂ Knip'), onclick: () => card.snip() }) : '';
  const held = document.activeElement?.id === 'cut'; // the button you pressed is replaced: go on to Next
  line.replaceChildren(wires, before, last, ...answer, scissors);
  if (held) document.getElementById('next')?.focus({ preventScroll: true });
}
// The cable grows when the machine has spoken; cut, both halves fall back.
let plugged = 0, torn = 0;
function plug(dt) {
  const wires = line.querySelector('.wires'), on = !!wires && line.dataset.said === 'true', cut = Object.keys(state.out).length > 0;
  if (!wires) { plugged = torn = 0; return; }
  if (!on) { if (plugged && !cut) { wires.width = 1; plugged = 0; } return; }
  const goal = cut ? 1 : 0, key = `${innerWidth} ${goal}`;
  if (plugged === 1 && torn === goal && wires.dataset.done === key) return;
  plugged = plugged === 1 || cut || reduced.matches ? 1 : Math.min(1, plugged + dt / 0.6);
  torn = !cut ? 0 : reduced.matches ? 1 : Math.min(1, torn + dt / 0.7);
  const [b, k] = state.swap, look = prompt().look(b, k, prompt().tokens.length - 1), scissors = line.querySelector('#cut');
  const [x, y] = cable(wires, line.querySelector('.thing'), line.querySelector('.last'), Math.round(look[prompt().tokens.indexOf(prompt().answer)] * 100), { grow: plugged ** 2 * 0.3 + 0.0001 + (plugged === 1 ? 1 : 0), torn });
  if (scissors && plugged === 1) { if (scissors.hidden && card.due() && document.activeElement?.id === 'next') queueMicrotask(() => scissors.focus({ preventScroll: true })); scissors.hidden = false; scissors.style.left = `${x}px`; scissors.style.top = `${y}px`; }
  if (plugged === 1 && torn === goal) wires.dataset.done = key;
}

// Every change goes through here. `replay` sends the pulse through the machine again.
function set(patch, { replay = false } = {}) {
  const before = { ...state };
  tag.hidden = true;
  Object.assign(state, patch);
  const changed = (...keys) => keys.some((k) => state[k] !== before[k]);
  if (changed('prompt', 'sentence')) state.from = patch.from ?? prompt().tokens.length - 1;
  if (changed('look')) looks.apply(state.look);
  if (changed('look', 'prompt', 'sentence')) { layers.forEach(paintLayer); paintPieces(); paintLabels(); }
  else {
    if (changed('out')) layers.forEach((l) => l.pods && (headsIn(l.block).length || Object.keys(before.out).some((k) => k.startsWith(`h${l.block}.`))) && paintAttention(l));
    if (changed('focus', 'head', 'from')) {
      for (const id of new Set([before.focus, state.focus])) paintLayer(byId[id]);
      paintLabels();
    }
  }
  if (replay || (state.guess && !before.guess)) flow = reduced.matches ? 1 : 0;
  const only = Object.keys(patch).every((k) => ['out', 'upto', 'hint'].includes(k)) && Object.keys(patch).length === 1;
  if (changed('out', 'hidden', 'prompt', 'sentence') || !shown) {
    ask(prompt(), { ...state.out, ...(state.hidden && { [state.hidden]: 1 }) }, (run) => { shown = run; paintResult(); card.follow(); });
  } else if (changed('look', 'upto', 'cabled', 'swap', 'tail')) paintResult();
  if (!only) card.render(); else card.follow();
  remember();
  if (changed('focus', 'open')) flyHome();
}

// Camera -------------------------------------------------------------------
let free = { w: 0, h: 0 }; // the part of the screen the card leaves for the machine
function resize() {
  const w = innerWidth, h = innerHeight, box = card.element.getBoundingClientRect(), small = phone.matches;
  const dx = small ? 0 : box.right, dy = small ? h - box.top : sheet.element.hidden ? 0 : h - sheet.element.getBoundingClientRect().top, top = small || !sheet.element.hidden ? line.getBoundingClientRect().bottom : 0, before = free;
  free = { w: w - dx, h: Math.max(h - dy - top, h * 0.32) }; // in a low window the machine may slip behind the sheet, rather than shrink to a toy
  if (canvas.clientWidth !== composer._width || canvas.clientHeight !== composer._height) {
    renderer.setSize(w, h, false); journey.resize(w, h, renderer.getPixelRatio()); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    code.pass.uniforms.size.value.set(w, h); code.pass.uniforms.cell.value = small ? 6.5 : 8;
  }
  camera.aspect = w / h;
  const low = small && card.id() === 'bench' ? Math.min(dy, h * 0.73 - top) : dy; // at the workbench on a short phone the machine slips further behind the card, so its columns stay clear of the sentence
  camera.setViewOffset(w, h, -dx / 2, (low - top) / 2, w, h);
  if (before.w !== free.w || before.h !== free.h) flyHome();
}
function home() {
  const tan = Math.tan(degToRad(camera.fov / 2)), full = innerHeight;
  // Distance at which a box of width x height fits the free area.
  const fit = (width, height) => Math.max((width / 2 / tan) * (full / free.w), (height / 2 / tan) * (full / free.h));
  const l = byId[state.focus];
  if (l) {
    const target = new THREE.Vector3(l.open, 0, bend(l.open));
    return { target, position: new THREE.Vector3(-0.78, 0.16, 0.62).normalize().multiplyScalar(fit(2.5, 2.7) + 0.6).add(target) };
  }
  const length = state.open ? openLength + 2.2 : closedLength + 0.8, small = phone.matches;
  const dir = new THREE.Vector3(...(small ? [-0.86, 0.5, 0.62] : [-0.5, 0.26, 0.86])).normalize();
  const across = Math.cos(Math.atan2(dir.x, dir.z));
  const target = new THREE.Vector3(small ? -0.4 : 0, state.open ? (small ? 1.15 : 1.1) : small ? 0.3 : 0, 0);
  return { target, position: dir.multiplyScalar(fit(length * across + (state.open ? 0.6 : 1.8), state.open ? 4.8 : 3.6) + 1.6).add(target) };
}
function land() { if (!fly) return; camera.position.copy(fly.position); controls.target.copy(fly.target); fly = null; }
function flyHome() { fly = home(); if (reduced.matches) land(); }

// Interaction --------------------------------------------------------------
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2(), hit = new THREE.Vector3(), wall = new THREE.Plane();
function aim(ev) {
  pointer.set((ev.clientX / innerWidth) * 2 - 1, 1 - (ev.clientY / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
}
function pick(ev) {
  aim(ev);
  for (const l of layers) { l.group.position.z += bend(l.group.position.x); l.group.updateMatrixWorld(); } // where you see it
  const [found] = ray.intersectObjects([...layers.map((l) => l.group), ...(state.open ? [] : panels.map((p) => p.m))], true);
  for (const l of layers) { l.group.position.z -= bend(l.group.position.x); l.group.updateMatrixWorld(); }
  return found && { ...found, layer: found.object.userData.layer };
}
const LIGHT_Y = 1.18, onScreen = (x, y) => { const v = new THREE.Vector3(x, y, bend(x)).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
const nearLight = (ev) => { const [x, y] = onScreen(blockX(state.upto ?? 11), LIGHT_Y); return Math.hypot(ev.clientX - x, ev.clientY - y) < 34; };
function scrub(ev) {
  let best = 0, least = Infinity;
  for (let b = 0; b < 12; b++) { const d = Math.abs(onScreen(blockX(b), LIGHT_Y)[0] - ev.clientX); if (d < least) { least = d; best = b; } }
  if (best !== state.upto) set({ upto: best });
}
// Several parts can be out only when the engine can answer that; otherwise the newest replaces the rest.
function pull(id, amount) {
  const value = amount < 0.04 ? 0 : amount > 0.96 ? 1 : amount, rest = Object.fromEntries(Object.entries(state.out).filter(([k]) => k !== id));
  const together = value ? { ...rest, [id]: value } : rest;
  card.pulled(canAnswer(prompt(), together) ? together : value ? { [id]: value } : {}, id);
}
canvas.addEventListener('pointerdown', (ev) => {
  if (journey.active) return;
  if (!ev.isPrimary || ev.button) return;
  if (card.scrubs() && nearLight(ev)) { scrubbing = true; controls.enabled = false; canvas.setPointerCapture(ev.pointerId); return; }
  const found = pick(ev);
  press = { x: ev.clientX, y: ev.clientY, found };
  if (!state.open || !found?.layer?.removable || card.waits()) return;
  controls.enabled = false; // a ring moves up and down; the background turns the view
  canvas.setPointerCapture(ev.pointerId);
  wall.setFromNormalAndCoplanarPoint(camera.position.clone().sub(found.point).setY(0).normalize(), found.point);
  drag = { layer: found.layer, y: found.point.y, lift: found.layer.lift, stop: card.stop() };
}, true);
canvas.addEventListener('pointermove', (ev) => {
  if (journey.active) return;
  if (!ev.isPrimary) return;
  tag.hidden = true;
  if (scrubbing) return scrub(ev);
  if (drag) {
    aim(ev);
    if (!ray.ray.intersectPlane(wall, hit)) return;
    const to = clamp(drag.lift + hit.y - drag.y, 0, LIFT);
    if (!drag.moved && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < 6) return;
    drag.moved = true; drag.layer.lift = to;
    if (!card.faulty()) pull(drag.layer.id, to / LIFT);
    return;
  }
  if (ev.buttons) { fly = null; return; }
  const found = pick(ev);
  hovered = state.open ? found?.layer ?? null : null;
  const light = card.scrubs() && nearLight(ev);
  canvas.style.cursor = light ? 'ew-resize' : hovered?.removable ? (card.faulty() ? 'pointer' : 'grab') : found ? 'pointer' : '';
  // A name at the pointer, and what you can do with the thing.
  const text = light ? t('Drag the light', 'Sleep het licht') : !hovered ? '' : card.waits() ? '' : found.object === hovered.pods && state.focus === hovered.id ? t(`Head ${found.instanceId + 1}: click to choose`, `Kop ${found.instanceId + 1}: klik om te kiezen`)
    : found.object === hovered.nodes && state.focus === hovered.id ? t('Click to look from here', 'Klik om vanaf hier te kijken')
      : `${nameOf(hovered.id)}: ${card.faulty() && hovered.removable ? t('click if you suspect it', 'klik als je hem verdenkt') : hovered.removable ? t('pull up, or click', 'trek omhoog, of klik') : t('click', 'klik')}`;
  tag.hidden = !text; tag.textContent = text;
  tag.style.transform = `translate(${Math.min(ev.clientX + 16, innerWidth - 250)}px, ${ev.clientY + 18}px)`;
}, true);
function release(ev) {
  if (scrubbing) { scrubbing = false; controls.enabled = true; return; }
  if (!ev.isPrimary || !press) return;
  const click = ev.type === 'pointerup' && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < 6, { found } = press, pulled = drag;
  press = drag = null;
  controls.enabled = true;
  if (click) {
    if (!state.open) { if (found) card.next(); return; }
    if (!found?.layer) return;
    if (card.waits()) return;
    if (found.object === found.layer.pods && state.focus === found.layer.id) return set({ head: found.instanceId });
    if (found.object === found.layer.nodes && state.focus === found.layer.id) return set({ from: found.instanceId });
    return card.choose(found.layer.id);
  }
  if (pulled?.moved && card.faulty() && pulled.stop === card.stop()) card.suspect(pulled.layer.id);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', () => { if (!journey.active) fly = null; }, { passive: true });
document.getElementById('looks').addEventListener('click', (ev) => { clearTimeout(arriving); if (ev.target.dataset.look) setLook(ev.target.dataset.look); });
function setLook(name) {
  set({ look: name });
  for (const b of document.querySelectorAll('#looks [data-look]')) b.setAttribute('aria-pressed', b.dataset.look === name);
  remember();
}

// The address remembers look and stop, so a link opens where you were.
const remember = () => history.replaceState(null, '', `?look=${state.look}${card.stop() ? `&stop=${card.id()}` : ''}${lang === 'nl' ? '&lang=nl' : ''}`);

// Loop ---------------------------------------------------------------------
const xAt = (l) => lerp(l.closed, l.open, smoothstep(explode, 0.25, 1)) + l.part;
function layout(dt) {
  const ease = (a, b, k) => (reduced.matches ? b : damp(a, b, k, dt)), focus = layers.indexOf(byId[state.focus]);
  explode = Math.abs(explode - +state.open) < 0.0005 ? +state.open : ease(explode, +state.open, 2.4);
  layers.forEach((l, i) => {
    l.part = ease(l.part, focus < 0 ? 0 : Math.sign(i - focus) * PARTING, 4);
    if (drag?.layer !== l) l.lift = ease(l.lift, (state.out[l.id] ?? 0) * LIFT, 9);
    l.group.position.set(xAt(l), l.lift, -1.3 * smoothstep(l.lift, LIFT * 0.4, LIFT)); // hangs behind the guesses
    if (l.backdrop) l.backdrop.visible = state.focus === l.id;
    l.guide.visible = explode > 0.6 && (l === hovered || state.focus === l.id || state.out[l.id] > 0 || state.hint === l.id);
  });
  const lift = smoothstep(explode, 0, 0.35), away = smoothstep(explode, 0.15, 0.85);
  for (const { m, centre, front, high, x, openX } of panels) {
    m.position.copy(centre).multiplyScalar(1 + lift * 0.45);
    m.position.set(lerp(x, openX, away),
      lerp(m.position.y, front ? -4.4 : (high ? 7.5 : -1.7), away),
      lerp(m.position.z, front ? (high ? 3.5 : 2.2) : (high ? -3.2 : -3.6), away));
    m.visible = away < 0.99; m.rotation.x = away * (front ? (high ? 0.75 : -0.35) : (high ? -0.25 : 0.35));
  }
}
const blockX = (b) => (xAt(byId[`a${Math.floor(b)}`]) + xAt(byId[`m${Math.ceil(b)}`])) / 2;
function showGuesses(dt) {
  const touched = Object.keys(state.out).length > 0 || !!state.hidden;
  const source = Math.min(...Object.keys(state.out).map((k) => +k.slice(1).split('.')[0]), 12);
  const showing = state.guess && explode > 0.95, dark = state.quiet;
  if (showing) flow = Math.min(1, flow + dt / 4);
  const last = xAt(byId.screen), x = lerp(xAt(layers[0]), last, flow), turn = controls.getAzimuthalAngle();
  streams.visible = explode > 0.3; if (streams.visible) paintStreams();
  pulse.visible = showing && flow < 1;
  const own = nodeAt(prompt().tokens.length - 1, prompt().tokens.length); // the light runs along the stream of the last piece
  pulse.position.set(x, own.y, own.z);
  pulseLight.intensity = pulse.visible ? 9 : 0;
  const fade = (m, on) => { m.material.opacity = reduced.matches ? +on : damp(m.material.opacity, +on, 9, dt); m.visible = m.material.opacity > 0.01; m.rotation.y = turn; };
  for (const g of guesses) {
    const at = blockX(g.b), on = showing && !dark && !state.focus && x >= at, s = g.stretch;
    g.height = reduced.matches ? +on * g.p : damp(g.height, +on * g.p, source < 12 ? 16 / (1 + Math.max(0, g.b - source) * 0.6) : 7, dt);
    g.column.scale.y = Math.max(0.02, g.height * COLUMN_H); g.column.visible = g.foot.visible = on || g.height > 0.01;
    g.column.position.set(at, COLUMN_Y, 0); g.foot.position.set(at, COLUMN_Y, 0);
    g.ghost.visible = on && touched && !state.hidden; g.ghost.position.set(at, COLUMN_Y, 0); g.ghost.scale.y = Math.max(0.02, g.base * COLUMN_H);
    if (s) g.m.position.set(blockX(s.middle), COLUMN_Y + COLUMN_H + 0.32 + s.row * (phone.matches ? 0.3 : 0.44), 0);
    fade(g.m, on && !!s && !state.mute && !(phone.matches && (s.to === 11 || card.fault()))); // on a phone the sentence above already says the last one
  }
  const said = (showing && flow === 1);
  const lamp = showing && card.scrubs() && flow === 1 && !state.focus;
  if (lamp) { pulse.visible = true; pulse.position.set(blockX(state.upto ?? 11), LIGHT_Y, 0); pulseLight.intensity = 9; }
  if (line.dataset.said !== String(said)) line.dataset.said = said;
}
const AXES = ['x', 'y', 'z'], timer = new THREE.Timer();
function frame(time) {
  timer.update(time); renderer.info.reset();
  const dt = Math.min(timer.getDelta(), 0.05), t = reduced.matches ? 0 : timer.getElapsed();
  const inside = journey.active ? journey.frame(dt, t) : null;
  layout(dt);
  showGuesses(dt); plug(dt);
  spiral.rotation.x = t * 0.25;
  if (fly) {
    camera.position.set(...AXES.map((k) => damp(camera.position[k], fly.position[k], 2.8, dt)));
    controls.target.set(...AXES.map((k) => damp(controls.target[k], fly.target[k], 2.8, dt)));
    if (camera.position.distanceTo(fly.position) < 0.02) fly = null;
  }
  controls.update();
  const far = Math.max(0, camera.position.distanceTo(controls.target) - 13); // a narrow screen stands further back; the mist steps back with it
  scene.fog.near = 13 + far; scene.fog.far = 34 + far * 1.4;
  looks.tick(t, dt, reduced.matches);
  if (inside) code.pass.enabled = false;
  if (!drag && !scrubbing) controls.enabled = !inside;
  grade.uniforms.time.value = (t * 60) % 100;
  // At the desk and between the walls the light is the screens' own.
  bendAll(scene); stage.scene = inside?.scene ?? scene; stage.camera = inside?.camera ?? camera;
  if (inside) { Object.assign(bloom, { strength: 0.3, radius: 0.7, threshold: 0.72 }); grade.uniforms.tint.value.set(0.97, 1.03, 0.9); renderer.toneMappingExposure = 1.15; }
  if (!inside) { bright = reduced.matches ? +!state.quiet : damp(bright, +!state.quiet, 2.2, dt); renderer.toneMappingExposure = look.exposure * lerp(0.3, 1, bright); cheering = Math.max(0, cheering - dt * 1.4); bloom.strength = look.bloom[0] + 0.9 * cheering ** 2; } // a right guess lights the machine up
  composer.render();
}

const journey = await createJourney({ renderer, canvas, reduced, machine: { scene, camera }, onOpen: () => card.start(1), onDone: () => { document.body.classList.remove('inside'); looks.light(); arrive(); } });
// You arrive in the code, and it dissolves into the ship. It also shows what the Code button is for.
let arriving = 0, cheering = 0, bright = 1;
function arrive() {
  if (reduced.matches || state.look === 'code') return;
  setLook('code'); looks.jump();
  arriving = setTimeout(() => setLook('ship'), 1500);
}
const sheet = createSheet({ state, set, inspect: (id) => card.inspect(id) });
const card = createCard({ sheet, finale: () => looks.ship.emp(), cheer: () => { cheering = reduced.matches ? 0 : 1; }, enter: (again) => { document.body.classList.add('inside'); journey.start(again); }, state, set, shown: () => shown });
looks.ship.watch(() => ({ camera, inside: journey.active, said: line.dataset.said === 'true' && !state.quiet, run: shown, answer: prompt().answer, upto: state.upto })); // the station shows what the line says, and nothing while the machine keeps its guesses to itself
const link = new URLSearchParams(location.search), asked = link.get('look');
state.look = null; // so the first setLook paints everything
setLook(looks.names.includes(asked) ? asked : 'ship');
card.start(link.get('stop'));
resize(); flyHome(); land();
const watch = new ResizeObserver(resize); watch.observe(card.element); watch.observe(line); watch.observe(sheet.element);
addEventListener('resize', resize); phone.addEventListener('change', () => card.render());
renderer.setAnimationLoop(frame);

// Read-only hooks for tools/check.py.
window.__app = {
  inspect: card.inspect, journey,
  light: () => onScreen(blockX(state.upto ?? 11), LIGHT_Y), blockAt: (b) => onScreen(blockX(b), LIGHT_Y), fault: card.fault,
  state: () => ({ ...state, sentence: state.sentence?.text ?? null, explode, flow, stop: card.stop(), id: card.id(), stops: card.stops, flying: !!fly, guesses: guesses.map((g) => g.text),
    result: shown && { p: shown.p, top: shown.top, lens: shown.lens }, lifts: Object.fromEntries(layers.map((l) => [l.id, l.lift / LIFT])),
    calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  screenOf(id, up = byId[id].lift) {
    // The spot on the ring's outer wall that faces the camera: nothing stands in front of it, however close its neighbour sits.
    const x = xAt(byId[id]), side = new THREE.Vector3(0, camera.position.y - byId[id].lift, camera.position.z).normalize().multiplyScalar(0.99);
    const v = new THREE.Vector3(x, up + side.y, side.z + bend(x)).project(camera);
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
  },
};
Object.assign(window.__app, { emp: looks.ship.emp, recover: looks.ship.recover, pose: looks.ship.pose, wall: looks.ship.wall });
