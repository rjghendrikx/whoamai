// The hold is a stretch of a ring, like the tunnel at CERN: everything is built straight along the x-axis and bent when it is drawn.
// The real ring is 27 km round: a stretch as long as this hold bends by a few millimetres. Here the radius is made small enough to see.
import * as THREE from 'three';

const K = -0.012;
export const bend = (x) => K * x * x;
export const GLSL = `vec4 bent(vec4 p) { p.z += ${K.toFixed(6)} * p.x * p.x; return p; }`; // on a point in the world
const seen = new WeakSet();
// Every built-in material under `root` draws bent. Light and shadow are still worked out on the straight shape, so they stay together.
export function bendAll(root) {
  root.traverse((o) => {
    const m = o.material; if (!m || m.isShaderMaterial || seen.has(m)) return; seen.add(m);
    const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => { was(s, r);
      s.vertexShader = s.vertexShader.replace('void main() {', `${GLSL}\nvoid main() {`).replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', 'mvPosition = viewMatrix * bent(modelMatrix * mvPosition);'));
      if (!s.vertexShader.includes('bent(modelMatrix')) console.warn('not bent', m.type); };
    m.customProgramCacheKey = () => `${key()}bent`; m.needsUpdate = true;
  });
}
