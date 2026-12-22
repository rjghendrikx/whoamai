// One question, two ways to answer it: what does the model say when these parts are (partly) out?
// `out` maps a part to how far it is out, 0..1: {m0: 0.4} a ring, {'h10.7': 1} a head.
// Measured sentences answer from their table. Anything the table does not hold needs the real model, once it is loaded.
import { sentence } from './data.js';

const present = (out) => Object.keys(out).filter((k) => out[k] > 0.004).sort();

function mix(a, b, t) {
  if (t < 0.001) return a;
  const at = (x, y) => x + (y - x) * t, odds = new Map();
  for (const [w, p] of a.top) odds.set(w, p * (1 - t));
  for (const [w, p] of b.top) odds.set(w, (odds.get(w) ?? 0) + p * t);
  return { p: at(a.p, b.p), top: [...odds].sort((x, y) => y[1] - x[1]).slice(0, 5), lens: t < 0.5 ? a.lens : b.lens, track: a.track.map((v, i) => at(v, b.track[i])) };
}
function lookUp(p, out) {
  const names = present(out), key = names.map((n) => `${n}=${out[n].toFixed(2)}`).join();
  if (!names.length) return p.runs[''];
  if (p.cache?.has(key)) return p.cache.get(key);
  if (p.live) return null;
  if (names.length === 1 && names[0][0] !== 'h') { // measured at every tenth
    const at = out[names[0]] * 10, low = Math.floor(at), level = (n) => p.runs[n <= 0 ? '' : n >= 10 ? names[0] : `${names[0]}@${n}`];
    return mix(level(low), level(low + 1), at - low);
  }
  if (names.every((n) => n[0] === 'h' && out[n] === 1)) {
    if (names.length === 1) return p.runs[names[0]];
    const known = p.lookers?.slice(0, names.length).map(([b, h]) => `h${b}.${h}`).sort().join();
    if (known === names.join()) return p.runs[`s${names.length}`];
  }
  return null;
}

// The live model ------------------------------------------------------------
export const live = { status: 'off', progress: 0, provider: null, error: null }; // off, loading, ready, failed
let worker, words, count = 0;
const waiting = new Map();

export function startLive(changed) {
  if (live.status === 'loading' || live.status === 'ready') return;
  Object.assign(live, { status: 'loading', progress: 0, error: null }); changed();
  const fail = (e) => { Object.assign(live, { status: 'failed', error: String(e) }); worker?.terminate(); changed(); };
  worker = new Worker(new URL('./model.js', import.meta.url), { type: 'module' });
  worker.onerror = (e) => fail(e.message ?? 'worker');
  worker.onmessage = async ({ data }) => {
    if (data.progress) { live.progress = data.progress; changed(); }
    else if (data.ready) {
      try { words = await import('https://cdn.jsdelivr.net/npm/gpt-tokenizer@4.1.2/esm/encoding/r50k_base.js'); } catch (e) { return fail(e); }
      Object.assign(live, { status: 'ready', provider: data.ready }); changed();
    } else if (data.id === undefined) fail(data.error);
    else { const { yes, no } = waiting.get(data.id); waiting.delete(data.id); data.error ? no(new Error(data.error)) : yes(data); }
  };
  worker.postMessage({ load: true });
}
const compute = (ids, out, answer) => new Promise((yes, no) => { waiting.set(++count, { yes, no }); worker.postMessage({ id: count, ids, out, answer }); });

// Odds from raw scores. `heat` below 1 is careful, above 1 wild.
function odds(scores, heat = 1) {
  let top = -Infinity, sum = 0;
  for (const v of scores) if (v > top) top = v;
  const p = Float32Array.from(scores, (v) => Math.exp((v - top) / heat));
  for (const v of p) sum += v;
  return p.map((v) => v / sum);
}
function best(p, k) {
  const list = [];
  for (let i = 0; i < p.length; i++) if (list.length < k || p[i] > p[list.at(-1)]) {
    list.push(i); list.sort((a, b) => p[b] - p[a]); list.length = Math.min(k, list.length);
  }
  return list;
}
function toRun(r, answer) {
  const p = odds(r.scores);
  return { p: p[answer], top: best(p, 5).map((i) => [words.decode([i]), p[i]]), lens: r.says.map((i) => words.decode([i])), track: r.track, scores: r.scores };
}

export const LONGEST = 40;
// A sentence of the visitor, in the same shape as a measured one. The answer to follow is what the whole machine says.
export async function readSentence(text) {
  const ids = words.encode(text, { disallowedSpecial: new Set() }); // typed text is only ever text
  if (!ids.length) throw new Error('leeg');
  if (ids.length > LONGEST) throw new Error('lang');
  const first = await compute(ids, {}, 0), answer = best(first.scores, 1)[0], r = await compute(ids, {}, answer), n = ids.length;
  const tokens = ids.map((i) => words.decode([i])), clean = (i) => words.decode([i]).trim();
  const neighbours = ids.map((id, t) => [...new Set(r.near.slice(t * 12, t * 12 + 12).map(clean))].filter((w) => w.toLowerCase() !== clean(id).toLowerCase()).slice(0, 3));
  const d = { text, answer: words.decode([answer]), tokens, neighbours, live: true, ids, cache: new Map(), runs: { '': toRun(r, answer) } };
  d.active = Array.from({ length: 12 }, (_, b) => r.neurons.subarray(b * 3072, (b + 1) * 3072).reduce((s, v) => s + (v > 0), 0));
  return sentence(d, Uint8Array.from(r.attention, (v) => Math.round(v * 255)), Uint8Array.from(r.neurons, (v) => Math.min(255, Math.max(0, v * 63.75))));
}
// Draw the next piece by its odds.
export function draw(run, heat) {
  const p = odds(run.scores, heat);
  let left = Math.random();
  for (let i = 0; i < p.length; i++) if ((left -= p[i]) <= 0) return words.decode([i]);
  return words.decode([best(p, 1)[0]]);
}

// Can this be answered now, without waiting for a download?
export const canAnswer = (p, out) => live.status === 'ready' || !!lookUp(p, out);
// Calls `done` with the run: at once from the table, later from the model.
// While a run is busy only the newest question is kept, but every finished run is shown, so a drag keeps moving.
let next = null, running = false, asked = 0, answered = 0;
export function ask(p, out, done) {
  const known = lookUp(p, out), turn = ++asked;
  if (known) { next = null; answered = turn; done(known); return; }
  next = { p, out: { ...out }, done, turn };
  if (!running) pump();
}
async function pump() {
  running = true;
  while (next) {
    const { p, out, done, turn } = next; next = null;
    try {
      p.cache ??= new Map(); p.ids ??= words.encode(p.text);
      const answer = words.encode(p.answer)[0];
      const run = toRun(await compute(p.ids, out, answer), answer);
      p.cache.set(present(out).map((n) => `${n}=${out[n].toFixed(2)}`).join(), run);
      if (turn > answered && (!next || next.p === p)) { answered = turn; done(run); }
    } catch (e) { console.error(e); }
  }
  running = false;
}
