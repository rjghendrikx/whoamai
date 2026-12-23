// Worksheets: the sums behind one step, with the numbers GPT-2 really has at that point. Flat on purpose; the machine shows where, this shows what.
import { t, number } from './lang.js';
import { word, percent } from './data.js';
import { fall, groups } from './fall.js';
import { grid, loadTables } from './matmul.js';

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in el && k !== 'style' ? (el[k] = v) : el.setAttribute(k, v);
  el.append(...children.flat(3).filter((c) => c != null && c !== false)); return el;
};
const button = (text, onclick, pressed) => h('button', { type: 'button', onclick, 'aria-pressed': String(!!pressed) }, text);
const num = (v, digits = 1) => number(v, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v, digits = 1) => (v >= 0 ? '+' : '') + num(v, digits);
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Bars move from their old value to the new one, so you see what a step does.
try { CSS.registerProperty({ name: '--v', syntax: '<number>', inherits: true, initialValue: '0' }); } catch { /* registered already, or an older browser: bars jump */ }
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const kept = {};
export const loadDeep = (name) => (kept[name] ??= fetch(new URL(`../data/${name}.deep.json`, import.meta.url)).then((r) => r.json()).catch((e) => { delete kept[name]; throw e; }).then((d) => ({
  ...d, embed: new Int8Array(bytes(d.embed).buffer), place: new Int8Array(bytes(d.place).buffer), stream: new Int8Array(bytes(d.stream).buffer), scores: new Int16Array(bytes(d.scores).buffer) })));

const nexts = {}, loadNext = (name) => (nexts[name] ??= fetch(new URL(`../data/${name}.next.json`, import.meta.url)).then((r) => r.json()).catch((e) => { delete nexts[name]; throw e; }));

// 768 numbers as 48 x 16 lights: bright is far above zero, amber far below.
function lights(values, title) {
  const c = h('canvas', { width: 48, height: 16, className: 'lights', role: 'img', 'aria-label': title }), g = c.getContext('2d'), image = g.createImageData(48, 16);
  values.forEach((v, i) => { const a = Math.min(1, Math.abs(v) / 70); image.data.set(v > 0 ? [150 + 60 * a, 255, 180, 255 * a] : [255, 170, 80, 255 * a], i * 4); });
  g.putImageData(image, 0, 0); return h('figure', {}, c, h('figcaption', {}, title));
}

// The names under falling columns.
const names = (g, answer, say, unit) => h('ul', { className: 'names' }, answer && !g.some((k) => k.w === answer) && h('li', { style: '--n:1', className: 'answer' }, word(answer), h('b', {}, say(answer))), g.map((k) => h('li', { style: `--n:${k.n}`, className: k.rest ? 'rest' : k.w === answer ? 'answer' : '' },
  k.rest ? [t('the rest', 'de rest'), h('b', {}, `${k.n - (k.rest.includes(answer) ? 1 : 0)}${unit}`)] : (k.w === answer || k.n * 8 > Math.max(word(k.w).length, 5) * 6.4) && [word(k.w), h('b', {}, say(k.w))])));
// Small steps, so the columns move along with the thumb. Higher than this hardly any piece keeps three columns, and there is nothing left to read.
const HEAT = { min: 0.2, max: 1.2, step: 0.01 };
// The head of the cable: its scores before the division by 8, and what softmax makes of them.
const [CB, CH] = [10, 0];
const score = (deep, n) => (i, j) => deep.scores[((CB * 12 + CH) * n + i) * n + j] * 0.08;
const shares = (deep, n, i) => { const e = Array.from({ length: i + 1 }, (_, j) => Math.exp(score(deep, n)(i, j) / 8)), sum = e.reduce((a, b) => a + b); return e.map((v) => v / sum); };

// Attention in a few large numbers. The six places of the 64 where the question of "no" is strongest; they stay the same whatever word you hold against it.
const strongest = (q) => q.map((v, i) => [Math.abs(v), i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([, i]) => i);
const tint = (v, top) => `--a:${Math.min(1, Math.abs(v) / top).toFixed(3)}`;
const cells = (list, top, digits = 1, className = '') => list.map((v) => h('b', { className: `num ${v < 0 ? 'down' : ''} ${className}`, style: tint(v, top) }, num(v, digits)));
// The words of the sentence, to pick one from. `note` is what stands under each.
const tiles = (d, list, chosen, pick, note) => h('div', { className: 'tiles', role: 'group', 'aria-label': t('Choose a word', 'Kies een woord') }, list.map((i) => { const b = button(word(d.tokens[i]), () => pick(i), i === chosen); if (d.tokens[i] === d.answer) b.classList.add('answer'); if (note) b.append(h('small', {}, note(i))); return b; }));
const five = (d) => [0, d.tokens.indexOf(' bend'), d.tokens.indexOf(' the'), d.tokens.indexOf(d.answer), d.tokens.indexOf(' truth')];
const role = (name, what, className) => h('span', { className: `role ${className}` }, name, h('small', {}, what));

// Draw one of the hundred columns; not one of a hidden word (HIDE in tools/export.py), which has no name.
const chance = (all) => { let at; do at = Math.floor(Math.random() * 100); while (!all[at]); return at; };
const luck = (d, all, drawn, act, idle) => h('div', { className: 'chance' }, h('p', {}, drawn === null ? idle : [t('Chance picked: ', 'Het lot koos: '), h('b', { className: all[drawn] === d.answer ? 'answer' : '' }, `${d.text.split(/[.:] /).at(-1)} ${word(all[drawn])}`), '.']), button(t('Draw one', 'Laat het lot kiezen'), () => act.draw(chance(all))));

const SHEETS = {
  // One question held against one key: multiply pair by pair, add up.
  match(d, deep, { pick, found, told, tried = [] }, act) {
    const n = d.tokens.length, noun = d.tokens.indexOf(d.answer), { q, k } = deep.cable, at = strongest(q), j = pick, raw = score(deep, n), total = j === undefined ? 0 : raw(n - 1, j);
    const ask = at.map((i) => q[i] / 1000), has = j === undefined ? null : at.map((i) => k[j][i] / 1000), made = has?.map((v, i) => v * ask[i]);
    return [
      tiles(d, five(d), j, (i) => { const all = [...new Set([...tried, i])]; act.pick(i, { tried: all }); if (all.includes(noun) && all.includes(0)) found(); }, (i) => (told || tried.includes(i) ? signed(raw(n - 1, i)) : '?')),
      h('div', { className: 'mult' },
        role(word(d.tokens[n - 1]), t('asks: the query', 'vraagt: de query'), 'query'), cells(ask, 4.4, 1, 'query'), h('i', {}), h('i', {}),
        role(has ? word(d.tokens[j]) : '?', t('wears: its key', 'heeft: zijn key'), 'key'), has ? cells(has, 5, 1, 'key') : at.map(() => h('b', { className: 'num key empty' }, '')), h('i', {}), h('i', {}),
        role('×', t('multiplied', 'vermenigvuldigd'), ''), made ? cells(made, 14) : at.map(() => h('b', { className: 'num empty' }, '')), h('b', { className: `num rest ${made && total - made.reduce((a, b) => a + b) < 0 ? 'down' : ''}` }, made ? signed(total - made.reduce((a, b) => a + b)) : '', h('small', {}, t('other 58', 'andere 58'))),
        h('strong', { className: j === noun ? 'total answer' : 'total' }, made ? `= ${signed(total)}` : '')),
    ];
  },
  // The scores pour into a hundred wires.
  threads(d, deep, { told, found, since }) {
    const n = d.tokens.length, part = shares(deep, n, n - 1), raw = score(deep, n), order = part.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
    const top = order.slice(0, 5), rest = order.slice(5), sum = rest.reduce((s, [v]) => s + v, 0), rows = [...top.map(([v, i]) => [d.tokens[i], raw(n - 1, i), v]), [null, Math.max(...rest.map(([, i]) => raw(n - 1, i))), sum]];
    const count = rows.map(([, , v]) => [Math.floor(v * 100), v * 100 % 1]); let left = 100 - count.reduce((s, [c]) => s + c, 0);
    for (const c of [...count].sort((a, b) => b[1] - a[1])) if (left-- > 0) c[0]++;
    let wire = 0; const late = told && !calm.matches && performance.now() - since < 2500;
    return [
      h('div', { className: `share ${told ? 'told' : ''}` }, rows.map(([w, v], r) => [
        h('span', { className: w === d.answer ? 'answer' : w ? '' : 'rest' }, w ? word(w) : t(`${rest.length} others`, `${rest.length} andere`)), h('b', {}, w ? signed(v) : t(`≤ ${signed(v)}`, `≤ ${signed(v)}`)),
        told ? h('div', { className: `ticks ${w === d.answer ? 'answer' : ''}` }, Array.from({ length: count[r][0] }, () => h('i', late ? { className: 'late', style: `--d:${wire++ * 14}ms` } : {}))) : h('div', { className: 'bar' }, h('i', { className: v < 0 ? 'down' : '', style: `--v:${Math.abs(v) / 16}` })),
        h('strong', { className: w === d.answer ? 'answer' : '' }, told ? count[r][0] : '')])),
      !told && button(t('Divide the hundred wires', 'Verdeel de honderd draden'), found),
    ].map((el, i) => (i && el ? (el.classList.add('go'), el) : el));
  },
  // What travels through the wires: three parcels, and what arrives.
  value(d, deep, { opened = [], told, found }, act) {
    const { parcels, arrives } = deep.cable, all = told || opened.length > 2, top = Math.max(...parcels.map((x) => x.size));
    return [
      h('div', { className: 'mail' }, parcels.map((x, r) => { const open = told || opened.includes(r), empty = x.size < 1, w = d.tokens[x.at]; return [
        h('span', { className: w === d.answer ? 'answer' : '' }, word(w)),
        h('button', { type: 'button', className: `parcel ${open ? 'open' : ''} ${empty ? 'hollow' : ''}`, disabled: open, onclick: () => { const now = [...opened, r]; act.open(now); if (now.length > 2) found(); }, 'aria-label': t(`Open the parcel of ${word(w)}`, `Open het pakketje van ${word(w)}`) }, !open ? t('open', 'open') : empty ? t('almost empty', 'bijna leeg') : x.sent.filter(([w], i) => x.sent.findIndex(([v]) => v.toLowerCase() === w.toLowerCase()) === i).slice(0, 3).map(([v]) => h('b', { className: v === d.answer ? 'answer' : '' }, word(v)))),
        h('div', { className: `ticks ${w === d.answer ? 'answer' : ''}` }, Array.from({ length: x.wires }, () => h('i', {}))), h('small', {}, t(`${x.wires} wires`, `${x.wires} draden`))]; })),
      h('div', { className: `arrives ${all ? 'told' : ''}` }, h('span', {}, t(`arrives at “${word(d.tokens.at(-1))}”`, `komt aan bij “${word(d.tokens.at(-1))}”`)), h('p', {}, all ? arrives.filter(([w], i) => arrives.findIndex(([v]) => v.toLowerCase() === w.toLowerCase()) === i).map(([w, v]) => h('b', { style: `--a:${v / arrives[0][1]}`, className: w === d.answer ? 'answer' : '' }, word(w))) : '…')),
      all && h('p', { className: 'route' }, t('In short: ', 'In het kort: '), h('b', {}, 'query × key → softmax → × value'), t(', added up.', ', opgeteld.')),
    ];
  },
  // Where a key comes from: a row times a fixed table. Four of its 64 lines, six of its 768 columns (three on a phone); your browser does the whole sum.
  // Every word you send through leaves its key in a column of its own: one table, all the words.
  tables(d, deep, { pick, tried, line = 0, found, told, deeper }, act) {
    const noun = d.tokens.indexOf(d.answer), j = pick ?? noun, been = [...new Set([...(tried ?? [noun]), j])], c = deep.cable, box = h('div', { className: 'corner' }); c.all ??= new Int16Array(bytes(c.rows).buffer);
    loadTables().then(({ w, scale, base }) => {
      const lines = strongest(c.q).slice(0, 4), row = (i) => c.all.subarray(i * 768, (i + 1) * 768), at = (o, col) => w[o * 768 + col] * scale;
      // The columns that differ most between these words, weighed by the table: chosen once, for all of them.
      c.cols ??= Array.from({ length: 768 }, (_, col) => { const v = five(d).map((i) => row(i)[col] * c.scale), mean = v.reduce((a, b) => a + b) / 5; return [Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0)) * lines.reduce((s, o) => s + Math.abs(at(o, col)), 0), col]; }).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([, col]) => col).sort((a, b) => a - b);
      const cols = c.cols.slice(0, matchMedia('(max-width: 46rem)').matches ? 3 : 6), mine = row(j), seen = cols.map((col) => mine[col] * c.scale);
      const key = (i) => lines.map((o) => { const r = row(i); let sum = base[o]; for (let col = 0; col < 768; col++) sum += r[col] * c.scale * at(o, col); return sum; }), keys = new Map(been.map((i) => [i, key(i)])), out = keys.get(j);
      const o = lines[line], parts = cols.map((col, i) => seen[i] * at(o, col)), other = out[line] - parts.reduce((a, b) => a + b);
      box.replaceChildren(...[
        role(word(d.tokens[j]), t('goes in: 768 numbers', 'gaat erin: 768 getallen'), 'in'), cells(seen, Math.max(...seen.map(Math.abs)), 1, 'moves'), h('em', {}, '…'),
        five(d).map((i) => h('span', { className: `whose ${i === j ? 'now' : ''} ${i === noun ? 'answer' : ''}` }, word(d.tokens[i]), h('small', {}, 'key'))),
        lines.map((l, r) => [r ? h('i', {}) : role(t('the table', 'de tabel'), t('always the same', 'altijd hetzelfde'), 'fixed'), cells(cols.map((col) => at(l, col)), 0.45, 2, `still ${r === line ? 'lit' : ''}`).map((el) => aim(el, r)), h('em', {}, '…'),
          five(d).map((i) => { const v = keys.get(i)?.[r];
            return i === j ? aim(h(deeper ? 'button' : 'b', { ...(deeper && { type: 'button', 'aria-pressed': String(r === line) }), className: `num moves key ${r === line ? 'lit' : ''} ${v < 0 ? 'down' : ''}`, style: tint(v, 5) }, num(v)), r)
              : h('b', { className: `num key kept ${v == null ? 'empty' : v < 0 ? 'down' : ''}`, onclick: () => send(i), ...(v != null && { style: tint(v, 5) }) }, v == null ? '' : num(v)); })]),
      ].flat(3));
      say.replaceChildren(t('Marked line × what goes in: ', 'Gemarkeerde regel × wat erin gaat: '), parts.map((v, i) => `${i ? (v < 0 ? ' − ' : ' + ') : v < 0 ? '−' : ''}${num(Math.abs(v), 2)}`).join(''), t(` + the other ${768 - cols.length} (${signed(other - base[o], 2)}) + a fixed number (${signed(base[o], 2)}) = `, ` + de andere ${768 - cols.length} (${signed(other - base[o], 2)}) + een vast getal (${signed(base[o], 2)}) = `), h('b', {}, num(out[line])));
    }).catch(() => box.replaceChildren(h('p', {}, t('The table could not be fetched.', 'De tabel kon niet worden opgehaald.'))));
    const say = h('p', { className: 'sumline' }), aim = (el, r) => { if (deeper) { el.onclick = () => act.line(r); el.onmouseenter = () => r !== line && act.line(r); } return el; };
    const send = (i) => { const all = [...new Set([...been, i])]; act.pick(i, { tried: all }); if (all.length > 2) found(); };
    return [tiles(d, five(d), j, send), h('div', { className: 'through' }, box, h('span', { className: 'label' }, t('comes out: a key for every word', 'komt eruit: een key voor elk woord'))), say];
  },
  // Every question times every key.
  grid(d, deep, { told, found, since }) {
    const n = d.tokens.length, raw = score(deep, n), all = Array.from({ length: n }, (_, i) => shares(deep, n, i)), noun = d.tokens.indexOf(d.answer);
    const title = h('p', { className: 'cell' }), tell = (i, j) => { title.replaceChildren(...(j > i ? [t(`${word(d.tokens[i])} cannot see ${word(d.tokens[j])}: it comes later.`, `${word(d.tokens[i])} kan ${word(d.tokens[j])} niet zien: dat komt later.`)] : [t(`${word(d.tokens[i])} asks, ${word(d.tokens[j])} answers`, `${word(d.tokens[i])} vraagt, ${word(d.tokens[j])} antwoordt`), h('b', {}, t(`${num(all[i][j] * 100, 0)} wires`, `${num(all[i][j] * 100, 0)} draden`))])); };
    const canvas = h('canvas', { className: 'matrix', role: 'img', 'aria-label': t('Grid: every row is a word that asks, every column a word that answers', 'Rooster: elke rij is een woord dat vraagt, elke kolom een woord dat antwoordt') });
    grid(canvas, d.tokens, raw, (i, j) => all[i][j] ?? 0, { full: told, shares: true, at: [n - 1, noun], born: since, point: tell }); tell(n - 1, noun);
    const go = !told && button(t('Let every word ask', 'Laat elk woord vragen'), found); if (go) go.classList.add('go');
    return [h('div', { className: 'beside' }, canvas, h('div', {}, title, told ? h('p', {}, t(`${n} × ${n} cells. Choose a cell.`, `${n} × ${n} vakjes. Kies een vakje.`)) : go))];
  },
  // The odds themselves, as 100 columns of code. Chance picks one.
  fall(d, deep, { drawn = null, since, cut }, act) {
    if (cut) deep = deep.cut;
    const g = groups(deep.columns), all = g.flatMap((k) => k.rest ?? Array(k.n).fill(k.w)), odds = Object.fromEntries(deep.logits.map(([w, v]) => [w, Math.exp(v - deep.logsum)])), canvas = h('canvas', { className: 'fall', role: 'img', 'aria-label': deep.logits.slice(0, 5).map(([w]) => `${word(w)} ${percent(odds[w])}`).join(', ') });
    fall(canvas, deep.columns, d.answer, { born: since, lit: drawn });
    return [canvas, names(g, d.answer, (w) => percent(odds[w]), '%'), luck(d, all, drawn, act, t('The odds for the next word: one column is 1%.', 'De kansen voor het volgende woord: één kolom is 1%.'))];
  },
  // The same columns with the temperature, the knob of the first wall.
  exit(d, deep, { drawn = null, since, heat = 1, found, after = null }, act) {
    const pull = (all) => (at) => { const w = all[at]; act.draw(at); found?.(); act.further(w); };
    if (after) { // the drawn piece is in the sentence; these are the odds behind it
      const run = after.run, g = groups(run.columns), odds = Object.fromEntries(run.top), canvas = h('canvas', { className: 'fall', role: 'img', 'aria-label': run.top.slice(0, 5).map(([w, p]) => `${word(w)} ${percent(p)}`).join(', ') }); fall(canvas, run.columns, null, { born: since });
      return [canvas, names(g, null, (w) => (odds[w] ? percent(odds[w]) : ''), '%'), h('div', { className: 'chance' }, h('p', {}, t('Chance picked ', 'Het lot koos '), h('b', { className: 'answer' }, word(after.piece)), t('. Now the odds for the piece after it.', '. Nu de kansen voor het stukje erna.')), button(t('Take it back', 'Haal het weg'), act.again))];
    }
    const best = deep.logits[0][1], share = (behind) => Math.exp(-behind / heat), list = deep.logits.map(([w, v]) => [w, share(best - v)]), others = deep.others.reduce((s, n, i) => s + n * share((i + 0.5) / 20), 0);
    const sum = list.reduce((s, [, v]) => s + v, others), known = new Set(list.map(([w]) => w)), spare = deep.columns.filter((w) => !known.has(w)), count = [...list.map(([w, v]) => [w, v / sum * 100]), [null, others / sum * 100]].map(([w, v]) => [w, Math.floor(v), v % 1]);
    let left = 100 - count.reduce((s, [, c]) => s + c, 0); for (const c of [...count].sort((a, b) => b[2] - a[2])) if (left-- > 0) c[1]++;
    const columns = count.flatMap(([w, c]) => Array.from({ length: c }, (_, i) => w ?? spare[i % spare.length])), g = groups(columns), all = g.flatMap((k) => k.rest ?? Array(k.n).fill(k.w)), odds = Object.fromEntries(list.map(([w, v]) => [w, v / sum]));
    const canvas = h('canvas', { className: 'fall', role: 'img', 'aria-label': list.slice(0, 5).map(([w]) => `${word(w)} ${percent(odds[w])}`).join(', ') }); fall(canvas, columns, d.answer, { born: since, lit: drawn });
    return [canvas, names(g, d.answer, (w) => percent(odds[w]), '%'),
      h('label', { className: 'heat' }, h('span', { className: 'name' }, t('Temperature', 'Temperatuur'), ' ', h('output', {}, num(heat, 2))), h('span', { className: 'end' }, t('Careful', 'Voorzichtig')), h('input', { type: 'range', ...HEAT, value: heat, 'aria-label': t('Temperature', 'Temperatuur'), oninput: (ev) => act.heat(+ev.target.value) }), h('span', { className: 'end' }, t('Wild', 'Wild'))),
      luck(d, all, drawn, { draw: pull(all) }, t('One column is 1%.', 'Eén kolom is 1%.'))];
  },
  // A piece of text becomes 768 numbers, plus 768 for its place.
  pieces(d, deep, { from }, act) {
    const at = (list, i) => list.subarray(i * 768, i * 768 + 768), a = at(deep.embed, from), b = at(deep.place, from);
    return [
      h('div', { className: 'row pieces' }, d.tokens.map((w, i) => h('button', { type: 'button', 'aria-pressed': String(i === from), onclick: () => act.from(i) }, word(w), h('small', {}, `${t('no.', 'nr.')} ${deep.ids[i]}`)))),
      h('div', { className: 'sum' }, lights(a, t(`what “${word(d.tokens[from])}” is`, `wat “${word(d.tokens[from])}” is`)), '+', lights(b, t(`place ${from + 1} in the text`, `plek ${from + 1} in de tekst`)), '=', lights(a.map((v, i) => Math.max(-127, Math.min(127, v + b[i]))), t('start of the stream', 'begin van de stroom'))),
      h('p', {}, t(`Every piece has a fixed number in a list of 50,257, and with that number comes a row of 768 learned numbers. ${d.neighbours[from].length ? `Close to “${word(d.tokens[from])}”: ${d.neighbours[from].join(', ')}.` : ''}`, `Elk stukje heeft een vast nummer in een lijst van 50.257, en bij dat nummer hoort een rij van 768 geleerde getallen. ${d.neighbours[from].length ? `Dicht bij “${word(d.tokens[from])}” liggen: ${d.neighbours[from].join(', ')}.` : ''}`)),
    ];
  },
  // One prediction as a sum of what every part wrote.
  sum(d, deep, state, act) {
    const list = Object.entries(deep.parts).map(([id, [x, y]]) => [id, x - y]), top = Math.max(...list.map(([, v]) => Math.abs(v))), total = list.reduce((s, [, v]) => s + v, 0);
    const name = (id) => ({ token: t('word', 'stukje'), place: t('place', 'plek'), base: t('fixed', 'vast') })[id] ?? +id.slice(1) + 1;
    return [
      h('p', {}, h('b', {}, t(`For “${word(d.answer)}” or for “${word(deep.rival)}”?`, `Voor “${word(d.answer)}” of voor “${word(deep.rival)}”?`)), t(' Up pushes towards the first, down towards the second. Total: ', ` Omhoog duwt naar het eerste, omlaag naar het tweede. Stand: `), h('b', { className: 'total' }, signed(total, 2))),
      h('div', { className: 'bridge', style: `--n:${list.length}` }, list.map(([id, v]) => h(/^[am]\d/.test(id) ? 'button' : 'span', { className: id[0] === 'a' ? 'a' : /^m\d/.test(id) ? 'm' : 'o', title: `${signed(v, 2)}`, onmouseenter: () => act.point(id), onmouseleave: () => act.point(null),
        ...(/^[am]\d/.test(id) && { type: 'button', onclick: () => act.inspect(id) }) }, h('i', { style: `--v:${v / top}` }), h('em', {}, Math.abs(v) > top * 0.12 ? signed(v) : ''), h('small', {}, name(id))))),
      h('p', {}, t(`All together: ${signed(total, 2)}. That makes “${word(d.answer)}” e`, `Alles bij elkaar: ${signed(total, 2)}. Dat maakt “${word(d.answer)}” e`), h('sup', {}, num(total, 2)), t(` = ${num(Math.exp(total), total > 3 ? 0 : 1)} times as likely as “${word(deep.rival)}”. Every bar is the direct effect. Help for later rings is in their bar. The final scaling of the stream is held fixed here.`, ` = ${num(Math.exp(total), total > 3 ? 0 : 1)} keer zo waarschijnlijk als “${word(deep.rival)}”. Elke balk is het directe effect. Hulp aan latere ringen zit in hún balk. De eindschaling van de stroom staat hier vast.`)),
    ];
  },
  // One head, from question to answer.
  attend(d, deep, { focus, head, from, step = 0 }, act) {
    const b = +focus.slice(1), n = d.tokens.length, raw = (to) => deep.scores[((b * 12 + head) * n + from) * n + to] / 100, w = d.look(b, head, from), last = from === n - 1, wrote = deep.heads[b * 12 + head];
    const SAY = [
      t(`“${word(d.tokens[from])}” asks a question of 64 numbers, the query. Every piece has a key of 64 numbers. Multiply them pair by pair and add up: the better they fit, the higher the score.`, `“${word(d.tokens[from])}” stelt een vraag van 64 getallen, de query. Elk stukje heeft een key van 64 getallen. Vermenigvuldig ze paarsgewijs en tel op: hoe beter ze passen, hoe hoger de score.`),
      t('Divide by 8, the square root of 64. Without this step the scores get so large that almost all attention lands on one piece.', 'Deel door 8, de wortel van 64. Zonder die stap worden de scores zo groot dat bijna alle aandacht op één stukje valt.'),
      last ? t('What comes later does not count. This is the last piece, so nothing is dropped here. Choose an earlier piece and you see the future shut.', 'Wat later komt, telt niet mee. Dit is het laatste stukje, dus hier valt niets af. Kies een eerder stukje en je ziet de toekomst dichtgaan.') : t('What comes later does not count: those scores become minus infinity. That way the model cannot peek.', 'Wat later komt, telt niet mee: die scores worden min oneindig. Zo kan het model niet spieken.'),
      t('Softmax turns them into shares that add up to 100%. A few points of difference in score become a big difference in attention.', 'Softmax maakt er aandelen van die samen 100% zijn. Een paar punten verschil in score wordt een groot verschil in aandacht.'),
      last ? t('Every piece delivers a value of 64 numbers, weighted by that share. Their sum, translated to 768 numbers, is added to the stream. Compare that with the word list, and this head pushes like this:', 'Elk stukje levert een value van 64 getallen, gewogen met dat aandeel. Hun som, vertaald naar 768 getallen, komt bij de stroom. Vergelijk je dat met de woordenlijst, dan duwt deze kop zo:') : t('Every piece delivers a value, weighted by its share. The sum is added to the stream. Choose the last piece to see which words it pushes up.', 'Elk stukje levert een value, gewogen met zijn aandeel. De som komt bij de stroom. Kies het laatste stukje om te zien welke woorden die omhoogduwt.'),
    ];
    const cell = (to) => {
      const later = to > from;
      if (later && step >= 2) return '−∞';
      return step === 0 ? num(raw(to) * 8, 0) : step < 3 ? num(raw(to)) : percent(w[to]);
    };
    return [
      h('div', { className: 'steps5', role: 'group', 'aria-label': t('Step', 'Stap') }, ['Query × key', t('Divide by 8', 'Delen door 8'), t('Shut the future', 'Toekomst dicht'), 'Softmax', t('Write', 'Schrijven')].map((t, i) => button(`${i + 1}. ${t}`, () => act.step(i), i === step))),
      h('div', { className: 'row cells', style: `--n:${n}` }, d.tokens.map((piece, to) => h('button', { type: 'button', className: `${to === from ? 'from' : ''} ${to > from && step >= 2 ? 'shut' : ''}`, onclick: () => act.from(to), title: t('Look from this piece', 'Kijk vanaf dit stukje') },
        h('span', {}, word(piece)), h('b', {}, cell(to)), h('i', { style: `--v:${to > from && step >= 2 ? 0 : step < 3 ? Math.max(0, Math.min(1, (raw(to) + 4) / 12)) : w[to]}` })))),
      h('p', {}, SAY[step]),
      step === 4 && last && h('div', { className: 'writes' }, h('p', {}, t('Up: ', 'Omhoog: '), wrote.up.map(([t, v]) => h('b', {}, `${t} ${signed(v)} `))), h('p', { className: 'down' }, t('Down: ', 'Omlaag: '), wrote.down.map(([t, v]) => h('b', {}, `${t} ${signed(v)} `))),
        h('p', {}, t('The answer itself: ', 'Het antwoord zelf: '), h('b', {}, `${word(d.answer)} ${signed(wrote.own)}`), h('small', {}, t(`Whole words only, in points of score compared with the average piece.${Math.abs(wrote.own) < 0.5 ? ' This head hardly writes the answer itself. It can still help a later ring.' : ''}`, `Alleen hele woorden, in punten score vergeleken met het gemiddelde stukje.${Math.abs(wrote.own) < 0.5 ? ' Deze kop schrijft het antwoord zelf nauwelijks op. Hij kan nog wel een latere ring helpen.' : ''}`)))),
    ];
  },
  // What a red ring knows: neurons that notice something and then write something.
  neurons(d, deep, { focus }) {
    const b = +focus.slice(1), list = deep.neurons.filter((x) => x.block === b), top = Math.max(...list.map((x) => x.act));
    return [
      h('div', { className: 'flow3' }, h('span', {}, h('b', {}, '768'), t('numbers in', 'getallen erin')), h('span', {}, h('b', {}, '3072'), t('neurons measure', 'neuronen meten')), h('span', {}, h('b', {}, `${d.active[b]}`), t('switch on', 'gaan aan')), h('span', {}, h('b', {}, '768'), t('numbers added', 'getallen erbij'))),
      h('table', {}, h('thead', {}, h('tr', {}, ['Neuron', t('How strongly on', 'Hoe hard aan'), t('Pushes up', 'Duwt omhoog'), t('Pushes down', 'Duwt omlaag')].map((t) => h('th', {}, t)))), h('tbody', {}, list.slice(0, 4).map((x) => h('tr', {},
        h('td', {}, x.id), h('td', {}, h('i', { style: `--v:${x.act / top}` }), num(x.act)), h('td', {}, x.up.slice(0, 3).map(([w]) => word(w)).join(', ')), h('td', {}, x.down.slice(0, 3).map(([w]) => word(w)).join(', ')))))),
      h('p', {}, t('Every neuron measures whether a pattern is in the stream. The harder it switches on, the more strongly it adds its own fixed row of 768 numbers. Often we cannot read that row: one neuron usually does several things at once.', 'Elk neuron meet of een patroon in de stroom zit. Hoe harder het aangaat, hoe sterker het zijn eigen vaste rij van 768 getallen erbij schrijft. Vaak is die rij voor ons niet te lezen: één neuron doet meestal meer dingen door elkaar.')),
    ];
  },
  // From the end of the stream to odds. The slider is the same knob as on the first wall.
  softmax(d, deep, { heat = 1 }, act) {
    // The best twelve one by one, all the others counted per twentieth of a point behind: together all 50,257.
    const list = deep.logits.slice(0, 6), best = deep.logits[0][1], share = (behind) => Math.exp(-behind / heat);
    const sum = deep.logits.reduce((s, [, v]) => s + share(best - v), 0) + deep.others.reduce((s, n, i) => s + n * share((i + 0.5) / 20), 0);
    const e = list.map(([, v]) => share(best - v));
    return [
      h('table', { className: 'exit' }, h('thead', {}, h('tr', {}, [t('Piece', 'Stukje'), 'Score', t('Behind no. 1', 'Achter op nr. 1'), t(`e to the power (difference ÷ ${num(heat, 2)})`, `e tot de macht (verschil ÷ ${num(heat, 2)})`), t('Share', 'Aandeel')].map((t) => h('th', {}, t)))), h('tbody', {}, list.map(([w, v], i) => h('tr', { className: w === d.answer ? 'answer' : '' },
        h('td', {}, word(w)), h('td', {}, num(v)), h('td', {}, num(v - best)), h('td', {}, num(e[i], 3)), h('td', {}, h('i', { style: `--v:${e[i] / sum}` }), percent(e[i] / sum)))))),
      h('label', { className: 'slider' }, h('span', {}, t('Temperature', 'Temperatuur')), h('output', {}, num(heat, 2)), h('input', { type: 'range', ...HEAT, value: heat, oninput: (ev) => act.heat(+ev.target.value) })),
      h('p', {}, t('The score is the scaled stream times that piece’s row in the word list. It is the same list as at the entrance. The share is the value before it, divided by the sum over all 50,257.', 'De score is de geschaalde stroom keer de rij van dat stukje uit de woordenlijst. Het is dezelfde lijst als bij de ingang. Het aandeel is de waarde ervoor, gedeeld door de som van alle 50.257.')),
    ];
  },
  // Why old pieces need not be worked out again.
  memory(d, deep, { focus, head, grown = 6, cache = true }, act) {
    const n = d.tokens.length, b = focus?.[0] === 'a' ? +focus.slice(1) : 4, m = Math.min(grown, n);
    return [
      h('div', { className: 'steps5' }, button(t('One more piece', 'Eén stukje erbij'), () => act.grown(m >= n ? 2 : m + 1)), button(t('With memory', 'Met geheugen'), () => act.cache(true), cache), button(t('Without', 'Zonder'), () => act.cache(false), !cache), button(t('Play', 'Speel af'), act.play)),
      h('div', { className: 'beside' },
      h('div', { className: 'grid', style: `--n:${n}` }, d.tokens.map((t, r) => [h('span', {}, r < m ? word(t) : ''), d.tokens.map((_, c) => h('i', { className: r >= m ? 'later' : c > r ? 'shut' : r === m - 1 || !cache ? 'new' : 'old', style: `--w:${r < m && c <= r ? 0.18 + 0.82 * d.look(b, head, r)[c] : 0}` }))])),
      h('div', {},
      h('div', { className: 'work' }, [[t('With memory', 'Met geheugen'), m, cache], [t('Without', 'Zonder'), m * (m + 1) / 2, !cache]].map(([name, v, on]) => [h('span', { className: on ? 'on' : '' }, name), h('i', { className: on ? 'on' : '', style: `--v:${v / (n * (n + 1) / 2)}` }), h('b', {}, `${v}`)]),
        h('small', {}, t(`times a piece worked out, after ${m} pieces`, `keer een stukje doorgerekend, na ${m} stukjes`))),
      h('p', {}, h('b', {}, cache ? t(`Worked out now: 1 piece. Kept: ${m - 1}.`, `Nu berekend: 1 stukje. Bewaard: ${m - 1}.`) : t(`Worked out now: all ${m} pieces, again.`, `Nu berekend: alle ${m} stukjes, opnieuw.`)), t(' A piece only looks back. So when something is added behind it, nothing changes for the old pieces, and you can keep their keys and values. That is called a KV cache. We checked: the old numbers stay the same.', ' Een stukje kijkt alleen terug. Komt er iets achteraan, dan verandert er voor de oude stukjes dus niets, en kun je hun keys en values bewaren. Dat heet een KV-cache. We hebben het nagemeten: de oude getallen blijven gelijk.')))),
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
    pick: (i, more) => change({ pick: i, ...more }), open: (opened) => change({ opened }), line: (line) => change({ line }),
    draw: (at) => change({ drawn: at }),
    // The drawn piece joins the sentence, the machine runs, and the columns become the odds for the piece after it.
    further: async (piece) => {
      const mine = ++playing, [run] = await Promise.all([loadNext(held.name).then((all) => all[piece]).catch(() => null), new Promise((r) => setTimeout(r, 1300))]);
      if (mine !== playing || kind !== 'exit' || !run) return;
      set({ tail: piece }, { replay: true }); change({ after: { piece, run }, drawn: null, since: performance.now() });
    },
    again: () => { playing++; set({ tail: null }); change({ after: null, drawn: null, since: performance.now() }); },
    step: (i) => change({ step: i }), heat: (v) => { playing++; change({ heat: v, drawn: null }); }, grown: (v) => { playing++; change({ grown: v }); }, cache: (v) => change({ cache: v }),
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
    const at = [...element.querySelectorAll('button')].indexOf(document.activeElement), count = element.querySelectorAll('button').length;
    const parts = SHEETS[kind](d, deep, { ...state, ...local }, act).filter(Boolean);
    if (sliding) { [...element.children].forEach((el, i) => el.contains(slider) ? el.querySelector('output')?.replaceWith(parts[i].querySelector('output')) : el.replaceWith(parts[i])); return; } // keep the slider under the thumb
    const before = [...element.querySelectorAll('i[style*="--v"]')].map((i) => getComputedStyle(i).getPropertyValue('--v'));
    element.replaceChildren(...parts);
    const now = [...element.querySelectorAll('i[style*="--v"]')];
    if (!calm.matches && kind !== 'sum' && before.length === now.length) now.forEach((i, n) => before[n] !== i.style.getPropertyValue('--v') && i.animate([{ '--v': before[n] }, { '--v': i.style.getPropertyValue('--v') }], { duration: 350, easing: 'ease-out' }));
    const row = element.querySelector('.cells'), here = row?.querySelector('.from'); // keep the piece you look from in sight
    if (here) row.scrollLeft = here.offsetLeft - row.offsetLeft - row.clientWidth + here.offsetWidth + 2;
    // The same button, or if yours is gone the next one to press, or Next.
    const again = element.querySelectorAll('button')[at];
    if (at >= 0) (again && !again.disabled && element.querySelectorAll('button').length === count ? again : element.querySelector('.parcel:not(:disabled)') ?? document.getElementById('next'))?.focus({ preventScroll: true });
  }
  return {
    element,
    async open(next, d, name, start = {}) {
      const mine = ++turn, same = kind === next && held?.name === name && held.at === start.at; // `at`: the stop or ring it belongs to
      if (!next || !name) { kind = null; held = null; element.hidden = true; element.replaceChildren(); return; }
      const deep = await loadDeep(name).catch(() => null);
      if (!deep && mine === turn) { kind = held = null; element.hidden = false; element.dataset.kind = ''; element.replaceChildren(h('p', {}, t('The sum could not be fetched. ', 'De som kon niet worden opgehaald. ')), button(t('Try again', 'Probeer het nog eens'), () => this.open(next, d, name, start))); }
      if (!deep || mine !== turn) return;
      kind = next; held = { d, deep, name, at: start.at }; if (!same) local = { ...start, since: performance.now() }; else { if (start.told && !local.told && kind !== 'exit') local.since = performance.now(); Object.assign(local, { told: start.told, deeper: start.deeper, found: start.found }); }
      element.hidden = false; element.dataset.kind = kind;
      if (!same) element.replaceChildren();
      if (same && kind === 'sum') return; // it is already there, perhaps still adding up
      draw();
      if (!same && kind === 'sum') addUp();
    },
  };
}
