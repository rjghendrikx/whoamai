// The card: the tour, the part you picked, and the workbench. What follows the machine (#live) redraws on its own, so sliders survive a drag.
import { PROMPTS, NAMES, word, percent, stretches, partName } from './data.js';
import { STOPS, FAULTS } from './story.js';
import { live, startLive, readSentence, draw, canAnswer, LONGEST } from './engine.js';

const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in el && k !== 'style' && k !== 'list' ? (el[k] = v) : el.setAttribute(k, v);
  el.append(...children.flat(2).filter((c) => c != null && c !== false));
  return el;
};
const p = (text, className = '') => h('p', { className }, text);
const button = (text, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, text);
const ABOUT = {
  input: ['Invoer', 'Hier gaat de zin naar binnen.'],
  tokens: ['Stukjes en hun plek', 'Elk stukje tekst wordt een rij van 768 getallen. Stukjes die op elkaar lijken in gebruik, liggen dicht bij elkaar. Dit ligt er het dichtst bij:'],
  position: ['Volgorde', 'Voor elk van de 1024 plekken in een tekst leerde het model zelf een rij getallen. Platgedrukt naar drie dimensies vormen ze deze spiraal. Niemand heeft die getekend.'],
  output: ['Kansen', 'Het eindresultaat wordt vergeleken met alle 50.257 stukjes die het model kent. Dit zijn de vijf beste.'],
  screen: ['Uitvoer', 'Het gekozen stukje komt achter de zin, en de volgende ronde begint.'],
};
const capital = (s) => s.replace(/^./, (c) => c.toUpperCase());
export const nameOf = (id) => ABOUT[id]?.[0] ?? capital(partName(id));

export function createCard({ state, set, shown, enter, sheet, cheer }) {
  let sliding = false, reading = 0;
  const element = document.getElementById('card');
  let stop = 0, answer = null, view = 'tour', part = null; // view: 'tour' or 'part'
  let deeper = false, fault = null, tried = null, proof = null, typed = '', problem = '', heat = 1;
  const here = () => STOPS[stop], prompt = () => state.sentence ?? PROMPTS[state.prompt], waiting = () => !!here().ask && answer === null;

  const answers = {}; // what the visitor guessed, so going back shows it again
  let moved = 0;
  // The head and the piece this stop is about.
  const home = () => ({ head: here().head ?? state.head, from: here().from ?? PROMPTS[here().prompt].tokens.length - 1 });
  function go(i) {
    const from = stop; moved = performance.now();
    stop = i; reading++; sliding = false; tried = proof = part = null; view = 'tour'; problem = ''; answer = answers[i] ?? null;
    const s = here();
    fault = s.fault ? { ring: FAULTS[0], found: false } : null;
    set({ open: !s.closed, prompt: s.prompt, sentence: null, focus: s.focus ?? null, out: {}, hidden: fault?.ring ?? null, hint: null, guess: !!s.guess, upto: null,
      veiled: waiting() && !s.shown, ...home(), hold: !!s.closed, swap: s.swap ? s.cable : null, cabled: false, quiet: !!s.swap, ...(answer !== null && s.then) }, { replay: true });
    element.scrollTop = 0;
    if (s.closed) enter(from === 1);
  }
  // Seventeen marks, a gap between chapters; click one to go there.
  const chapters = () => h('nav', { className: 'chapters', 'aria-label': 'Voortgang' }, STOPS.slice(1).map((s, i) => h('button', { type: 'button', title: `${s.part}: ${s.title}`, 'aria-label': `${i + 1}. ${s.title}`,
    className: `${i + 1 < stop ? 'done' : ''} ${i && STOPS[i].part !== s.part ? 'first' : ''}`, 'aria-current': i + 1 === stop ? 'step' : 'false', onclick: () => go(i + 1) })));
  const next = () => { if (performance.now() - moved > 400) go(Math.min(stop + 1, STOPS.length - 1)); }; // a double click is one step
  // First the guess: point at the question instead of giving it away.
  function nudge() { const box = element.querySelector('.options'); box?.scrollIntoView({ block: 'nearest' }); box?.animate([{ transform: 'none' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], 260); }
  // Put another word in the sentence; without a name it is the next one. And the cable that fetches it, which can be cut.
  function swapTo(w) {
    if (waiting()) return nudge();
    const all = here().swap; set({ prompt: w ?? all[(all.indexOf(state.prompt) + 1) % all.length], out: {}, focus: null, guess: true, cabled: true, quiet: false }, { replay: true });
  }
  const small = () => matchMedia('(max-width: 46rem)').matches;
  const cutting = () => { const s = here(), k = s.cable && `h${s.cable.join('.')}`, out = Object.keys(state.out); return out.length === 1 && out[0] === k; };
  function swaps({ swap, cable }) {
    const d = prompt(), noun = word(d.answer), cut = cutting(), run = shown(), wires = Math.round(d.look(...cable, d.tokens.length - 1)[d.tokens.indexOf(d.answer)] * 100);
    return [
      h('div', { className: 'swap', role: 'group', 'aria-label': 'Verwissel het woord' }, swap.map((w) => button(w, () => swapTo(w), { 'aria-pressed': w === state.prompt }))),
      ...(!state.cabled ? [] : [p(!cut ? `Dit is één kabel van honderd draden. ${wires} ervan liggen op ${noun}.` : run ? `Zonder kabel zakt ${noun} van ${percent(d.runs[''].p)} naar ${percent(run.p)}. Er zijn meer kabels, dus helemaal weg is het niet.` : ''),
      button(cut ? 'Sluit weer aan' : 'Knip de kabel', () => pulled(cut ? {} : { [`h${cable.join('.')}`]: 1 }), { className: 'do', id: 'cut' })]),
    ];
  }
  function inspect(id) {
    if (waiting()) return nudge();
    if (fault && !fault.found && !ABOUT[id]) return suspect(id);
    view = 'part'; part = id; set({ focus: id, veiled: false, hint: null }); element.scrollTop = 0;
  }
  // The visitor pulled something: `out` is the new set of parts that are out.
  function pulled(out, id) {
    if (waiting()) return nudge();
    if (id) part = id;
    set({ out, focus: null, guess: true, veiled: false, upto: null });
  }
  function suspect(ring) {
    if (!fault || fault.found) return;
    tried = ring; fault.found = ring === fault.ring; view = 'tour'; part = null;
    set({ focus: null, hint: ring, ...(fault.found && { hidden: null }) }, { replay: fault.found }); element.scrollTop = 0;
  }
  function newFault() {
    const rest = FAULTS.filter((f) => f !== fault.ring);
    fault = { ring: rest[Math.floor(Math.random() * rest.length)], found: false }; tried = null;
    set({ hidden: fault.ring, hint: null, out: {}, focus: null }, { replay: true });
  }

  // Pieces ------------------------------------------------------------------
  const bars = (run) => h('div', { className: 'bars' }, run.top.map(([w, q]) => [
    h('span', { className: w === prompt().answer ? 'answer' : '' }, word(w)), h('i', { style: `--p:${q}` }), h('span', {}, percent(q))]));
  const steps = (run, label) => h('ol', { className: 'steps', 'aria-label': label }, stretches(run).map((s) =>
    h('li', { className: s.w === prompt().answer ? 'answer' : '' }, h('span', {}, s.from === s.to ? s.from + 1 : `${s.from + 1}–${s.to + 1}`), word(s.w))));
  const slider = (label, value, oninput, max = 100, text = null) => h('label', { className: 'slider' }, h('span', {}, label), h('output', {}, text ?? ''),
    h('input', { type: 'range', min: 0, max, step: 1, value, onpointerdown: () => { sliding = true; }, oninput, onpointerup: () => { sliding = false; }, onchange: () => { sliding = false; render(); } }));

  // The same attention as in the ring, as shaded text. Click a word to read from there.
  function reader() {
    const seen = prompt().look(+state.focus.slice(1), state.head, state.from);
    return [
      state.sentence && h('div', { className: 'words', role: 'group', 'aria-label': 'Kijk vanaf dit stukje' }, prompt().tokens.map((t, i) =>
        button(word(t), () => set({ from: i }), { style: `--w:${seen[i]}`, 'aria-pressed': i === state.from }))),
      h('div', { className: 'heads', role: 'group', 'aria-label': 'Kop' }, Array.from({ length: 12 }, (_, i) =>
        button(i + 1, () => set({ head: i }), { 'aria-pressed': i === state.head, 'aria-label': `Kop ${i + 1}` }))),
    ];
  }
  // Take out the heads that look at the answer, one more at a time.
  const looked = (n) => Object.fromEntries(prompt().lookers.slice(0, n).map(([b, k]) => [`h${b}.${k}`, 1])), turned = () => { const n = Object.keys(state.out).length; return Object.keys(looked(n)).every((k) => state.out[k] === 1) ? n : -1; };
  function dial() {
    const out = turned();
    return h('div', { className: 'heads dial', role: 'group', 'aria-label': 'Aantal koppen eruit' }, Array.from({ length: 9 }, (_, n) =>
      button(n, () => pulled(looked(n)), { 'aria-pressed': n === out })));
  }
  function outcome() {
    if (cutting()) return [];
    const run = shown(), names = Object.keys(state.out).filter((k) => state.out[k] > 0.004);
    if (!run) return [];
    const base = prompt().runs[''], amount = names.length === 1 ? state.out[names[0]] : 1;
    const what = names.length > 1 ? `${names.length} onderdelen` : names.length ? partName(names[0]) : '';
    return [
      names.length > 0 && p(`${amount > 0.995 ? 'Zonder' : `${Math.round(amount * 100)}% weg:`} ${what}. ${word(prompt().answer)} gaat van ${percent(base.p)} naar ${percent(run.p)}.`, 'ask'),
      bars(run),
      names.length > 0 && !(here().dial && turned() > 0) && button(names.length > 1 ? 'Alles terug' : 'Zet terug', () => { view = 'tour'; pulled({}); if (here().focus) set({ focus: here().focus, ...home() }); }, { className: 'do' }),
    ];
  }
  // The same pull as in the machine, for thumbs and keyboards. It follows the ring that was pulled last.
  let levered = null;
  const lever = (ring) => { levered = ring; return slider(leverName(ring), Math.round((state.out[ring] ?? 0) * 100), (e) => pulled({ [levered]: e.target.value / 100 }, levered)); };
  const leverName = (ring) => `Trek aan ${partName(ring)}`;
  const LIVE = {
    scrub: () => slider('Licht in blok', state.upto ?? 11, (e) => set({ upto: +e.target.value }), 11, `${(state.upto ?? 11) + 1}`),
  };

  // Won: the answer is on top, and really rose. A broken machine can also put it on top by losing everything else.
  const wins = (s) => !!s.goal && Object.keys(state.out).length === 1 && shown()?.top[0][0] === prompt().answer && shown().p > prompt().runs[''].p;

  // Views -------------------------------------------------------------------
  function questions(s) {
    return [
      p(s.ask, 'ask'),
      h('div', { className: 'options' }, s.options.map((o, i) => (answer === null || i === s.right || i === answer) && button(o, () => {
        answer = answers[stop] = i; if (i === s.right) cheer(); set({ veiled: false, out: {}, ...s.then }, { replay: !!s.then }); element.scrollTop = 0;
      }, { disabled: answer !== null, className: answer === null ? '' : `${i === s.right ? 'right' : ''} ${i === answer ? 'picked' : ''}` }))),
      ...(waiting() ? [] : s.reveal.slice(0, deeper ? 9 : 1).map((t, i) => (i ? p(t) : h('p', {}, h('b', { className: 'verdict' }, answer === s.right ? 'Goed gezien. ' : 'Toch niet. '), t)))),
      s.swap && !waiting() && swaps(s),
    ];
  }
  function faulty() {
    const healthy = prompt().runs[''], block = (id) => +id.slice(1);
    const hint = !tried || fault.found ? null : block(tried) < block(fault.ring) ? 'Die is het niet. Tot daar zegt de machine nog wat ze hoort te zeggen. Zoek verder naar rechts.'
      : block(tried) > block(fault.ring) ? 'Die is het niet. Daarvoor ging het al mis. Zoek verder naar links.' : 'Je zit in het goede blok. Probeer de andere ring.';
    return fault.found ? [
      p(`Gevonden: ${partName(fault.ring)}. Terug op zijn plek zegt de machine weer ${word(prompt().answer)}.`, 'ask'),
      p('Onderzoekers vergelijken ook een gezonde en een zieke berekening. Daarna zetten ze stukken van de ene in de andere, om te zien wat het herstelt.'),
      button('Verstop een andere fout', newFault, { className: 'do' }), h('div', { id: 'live' }),
    ] : [hint && p(hint, 'ask'), p('Gezond', 'ask'), steps(healthy, 'Gezonde machine'), p('Deze machine', 'ask'), h('div', { id: 'live' })];
  }
  // Every ring as a button, for keyboards and thumbs.
  const rings = () => h('div', { className: 'rings', role: 'group', 'aria-label': 'Kies een ring' }, ['a', 'm'].map((k) => Array.from({ length: 12 }, (_, b) =>
    button(b + 1, () => inspect(`${k}${b}`), { className: k, 'aria-label': capital(partName(`${k}${b}`)), 'aria-pressed': state.hint === `${k}${b}` || !!state.out[`${k}${b}`] }))));
  function bench() {
    const type = async (e, longer) => {
      e?.preventDefault(); problem = '';
      const turn = ++reading;
      try {
        const sentence = await readSentence(longer ?? typed.trim());
        if (turn !== reading) return; // the visitor went on
        typed = sentence.text;
        set({ sentence, out: {}, focus: null, guess: true, upto: null }, { replay: true });
      } catch (err) { if (turn !== reading) return; problem = err.message === 'lang' ? `Dat is te lang. Houd het onder ${LONGEST} stukjes.` : err.message === 'leeg' ? 'Typ eerst een zin.' : 'Dat lukte niet. Probeer een andere zin.'; render(); }
    };
    const more = () => { const run = prompt().live && shown()?.scores ? shown() : null; if (run) type(null, prompt().text + draw(run, heat)); }, full = prompt().tokens.length >= LONGEST;
    return [
      h('select', { 'aria-label': 'Zin', onchange: (e) => { reading++; problem = typed = ''; set({ prompt: e.target.value, sentence: null, out: {}, focus: null, guess: true, upto: null }, { replay: true }); } },
        NAMES.map((n) => h('option', { value: n, selected: !state.sentence && n === state.prompt }, PROMPTS[n].text)), state.sentence && h('option', { selected: true }, state.sentence.text)),
      ...(live.status === 'ready' ? [
        h('form', { onsubmit: type }, h('input', { type: 'text', id: 'own', value: typed || state.sentence?.text || '', placeholder: 'Typ een Engelse zin', 'aria-label': 'Eigen zin', oninput: (e) => { typed = e.target.value; } }), h('button', { type: 'submit', className: 'do' }, 'Lees')),
        problem && p(problem, 'quiet'),
        prompt().live && h('div', { className: 'pull' }, button(full ? `Vol: ${LONGEST} stukjes` : 'Schrijf een stukje verder', more, { className: 'do', disabled: full })),
        prompt().live && slider('Temperatuur bij het verder schrijven', heat * 50, (e) => { heat = Math.max(0.1, e.target.value / 50); e.target.closest('label').querySelector('output').textContent = heat.toLocaleString('nl-NL'); }, 100, heat.toLocaleString('nl-NL')),
        prompt().tokens.some((t) => t.includes('\uFFFD')) && p('Zie je een �? Dat teken is over meer stukjes verdeeld. Elk los stukje is dan nog geen letter.', 'quiet'),
        p(`Het echte model rekent nu mee. Haal zoveel onderdelen weg als je wilt.${live.provider === 'wasm' ? ' Zonder grafische versnelling gaat dat wat trager.' : ''}`, 'quiet'),
      ] : live.status === 'loading' ? [h('progress', { value: live.progress, max: 1, 'aria-label': 'Model laden' }), p(live.progress < 1 ? `GPT-2 wordt opgehaald: ${Math.round(live.progress * 100)}%` : 'GPT-2 wordt gestart', 'quiet')]
        : [p('Zelf typen, en meer dan één onderdeel tegelijk weghalen? Daarvoor haalt je browser het echte model op: 190 MB, eenmalig.', 'quiet'),
          live.status === 'failed' && p('Het ophalen lukte niet. Controleer je verbinding en probeer het nog eens.', 'ask'),
          button('Haal GPT-2 op', () => startLive(render), { className: 'do', id: 'fetch' })]),
      rings(), h('div', { id: 'live' }),
    ];
  }
  function tour() {
    const s = here(), last = stop === STOPS.length - 1, won = wins(s);
    return [
      stop > 0 && chapters(),
      h('h1', {}, s.title),
      ...((s.ask && !waiting()) || won || fault?.found || (s.fault && tried) || (s.evidence && proof !== null) ? [] : s.text.map((t) => p(t))), // read by now; make room for the answer
      ...(s.ask ? questions(s) : []),
      ...(s.evidence ? [h('div', { className: 'options' }, s.evidence.map(([claim], i) => button(claim, () => { proof = i; render(); }, { 'aria-pressed': proof === i }))), proof !== null && p(s.evidence[proof][1])] : []),
      ...(s.fault ? faulty() : []),
      (s.goal || (s.fault && !fault.found)) && rings(),
      ...(s.bench ? bench() : []),
      won && [p(s.solved, 'ask'), p(shown().p > 0.485 ? `${word(prompt().answer)} staat op ${percent(shown().p)}. Van alle losse onderdelen helpt er bij ons geen meer dan dit.`
        : `${word(prompt().answer)} staat op ${percent(shown().p)}. Met één andere ingreep haal je ${percent(prompt().runs['h10.7'].p)}. Zet terug en zoek de kop die namen omlaag duwt.`)],
      ...(waiting() || s.fault || s.bench || s.evidence ? [] : [
        deeper && state.focus?.[0] === 'a' && s.sheet !== 'memory' && reader(),
        s.dial && dial(),
        s.pull && lever(!part || part[0] === 'h' || ABOUT[part] ? s.pull : part),
        h('div', { id: 'live' }),
      ]),
      s.ask && !waiting() && button(deeper ? 'Minder diep' : 'Dieper', () => { deeper = !deeper; render(); if (deeper && small()) (element.contains(sheet.element) && !sheet.element.hidden ? sheet.element : element.querySelector('#deeper')).scrollIntoView({ behavior: 'smooth', block: 'start' }); }, { className: 'do', id: 'deeper', 'aria-expanded': deeper }),
      h('div', { className: 'nav' },
        h('span', { className: 'count' }, stop ? s.part : ''),
        stop > 0 && button('Terug', () => go(stop - 1)),
        last ? button('Begin opnieuw', () => { for (const k in answers) delete answers[k]; go(0); }, { className: 'main' }) : button(s.next ?? 'Verder', next, { className: 'main', id: 'next' })),
    ];
  }
  function detail() {
    const d = prompt(), about = ABOUT[part], ring = part[0] === 'h' ? `a${part.slice(1).split('.')[0]}` : part, attention = ring[0] === 'a', one = `h${ring.slice(1)}.${state.head}`;
    const change = (name, amount) => {
      const together = { ...state.out, [name]: amount };
      pulled(canAnswer(prompt(), together) ? together : { [name]: amount }, part);
    };
    return [
      h('h1', {}, nameOf(part)),
      p(about ? about[1] : attention ? 'Twaalf koppen halen informatie op bij eerdere stukjes. Kies een kop en een stukje. Haal hem weg en je ziet of het antwoord hem nodig heeft. Gebeurt er niets, dan kan een andere kop het hebben overgenomen.'
        : `Deze ring verwerkt wat er is opgehaald. Er zitten 3072 neuronen in; ${d.active[+ring.slice(1)]} daarvan gaan aan bij het laatste stukje van deze zin.`),
      (state.sentence || Object.keys(state.out).length > 0) && !about && p(state.sentence ? 'De losse sommen zijn er alleen voor de zinnen uit de lijst. Kijken en weghalen werkt hier wel.' : 'De som geldt voor de hele machine. Zet alles terug om hem te zien.', 'quiet'),
      ...(state.focus && attention && !about ? reader() : []),
      ...(part === 'tokens' ? d.tokens.map((t, i) => [t, i]).filter(([t]) => word(t).length > 2).slice(0, 6).map(([t, i]) => p(`${word(t)}: ${d.neighbours[i].join(', ')}`, 'quiet')) : []),
      !about && part[0] !== 'h' && slider('Hoe ver eruit', Math.round((state.out[ring] ?? 0) * 100), (e) => change(ring, e.target.value / 100)),
      !about && attention && state.focus && button(`Haal alleen kop ${state.head + 1} eruit`, () => { part = one; change(one, 1); }, { className: 'do', id: 'onehead' }),
      h('div', { id: 'live' }),
      h('div', { className: 'nav' }, h('span', { className: 'count' }), button('Terug naar het verhaal', () => { view = 'tour'; const s = here(); set({ focus: s.focus && !Object.keys(state.out).length ? s.focus : null, ...home() }); render(); }, { className: 'main', id: 'back' })),
    ];
  }

  // The part that follows the machine while you drag.
  let wasWon = false;
  function follow() {
    const box = element.querySelector('#live'), s = here(), won = wins(s);
    if (won !== wasWon) { wasWon = won; if (won) { view = 'tour'; render(); return; } }
    if (!box) return;
    const parts = view === 'part' ? (part === 'output' || Object.keys(state.out).length ? outcome() : [])
      : fault?.found ? (Object.keys(state.out).length ? outcome() : []) : s.fault ? [steps(shown(), 'Deze machine')] : s.scrub && !Object.keys(state.out).length ? [LIVE.scrub()] : (deeper && s.guess && s.sheet !== 'fall') || s.goal || s.bench || Object.keys(state.out).length ? outcome() : [];
    if (s.scrub && view === 'tour' && !Object.keys(state.out).length && box.querySelector('output')) { box.querySelector('output').textContent = (state.upto ?? 11) + 1; box.querySelector('input').value = state.upto ?? 11; return; }
    box.replaceChildren(...parts.filter(Boolean));
    const range = element.querySelector('.slider:not(#live *) input');
    if (!range || range === document.activeElement || !part || part[0] === 'h' || ABOUT[part] || !(view === 'part' || s.pull)) return;
    if (view === 'tour') { levered = part; range.parentElement.firstChild.textContent = leverName(part); }
    range.value = Math.round((state.out[part] ?? 0) * 100);
  }
  // Which worksheet belongs here: the stop's own, or that of the ring you opened. Only measured sentences have one.
  function showSheet() {
    const s = here(), kind = view === 'part' ? (part[0] === 'h' || Object.keys(state.out).length || (state.hidden && part === 'output') ? null : { a: 'attend', m: 'neurons', t: 'pieces', o: 'exit' }[part[0]] ?? null) : (waiting() && !s.shown) || (waiting() && s.sheet !== 'fall') || (Object.keys(state.out).length && !s.late && !cutting()) || (!deeper && s.sheet !== 'fall') ? null : s.sheet;
    const block = view === 'tour' && s.late ? { focus: s.focus } : {};
    sheet.open(kind ?? null, prompt(), state.sentence ? null : state.prompt, { step: s.step ?? 0, at: view === 'part' ? part : cutting() ? 'cut' : stop, cut: cutting(), ...block });
  }
  // On a phone the worksheet is part of the card; there is no room beside it.
  function dock() {
    if (matchMedia('(max-width: 46rem)').matches) element.querySelector('.nav').before(sheet.element);
    else if (element.contains(sheet.element)) element.after(sheet.element);
  }
  function render() {
    showSheet();
    if (sliding) return follow();
    // Keep keyboard focus on the same control when the card redraws: by its words, since its place can change.
    const all = () => [...element.querySelectorAll('button, select, input')], old = element.contains(document.activeElement) && !sheet.element.contains(document.activeElement) && document.activeElement;
    const key = (el) => el.id || el.getAttribute('aria-label') || el.closest('label')?.firstChild.textContent || el.textContent, was = old && key(old);
    if (element.contains(sheet.element)) element.after(sheet.element);
    element.replaceChildren(...(view === 'part' ? detail() : tour()).flat(2).filter(Boolean));
    dock();
    follow();
    if (old) (all().find((el) => !el.disabled && key(el) === was) ?? element.querySelector('.main'))?.focus({ preventScroll: true });
  }
  // 1, 2, 3 pick an answer.
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, select') || document.body.classList.contains('inside')) return;
    if (/^[1-4]$/.test(e.key)) element.querySelectorAll('.options button:not(:disabled)')[e.key - 1]?.click();
  });
  return { element, swapTo, render, follow, next, inspect, suspect, pulled, waits: waiting, nudge, start: (i) => go(/^\d+$/.test(i) && STOPS[i] ? +i : 0), stop: () => stop, stops: STOPS.length - 1,
    scrubs: () => !!here().scrub && !waiting(), faulty: () => !!fault && !fault.found, fault: () => fault?.ring };
}
