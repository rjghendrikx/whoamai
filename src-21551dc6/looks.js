// One ship, seen with your eyes or as code. Materials, light and surroundings; no geometry of the machine itself.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mat } from './parts.js';
import { createShip } from './ship.js';

const noise = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function painted(w, h, draw, repeat = [1, 1]) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), noise(7));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
// Letters in fixed cells, spelling the words GPT-2 guesses along the way. Nothing falls: a wave of light passes over them.
const COLS = 64, ROWS = 64;
const letters = (words) => painted(COLS * 24, ROWS * 32, (c, rnd) => {
  c.fillStyle = '#000'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '600 30px "Barlow Condensed", sans-serif';
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS;) {
    for (const ch of `${words[Math.floor(rnd() * words.length)]} `) if (y < ROWS) c.fillText(ch, (x + 0.5) * 24, (y++ + 0.8) * 32);
  }
});
const WAVE = `
  float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
  // How much light is on row y (counted from the top) of a column now; the front of about one wave in five is nearly white.
  vec2 wave(float col, float y, float time) {
    float t = fract(-y / mix(34.0, 60.0, h(col + 2.0)) + time * mix(0.05, 0.16, h(col)) + h(col + 7.0));
    return vec2(pow(1.0 - t, 3.0), smoothstep(0.035, 0.0, t) * step(0.8, h(col + 5.0)));
  }`;

// Seeing the code: every cell of the picture becomes a letter as bright as what is there. Data that gives light itself stays as it is.
export function codePass(words) {
  const pass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, map: { value: letters(words) }, size: { value: new THREE.Vector2(1, 1) }, cell: { value: 9 }, time: { value: 0 }, amount: { value: 0 } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, map; uniform vec2 size; uniform float cell, time, amount; varying vec2 v; ${WAVE}
      float own(vec3 c) { return smoothstep(0.35, 0.65, max(c.g, c.r * 0.8)) * smoothstep(0.1, 0.25, max(c.g, c.r) - c.b); }
      void main() {
        vec3 real = texture2D(tDiffuse, v).rgb;
        vec2 box = vec2(cell, cell * 1.34), at = vec2(v.x, 1.0 - v.y) * size / box, id = floor(at), mid = (id + 0.5) * box / size, d = box / size * 0.25;
        mid.y = 1.0 - mid.y;
        // The switch comes down over the picture, every column at its own pace.
        float shown = step(id.y * box.y / size.y, amount * 2.2 - h(id.x) * 1.2);
        vec3 a = texture2D(tDiffuse, mid + d).rgb, b = texture2D(tDiffuse, mid - d).rgb, c = texture2D(tDiffuse, mid + vec2(d.x, -d.y) * 2.0).rgb, e = texture2D(tDiffuse, mid + vec2(-d.x, d.y) * 2.0).rgb;
        vec3 there = min((a + b + c + e) * 0.25, 1.2), sum = vec3(0.35, 0.5, 0.15);
        vec4 four = vec4(dot(a, sum), dot(b, sum), dot(c, sum), dot(e, sum));
        float mean = dot(four, vec4(0.25)), edge = smoothstep(0.25, 1.1, (max(max(four.x, four.y), max(four.z, four.w)) - min(min(four.x, four.y), min(four.z, four.w))) / (mean + 0.012));
        // Log scale, as the eye does it: dark metal still shows its shape. Edges carry the outline.
        float light = clamp(log2(1.0 + mean * 90.0) / 5.2, 0.0, 1.15); light = pow(light, 1.7) + edge * 0.45;
        float ink = texture2D(map, (vec2(id.x, -id.y - 1.0) + vec2(fract(at.x), 1.0 - fract(at.y))) / vec2(${COLS}.0, ${ROWS}.0)).r;
        vec2 w = wave(id.x, id.y, time);
        float red = smoothstep(1.3, 2.2, there.r / (max(there.g, there.b) + 0.004));
        vec3 hue = mix(mix(vec3(0.03, 0.5, 0.14), vec3(0.42, 1.0, 0.56), min(light, 1.0)), vec3(1.0, 0.2, 0.1), red * 0.85);
        vec3 code = hue * ink * (light * (0.75 + w.x * 0.8) + 0.02 + w.x * 0.05) + vec3(0.7, 1.0, 0.8) * ink * w.y * (0.35 + light);
        float data = own(real);
        code *= 1.0 - 0.92 * max(max(own(a), own(b)), max(own(c), own(e))); // letters give way around data
        gl_FragColor = vec4(mix(real, code + real * mix(0.05, 1.0, data), shown), 1.0);
      }`,
  });
  return pass;
}

const SHIP = {
  background: '#04070a', fog: [13, 34], env: 0.2, exposure: 1.12, bloom: [0.42, 0.6, 0.8], tint: [0.95, 1.02, 1.0], vignette: 0.62,
  key: ['#cfe4f2', 1.35], fill: ['#2c4a5c', '#06141a', 0.8], rim: ['#74b4e0', 2.2], holo: ['rgba(2, 10, 9, .86)', '#a4f5c1', '#ffc877'],
  mats: { shell: ['#39424a', 0.75, 0.4], rim: ['#6d7880', 0.8, 0.32], steel: ['#6d767c', 0.95, 0.28], attention: ['#12161a', 0.75, 0.32],
    feedforward: ['#7c2416', 0.55, 0.36], position: ['#3f545e', 0.8, 0.32], bench: ['#12171a', 0.3, 0.62] },
  glow: '#7df0a6', accent: '#ffb557', backdrop: '#020807',
};

export function createLooks({ scene, renderer, bloom, grade, code }) {
  const key = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight(), L = SHIP;
  key.position.set(-5, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 7, bottom: -7, near: 1, far: 26 });
  rim.position.set(6, 3, -6);
  const set = createShip({ painted, noise, letters: code.pass.uniforms.map.value, WAVE, cols: COLS, rows: ROWS }); // the hold: ship.js
  scene.add(key, rim, fill, set.group);
  scene.background = new THREE.Color(L.background);
  scene.fog = new THREE.Fog(L.background, ...L.fog);
  scene.environmentIntensity = L.env;
  for (const [light, [color, intensity]] of [[key, L.key], [rim, L.rim]]) { light.color.set(color); light.intensity = intensity; }
  fill.color.set(L.fill[0]); fill.groundColor.set(L.fill[1]); fill.intensity = L.fill[2];
  for (const [n, [color, metalness, roughness]] of Object.entries(L.mats)) { mat[n].color.set(color); Object.assign(mat[n], { metalness, roughness }); }
  for (const n of ['glow', 'accent']) { mat[n].color.set(L[n]); mat[n].emissive.set(L[n]); mat[n].emissiveIntensity = 1.1; }
  mat.guide.color.set(L.glow);
  mat.backdrop.color.set(L.backdrop);
  let to = 0;
  // Light and lens of the ship; the way in has its own.
  const light = () => { renderer.toneMappingExposure = L.exposure; [bloom.strength, bloom.radius, bloom.threshold] = L.bloom; grade.uniforms.tint.value.set(...L.tint); grade.uniforms.vignette.value = L.vignette; };
  return {
    names: ['ship', 'code'], look: L, light, ship: set,
    apply(name) { to = +(name === 'code'); document.documentElement.dataset.look = name; light(); },
    jump() { code.pass.uniforms.amount.value = to; },
    tick(t, dt, still) {
      const u = code.pass.uniforms, step = dt / 1.6;
      u.time.value = t; u.amount.value = still ? to : Math.max(0, Math.min(1, u.amount.value + Math.sign(to - u.amount.value) * Math.min(step, Math.abs(to - u.amount.value))));
      code.pass.enabled = u.amount.value > 0;
      set.tick(t, u.amount.value, dt);
      fill.intensity = L.fill[2] * (1 - 0.6 * u.amount.value);
    },
  };
}
