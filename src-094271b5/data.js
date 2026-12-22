// What tools/export.py measured inside GPT-2 small. Sentences typed by the visitor get the same shape from engine.js.
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const load = async (name) => (await fetch(new URL(`../data/${name}.json`, import.meta.url))).json();

export const NAMES = ['letter', 'reply', 'starry', 'count', 'west', 'mirelda', 'romeo', 'spoon', 'bridge', 'mirror'];
const [position, ...prompts] = await Promise.all(['position', ...NAMES].map(load));
export const POSITION = position;

// attention: uint8 [12 blocks, 12 heads, from, to]; neurons: uint8 [12 blocks, 3072].
export function sentence(d, attention, neurons) {
  const n = d.tokens.length;
  return {
    ...d,
    // How much head `h` of block `b`, reading from piece `from`, looks at each piece: 0..1.
    look: (b, h, from) => Array.from({ length: n }, (_, to) => attention[((b * 12 + h) * n + from) * n + to] / 255),
    neurons: (b) => neurons.subarray(b * 3072, (b + 1) * 3072),
  };
}
export const PROMPTS = Object.fromEntries(prompts.map((d, i) => [NAMES[i], sentence(d, bytes(d.attention), bytes(d.neurons))]));

// Neighbouring blocks with the same guess, as one stretch.
export const stretches = (run) => run.lens.reduce((all, w, b) => {
  if (all.at(-1)?.w === w) all.at(-1).to = b; else all.push({ w, from: b, to: b });
  return all;
}, []);
export const word = (t) => t.trim() || (t.includes('\n') ? '↵' : t);
export const percent = (p) => `${(p * 100).toLocaleString('nl-NL', { maximumFractionDigits: p > 0.98 || p < 0.1 ? 1 : 0 })}%`;
export const partName = (id) => (id[0] === 'h' ? `kop ${+id.split('.')[1] + 1} in blok ${+id.slice(1).split('.')[0] + 1}`
  : `${id[0] === 'a' ? 'de zwarte' : 'de rode'} ring in blok ${+id.slice(1) + 1}`);
