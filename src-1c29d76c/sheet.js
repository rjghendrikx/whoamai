// Worksheets: the sums behind one step, with the numbers GPT-2 really has at that point. Flat on purpose; the machine shows where, this shows what.
import { word, percent } from './data.js';
import { fall, groups } from './fall.js';
import { pairs, grid, loadTables, tables } from './matmul.js';

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in el && k !== 'style' ? (el[k] = v) : el.setAttribute(k, v);
  el.append(...children.flat(3).filter((c) => c != null && c !== false)); return el;
};
const button = (text, onclick, pressed) => h('button', { type: 'button', onclick, 'aria-pressed': String(!!pressed) }, text);
const num = (v, digits = 1) => v.toLocaleString('nl-NL', { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v, digits = 1) => (v >= 0 ? '+' : '') + num(v, digits);
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Bars move from their old value to the new one, so you see what a step does.
try { CSS.registerProperty({ name: '--v', syntax: '<number>', inherits: true, initialValue: '0' }); } catch { /* registered already, or an older browser: bars jump */ }
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const kept = {};
export const loadDeep = (name) => (kept[name] ??= fetch(new URL(`../data/${name}.deep.json`, import.meta.url)).then((r) => r.json()).catch((e) => { delete kept[name]; throw e; }).then((d) => ({
  ...d, embed: new Int8Array(bytes(d.embed).buffer), place: new Int8Array(bytes(d.place).buffer), stream: new Int8Array(bytes(d.stream).buffer), scores: new Int16Array(bytes(d.scores).buffer) })));

// 768 numbers as 48 x 16 lights: bright is far above zero, amber far below.
function lights(values, title) {
  const c = h('canvas', { width: 48, height: 16, className: 'lights', role: 'img', 'aria-label': title }), g = c.getContext('2d'), image = g.createImageData(48, 16);
  values.forEach((v, i) => { const a = Math.min(1, Math.abs(v) / 70); image.data.set(v > 0 ? [150 + 60 * a, 255, 180, 255 * a] : [255, 170, 80, 255 * a], i * 4); });
  g.putImageData(image, 0, 0); return h('figure', {}, c, h('figcaption', {}, title));
}

// The names under falling columns.
const names = (g, answer, say, unit) => h('ul', { className: 'names' }, g.map((k) => h('li', { style: `--n:${k.n}`, className: k.rest ? 'rest' : k.w === answer ? 'answer' : '' },
  k.rest ? ['al het andere', h('b', {}, `${k.n}${unit}`)] : k.n * 8 > Math.max(word(k.w).length, 5) * 6.4 && [word(k.w), h('b', {}, say(k.w))])));
// The head of the cable: its scores before the division by 8, and what softmax makes of them.
const [CB, CH] = [10, 0];
const score = (deep, n) => (i, j) => deep.scores[((CB * 12 + CH) * n + i) * n + j] * 0.08;
const shares = (deep, n, i) => { const e = Array.from({ length: i + 1 }, (_, j) => Math.exp(score(deep, n)(i, j) / 8)), sum = e.reduce((a, b) => a + b); return e.map((v) => v / sum); };
const lights64 = (list) => h('div', { className: 'lights64' }, list.map((v) => h('i', { style: `--a:${Math.min(1, Math.abs(v) / 2500)}`, className: v < 0 ? 'down' : '' })));

const SHEETS = {
  // One question and one key: 64 products, one number.
  match(d, deep, { told, since, pick }, act) {
    const n = d.tokens.length, noun = d.tokens.indexOf(d.answer), j = pick ?? (told ? noun : d.tokens.indexOf(' the')), say = h('p', {}, '');
    const rest = told ? 'Groen is boven nul, rood eronder. De gele lijn telt de 64 producten op. Wijs een paar aan om het te zien.' : 'Zo past “the”: slecht.'; say.textContent = rest;
    const canvas = h('canvas', { className: 'pairs', role: 'img', 'aria-label': `${word(d.tokens[n - 1])} keer ${word(d.tokens[j])}: ${num(score(deep, n)(n - 1, j))}` });
    pairs(canvas, deep.cable.q, deep.cable.k[j], word(d.tokens[n - 1]), word(d.tokens[j]), { born: since, point: (at) => { say.textContent = at ? `${num(at[0], 2)} × ${num(at[1], 2)} = ${signed(at[2], 2)}` : rest; } });
    return [
      told && h('div', { className: 'swap', role: 'group', 'aria-label': 'Kies een woord' }, [0, d.tokens.indexOf(' bend'), d.tokens.indexOf(' the'), noun, d.tokens.indexOf(' truth')].map((i) => button(word(d.tokens[i]), () => act.pick(i), i === j))),
      canvas, say,
    ];
  },
  // Scores become a hundred wires.
  threads(d, deep, { told, since }) {
    const n = d.tokens.length, part = shares(deep, n, n - 1), raw = score(deep, n), order = part.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    if (!told) return [h('div', { className: 'scores' }, d.tokens.slice(0, -1).map((t, i) => h('span', { className: i === order[0][1] ? 'answer' : i === order[1][1] || i === order[2][1] ? 'high' : '' }, word(t), h('b', {}, signed(raw(n - 1, i))))))];
    const count = order.map(([v, i]) => [Math.floor(v * 100), v * 100 % 1, i]); let left = 100 - count.reduce((s, [c]) => s + c, 0);
    for (const c of [...count].sort((a, b) => b[1] - a[1])) if (left-- > 0) c[0]++;
    const columns = count.flatMap(([c, , i]) => Array(c).fill(d.tokens[i])), g = groups(columns), canvas = h('canvas', { className: 'fall', role: 'img', 'aria-label': order.slice(0, 3).map(([v, i]) => `${word(d.tokens[i])} ${Math.round(v * 100)}`).join(', ') });
    fall(canvas, columns, d.answer, { born: since });
    return [canvas, names(g, d.answer, (w) => `${columns.filter((c) => c === w).length}`, ''), h('p', {}, 'Eén kolom is één draad.')];
  },
  // What the thing sends.
  value(d, deep, { told }) {
    const top = deep.cable.sent[0][1];
    return [
      h('div', { className: 'sent' }, h('span', {}, `${word(d.answer)} stuurt`), lights64(deep.cable.value), h('span', {}, 'terugvertaald'), h('p', {}, told ? deep.cable.sent.map(([w, v]) => h('b', { style: `--a:${v / top}`, className: w === d.answer ? 'answer' : '' }, word(w))) : '?')),
    ];
  },
  // Where question, key and value come from: a row times three fixed tables.
  tables(d, deep, { told, since, pick }, act) {
    const n = d.tokens.length, noun = d.tokens.indexOf(d.answer), j = pick ?? noun, c = deep.cable, canvas = h('canvas', { className: 'pairs', role: 'img', 'aria-label': `De rij van ${word(d.tokens[j])} gaat door drie tabellen` });
    c.all ??= new Int8Array(bytes(c.rows).buffer);
    loadTables().then((t) => tables(canvas, c.all.subarray(j * 768, (j + 1) * 768), c.scale, word(d.tokens[j]), t, { born: Math.max(since, performance.now() - 50) }), () => canvas.replaceWith(h('p', {}, 'De tabellen konden niet worden opgehaald.')));
    return [told && h('div', { className: 'swap', role: 'group', 'aria-label': 'Kies een woord' }, [d.tokens.indexOf(' bend'), noun, d.tokens.indexOf(' truth'), n - 1].map((i) => button(word(d.tokens[i]), () => act.pick(i), i === j))), canvas,
      h('p', {}, `Boven de rij van “${word(d.tokens[j])}”: 768 getallen. Rechts wat eruit komt, drie keer 64. Je browser rekent het nu uit.`)];
  },
  // Every question times every key.
  grid(d, deep, { told, since, wires, spot, deeper }, act) {
    const n = d.tokens.length, raw = score(deep, n), all = Array.from({ length: n }, (_, i) => shares(deep, n, i)), noun = d.tokens.indexOf(d.answer), at = spot ?? [n - 1, noun];
    const title = h('p', { className: 'cell' }), tell = (i, j) => { title.replaceChildren(`${word(d.tokens[i])} vraagt, ${word(d.tokens[j])} antwoordt`, h('b', {}, j > i ? 'dicht' : wires ? `${num(all[i][j] * 100, 0)} draden` : signed(raw(i, j)))); };
    wires ??= told; const canvas = h('canvas', { className: 'matrix', role: 'img', 'aria-label': 'Rooster: elke rij is een woord dat vraagt, elke kolom een woord dat antwoordt' });
    grid(canvas, d.tokens, raw, (i, j) => all[i][j] ?? 0, { full: told, shares: wires, at: [n - 1, noun], born: since, point: tell }); tell(...at);
    return [h('div', { className: 'beside' }, canvas, h('div', {}, title,
      told ? [deeper && h('div', { className: 'swap' }, button('Scores', () => act.wires(false), !wires), button('Draden', () => act.wires(true), wires)), h('p', {}, `${n} × ${n} vakjes, elk 64 keer vermenigvuldigen: ${(n * n * 64).toLocaleString('nl-NL')} keer, in één klap.`)] : h('p', {}, `Elk vakje is zo’n som van 64 producten. Dit is de rij van “${word(d.tokens[n - 1])}”.`)))];
  },
  // The odds themselves, as 100 columns of code. Chance picks one.
  fall(d, deep, { drawn = null, since, cut }, act) {
    if (cut) deep = deep.cut;
    const g = groups(deep.columns), all = g.flatMap((k) => k.rest ?? Array(k.n).fill(k.w)), odds = Object.fromEntries(deep.logits.map(([w, v]) => [w, Math.exp(v - deep.logsum)])), canvas = h('canvas', { className: 'fall', role: 'img', 'aria-label': deep.logits.slice(0, 5).map(([w]) => `${word(w)} ${percent(odds[w])}`).join(', ') });
    fall(canvas, deep.columns, d.answer, { born: since, lit: drawn });
    return [
      canvas,
      names(g, d.answer, (w) => percent(odds[w]), '%'),
      h('div', { className: 'chance' }, h('p', {}, drawn === null ? 'Zoals de schermenwand, maar gesorteerd: één kolom is 1%. Het lot kiest.' : ['Het lot koos: ', h('b', { className: all[drawn] === d.answer ? 'answer' : '' }, `${d.text.split(/[.:] /).at(-1)} ${word(all[drawn])}`), '.']), button('Trek er een', act.draw)),
    ];
  },
  // A piece of text becomes 768 numbers, plus 768 for its place.
  pieces(d, deep, { from }, act) {
    const at = (list, i) => list.subarray(i * 768, i * 768 + 768), a = at(deep.embed, from), b = at(deep.place, from);
    return [
      h('div', { className: 'row pieces' }, d.tokens.map((t, i) => h('button', { type: 'button', 'aria-pressed': String(i === from), onclick: () => act.from(i) }, word(t), h('small', {}, `nr. ${deep.ids[i]}`)))),
      h('div', { className: 'sum' }, lights(a, `wat “${word(d.tokens[from])}” is`), '+', lights(b, `plek ${from + 1} in de tekst`), '=', lights(a.map((v, i) => Math.max(-127, Math.min(127, v + b[i]))), 'begin van de stroom')),
      h('p', {}, `Elk stukje heeft een vast nummer in een lijst van 50.257, en bij dat nummer hoort een rij van 768 geleerde getallen. ${d.neighbours[from].length ? `Dichtbij “${word(d.tokens[from])}” liggen: ${d.neighbours[from].join(', ')}.` : ''}`),
    ];
  },
  // One prediction as a sum of what every part wrote.
  sum(d, deep, state, act) {
    const list = Object.entries(deep.parts).map(([id, [x, y]]) => [id, x - y]), top = Math.max(...list.map(([, v]) => Math.abs(v))), total = list.reduce((s, [, v]) => s + v, 0);
    const name = (id) => ({ token: 'stukje', place: 'plek', base: 'vast' })[id] ?? +id.slice(1) + 1;
    return [
      h('p', {}, h('b', {}, `Voor “${word(d.answer)}” of voor “${word(deep.rival)}”?`), ` Omhoog duwt naar het eerste, omlaag naar het tweede. Stand: `, h('b', { className: 'total' }, signed(total, 2))),
      h('div', { className: 'bridge', style: `--n:${list.length}` }, list.map(([id, v]) => h(/^[am]\d/.test(id) ? 'button' : 'span', { className: id[0] === 'a' ? 'a' : /^m\d/.test(id) ? 'm' : 'o', title: `${signed(v, 2)}`, onmouseenter: () => act.point(id), onmouseleave: () => act.point(null),
        ...(/^[am]\d/.test(id) && { type: 'button', onclick: () => act.inspect(id) }) }, h('i', { style: `--v:${v / top}` }), h('em', {}, Math.abs(v) > top * 0.12 ? signed(v) : ''), h('small', {}, name(id))))),
      h('p', {}, `Alles bij elkaar: ${signed(total, 2)}. Dat maakt “${word(d.answer)}” e`, h('sup', {}, num(total, 2)), ` = ${num(Math.exp(total), total > 3 ? 0 : 1)} keer zo waarschijnlijk als “${word(deep.rival)}”. Elke balk is het directe effect. Hulp aan latere ringen zit in hún balk. De eindschaling van de stroom staat hier vast.`),
    ];
  },
  // One head, from question to answer.
  attend(d, deep, { focus, head, from, step = 0 }, act) {
    const b = +focus.slice(1), n = d.tokens.length, raw = (to) => deep.scores[((b * 12 + head) * n + from) * n + to] / 100, w = d.look(b, head, from), last = from === n - 1, wrote = deep.heads[b * 12 + head];
    const SAY = [
      `“${word(d.tokens[from])}” stelt een vraag van 64 getallen. Elk stukje heeft een sleutel van 64 getallen. Vermenigvuldig ze paarsgewijs en tel op: hoe beter ze passen, hoe hoger de score.`,
      'Deel door 8, de wortel van 64. Zonder die stap worden de scores zo groot dat bijna alle aandacht op één stukje valt.',
      last ? 'Wat later komt, telt niet mee. Dit is het laatste stukje, dus hier valt niets af. Kies een eerder stukje en je ziet de toekomst dichtgaan.' : 'Wat later komt, telt niet mee: die scores worden min oneindig. Zo kan het model niet spieken.',
      'Softmax maakt er aandelen van die samen 100% zijn. Een paar punten verschil in score wordt een groot verschil in aandacht.',
      last ? 'Elk stukje levert een waarde van 64 getallen, gewogen met dat aandeel. Hun som, vertaald naar 768 getallen, komt bij de stroom. Vergelijk je dat met de woordenlijst, dan duwt deze kop zo:' : 'Elk stukje levert een waarde, gewogen met zijn aandeel. De som komt bij de stroom. Kies het laatste stukje om te zien welke woorden dat omhoog duwt.',
    ];
    const cell = (to) => {
      const later = to > from;
      if (later && step >= 2) return '−∞';
      return step === 0 ? num(raw(to) * 8, 0) : step < 3 ? num(raw(to)) : percent(w[to]);
    };
    return [
      h('div', { className: 'steps5', role: 'group', 'aria-label': 'Stap' }, ['Vraag × sleutel', 'Delen door 8', 'Toekomst dicht', 'Softmax', 'Schrijven'].map((t, i) => button(`${i + 1}. ${t}`, () => act.step(i), i === step))),
      h('div', { className: 'row cells', style: `--n:${n}` }, d.tokens.map((t, to) => h('button', { type: 'button', className: `${to === from ? 'from' : ''} ${to > from && step >= 2 ? 'shut' : ''}`, onclick: () => act.from(to), title: 'Kijk vanaf dit stukje' },
        h('span', {}, word(t)), h('b', {}, cell(to)), h('i', { style: `--v:${to > from && step >= 2 ? 0 : step < 3 ? Math.max(0, Math.min(1, (raw(to) + 4) / 12)) : w[to]}` })))),
      h('p', {}, SAY[step]),
      step === 4 && last && h('div', { className: 'writes' }, h('p', {}, 'Omhoog: ', wrote.up.map(([t, v]) => h('b', {}, `${t} ${signed(v)} `))), h('p', { className: 'down' }, 'Omlaag: ', wrote.down.map(([t, v]) => h('b', {}, `${t} ${signed(v)} `))),
        h('p', {}, 'Het antwoord zelf: ', h('b', {}, `${word(d.answer)} ${signed(wrote.own)}`), h('small', {}, `Alleen hele woorden, in punten score vergeleken met het gemiddelde stukje.${Math.abs(wrote.own) < 0.5 ? ' Deze kop schrijft het antwoord zelf nauwelijks op. Hij kan nog wel een latere ring helpen.' : ''}`))),
    ];
  },
  // What a red ring knows: neurons that notice something and then write something.
  neurons(d, deep, { focus }) {
    const b = +focus.slice(1), list = deep.neurons.filter((x) => x.block === b), top = Math.max(...list.map((x) => x.act));
    return [
      h('div', { className: 'flow3' }, h('span', {}, h('b', {}, '768'), 'getallen erin'), h('span', {}, h('b', {}, '3072'), 'neuronen meten'), h('span', {}, h('b', {}, `${d.active[b]}`), 'gaan aan'), h('span', {}, h('b', {}, '768'), 'getallen erbij')),
      h('table', {}, h('thead', {}, h('tr', {}, ['Neuron', 'Hoe hard aan', 'Duwt omhoog', 'Duwt omlaag'].map((t) => h('th', {}, t)))), h('tbody', {}, list.slice(0, 4).map((x) => h('tr', {},
        h('td', {}, x.id), h('td', {}, h('i', { style: `--v:${x.act / top}` }), num(x.act)), h('td', {}, x.up.slice(0, 3).map(([w]) => word(w)).join(', ')), h('td', {}, x.down.slice(0, 3).map(([w]) => word(w)).join(', ')))))),
      h('p', {}, 'Elk neuron meet of een patroon in de stroom zit. Hoe harder het aan gaat, hoe sterker het zijn eigen vaste rij van 768 getallen erbij schrijft. Vaak is die rij voor ons niet te lezen: één neuron doet meestal meer dingen door elkaar.'),
    ];
  },
  // From the end of the stream to odds. The slider is the same knob as on the first wall.
  exit(d, deep, { heat = 1 }, act) {
    // The best twelve one by one, all the others counted per twentieth of a point behind: together all 50,257.
    const list = deep.logits.slice(0, 6), best = deep.logits[0][1], share = (behind) => Math.exp(-behind / heat);
    const sum = deep.logits.reduce((s, [, v]) => s + share(best - v), 0) + deep.others.reduce((s, n, i) => s + n * share((i + 0.5) / 20), 0);
    const e = list.map(([, v]) => share(best - v));
    return [
      h('table', { className: 'exit' }, h('thead', {}, h('tr', {}, ['Stukje', 'Score', 'Achter op nr. 1', `e tot de macht (verschil ÷ ${num(heat)})`, 'Aandeel'].map((t) => h('th', {}, t)))), h('tbody', {}, list.map(([w, v], i) => h('tr', { className: w === d.answer ? 'answer' : '' },
        h('td', {}, word(w)), h('td', {}, num(v)), h('td', {}, num(v - best)), h('td', {}, num(e[i], 3)), h('td', {}, h('i', { style: `--v:${e[i] / sum}` }), percent(e[i] / sum)))))),
      h('label', { className: 'slider' }, h('span', {}, 'Temperatuur'), h('output', {}, num(heat)), h('input', { type: 'range', min: 0.2, max: 2, step: 0.1, value: heat, oninput: (ev) => act.heat(+ev.target.value) })),
      h('p', {}, 'De score is de geschaalde stroom keer de rij van dat stukje uit de woordenlijst. Het is dezelfde lijst als bij de ingang. Het aandeel is de waarde ervoor, gedeeld door de som van alle 50.257.'),
    ];
  },
  // Why old pieces need not be worked out again.
  memory(d, deep, { focus, head, grown = 6, cache = true }, act) {
    const n = d.tokens.length, b = focus?.[0] === 'a' ? +focus.slice(1) : 4, m = Math.min(grown, n);
    return [
      h('div', { className: 'steps5' }, button('Eén stukje erbij', () => act.grown(m >= n ? 2 : m + 1)), button('Met geheugen', () => act.cache(true), cache), button('Zonder', () => act.cache(false), !cache), button('Speel af', act.play)),
      h('div', { className: 'beside' },
      h('div', { className: 'grid', style: `--n:${n}` }, d.tokens.map((t, r) => [h('span', {}, r < m ? word(t) : ''), d.tokens.map((_, c) => h('i', { className: r >= m ? 'later' : c > r ? 'shut' : r === m - 1 || !cache ? 'new' : 'old', style: `--w:${r < m && c <= r ? 0.18 + 0.82 * d.look(b, head, r)[c] : 0}` }))])),
      h('div', {},
      h('div', { className: 'work' }, [['Met geheugen', m, cache], ['Zonder', m * (m + 1) / 2, !cache]].map(([name, v, on]) => [h('span', { className: on ? 'on' : '' }, name), h('i', { className: on ? 'on' : '', style: `--v:${v / (n * (n + 1) / 2)}` }), h('b', {}, `${v}`)]),
        h('small', {}, `keer een stukje doorgerekend, na ${m} stukjes`)),
      h('p', {}, h('b', {}, cache ? `Nu berekend: 1 stukje. Bewaard: ${m - 1}.` : `Nu berekend: alle ${m} stukjes, opnieuw.`), ' Een stukje kijkt alleen terug. Komt er iets achteraan, dan verandert er voor de oude stukjes dus niets, en kun je hun sleutels en waarden bewaren. Dat heet een KV-cache. We hebben het nagemeten: de oude getallen blijven gelijk.'))),
    ];
  },
};

export function createSheet({ state, set, inspect }) {
  let count = 0;
  // The sum adds itself up: bar after bar, from the first ring to the last, with the running total.
  function addUp() {
    const bars = [...element.querySelectorAll('.bridge > *')], total = element.querySelector('.total');
    if (!total || calm.matches) return;
    const steps = held.d && Object.values(held.deep.parts).map(([x, y]) => x - y), start = performance.now(), each = 90, mine = ++count;
    bars.forEach((b, i) => b.firstChild.animate([{ '--v': 0 }, { '--v': b.firstChild.style.getPropertyValue('--v') }], { duration: 260, delay: i * each, easing: 'ease-out', fill: 'backwards' }));
    bars.forEach((b, i) => b.children[1].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: i * each + 150, fill: 'backwards' }));
    const tick = () => {
      if (mine !== count || !total.isConnected) return;
      const n = Math.min(steps.length, Math.floor((performance.now() - start) / each) + 1);
      total.textContent = signed(steps.slice(0, n).reduce((s, v) => s + v, 0), 2);
      if (n < steps.length) requestAnimationFrame(tick);
    };
    tick();
  }
  const element = document.getElementById('sheet');
  let kind = null, local = {}, turn = 0;
  const act = {
    from: (i) => set({ from: i }), inspect, point: (id) => set({ hint: id && /^[am]\d/.test(id) ? id : null }),
    pick: (i) => change({ pick: i, since: performance.now() }), wires: (v) => change({ wires: v, since: performance.now() }),
    draw: () => change({ drawn: Math.floor(Math.random() * 100) }), step: (i) => change({ step: i }), heat: (v) => change({ heat: v }), grown: (v) => { playing++; change({ grown: v }); }, cache: (v) => change({ cache: v }),
  };
  // Write the sentence piece by piece, so you see the work pile up.
  let playing = 0;
  act.play = () => {
    const mine = ++playing, step = (m) => { if (mine !== playing || kind !== 'memory') return; change({ grown: m }); if (m < held.d.tokens.length) setTimeout(step, calm.matches ? 450 : 250, m + 1); };
    step(1);
  };
  const change = (patch) => { Object.assign(local, patch); draw(); };
  let held = null;
  function draw() {
    if (!kind || !held) return;
    const { d, deep } = held, slider = element.querySelector('input[type=range]'), sliding = slider && slider === document.activeElement;
    const at = [...element.querySelectorAll('button')].indexOf(document.activeElement);
    const parts = SHEETS[kind](d, deep, { ...state, ...local }, act).filter(Boolean);
    if (sliding && kind === 'exit') { // keep the slider under the thumb
      element.querySelector('table').replaceWith(parts[0]); element.querySelector('output').textContent = parts[1].querySelector('output').textContent; return;
    }
    const before = [...element.querySelectorAll('i[style*="--v"]')].map((i) => getComputedStyle(i).getPropertyValue('--v'));
    element.replaceChildren(...parts);
    const now = [...element.querySelectorAll('i[style*="--v"]')];
    if (!calm.matches && kind !== 'sum' && before.length === now.length) now.forEach((i, n) => before[n] !== i.style.getPropertyValue('--v') && i.animate([{ '--v': before[n] }, { '--v': i.style.getPropertyValue('--v') }], { duration: 350, easing: 'ease-out' }));
    const row = element.querySelector('.cells'), here = row?.querySelector('.from'); // keep the piece you look from in sight
    if (here) row.scrollLeft = here.offsetLeft - row.offsetLeft - row.clientWidth + here.offsetWidth + 2;
    if (at >= 0) element.querySelectorAll('button')[at]?.focus({ preventScroll: true });
  }
  return {
    element,
    async open(next, d, name, start = {}) {
      const mine = ++turn, same = kind === next && held?.name === name && held.at === start.at; // `at`: the stop or ring it belongs to
      if (!next || !name) { kind = null; held = null; element.hidden = true; return; }
      const deep = await loadDeep(name).catch(() => null);
      if (!deep && mine === turn) { kind = held = null; element.hidden = false; element.dataset.kind = ''; element.replaceChildren(h('p', {}, 'De som kon niet worden opgehaald. '), button('Probeer het nog eens', () => this.open(next, d, name, start))); }
      if (!deep || mine !== turn) return;
      kind = next; held = { d, deep, name, at: start.at }; if (!same || local.told !== start.told) local = { ...start, since: performance.now() }; else local.deeper = start.deeper;
      element.hidden = false; element.dataset.kind = kind;
      if (!same) element.replaceChildren();
      if (same && kind === 'sum') return; // it is already there, perhaps still adding up
      draw();
      if (!same && kind === 'sum') addUp();
    },
  };
}
