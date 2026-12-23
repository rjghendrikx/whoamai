// Matrix multiplication: every question times every key at once, and the tables they come from. All numbers are the head's own.
import { t } from './lang.js';
import { word } from './data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), UP = '143,240,178', DOWN = '232,102,78', MARK = '#ffc877', SOFT = '#8db59d';
// Draws until the canvas leaves the page or `paint` says it is done; again when it is resized or `canvas.again()` is called.
function stage(canvas, high, paint) {
  const x = canvas.getContext('2d'); let busy = false;
  const frame = (t) => {
    busy = false;
    const w = canvas.clientWidth, h = high(w), r = Math.min(2, devicePixelRatio); if (!w || !canvas.isConnected) return;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); canvas.style.height = `${h}px`; }
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.textBaseline = 'middle'; x.fontStretch = 'extra-condensed';
    if (paint(x, w, h, t)) canvas.again();
  };
  canvas.again = () => { if (!busy) { busy = true; requestAnimationFrame(frame); } };
  new ResizeObserver(canvas.again).observe(canvas); document.fonts.ready.then(canvas.again);
}
const label = (x, text, px, py, wide, size, colour = SOFT, weight = 400) => { x.fillStyle = colour; do x.font = `${weight} ${size}px "Martian Mono"`; while (x.measureText(text).width > wide && --size > 6); x.fillText(text, px, py); };

// Every piece asks every piece. `score(from, to)` is the sum of 64 products, `share` what softmax makes of it; `full` or only the last row; `at` is the cell you point at.
export function grid(canvas, tokens, score, share, { full, shares, at, born = performance.now(), point }) {
  const n = tokens.length; let geo = null, spot = at;
  stage(canvas, (w) => (w < 480 ? (innerHeight <= 752 ? 148 : 170) : 300), (x, w, h, t) => {
    // Only the words that matter here have a name: who asks, who answers, the first word and the thing.
    const left = w < 480 ? 54 : 78, top = 16, c = (w - left) / n, r = (h - top) / n, past = calm.matches ? 99 : (t - born) / 1000; geo = { left, top, c, r };
    const named = [...new Set([spot[0], 0, at[1], n - 1])].filter((i, k, all) => !k || all.slice(0, k).every((o) => Math.abs(o - i) * r > 11)), over = [...new Set([spot[1], at[1], 0])].filter((i, k, all) => !k || all.slice(0, k).every((o) => Math.abs(o - i) * c > 52));
    x.textAlign = 'center'; for (const j of over) label(x, word(tokens[j]), Math.max(left + 18, Math.min(w - 26, left + (j + 0.5) * c)), 7, 70, 12, spot[1] === j ? '#fff' : SOFT, spot[1] === j ? 700 : 400);
    for (let i = 0; i < n; i++) {
      const on = full || i === n - 1; x.textAlign = 'right';
      if (named.includes(i)) label(x, word(tokens[i]), left - 6, Math.max(top + 6, Math.min(h - 7, top + (i + 0.5) * r)), left - 8, 12, spot[0] === i ? '#fff' : SOFT, spot[0] === i ? 700 : 400);
      for (let j = 0; j < n; j++) {
        const px = left + j * c, y = top + i * r, here = spot[0] === i && spot[1] === j;
        if (!on) { x.fillStyle = 'rgba(141,181,157,.05)'; x.fillRect(px, y, c - 1, r - 1); continue; }
        const light = j > i ? 0 : shares ? share(i, j) ** 0.7 : Math.max(0, Math.min(1, (score(i, j) + 32) / 50)) ** 2, fresh = Math.max(0, 1 - (past - (full ? (i * 0.37 % 1) * 0.25 : 0)) * 1.6);
        if (j > i) { x.fillStyle = 'rgba(141,181,157,.045)'; x.fillRect(px, y, c - 1, r - 1); }
        else {
          const mark = j === at[1] && i === n - 1; x.fillStyle = fresh > 0 ? `rgba(230,255,236,${Math.max(light, fresh)})` : mark ? `rgba(255,200,119,${0.25 + 0.75 * light})` : `rgba(${UP},${0.04 + 0.96 * light})`; x.fillRect(px, y, c - 1, r - 1);
        }
        if (here) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.strokeRect(px - 0.5, y - 0.5, c, r); }
      }
    }
    return past < 1;
  });
  // The arrows walk over the grid too.
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', (ev) => { const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[ev.key]; if (!d) return; ev.preventDefault(); const i = spot[0] + d[0], j = spot[1] + d[1]; if (i < 0 || j < 0 || i >= n || j >= n || (!full && i !== n - 1)) return; spot = [i, j]; canvas.again(); point(i, j); });
  const move = (ev) => { if (!geo) return; const b = canvas.getBoundingClientRect(), j = Math.floor((ev.clientX - b.left - geo.left) / geo.c), i = Math.floor((ev.clientY - b.top - geo.top) / geo.r); if (i < 0 || j < 0 || i >= n || j >= n || (!full && i !== n - 1) || (i === spot[0] && j === spot[1])) return; spot = [i, j]; canvas.again(); point(i, j); };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', move);
}

// The fixed table that makes the key of the cable's head: 64 lines of 768 numbers, in steps of `scale`. The browser multiplies with them itself.
let kept = null;
export const loadTables = () => (kept ??= Promise.all([fetch(new URL('../data/tables.bin', import.meta.url)).then((r) => r.arrayBuffer()), fetch(new URL('../data/tables.json', import.meta.url)).then((r) => r.json())])
  .then(([bin, d]) => ({ w: new Int16Array(bin), ...d })).catch((e) => { kept = null; throw e; }));
