// The week is a ring: rows of GPT-2's own table, looked at from a direction the visitor turns by hand.
// Every frame is a real projection: 768 numbers per word times the two directions of the view. tools/meaning.py checks the claims.
import { percent, word } from './data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), INK = { answer: '#ffc877', other: '#8ff0b2', rest: '#5f9a79', head: '#f2fff6' };
const FOLD = 1500, NAMES = { days: 'dagen', months: 'maanden' };
document.fonts.load('700 16px "Martian Mono"').catch(() => {});

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const mix = (a, p, b, q) => a.map((v, i) => v * p + b[i] * q);
const unit = (a) => { const n = Math.sqrt(dot(a, a)); return a.map((v) => v / n); };
// Two directions at right angles, each of length one: a view.
const square = ([a, b]) => { a = unit(a); return [a, unit(mix(b, 1, a, -dot(a, b)))]; };

// A random direction through the 768 numbers: the same one for the same seed.
function random(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: 768 }, () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next()));
}

// The frame around a set of points: left, right, bottom, top.
const box = (points) => [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
const ready = new WeakMap();
// Done once per set: the rows with their average taken off, how much they differ in all, and the random view per seed.
function prepared(set) {
  if (!ready.has(set)) {
    const mean = set.rows[0].map((_, i) => set.rows.reduce((s, r) => s + r[i], 0) / set.rows.length), rows = set.rows.map((r) => r.map((v, i) => v - mean[i]));
    const best = square(set.plane);
    ready.set(set, { rows, best, box: box(rows.map((r) => [dot(r, best[0]), dot(r, best[1])])), all: rows.reduce((s, r) => s + dot(r, r), 0), views: new Map() });
  }
  return ready.get(set);
}

// The view at `turn` (0: a random direction, 1: the two strongest ones): where every word lands, the share of the difference you see,
// and the frame the picture is drawn in: that of the strongest view, so the size on screen is honest, or with `zoom` that of this view.
export function look(set, turn = 1, seed = 1, zoom = false) {
  const k = prepared(set), angle = Math.max(0, Math.min(1, turn)) * Math.PI / 2;
  if (!k.views.has(seed)) k.views.set(seed, square([random(seed), random(seed + 7919)]));
  const from = k.views.get(seed), view = square([0, 1].map((i) => mix(from[i], Math.cos(angle), k.best[i], Math.sin(angle))));
  const points = k.rows.map((r) => [dot(r, view[0]), dot(r, view[1])]);
  return { points, share: points.reduce((s, [x, y]) => s + x * x + y * y, 0) / k.all, box: zoom ? box(points) : k.box };
}

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const number = (v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));

// Paints until the canvas leaves the page. `state` belongs to the caller and is read every frame:
// turn 0..1, seed, zoom, and born: when the rows started to fold into points (null: still rows of numbers).
export function ring(canvas, set, state = {}) {
  let seen = false;
  const frame = (t) => {
    if (canvas.isConnected) seen = true; else if (seen) return;
    requestAnimationFrame(frame);
    const total = canvas.clientWidth; if (!total) return;
    const narrow = total < 560, n = set.words.length, high = narrow ? Math.min(total * 0.96, 330) : Math.min(Math.max(total * 0.42, 280), 350), r = Math.min(2, devicePixelRatio), x = canvas.getContext('2d');
    if (canvas.width !== Math.round(total * r) || canvas.height !== Math.round(high * r)) { canvas.width = Math.round(total * r); canvas.height = Math.round(high * r); canvas.style.height = `${high}px`; }
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, total, high); x.fontStretch = 'extra-condensed'; x.textBaseline = 'middle';
    const { points, share, box: [x0, x1, y0, y1] } = look(set, state.turn ?? 0, state.seed ?? 1, state.zoom), fold = state.born == null ? 0 : calm.matches ? 1 : (t - state.born) / FOLD;
    const strip = 22, short = narrow || n > 7, scale = Math.min((total - (short ? 76 : 190)) / (x1 - x0), (high - strip - 56) / (y1 - y0)), cx = total / 2 - scale * (x0 + x1) / 2, cy = (high - strip) / 2 + scale * (y0 + y1) / 2;
    const at = points.map(([px, py]) => [cx + px * scale, cy - py * scale]), open = state.zoom ? 1 : Math.sqrt(share / set.share), found = (state.turn ?? 0) > 0.995 && fold >= 1;

    // The rows: the name of the piece and the start of its 768 numbers.
    if (fold < 1.3) {
      const S = Math.min(narrow ? 11 : 13, (high - strip) / n / 1.5), H = (high - strip) / n; x.font = `700 ${S}px "Martian Mono"`;
      const step = x.measureText('-0.000').width, name = Math.max(...set.words.map((w) => x.measureText(word(w)).width)) + step * 0.5, count = Math.floor((total - name - step * 0.7) / step);
      set.words.forEach((w, row) => {
        const y = (row + 0.5) * H, [tx, ty] = at[row], go = ease(fold * 1.6 - row * 0.03);
        x.textAlign = 'left'; x.font = `700 ${S}px "Martian Mono"`; x.fillStyle = INK.other; x.globalAlpha = 1 - go; if (go < 1) x.fillText(word(w), 0, y);
        x.textAlign = 'center';
        for (let i = 0; i <= count; i++) {
          const u = ease(fold * 1.25 - row * 0.03 - (i / count) * 0.28), hx = name + (i + 0.5) * step; if (u >= 1) continue;
          const first = !calm.matches && u > 0 && u < 0.35;
          x.globalAlpha = (i === count ? 0.5 : 0.55 + 0.45 * (((i * 0.618 + row * 0.37) % 1))) * (1 - u ** 3); x.fillStyle = first ? INK.head : i === count ? INK.rest : INK.other;
          x.font = `400 ${S * (1 - 0.6 * u)}px "Martian Mono"`; x.fillText(i === count ? '…' : number(set.rows[row][i]), hx + (tx - hx) * u, y + (ty - y) * u);
        }
      });
      x.globalAlpha = 1;
    }
    // The points: one per word, joined in the order of the calendar.
    const shown = ease(fold * 1.25 - 0.45);
    if (shown > 0) {
      x.globalAlpha = shown * (found ? 0.95 : 0.4); x.strokeStyle = found ? INK.answer : INK.other; x.lineWidth = found ? 2 : 1; x.lineJoin = 'round';
      x.beginPath(); at.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.stroke();
      const S = narrow ? 11 : 13; x.font = `700 ${S}px "Martian Mono"`;
      at.forEach(([px, py], i) => {
        x.globalAlpha = shown; x.fillStyle = INK.head; x.shadowColor = INK.other; x.shadowBlur = 9; x.beginPath(); x.arc(px, py, 3.4, 0, 7); x.fill(); x.shadowBlur = 0;
        const d = Math.hypot(px - cx, py - cy) || 1, ux = (px - cx) / d, uy = (py - cy) / d, label = word(set.words[i]);
        x.globalAlpha = shown * ease((open - 0.3) / 0.4); x.fillStyle = found ? INK.answer : INK.other; x.textAlign = ux > 0.35 ? 'left' : ux < -0.35 ? 'right' : 'center';
        x.fillText(short ? label.slice(0, 3) : label, px + ux * 10, py + uy * (9 + S * 0.5));
      });
      if (open < 0.3) { x.globalAlpha = shown * (1 - open / 0.3); x.fillStyle = INK.rest; x.textAlign = 'center'; x.font = `400 ${S}px "Martian Mono"`; x.fillText(`${n} woorden, bijna op één plek`, cx, cy + 26); }
      // One hundred ticks: each lit one is 1% of the difference between the words that this view shows.
      const lit = Math.round(share * 100), W = Math.min(total, 520) / 100, left = (total - W * 100) / 2;
      for (let i = 0; i < 100; i++) { x.globalAlpha = shown * (i < lit ? 1 : 0.22); x.fillStyle = i < lit ? (found ? INK.answer : INK.other) : INK.rest; x.fillRect(left + i * W + 0.5, high - 9, Math.max(1, W - 1.5), i < lit ? 8 : 3); }
    }
    x.globalAlpha = 1;
  };
  requestAnimationFrame(frame);
}

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(Boolean)); return e; };

// The whole worksheet in `element`: the rows, and once `state.born` is set the points, the turning and the switch.
// `state` is { name: 'days' | 'months', turn, seed, born }; `change(patch)` is called when the visitor turns or switches.
export function weekSheet(element, data, state, change = (patch) => Object.assign(state, patch)) {
  const set = data[state.name ?? 'days'], canvas = h('canvas', { className: 'fall ring', role: 'img' }), said = h('output', {}), slider = h('input', { type: 'range', min: 0, max: 1, step: 0.005, value: state.turn ?? 0 });
  const tell = () => {
    const { share } = look(set, state.turn ?? 0, state.seed ?? 1), turn = state.turn ?? 0;
    said.textContent = percent(share); said.className = turn > 0.995 ? 'answer' : '';
    canvas.setAttribute('aria-label', state.born == null ? `De rijen getallen van ${set.words.map(word).join(', ')}` : `Je ziet ${percent(share)} van het verschil tussen de ${NAMES[state.name ?? 'days']}${turn > 0.995 ? ': ze liggen op volgorde rond het midden' : ''}`);
  };
  const turnTo = (v) => { change({ turn: Math.max(0, Math.min(1, v)) }); slider.value = state.turn; tell(); };
  slider.oninput = () => turnTo(+slider.value);
  // Dragging the picture sideways turns it too.
  let grip = null;
  canvas.onpointerdown = (e) => { if (state.born == null) return; grip = [e.clientX, state.turn ?? 0]; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (grip) turnTo(grip[1] + (e.clientX - grip[0]) / (canvas.clientWidth * 0.6)); };
  canvas.onpointerup = canvas.onpointercancel = () => { grip = null; };
  ring(canvas, set, state); tell();
  element.replaceChildren(canvas, ...(state.born == null ? [h('p', { className: 'quiet' }, `Achter elk woord hangt een rij van 768 getallen. Dit is het begin van ${set.words.length} rijen.`)] : [
    h('label', { className: 'slider' }, 'Draai je blik', h('span', {}, 'Je ziet ', said, ' van het verschil'), slider),
    h('div', { className: 'swap', role: 'group', ariaLabel: 'Kies de woorden' }, Object.keys(data).map((name) => h('button', { type: 'button', textContent: NAMES[name], ariaPressed: String(name === (state.name ?? 'days')),
      onclick: () => { change({ name, turn: 0, born: performance.now() }); weekSheet(element, data, state, change); } }))),
  ]));
}

// The stop, in the shape of src/story.js. The numbers come from data/week.json.
export const weekStop = (data) => ({
  part: 'Betekenis', sheet: 'week', title: 'De week is een cirkel',
  text: ['Voor GPT-2 is elk woord een rij van 768 getallen. Hier staan de zeven dagen, van Monday tot Sunday.'],
  ask: 'Maak van elke rij één punt. Hoe liggen de zeven dagen dan?',
  options: ['Op een rechte lijn', 'Kriskras door elkaar', 'In een kring'], right: 2,
  reveal: [`In een kring, en op volgorde: na Sunday komt weer Monday. Maar alleen als je uit de goede hoek kijkt. Draai maar.`,
    `Elk woord heeft 768 getallen, een scherm toont er twee. In deze twee richtingen zie je ${percent(data.days.share)} van het verschil tussen de dagen, bij de maanden ${percent(data.months.share)}. Of het model met de kring rekent, zie je hier niet.`],
});
