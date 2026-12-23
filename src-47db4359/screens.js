// The far wall: a hundred screens along the hull, each one percent. What the machine would say next stands on them as often as it is likely;
// the share of everything less likely than the first few only runs code, and so does the whole wall while the machine is silent.
import * as THREE from 'three';
import { word } from './data.js';
import { GLSL } from './bend.js';

const COLS = 20, ROWS = 5, N = COLS * ROWS, CELL = [128, 96], AT = [10, 10];
export function createScreens({ letters, WAVE, cols, rows, noise, HULL }) {
  const g = new THREE.Group(), rnd = noise(29), m = new THREE.Object3D(), spots = [];
  const W = 1.12, H = 0.84, PX = 1.3, PY = 1.0;
  for (let i = 0; i < N; i++) {
    const c = i % COLS - (COLS - 1) / 2, r = (ROWS - 1) / 2 - Math.floor(i / COLS);
    const R = HULL.r - 0.85, a = 0.2 + r * PY / R;
    m.position.set(c * PX, HULL.y + Math.sin(a) * R, HULL.z - Math.cos(a) * R); m.rotation.set(a, 0, 0);
    m.updateMatrix(); spots.push(m.matrix.clone());
  }
  const cases = new THREE.InstancedMesh(new THREE.BoxGeometry(W + 0.13, H + 0.12, 0.4).translate(0, 0, -0.22), new THREE.MeshStandardMaterial({ color: '#23282a', roughness: 0.6, metalness: 0.4 }), N);
  const canvas = Object.assign(document.createElement('canvas'), { width: AT[0] * CELL[0], height: AT[1] * CELL[1] }), pen = canvas.getContext('2d'), image = new THREE.CanvasTexture(canvas); image.anisotropy = 8;
  const plane = new THREE.PlaneGeometry(W, H), cell = new Float32Array(N).map((_, i) => i), kind = new Float32Array(N), fresh = new Float32Array(N);
  plane.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 1)); plane.setAttribute('kind', new THREE.InstancedBufferAttribute(kind, 1)); plane.setAttribute('fresh', new THREE.InstancedBufferAttribute(fresh, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: letters }, image: { value: image }, time: { value: 0 }, gain: { value: 1 } },
    vertexShader: `${GLSL} attribute float cell, kind, fresh; varying vec2 v; varying float n, k, f; void main() { v = uv; n = cell; k = kind; f = fresh; gl_Position = projectionMatrix * viewMatrix * bent(modelMatrix * instanceMatrix * vec4(position, 1.0)); }`,
    fragmentShader: `uniform sampler2D map, image; uniform float time, gain; varying vec2 v; varying float n, k, f; ${WAVE}
      void main() {
        vec2 at = vec2(v.x, 1.0 - v.y) * vec2(14.0, 8.0), id = floor(at); float col = id.x + n * 17.0; vec2 w = wave(col, id.y, time), q = v - 0.5;
        float ink = texture2D(map, (vec2(col, -id.y - 1.0 + n) + vec2(fract(at.x), 1.0 - fract(at.y))) / vec2(${cols}.0, ${rows}.0)).r;
        float text = texture2D(image, (vec2(mod(n, 10.0), 9.0 - floor(n / 10.0)) + v) / 10.0).r;
        vec3 green = vec3(0.30, 0.62, 0.36), amber = vec3(0.95, 0.58, 0.20), hue = k > 1.5 ? amber : green;
        vec3 c = vec3(0.05, 0.30, 0.13) * (w.x + w.y) * ink * step(0.45, h(col + 3.0)) * (k > 0.5 ? 0.25 : 0.8) + hue * text * (k > 1.5 ? 0.17 : 0.2) + hue * 0.012 * step(0.5, k);
        c += vec3(0.010, 0.030, 0.020) + vec3(0.03, 0.05, 0.04) * smoothstep(0.4, 0.0, length(q - vec2(-0.25, 0.3))) + hue * f * 0.3; c *= (1.0 - 1.1 * dot(q, q)) * (0.9 + 0.1 * sin(v.y * 220.0));
        gl_FragColor = vec4(c * gain * mix(0.55, 1.0, min(1.0, floor(n / 20.0) / 2.0)), 1.0); // the upper rows hang behind the sentence
      }`,
  });
  const glass = new THREE.InstancedMesh(plane, material, N);
  spots.forEach((s, i) => { cases.setMatrixAt(i, s); glass.setMatrixAt(i, s); });
  g.add(cases, glass); cases.frustumCulled = glass.frustumCulled = false; for (const o of g.children) o.raycast = () => {};
  const order = Array.from({ length: N }, (_, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i), now = Array(N).fill(null), last = Array(N).fill(null);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    group: g, words: now,
    // run: what the machine says, or null while it says nothing. A screen keeps its word as long as that word keeps its share, also when the machine was silent in between.
    say(run, answer) {
      const left = new Map((run?.top ?? []).map(([w, p]) => [w, Math.round(p * 100)]).filter(([, n]) => n)), next = Array(N).fill(null), free = [];
      for (const i of order) { const w = last[i]; if (w !== null && left.get(w) > 0) { next[i] = w; left.set(w, left.get(w) - 1); } else free.push(i); }
      for (const [w, n] of left) for (let k = 0; k < n && free.length; k++) next[free.shift()] = w;
      pen.fillStyle = '#000'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
      next.forEach((w, i) => {
        if (w !== now[i] && !still.matches) fresh[i] = 1; now[i] = w; if (run) last[i] = w; kind[i] = w === null ? 0 : w === answer ? 2 : 1; if (w === null) return;
        let px = 54; do pen.font = `600 ${px}px "Barlow Condensed", sans-serif`; while (pen.measureText(word(w)).width > CELL[0] - 14 && (px -= 3) > 12);
        pen.fillText(word(w), (i % 10 + 0.5) * CELL[0], (Math.floor(i / 10) + 0.54) * CELL[1]);
      });
      image.needsUpdate = plane.attributes.kind.needsUpdate = plane.attributes.fresh.needsUpdate = true;
    },
    tick(t, dt, gain) { material.uniforms.time.value = t; material.uniforms.gain.value = gain; for (let i = 0; i < N; i++) fresh[i] = Math.max(0, fresh[i] - dt * 1.6); plane.attributes.fresh.needsUpdate = true; },
  };
}
