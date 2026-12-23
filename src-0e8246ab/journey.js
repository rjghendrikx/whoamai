// The way in: from the desk through the glass, wall after wall, back to the desk, and then into the machine.
import { t, number } from './lang.js';
import * as THREE from 'three';
import { Room, Wall, show } from './hall.js';
import { PROMPTS } from './data.js';

const h = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props); el.append(...children.flat().filter(Boolean)); return el;
};
const ease = (t) => t * t * (3 - 2 * t), DEEPEST = 6;
const TELL = [
  t('Every screen shows a possible next piece: a word or part of a word. A piece with a 10% chance is on about 20 of the 200 screens.', 'Op elk scherm staat een mogelijk volgend stukje: een woord of een deel ervan. Een stukje met 10% kans staat op ongeveer 20 van de 200 schermen.'),
  t('Your piece is part of the text now. The model worked out new odds, and there is a new wall.', 'Jouw stukje hoort nu bij de tekst. Het model heeft nieuwe kansen berekend, en er hangt een nieuwe wand.'),
  t('It only sees the text up to here. It does not know what you just turned down.', 'Het ziet alleen de tekst tot hier. Wat je net niet koos, weet het niet.'),
  t('Nowhere is a story written out. Every wall gives odds for exactly one piece.', 'Nergens staat een verhaal uitgeschreven. Elke wand geeft kansen voor precies één stukje.'),
  t('Sometimes almost the whole wall agrees, sometimes nobody does. That difference is the model’s uncertainty.', 'Soms is bijna de hele wand het eens, soms niemand. Dat verschil is de onzekerheid van het model.'),
  t('This is how almost all language models write, the largest ones too: piece by piece, wall after wall.', 'Zo schrijven bijna alle taalmodellen, ook de allergrootste: stukje voor stukje, wand na wand.'),
];

export async function createJourney({ renderer, canvas, reduced, machine, onOpen, onDone }) {
  const data = await (await fetch(new URL('../data/futures.json', import.meta.url))).json(), tall = innerWidth < innerHeight;
  const room = new Room(), walls = [new Wall(tall), new Wall(tall)], beyond = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  room.rows = Object.values(PROMPTS.spoon.runs).map((run) => run.top.map(([, p]) => p.toFixed(4)).join('   ')); // measured odds, one line per part switched off
  room.tick(0, 0);
  beyond.texture.wrapS = beyond.texture.wrapT = THREE.MirroredRepeatWrapping; // the glass is a little larger than the view
  data.walls = {}; const fetched = {};
  const fetchWalls = (first) => (fetched[first] ??= fetch(new URL(`../data/futures/${first}.json`, import.meta.url)).then((r) => (r.ok ? r.json() : r.status === 404 ? {} : Promise.reject())).then((w) => { Object.assign(data.walls, w); return true; }).catch(() => { delete fetched[first]; return false; }));
  // Which slice of the odds hangs where: one fixed shuffle, so equal words are spread over the wall.
  const hang = Array.from({ length: 200 }, (_, i) => i); { let s = 11; for (let i = 199; i; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [hang[i], hang[j]] = [hang[j], hang[i]]; } }
  const box = document.getElementById('hall'), tale = h('p', { id: 'tale' }), note = h('p', { id: 'note' }), tools = h('div', { id: 'tools' });
  box.replaceChildren(tale, note, tools);

  let active = false, mode = 'desk', here = room, next = null, move = null, path = [], doors = [], over = -1, heat = 3, typed = 0, luck = null, time = 0, told = false, through = false;
  const words = () => path.map((i) => data.words[i]), text = (n = path.length) => data.text + words().slice(0, n).join(''), wall = () => walls[path.length % 2];
  const list = (n) => { // the 200 words of the wall after n choices
    const flat = n ? data.walls[path.slice(0, n).join(' ')] : data.heats[heat][1];
    if (!flat) return null;
    const ids = []; for (let i = 0; i < flat.length; i += 2) for (let k = 0; k < flat[i + 1]; k++) ids.push(flat[i]);
    return Array.from({ length: 200 }, (_, i) => ids[hang[i]] ?? null);
  };
  const HEATS = data.heats.map(([v]) => v);
  function hangWords(w, n) { w.ids = list(n); w.write(w.ids.map((i) => (i === null ? null : data.words[i])), text(n)); }

  function tell(line = '') { // the sentence so far, the newest piece lit
    const last = path.length ? words().at(-1) : '';
    tale.replaceChildren(text(path.length - !!last).replaceAll('\n', ' '), h('b', {}, last.trim() ? last : last ? ' ↵' : ''), !told && here !== room ? h('i') : '');
    note.textContent = line;
  }
  function buttons(...list) { tools.replaceChildren(...list.filter(Boolean)); }
  const button = (label, onclick, main) => h('button', { type: 'button', onclick, className: main ? 'main' : '' }, label);
  const skip = () => button(t('Skip', 'Sla over'), () => leave());
  function choose() {
    mode = 'choose'; over = -1;
    tell(TELL[path.length]);
    const knob = !path.length && h('label', { className: 'heat' }, t('Careful', 'Voorzichtig'), h('input', { type: 'range', min: 0, max: HEATS.length - 1, step: 1, value: heat, ariaLabel: t('Temperature', 'Temperatuur'), oninput: (e) => warm(+e.target.value) }), 'Wild');
    buttons(button(t('Let chance decide', 'Laat het lot kiezen'), chance, true), knob, path.length > 0 && button(t('Open the machine', 'Open de machine'), () => { through = true; back(); }));
  }
  function warm(k) {
    heat = k; const old = [...here.words]; hangWords(here, 0); const kinds = new Set(here.words.filter((w) => w !== null)).size;
    here.words.forEach((w, i) => { if (w !== old[i]) here.power[i] = 0.25; }); here.power_(() => true, () => 0); here.light(null);
    note.textContent = t(`Temperature ${number(HEATS[k])}: ${kinds} different pieces on 200 screens. ${k < 3 ? 'Careful: the favourites take over the wall.' : k > 3 ? 'Wild: unlikely pieces get a screen too.' : 'These are the odds as the model computes them.'}`, `Temperatuur ${number(HEATS[k])}: ${kinds} verschillende stukjes op 200 schermen. ${k < 3 ? 'Voorzichtig: de favorieten nemen de wand over.' : k > 3 ? 'Wild: ook onwaarschijnlijke stukjes krijgen een scherm.' : 'Dit zijn de kansen zoals het model ze berekent.'}`);
  }
  function hover(i) {
    if (mode !== 'choose' || i === over) return;
    over = i; canvas.style.cursor = i >= 0 && here.words[i] !== null ? 'pointer' : '';
    if (i < 0 || here.words[i] === null) { here.light(null); note.textContent = TELL[path.length]; return; }
    const n = here.words.filter((w) => w === here.words[i]).length;
    here.light((k) => here.words[k] === here.words[i]);
    note.textContent = t(`“${show(here.words[i])}” is on ${n} of the 200 screens: ${n === 1 ? 'a rare piece' : `about ${number(n / 2)}%`}.`, `“${show(here.words[i])}” staat op ${n} van de 200 schermen: ${n === 1 ? 'een zeldzaam stukje' : `ongeveer ${number(n / 2)}% kans`}.`);
  }
  // The lamp runs over the wall and slows down. Every screen is as likely, so a piece on 40 screens is 40 times as likely as one on a single screen.
  function chance() {
    const able = here.words.flatMap((w, i) => (w === null ? [] : [i])), pick = () => able[Math.floor(Math.random() * able.length)];
    mode = 'luck'; buttons(); luck = { left: reduced.matches ? 1 : 17, wait: 0, pick };
    note.textContent = t('The model only gives odds. The draw happens outside it.', 'Het model geeft alleen kansen. De loting staat erbuiten.');
  }
  async function pick(k) {
    mode = 'wait';
    const from = here.places[k].position, before = heat;
    here.light((i) => i === k); canvas.style.cursor = ''; buttons();
    const there = path.length || await fetchWalls(here.ids[k]);
    path.push(here.ids[k]);
    if (!there) { path.pop(); heat = before; choose(); over = k; here.light(null); note.textContent = t('This wall could not be fetched. Try again.', 'Deze wand kon niet worden opgehaald. Probeer het nog eens.'); return; }
    here.power_((i) => i === k, (i) => from.distanceTo(here.places[i].position) * 0.045);
    doors.push(k); tell('');
    if (list(path.length) && path.length < DEEPEST) { const w = wall(); hangWords(w, path.length); w.dark(); w.power_(() => true, () => 0.9 + Math.random() * 1.5); dive(w, k, 2.6, 0.55, () => { choose(); }); }
    else { mode = 'wait'; tell(t(`${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][path.length]} piece${path.length > 1 ? 's' : ''} in, and every time it could have gone another way. ${path.length < DEEPEST ? 'This path is so rare that we stopped computing.' : ''} Back to the desk.`, `${['', 'Eén', 'Twee', 'Drie', 'Vier', 'Vijf', 'Zes'][path.length]} stukje${path.length > 1 ? 's' : ''} ver, en steeds had het anders kunnen gaan. ${path.length < DEEPEST ? 'Dit pad is zo zeldzaam dat we niet verder rekenden.' : ''} Terug naar het bureau.`)); buttons(); move = { t: path.length < DEEPEST ? -3.4 : -2.6, run() {}, end: back }; }
  }
  // Fly from here, through glass k, to `to`.
  function dive(to, k, seconds, wait, end) {
    mode = 'dive'; next = to; buttons(); tell('');
    if (to instanceof Wall) to.stand();
    here.material.uniforms.portal.value = beyond.texture;
    if (reduced.matches) seconds = 0.01;
    move = { t: -wait / seconds, seconds, from: here, k, run(t) { this.from.travel(k, ease(t)); }, end: () => { here.arrive(); here = next; next = null; end(); } };
  }
  function enter() { // from the desk to the first wall
    path = []; doors = [0]; heat = 3; hangWords(walls[0], 0); walls[0].dark(); walls[0].power_(() => true, () => 0.8 + Math.random() * 1.7); walls[0].light(null);
    dive(walls[0], 0, 3.2, 0, choose);
  }
  // Out again, through every wall, in one movement.
  function back() {
    mode = 'back'; told = true; buttons(); tell(''); here.light(null);
    let level = doors.length - 1 - (list(path.length) && path.length < DEEPEST ? 0 : 1); // the last choice may not have a wall behind it
    here.power_(() => true, () => Math.random() * 0.4);
    const legs = level + 1, all = path;
    let leg = 0;
    const step = () => {
      const k = doors[level], inner = here, outer = level ? walls[(level - 1) % 2] : room;
      if (level) { path = all.slice(0, level - 1); if (level === 1) heat = 3; hangWords(outer, level - 1); path = all; outer.power.fill(1); outer.power_(() => true, () => 0); outer.light(null); }
      else room.write(text(), false);
      outer.material.uniforms.portal.value = beyond.texture; next = inner; here = outer; outer.travel(k, 1);
      const first = leg === 0, last = level === 0, seconds = reduced.matches ? 0.01 : last ? 2.2 : first ? 1.5 : 0.85;
      move = { t: 0, seconds, run(t) { outer.travel(k, 1 - (first && last ? ease(t) : first ? t * t * (2 - t) : last ? 1 - (1 - t) ** 2 : t)); }, end: () => { outer.arrive(); next = null; level--; leg++; if (level >= 0) step(); else desk(); } };
    };
    if (legs) step(); else desk();
  }
  function desk() {
    mode = 'desk'; here = room; room.write(text(), told);
    if (told) {
      tell(path.length ? t('Nobody wrote this sentence out beforehand. At every step the model only gave odds. Where do they come from? We open the machine on one sentence: the spoon.', 'Niemand schreef deze zin van tevoren op. Het model gaf bij elke stap alleen kansen. Waar komen die vandaan? We openen de machine bij één zin: de lepel.') : t('At every step the model only gives odds. But where do those odds come from?', 'Het model geeft bij elke stap alleen kansen. Maar waar komen die kansen vandaan?'));
      if (through) { through = false; buttons(); move = { t: 0, seconds: 2.4, run(t) { room.wake(t * 2); }, end: leave }; return; } // while you read the question, the other screen wakes
      buttons(button(t('Open the machine', 'Open de machine'), leave, true), button(t('Another story', 'Nog een verhaal'), () => { told = false; path = []; typed = 0; start(); }));
    }
  }
  function leave() {
    through = false; // the last door is the other screen: the numbers under the text
    onOpen(); told = true;
    if (here !== room) { here = room; room.stand(); room.write(text(), false); }
    mode = 'dive'; buttons(); note.textContent = ''; tale.replaceChildren(); next = machine; doors = [];
    room.material.uniforms.portal.value = beyond.texture;
    const woke = room.woke; // first the light changes hands, then you go
    move = { t: 0, seconds: reduced.matches ? 0.01 : 3.4, run(t) { room.wake(woke + t * 8); room.travel(1, ease(Math.max(0, t * 1.14 - 0.14))); }, end() { room.arrive(); next = null; active = false; box.hidden = true; onDone(); } };
  }
  function start(again) {
    active = true; box.hidden = false; room.wake(0);
    if (again && told) { here = room; next = move = null; room.stand(); room.material.uniforms.through.value = 0; return desk(); } // back from the machine: your story is still there
    told = false; path = []; doors = []; here = room; next = null; move = null; mode = 'type'; typed = 0; room.knocked = false;
    room.stand(); room.material.uniforms.through.value = 0; note.textContent = ''; tale.replaceChildren(); const look = button(t('Look into the screen', 'Kijk in het scherm'), enter, true); look.style.visibility = 'hidden'; buttons(look, skip()); // Skip keeps its place
  }

  // Input ----------------------------------------------------------------------
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  function under(ev) {
    at.set((ev.clientX / innerWidth) * 2 - 1, 1 - (ev.clientY / innerHeight) * 2); ray.setFromCamera(at, here.camera);
    const [found] = ray.intersectObject(here === room ? room.pane : here.screens); return found ? found.instanceId ?? 0 : -1;
  }
  const can = () => active && !move;
  addEventListener('pointermove', (ev) => {
    if (!can() || ev.pointerType === 'touch') return;
    if (here === room) canvas.style.cursor = !told && mode === 'desk' && under(ev) >= 0 ? 'pointer' : ''; else hover(ev.target === canvas ? under(ev) : -1);
  });
  canvas.addEventListener('click', (ev) => {
    if (!can()) return;
    const k = under(ev);
    if (here === room) { if (mode === 'desk' && !told && k >= 0) enter(); return; }
    if (mode !== 'choose' || k < 0 || here.words[k] === null) return;
    if (ev.pointerType === 'touch' && k !== over) return hover(k); // first touch looks, the second goes in
    pick(k);
  });
  addEventListener('keydown', (ev) => {
    if (!can() || mode !== 'choose' || ev.target.closest?.('input')) return;
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -here.cols, ArrowDown: here.cols }[ev.key];
    if (d) { ev.preventDefault(); hover((Math.max(over, 0) + d + 200) % 200); } else if (ev.key === 'Enter' && over >= 0 && here.words[over] !== null && !ev.target.closest?.('button')) pick(over);
  });

  function resize(w, hgt, ratio) { beyond.setSize(Math.round(w * ratio), Math.round(hgt * ratio)); for (const p of [room, ...walls]) p.resize(w, hgt); }
  // Moves everything on and says what to render.
  function frame(dt, now) {
    time = now;
    if (mode === 'type' && !move) { // the sentence types itself, not quite evenly
      typed += dt * (reduced.matches ? 999 : 19 + 11 * Math.sin(typed * 1.7));
      const command = '> whoamai', asked = Math.max(0, typed - 10);
      if (!reduced.matches && asked < command.length + 16) { room.write(command.slice(0, Math.floor(asked)), Math.sin(now * 7) > -0.3); return here; } // first the question, then the model's sentence
      const n = Math.floor(asked - command.length - 16);
      if (n >= data.text.length) { mode = 'desk'; buttons(button(t('Look into the screen', 'Kijk in het scherm'), enter, true), skip()); note.textContent = t('GPT-2, a real language model, finishes this sentence. What comes next?', 'GPT-2, een echt taalmodel, maakt deze zin af. Het leerde vooral Engels, dus de zin blijft Engels. Wat komt er?'); }
      room.knocked = n > data.text.indexOf('Knock'); // somebody stands behind the door
      room.write(data.text.slice(0, n), Math.sin(now * 7) > -0.3);
    } else if (mode === 'desk' && here === room) room.write(text(), Math.sin(now * 7) > -0.3);
    if (luck && (luck.wait -= dt) <= 0) {
      const k = luck.pick(); here.light((i) => i === k); luck.left--; luck.wait = 0.05 + 0.5 / (luck.left + 1.2) ** 1.1;
      if (!luck.left) { luck = null; move = { t: -0.7, seconds: 1, run() {}, end: () => pick(k) }; }
    }
    if (move) {
      const m = move; m.t = Math.min(1, m.t + dt / (m.seconds ?? 1));
      if (m.t >= 0) m.run(m.t);
      if (m.t >= 1 || (!m.seconds && m.t >= 0)) { move = null; m.end(); }
    }
    for (const p of new Set([here, next])) if (p?.tick) p.tick(dt, now);
    if (here.reflect) here.reflect(renderer);
    if (next) {
      if (next.reflect) { next.reflect(renderer); next.stand(); }
      renderer.setRenderTarget(beyond); renderer.render(next.scene, next.camera); renderer.setRenderTarget(null);
    }
    return here;
  }
  return { start, frame, resize, get active() { return active; }, state: () => ({ mode, path: words(), words: here.words, heat: HEATS[heat], moving: !!move, text: text(), over }), hover, pick: (k) => can() && mode === 'choose' && pick(k), spot(k) { const v = here.glass(k).position.clone().project(here.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; } };
}
