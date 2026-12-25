// The card: the tour, the part you picked, and the workbench. What follows the machine (#live) redraws on its own, so sliders survive a drag.
import { t, number } from './lang.js';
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
  input: [t('Input', 'Invoer'), t('This is where the sentence goes in.', 'Hier gaat de zin naar binnen.')],
  tokens: [t('Pieces and their place', 'Stukjes en hun plek'), t('Every piece of text becomes a row of 768 numbers. Pieces that are used alike lie close together. These are the closest:', 'Elk stukje tekst wordt een rij van 768 getallen. Stukjes die op elkaar lijken in gebruik, liggen dicht bij elkaar. Dit ligt er het dichtst bij:')],
  position: [t('Order', 'Volgorde'), t('For each of the 1024 places in a text the model learned a row of numbers. Flattened to three dimensions they form this spiral. Nobody drew it.', 'Voor elk van de 1024 plekken in een tekst leerde het model zelf een rij getallen. Platgedrukt naar drie dimensies vormen ze deze spiraal. Niemand heeft die getekend.')],
  output: [t('Odds', 'Kansen'), t('The final result is compared with all 50,257 pieces the model knows. These are the best five.', 'Het eindresultaat wordt vergeleken met alle 50.257 stukjes die het model kent. Dit zijn de vijf beste.')],
  screen: [t('Output', 'Uitvoer'), t('The chosen piece goes behind the sentence, and the next round begins.', 'Het gekozen stukje komt achter de zin, en de volgende ronde begint.')],
};
const capital = (s) => s.replace(/^./, (c) => c.toUpperCase());
export const nameOf = (id) => ABOUT[id]?.[0] ?? capital(partName(id));

export function createCard({ state, set, shown, enter, sheet, cheer, finale }) {
  let sliding = false, reading = 0;
  const element = document.getElementById('card');
  let stop = 0, view = 'tour', part = null; // view: 'tour' or 'part'
  let deeper = false, fault = null, tried = null, proof = null, typed = '', problem = '', heat = 1;
  const here = () => STOPS[stop], prompt = () => state.sentence ?? PROMPTS[state.prompt];

  // What happened at a stop stays: going back shows it with its sentence. A stop with a cable is about the sentence, so the machine behind it is not clickable.
  // In the dark after the pulse one line stays, until you click or for four seconds.
  async function ending() {
    const line = document.getElementById('last'), wait = (ms) => new Promise((go) => setTimeout(go, ms)), pulse = finale();
    while (document.documentElement.dataset.emp && document.documentElement.dataset.emp !== 'dark') await wait(60);
    line.hidden = false; line.textContent = t('It looks back at your words, gives odds for the next piece, and draws one. And then again.', 'Het kijkt terug naar jouw woorden, geeft kansen voor het volgende stukje, en trekt er één. En dan opnieuw.');
    await Promise.all([pulse, Promise.race([wait(4500), new Promise((go) => { addEventListener('pointerdown', go, { once: true }); addEventListener('keydown', go, { once: true }); })])]);
    line.hidden = true;
  }
  let leaving = false, chosen = null; // the pulse at the end: everything goes dark, and you are back at the desk
  const seen = new Set(), done = () => !(here().ask || here().cut) || seen.has(stop), locked = () => !!here().cable;
  let scene = 0; // the height the text had: what takes its place keeps it, so the controls below do not move
  const height = () => element.querySelector('.scene')?.offsetHeight ?? 0;
  function found() { if (done()) return; seen.add(stop); scene ||= height(); cheer(); render(); }
  let moved = 0;
  // The head and the piece this stop is about.
  const home = () => ({ head: here().head ?? state.head, from: here().from ?? PROMPTS[here().prompt].tokens.length - 1 });
  function go(i) {
    const from = stop; moved = performance.now();
    stop = i; reading++; sliding = false; tried = proof = part = null; view = 'tour'; problem = ''; deeper = false; scene = 0; element.style.minHeight = '';
    const s = here();
    fault = s.fault ? { ring: FAULTS[0], found: false } : null;
    set({ open: !s.closed, prompt: s.prompt, sentence: null, focus: s.focus ?? null, out: {}, hidden: fault?.ring ?? null, hint: null, guess: !!s.guess, mute: !!s.mute, upto: null,
      ...home(), hold: !!s.closed, tail: null, swap: s.cable ?? null, cabled: !!s.wired, quiet: !!s.cable }, { replay: true });
    element.scrollTop = 0;
    if (s.closed) enter(from === 1);
  }
  // A mark for every stop, a gap between chapters. One tab stop; the arrows walk along them.
  const chapters = () => h('nav', { className: 'chapters', 'aria-label': t('Progress', 'Voortgang') }, STOPS.slice(1).map((s, i) => h('button', { type: 'button', title: `${s.part}: ${s.title}`, 'aria-label': `${i + 1}. ${s.title}`,
    className: `${i + 1 < stop ? 'done' : ''} ${i && STOPS[i].part !== s.part ? 'first' : ''}`, 'aria-current': i + 1 === stop ? 'step' : 'false', tabIndex: i + 1 === stop ? 0 : -1, onclick: () => go(i + 1),
    onkeydown: (e) => { const to = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' }[e.key]; if (to) e.currentTarget[to]?.focus(); } })));
  const next = () => { if (performance.now() - moved > 400) go(Math.min(stop + 1, STOPS.length - 1)); }; // a double click is one step
  // Put another word in the sentence; without a name it is the next one. The first swap brings the cable.
  function swapTo(w) {
    const all = here().swap; set({ prompt: w ?? all[(all.indexOf(state.prompt) + 1) % all.length], out: here().cut ? state.out : {}, cabled: true }, { replay: true });
  }
  // Cut the cable in the sentence, or put it back.
  function snip() { const k = `h${here().cable.join('.')}`; set({ out: cutting() ? {} : { [k]: 1 } }); if (cutting()) found(); }
  const small = () => matchMedia('(max-width: 46rem)').matches;
  const cutting = () => { const s = here(), k = s.cable && `h${s.cable.join('.')}`, out = Object.keys(state.out); return out.length === 1 && out[0] === k; };
  const words = (list) => h('div', { className: 'swap', role: 'group', 'aria-label': t('Swap the word', 'Verwissel het woord') }, list.map((w) => button(w, () => swapTo(w), { 'aria-pressed': w === state.prompt })));
  // The first stop follows the cable: another word, the cable that brought it, and what is left when it is cut.
  function lepel(s) {
    const d = prompt(), noun = word(d.answer), run = shown(), all = s.swap;
    if (!state.cabled) return [...s.text.map((line) => p(line)), p(t('Put bridge where spoon was.', 'Vervang spoon door bridge.'), 'ask'), words([all[1]])];
    if (!done()) return [p(t(`Now there is no ${noun}. So it doesn’t need the film: it looks back in your sentence.`, `Nu is er geen ${noun}. Het hoeft de film dus niet te kennen: het kijkt gewoon terug in jouw zin.`)),
      p(t(`This cable carries ${noun} from your sentence to the end. Cut it.`, `Deze kabel brengt ${noun} van jouw zin naar het einde. Knip hem door.`), 'ask')];
    const top = run && word(run.top[0][0]), gone = top !== noun, second = run && word(run.top.find(([w]) => ![top, noun].includes(word(w)))[0]);
    return [
      words(all),
      p(!cutting() ? t(`The cable is back, and so is ${noun}. Put something else there, or cut again.`, `De kabel zit er weer aan, en ${noun} is terug. Zet er iets anders neer, of knip opnieuw.`)
        : !run ? '' : gone ? t(`${noun} drops from ${percent(d.runs[''].p)} to ${percent(run.p)} and is no longer on top: ${top}, ${second} and ${noun} are about level. The rest comes through other cables. You will meet them later.`, `${noun} zakt van ${percent(d.runs[''].p)} naar ${percent(run.p)} en staat niet meer bovenaan: ${top}, ${second} en ${noun} zijn ongeveer even groot. De rest komt door andere kabels. Die kom je later tegen.`)
          : t(`${noun} drops from ${percent(d.runs[''].p)} to ${percent(run.p)}, but stays on top: there are more cables. You will meet them later.`, `${noun} zakt van ${percent(d.runs[''].p)} naar ${percent(run.p)}, maar blijft bovenaan: er zijn meer kabels. Die kom je later tegen.`), 'after'),
    ];
  }
  function inspect(id) {
    if (locked()) return;
    if (fault && !fault.found && !ABOUT[id]) return suspect(id);
    view = 'part'; part = id; set({ focus: id, hint: null }); element.scrollTop = 0;
  }
  // On the workbench one click takes a ring out, and another puts it back.
  function choose(id) {
    if (!here().bench || view !== 'tour' || ABOUT[id]) return inspect(id);
    const { [id]: gone, ...rest } = state.out, together = { ...state.out, [id]: 1 };
    chosen = id; pulled(gone ? rest : canAnswer(prompt(), together) ? together : { [id]: 1 }); render();
  }
  // The visitor pulled something: `out` is the new set of parts that are out.
  function pulled(out, id) {
    if (locked()) return;
    if (id) part = id;
    if (small()) scene ||= height();
    set({ out, focus: null, guess: true, upto: null });
  }
  function suspect(ring) {
    if (!fault || fault.found) return;
    scene ||= height(); element.style.minHeight = `${element.offsetHeight}px`; // so Next does not slide under your finger
    tried = +ring.slice(1); fault.found = tried === +fault.ring.slice(1); view = 'tour'; part = null;
    set({ focus: null, hint: ring, ...(fault.found && { hidden: null }) }, { replay: fault.found }); render(); element.scrollTop = 0;
  }
  function newFault() {
    const rest = FAULTS.filter((f) => f !== fault.ring);
    fault = { ring: rest[Math.floor(Math.random() * rest.length)], found: false }; tried = null; scene = 0;
    set({ hidden: fault.ring, hint: null, out: {}, focus: null }, { replay: true });
  }

  // Pieces ------------------------------------------------------------------
  const bars = (run) => h('div', { className: 'bars' }, run.top.map(([w, q]) => [
    h('span', { className: w === prompt().answer ? 'answer' : '' }, w[0] !== ' ' && run.top.some(([o]) => o !== w && word(o) === word(w)) ? t(`${word(w)} (no space)`, `${word(w)} (zonder spatie)`) : word(w)), h('i', { style: `--p:${q}` }), h('span', {}, percent(q))]));
  const steps = (run, label) => h('ol', { className: 'steps', 'aria-label': label }, stretches(run).map((s) =>
    h('li', { className: s.w === prompt().answer ? 'answer' : '' }, h('span', {}, s.from === s.to ? s.from + 1 : `${s.from + 1}–${s.to + 1}`), word(s.w))));
  const slider = (label, value, oninput, max = 100, text = null) => h('label', { className: 'slider' }, h('span', {}, label), h('output', {}, text ?? ''),
    h('input', { type: 'range', min: 0, max, step: 1, value, onpointerdown: () => { sliding = true; }, oninput, onpointerup: () => { sliding = false; }, onchange: () => { sliding = false; render(); } }));

  // The same attention as in the ring, as shaded text. Click a word to read from there.
  function reader() {
    const seen = prompt().look(+state.focus.slice(1), state.head, state.from);
    return [
      state.sentence && h('div', { className: 'words', role: 'group', 'aria-label': t('Look from this piece', 'Kijk vanaf dit stukje') }, prompt().tokens.map((t, i) =>
        button(word(t), () => set({ from: i }), { style: `--w:${seen[i]}`, 'aria-pressed': i === state.from }))),
      h('div', { className: 'heads', role: 'group', 'aria-label': t('Head', 'Kop') }, Array.from({ length: 12 }, (_, i) =>
        button(i + 1, () => set({ head: i }), { 'aria-pressed': i === state.head, 'aria-label': t(`Head ${i + 1}`, `Kop ${i + 1}`) }))),
    ];
  }
  // Take out the heads that look at the answer, one more at a time.
  const looked = (n) => Object.fromEntries(prompt().lookers.slice(0, n).map(([b, k]) => [`h${b}.${k}`, 1])), turned = () => { const n = Object.keys(state.out).length; return Object.keys(looked(n)).every((k) => state.out[k] === 1) ? n : -1; };
  function dial() {
    const out = turned();
    return h('div', { className: 'heads dial', role: 'group', 'aria-label': t('Number of heads out', 'Aantal koppen eruit') }, Array.from({ length: 9 }, (_, n) =>
      button(n, () => pulled(looked(n)), { 'aria-pressed': n === out })));
  }
  function outcome() {
    if (cutting()) return [];
    const run = shown(), names = Object.keys(state.out).filter((k) => state.out[k] > 0.004);
    if (!run) return [];
    const base = prompt().runs[''], amount = names.length === 1 ? state.out[names[0]] : 1;
    const what = names.length === 1 && names[0] === here().snip ? t('this cable', 'deze kabel') : names.length > 1 ? names.every((k) => k[0] === 'h') ? t(`${names.length} cables`, `${names.length} kabels`) : t(`${names.length} parts`, `${names.length} onderdelen`) : names.length ? partName(names[0]) : '';
    const now = run.top[0][0] === prompt().answer || !names.length ? '' : t(` Now it says ${word(run.top[0][0])}.`, ` Nu zegt het ${word(run.top[0][0])}.`), whole = here().bench && view === 'tour';
    return [
      whole && !names.length && p(t(`With everything in place it says ${word(run.top[0][0])}: ${percent(run.top[0][1])}.`, `Met alles op zijn plek zegt het ${word(run.top[0][0])}: ${percent(run.top[0][1])}.`), 'result'),
      names.length > 0 && p(t(`${amount > 0.995 ? 'Without' : `${Math.round(amount * 100)}% gone:`} ${what}${amount > 0.995 ? ',' : '.'} ${word(prompt().answer)} goes from ${percent(base.p)} to ${percent(run.p)}.${now}`, `${amount > 0.995 ? 'Zonder' : `${Math.round(amount * 100)}% weg:`} ${what}${amount > 0.995 ? ` gaat ${word(prompt().answer)}` : `. ${word(prompt().answer)} gaat`} van ${percent(base.p)} naar ${percent(run.p)}.${now}`), 'result'),
      bars(whole ? { ...run, top: run.top.slice(0, 3) } : run),
      names.length > 0 && !whole && !(view === 'part' && names.length === 1 && names[0] === part) && !(here().dial && turned() > 0) && button(names.length > 1 ? t('Put all back', 'Alles terug') : t('Put it back', 'Zet terug'), () => { view = 'tour'; pulled({}); if (here().focus) set({ focus: here().focus, ...home() }); }, { className: 'do' }),
    ];
  }
  // Below the rings, so they do not slide away under your pointer when it appears.
  function elsewhere() {
    const run = shown(), out = Object.keys(state.out);
    return run && out.length === 1 && 'am'.includes(out[0][0]) && !state.sentence && run.top[0][0] !== prompt().answer
      ? p(t('Try another sentence: the ring stays out.', 'Probeer een andere zin: de ring blijft eruit.'), 'quiet') : '';
  }
  const LIVE = {
    scrub: () => slider(t('Light in block', 'Licht in blok'), state.upto ?? 11, (e) => set({ upto: +e.target.value }), 11, `${(state.upto ?? 11) + 1}`),
  };

  // Views -------------------------------------------------------------------
  // One idea: the scene, what to do, and once it happened the sentence that names it.
  const saw = (s) => steady(s) && done() && (!s.snip || state.out[s.snip] > 0) && p(s.after, 'after'); // put back what you cut, and the sentence about it goes
  const steady = (s) => !!(s.dial || s.scrub || s.snip);
  const held = (...what) => h('div', { className: 'scene', style: scene ? `min-height:${scene}px` : '' }, ...what.flat(2));
  const onTop = (s) => small() && !!s.dial && Object.keys(state.out).length > 0; // on a phone what the cut did comes there too
  function idea(s) {
    if (s.cut) return lepel(s);
    // With the controls on the card itself nothing above them may move under your finger: the text stays and what you saw comes below, or on a phone it takes the text's place at the same height.
    if (steady(s)) return [held(onTop(s) && h('div', { id: 'live' }), small() && saw(s) ? p(s.after, 'after') : [!onTop(s) && s.text.map((line) => p(line)), p(s.ask, 'ask')])];
    return done() ? [p(s.after.replace('{thing}', word(prompt().answer)), 'after')] : [...s.text.map((line) => p(line)), p(s.ask, 'ask')];
  }
  function faulty() {
    const top = shown() && word(shown().top[0][0]), n = tried + 1, first = +fault.ring.slice(1) + 1;
    const result = p(!fault.found ? t(`Block ${n} is healthy again. It still says ${top}.`, `Blok ${n} is weer gezond. Het zegt nog steeds ${top}.`)
        : t(`Block ${n} is healthy again, and ${word(prompt().answer)} is back. It was ${partName(fault.ring)}.`, `Blok ${n} is weer gezond, en ${word(prompt().answer)} is terug. Het was ${partName(fault.ring)}.`), 'after');
    const story = fault.found && [result, p(t(`The guess first differed in block ${first}, and that is where the fault was. In a real model that is only a first clue. Researchers do put healthy parts into a faulty computation, to see what repairs it.`, `De gok week voor het eerst af in blok ${first}, en daar zat de fout. In een echt model is dat alleen een eerste aanwijzing. Onderzoekers doen dit echt: ze zetten een gezond stuk in een kapotte berekening en kijken of het antwoord terugkomt.`)), button(t('Hide another fault', 'Verstop een andere fout'), newFault, { className: 'do' })];
    const compare = h('div', { className: 'compare' }, h('b', {}, t('Healthy', 'Gezond')), steps(prompt().runs[''], t('Healthy machine', 'Gezonde machine')), h('b', {}, fault.found ? t('Repaired', 'Hersteld') : t('Broken', 'Kapot')), h('div', { id: 'live' }));
    const blocks = [p(t('Put a healthy block back', 'Zet een gezond blok terug'), 'ask'), h('div', { className: 'heads blocks', role: 'group', 'aria-label': t('Put a healthy block back', 'Zet een gezond blok terug') }, Array.from({ length: 12 }, (_, b) => button(b + 1, () => inspect(`a${b}`), { 'aria-pressed': tried === b, disabled: fault.found })))];
    // On a phone the result takes the place of the text, at the same height. Once repaired both rows are the same and the buttons are dead: there the story gets the room.
    if (small()) return fault.found ? [story, h('div', { id: 'live' })] : [held(tried === null ? here().text.map((line) => p(line)) : result), compare, blocks];
    return [story, compare, blocks, !fault.found && tried !== null && result];
  }
  // Every ring as a button, for keyboards and thumbs.
  const rings = () => h('div', { className: 'rings', role: 'group', 'aria-label': t('Choose a ring', 'Kies een ring') }, ['a', 'm'].map((k) => [h('span', { className: k }, k === 'a' ? t('black: fetches', 'zwart: haalt op') : t('red: works on it', 'rood: verwerkt')), ...Array.from({ length: 12 }, (_, b) =>
    button(b + 1, () => choose(`${k}${b}`), { className: k, 'aria-label': capital(partName(`${k}${b}`)), 'aria-pressed': state.hint === `${k}${b}` || !!state.out[`${k}${b}`] }))]).flat());
  function bench() {
    const type = async (e, longer) => {
      e?.preventDefault(); problem = '';
      const turn = ++reading;
      try {
        const sentence = await readSentence(longer ?? typed.trim());
        if (turn !== reading) return; // the visitor went on
        typed = sentence.text;
        set({ sentence, out: {}, focus: null, guess: true, upto: null }, { replay: true });
      } catch (err) { if (turn !== reading) return; problem = err.message === 'lang' ? t(`That is too long. Keep it under ${LONGEST} pieces.`, `Dat is te lang. Houd het onder ${LONGEST} stukjes.`) : err.message === 'leeg' ? t('Type a sentence first.', 'Typ eerst een zin.') : t('That did not work. Try another sentence.', 'Dat lukte niet. Probeer een andere zin.'); render(); }
    };
    const more = () => { const run = prompt().live && shown()?.scores ? shown() : null; if (run) type(null, prompt().text + draw(run, heat)); }, full = prompt().tokens.length >= LONGEST;
    const choice = h('select', { 'aria-label': t('Sentence', 'Zin'), onchange: (e) => { reading++; problem = typed = ''; const out = canAnswer(PROMPTS[e.target.value], state.out) ? state.out : {}; set({ prompt: e.target.value, sentence: null, out, focus: null, guess: true, upto: null }, { replay: true }); } },
        NAMES.map((n) => h('option', { value: n, selected: !state.sentence && n === state.prompt }, PROMPTS[n].text)), state.sentence && h('option', { selected: true }, state.sentence.text)),
      back = Object.keys(state.out).length > 0 && h('div', { className: 'pull' }, button(Object.keys(state.out).length > 1 ? t('Put all back', 'Alles terug') : t('Put it back', 'Zet terug'), () => { pulled({}); render(); }, { className: 'do' }), button(t('Look inside', 'Kijk erin'), () => inspect(chosen && state.out[chosen] ? chosen : Object.keys(state.out)[0]), { className: 'do', id: 'inside' })), result = h('div', { id: 'live' }), also = h('div', { id: 'also' });
    return [
      ...(small() ? [h('div', { className: 'top' }, Object.keys(state.out).length > 0 ? [result, also] : here().text.map((line) => p(line))), rings(), back, choice] : [choice, result, rings(), back, also]), // on a phone the outcome takes the place of the text above the rings, at the same height
      ...(live.status === 'ready' ? [
        h('form', { onsubmit: type }, h('input', { type: 'text', id: 'own', value: typed || state.sentence?.text || '', placeholder: t('Type an English sentence', 'Typ een Engelse zin'), 'aria-label': t('Your own sentence', 'Eigen zin'), oninput: (e) => { typed = e.target.value; } }), h('button', { type: 'submit', className: 'do' }, t('Read', 'Lees'))),
        problem && p(problem, 'quiet'),
        prompt().live && h('div', { className: 'pull' }, button(full ? t(`Full: ${LONGEST} pieces`, `Vol: ${LONGEST} stukjes`) : t('Write one more piece', 'Schrijf een stukje verder'), more, { className: 'do', disabled: full })),
        prompt().live && slider(t('Temperature for writing on', 'Temperatuur bij het verder schrijven'), heat * 50, (e) => { heat = Math.max(0.1, e.target.value / 50); e.target.closest('label').querySelector('output').textContent = number(heat); }, 100, number(heat)),
        prompt().tokens.some((t) => t.includes('\uFFFD')) && p(t('See a �? That character is spread over several pieces. A single piece is not a letter yet.', 'Zie je een �? Dat teken is over meer stukjes verdeeld. Elk los stukje is dan nog geen letter.'), 'quiet'),
        p(t(`The real model is running along now. Take out as many parts as you like.${live.provider === 'wasm' ? ' Without graphics acceleration it is a bit slower.' : ''}`, `Het echte model rekent nu mee. Haal zoveel onderdelen weg als je wilt.${live.provider === 'wasm' ? ' Zonder grafische versnelling gaat dat wat trager.' : ''}`), 'quiet'),
      ] : live.status === 'loading' ? [h('progress', { value: live.progress, max: 1, 'aria-label': t('Loading the model', 'Model laden') }), p(live.progress < 1 ? t(`Fetching GPT-2: ${Math.round(live.progress * 100)}%`, `GPT-2 wordt opgehaald: ${Math.round(live.progress * 100)}%`) : t('Starting GPT-2', 'GPT-2 wordt gestart'), 'quiet')]
        : [p(t('Type for yourself, and take out more than one part at a time? For that your browser fetches the real model: 190 MB, once.', 'Zelf typen, en meer dan één onderdeel tegelijk weghalen? Daarvoor haalt je browser het echte model op: 190 MB, eenmalig.'), 'quiet'),
          live.status === 'failed' && p(t('Fetching it failed. Check your connection and try again.', 'Het ophalen lukte niet. Controleer je verbinding en probeer het nog eens.'), 'ask'),
          button(t('Fetch GPT-2', 'Haal GPT-2 op'), () => startLive(render), { className: 'do', id: 'fetch' })]),
    ];
  }
  function tour() {
    const s = here(), last = stop === STOPS.length - 1;
    return [
      stop > 0 && chapters(),
      h('h1', {}, s.title),
      ...(s.ask || s.cut ? idea(s) : (s.evidence && proof !== null) || fault?.found || ((s.bench || s.fault) && small()) ? [] : s.text.map((line) => p(line))), // read by now; make room for the answer
      ...(s.evidence ? [h('div', { className: 'options' }, s.evidence.map(([claim], i) => button(claim, () => { proof = i; render(); }, { 'aria-pressed': proof === i }))), proof !== null && p(s.evidence[proof][1])] : []),
      ...(s.fault ? faulty().flat() : []),
      ...(s.bench ? bench() : []),
      s.snip && !state.out[s.snip] && button(t('Cut it', 'Knip hem door'), () => pulled({ [s.snip]: 1 }), { className: 'do', id: 'snip' }),
      ...(s.fault || s.bench || s.evidence ? [] : [s.dial && p(t('Cables cut', 'Kabels doorgeknipt'), 'result'), s.dial && dial(), s.scrub && h('div', { id: 'live' }), !small() && saw(s), !s.scrub && !onTop(s) && h('div', { id: 'live' })]),
      ...(deeper && s.more && done() ? s.more.map((line) => p(line, 'deep')) : []),
      h('div', { className: 'nav' },
        h('span', { className: 'count' }, stop && !(s.more && done()) ? s.part : ''),
        s.more && done() && button(deeper ? t('Less', 'Minder') : t('Deeper', 'Dieper'), () => { deeper = !deeper; render(); if (deeper) element.querySelector('.deep').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' }); }, { id: 'deeper', 'aria-expanded': deeper }),
        stop > 0 && button(t('Back', 'Terug'), () => go(stop - 1)),
        last ? button(t('Start again', 'Begin opnieuw'), async () => { if (leaving) return; leaving = true; await ending(); leaving = false; seen.clear(); go(0); }, { className: 'main' }) : button(s.next ?? t('Next', 'Verder'), next, { className: 'main', id: 'next' })),
    ];
  }
  function detail() {
    const d = prompt(), about = ABOUT[part], ring = part[0] === 'h' ? `a${part.slice(1).split('.')[0]}` : part, attention = ring[0] === 'a', one = `h${ring.slice(1)}.${state.head}`;
    const gone = (state.out[part] ?? 0) > 0.995, change = (name, amount) => {
      const { [name]: was, ...rest } = state.out, only = amount ? { [name]: amount } : {}, together = { ...rest, ...only };
      pulled(canAnswer(prompt(), together) ? together : only, part);
    };
    return [
      h('h1', {}, nameOf(part)),
      !about && h('div', { className: 'takeout' }, button(gone ? t('Put it back', 'Zet terug') : part[0] === 'h' ? t('Take this head out', 'Haal deze kop eruit') : t('Take this ring out', 'Haal deze ring eruit'), () => { change(part, gone ? 0 : 1); if (gone && !Object.keys(state.out).length) set({ focus: ring }); render(); }, { className: 'do', id: 'takeout' }), h('output', { id: 'odds' })),
      p(about ? about[1] : attention ? t('Twelve heads fetch information from earlier pieces. Choose a head and a piece. Take the head out and you see whether the answer needs it. If nothing happens, another head may have taken over.', 'Twaalf koppen halen informatie op bij eerdere stukjes. Kies een kop en een stukje. Haal hem weg en je ziet of het antwoord hem nodig heeft. Gebeurt er niets, dan kan een andere kop het hebben overgenomen.')
        : t(`This ring works on what was fetched. It holds 3072 neurons; ${d.active[+ring.slice(1)]} of them switch on at the last piece of this sentence.`, `Deze ring verwerkt wat er is opgehaald. Er zitten 3072 neuronen in; ${d.active[+ring.slice(1)]} daarvan gaan aan bij het laatste stukje van deze zin.`)),
      (state.sentence || Object.keys(state.out).length > 0) && !about && p(state.sentence ? t('The separate sums exist only for the sentences in the list. Looking and taking out do work here.', 'De losse sommen zijn er alleen voor de zinnen uit de lijst. Kijken en weghalen werkt hier wel.') : t('Put the ring back to see its numbers again.', 'Zet de ring terug om zijn getallen weer te zien.'), 'quiet'),
      ...(state.focus && attention && !about ? reader() : []),
      ...(part === 'tokens' ? d.tokens.map((t, i) => [t, i]).filter(([t]) => word(t).length > 2).slice(0, 6).map(([t, i]) => p(`${word(t)}: ${d.neighbours[i].join(', ')}`, 'quiet')) : []),
      !about && part[0] !== 'h' && slider(t('Or take it out halfway', 'Of haal hem er half uit'), Math.round((state.out[ring] ?? 0) * 100), (e) => change(ring, e.target.value / 100)),
      !about && attention && state.focus && button(t(`Take out only head ${state.head + 1}`, `Haal alleen kop ${state.head + 1} eruit`), () => { part = one; change(one, 1); }, { className: 'do', id: 'onehead' }),
      h('div', { id: 'live' }),
      h('div', { className: 'nav' }, h('span', { className: 'count' }), button(t('Back to the story', 'Terug naar het verhaal'), () => { view = 'tour'; const s = here(), out = s.bench || (fault && !fault.found) ? state.out : {}; set({ ...home(), out, focus: s.focus && !Object.keys(out).length ? s.focus : null }); render(); }, { className: 'main', id: 'back' })),
    ];
  }

  // The part that follows the machine while you drag.
  function follow() {
    const box = element.querySelector('#live'), s = here();
    if (!done() && view === 'tour' && s.done?.(state)) queueMicrotask(found);
    if (!box) return;
    const odds = element.querySelector('#odds'); if (odds) odds.replaceChildren(...(shown() ? [word(prompt().answer), h('b', {}, percent(shown().p))] : []));
    const parts = view === 'part' ? (part === 'output' || Object.keys(state.out).length ? outcome() : [])
      : fault?.found && Object.keys(state.out).length ? outcome() : s.fault ? [!(fault.found && small()) && steps(shown(), t('This machine', 'Deze machine'))] : s.scrub && !Object.keys(state.out).length ? [LIVE.scrub()] : s.bench || Object.keys(state.out).length ? outcome() : [];
    if (s.scrub && view === 'tour' && !Object.keys(state.out).length && box.querySelector('output')) { box.querySelector('output').textContent = (state.upto ?? 11) + 1; box.querySelector('input').value = state.upto ?? 11; return; }
    box.replaceChildren(...parts.filter(Boolean));
    element.querySelector('#also')?.replaceChildren(elsewhere());
    const range = element.querySelector('.slider:not(#live *) input');
    if (!range || range === document.activeElement || !part || part[0] === 'h' || ABOUT[part] || view !== 'part') return;
    range.value = Math.round((state.out[part] ?? 0) * 100);
  }
  // Which worksheet belongs here: the stop's own, the one behind Deeper, or that of the ring you opened. Only measured sentences have one.
  const deep = () => deeper && done() && here().deep;
  function showSheet() {
    const s = here(), out = Object.keys(state.out).length > 0;
    const kind = view === 'part' ? (part[0] === 'h' || out || (state.hidden && part === 'output') ? null : { a: 'attend', m: 'neurons', t: 'pieces', o: 'softmax' }[part[0]] ?? null) : out && !s.late && !s.cable ? null : deep() || s.sheet;
    const block = view === 'tour' && s.late ? { focus: s.about } : {};
    sheet.open(kind ?? null, prompt(), state.sentence ? null : state.prompt, { step: s.step ?? 0, at: view === 'part' ? part : cutting() ? 'cut' : stop, cut: cutting(), told: done(), found, deeper, ...block });
  }
  // On a phone the worksheet is part of the card; there is no room beside it.
  function dock() {
    const slot = view === 'tour' && !!here().sheet && !deep(); // at these stops the computation is the picture, so on a phone it takes the machine's place
    document.body.classList.toggle('slot', slot); element.dataset.stop = here().id; element.classList.toggle('steady', view === 'part' || !!here().fault || !!here().bench || steady(here())); // on a phone the card grows upwards: hold its height, and the controls stay under your thumb
    if (small() && !slot) element.querySelector('.nav').before(sheet.element);
    else if (element.contains(sheet.element)) element.after(sheet.element);
  }
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const more = () => element.classList.toggle('more', element.scrollHeight - element.scrollTop - element.clientHeight > 12); // there is more below
  element.addEventListener('scroll', more, { passive: true });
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
    more();
    if (old) (all().find((el) => !el.disabled && key(el) === was) ?? element.querySelector('.main'))?.focus({ preventScroll: true });
  }
  return { element, swapTo, choose, render, follow: () => (here().cut && view === 'tour' ? render() : follow()), next, inspect, suspect, pulled, waits: locked, snip, snips: () => !!here().cut, due: () => !!here().cut && state.cabled && !done(), start: (i) => go(Math.max(0, STOPS.findIndex((s, n) => s.id === i || String(n) === String(i)))), stop: () => stop, id: () => here().id, swaps: () => !!here().swap && !(here().cut && state.cabled && !done()), stops: STOPS.length - 1,
    scrubs: () => !!here().scrub, faulty: () => !!fault && !fault.found, fault: () => fault?.ring };
}
