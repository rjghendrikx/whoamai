// The real GPT-2, in a worker so the machine keeps moving while it computes. Files are built by tools/model.py.
// Asks:    {load: true} -> {progress} ..., {ready: provider}    {ids, out, answer, id} -> {id, ...outputs}
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/', HOME = new URL('../model/', import.meta.url), STORE = 'gpt2-v2';
let ort, session;

async function piece(url) {
  const store = await caches.open(STORE).catch(() => null), kept = await store?.match(url);
  if (kept) return kept.arrayBuffer();
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  await store?.put(url, answer.clone()).catch(() => {}); // a full disk only costs a second download
  return answer.arrayBuffer();
}

async function load() {
  const index = await (await fetch(new URL('index.json', HOME))).json(), parts = [];
  const todo = index.files.map((name, i) => [name, i]);
  const store = await caches.open(STORE).catch(() => null), current = new Set(index.files.map((name) => new URL(name, HOME).href));
  for (const old of await store?.keys() ?? []) if (!current.has(old.url)) await store.delete(old); // an earlier model
  let done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = todo.shift());) {
      const bytes = parts[job[1]] = new Uint8Array(await piece(new URL(job[0], HOME).href));
      postMessage({ progress: (done += bytes.length) / index.bytes });
    }
  }));
  const all = new Uint8Array(index.bytes);
  parts.reduce((at, bytes) => { all.set(bytes, at); return at + bytes.length; }, 0);
  ort = await import(`${ORT}ort.webgpu.min.mjs`);
  Object.assign(ort.env.wasm, { wasmPaths: ORT, numThreads: 1 });
  const provider = await navigator.gpu?.requestAdapter() ? 'webgpu' : 'wasm';
  session = await ort.InferenceSession.create(all, { executionProviders: [provider] });
  await run({ ids: [464, 290], out: {}, answer: 262 }); // the first run compiles
  return provider;
}

// out: how far each part is out, by name: {m0: 0.5, 'h10.7': 1}
async function run({ ids, out, answer }) {
  const parts = new Float32Array(24).fill(1), heads = new Float32Array(144).fill(1);
  for (const [name, amount] of Object.entries(out)) {
    const [b, h] = name.slice(1).split('.').map(Number);
    if (name[0] === 'h') heads[b * 12 + h] = 1 - amount; else parts[b * 2 + (name[0] === 'm')] = 1 - amount;
  }
  const whole = (list) => new ort.Tensor('int64', BigInt64Array.from(list, BigInt), [list.length]);
  const r = await session.run({ ids: whole(ids), answer: whole([answer]), part_on: new ort.Tensor('float32', parts, [24]), head_on: new ort.Tensor('float32', heads, [12, 12]) });
  const { attention, neurons, near, says, track, scores } = r;
  return { attention: attention.data, neurons: neurons.data, near: Array.from(near.data, Number), says: Array.from(says.data, Number), track: Array.from(track.data), scores: scores.data };
}

let busy = Promise.resolve();
onmessage = ({ data }) => {
  busy = busy.then(async () => {
    try { postMessage(data.load ? { ready: await load() } : { id: data.id, ...await run(data) }); }
    catch (e) { postMessage({ id: data.id, error: String(e.message ?? e) }); }
  });
};
