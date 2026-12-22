// Matrix multiplication, one step at a time: a pair of rows, and then every pair at once. All numbers are the head's own.
import { word } from './data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), UP = '143,240,178', DOWN = '232,102,78', MARK = '#ffc877', SOFT = '#8db59d';
const num = (v, digits = 1) => v.toLocaleString('nl-NL', { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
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

// Two rows of 64 numbers, laid on each other: every pair multiplied, and the products added up from left to right.
export function pairs(canvas, q, k, asks, has, { born = performance.now(), point } = {}) {
  const products = q.map((v, i) => v * k[i] / 1e6), top = 9.1, sums = []; products.reduce((s, v, i) => (sums[i] = s + v), 0);
  const total = sums.at(-1), most = Math.max(24, ...sums.map(Math.abs)); let hot = -1, geo = null;
  stage(canvas, (w) => (w < 560 ? 176 : 196), (x, w, h, t) => {
    const small = w < 560, left = small ? 62 : 112, right = small ? 62 : 118, c = (w - left - right) / 64, front = calm.matches ? 64 : Math.min(64, (t - born) / 24), row = small ? 20 : 24, mid = row * 2 + 14 + (h - row * 2 - 14) / 2, half = (h - row * 2 - 18) / 2;
    geo = { left, c };
    [[q, 4.6, asks, 'query'], [k, 6.2, has, 'key']].forEach(([list, max, who, name], r) => {
      const y = r * (row + 3); x.textAlign = 'left'; label(x, `${who}`, 0, y + row / 2 - (small ? 4 : 5), left - 6, small ? 11 : 14, r ? MARK : '#dcebe2', 700); label(x, name, 0, y + row / 2 + (small ? 7 : 9), left - 6, small ? 8 : 9);
      list.forEach((v, i) => { const s = Math.min(1, Math.abs(v / 1000) / max); x.fillStyle = `rgba(${v < 0 ? DOWN : UP},${0.05 + 0.95 * s ** 0.8 * (hot < 0 || hot === i ? 1 : 0.35)})`; x.fillRect(left + i * c, y, Math.max(1, c - 1), row); });
    });
    x.textAlign = 'left'; label(x, 'opgeteld', 0, mid, left - 6, small ? 10 : 12);
    x.fillStyle = 'rgba(141,181,157,.35)'; x.fillRect(left, mid, 64 * c, 1);
    products.forEach((v, i) => { if (hot !== i) return; const y = v / top * half * 0.9; x.fillStyle = `rgba(${v < 0 ? DOWN : UP},.95)`; x.fillRect(left + i * c, y > 0 ? mid - y : mid, Math.max(1, c - 1), Math.max(1, Math.abs(y))); });
    x.strokeStyle = MARK; x.lineWidth = 2; x.lineJoin = 'round'; x.beginPath(); x.moveTo(left, mid);
    for (let i = 0; i < front; i++) x.lineTo(left + (i + 1) * c, mid - sums[i] / most * half * 0.92);
    x.stroke();
    const now = sums[Math.max(0, Math.ceil(front) - 1)]; label(x, `${now > 0 ? '+' : ''}${num(now)}`, left + 64 * c + 8, Math.max(row * 2 + 26, Math.min(h - 14, mid - now / most * half * 0.92)), right - 8, small ? 17 : 27, MARK, 700);
    return front < 64;
  });
  const move = (ev) => { const i = geo ? Math.floor((ev.clientX - canvas.getBoundingClientRect().left - geo.left) / geo.c) : -1, n = i >= 0 && i < 64 ? i : -1; if (n !== hot) { hot = n; canvas.again(); point(n < 0 ? null : [q[n] / 1000, k[n] / 1000, products[n]]); } };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', move); canvas.addEventListener('pointerleave', () => { hot = -1; canvas.again(); point(null); });
  return total;
}

// Every piece asks every piece. `score(from, to)` is the sum of 64 products, `share` what softmax makes of it; `full` or only the last row; `at` is the cell you point at.
export function grid(canvas, tokens, score, share, { full, shares, at, born = performance.now(), point }) {
  const n = tokens.length; let geo = null, spot = at;
  stage(canvas, (w) => (w < 480 ? 200 : 300), (x, w, h, t) => {
    const left = w < 480 ? 54 : 78, c = (w - left) / n, r = h / n, past = calm.matches ? 99 : (t - born) / 1000; geo = { left, c, r };
    for (let i = 0; i < n; i++) {
      const on = full || i === n - 1; x.textAlign = 'right';
      label(x, word(tokens[i]), left - 6, (i + 0.5) * r, left - 8, 10, spot[0] === i ? '#fff' : on ? SOFT : '#2b4a3a', spot[0] === i ? 700 : 400);
      for (let j = 0; j < n; j++) {
        const px = left + j * c, y = i * r, here = spot[0] === i && spot[1] === j;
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
  const move = (ev) => { if (!geo) return; const b = canvas.getBoundingClientRect(), j = Math.floor((ev.clientX - b.left - geo.left) / geo.c), i = Math.floor((ev.clientY - b.top) / geo.r); if (i < 0 || j < 0 || i >= n || j >= n || (!full && i !== n - 1) || (i === spot[0] && j === spot[1])) return; spot = [i, j]; canvas.again(); point(i, j); };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', move);
}

// A word's row of 768 numbers falls through three fixed tables and comes out as three rows of 64. Your browser does the multiplying: 3 x 64 x 768.
const NAMES = [['query', 'vraag'], ['key', 'sleutel'], ['value', 'waarde']];
let kept = null;
export const loadTables = () => (kept ??= Promise.all([fetch(new URL('../data/tables.bin', import.meta.url)).then((r) => r.arrayBuffer()), fetch(new URL('../data/tables.json', import.meta.url)).then((r) => r.json())])
  .then(([bin, d]) => {
    const w = new Int8Array(bin), picture = Object.assign(document.createElement('canvas'), { width: 768, height: 192 }), x = picture.getContext('2d'), img = x.createImageData(768, 192);
    w.forEach((v, i) => { const s = Math.min(1, Math.abs(v) / 34) ** 0.9; img.data.set(v < 0 ? [232, 102, 78, 235 * s] : [143, 240, 178, 235 * s], i * 4); });
    x.putImageData(img, 0, 0); return { w, picture, ...d };
  }).catch((e) => { kept = null; throw e; }));
export function tables(canvas, row, scale, who, { w, picture, scale: step, base }, { born = performance.now() } = {}) {
  const out = Array.from(base), top = [4.6, 6.2, 5.2]; let done = 0;
  const strip = Object.assign(document.createElement('canvas'), { width: 768, height: 1 }), sx = strip.getContext('2d'), img = sx.createImageData(768, 1), most = row.reduce((m, v) => Math.max(m, Math.abs(v)), 1);
  row.forEach((v, i) => img.data.set(v < 0 ? [232, 102, 78, 255 * Math.min(1, Math.abs(v) / most * 4)] : [255, 200, 119, 255 * Math.min(1, v / most * 4)], i * 4)); sx.putImageData(img, 0, 0);
  stage(canvas, (width) => (width < 560 ? 190 : 226), (x, width, h, t) => {
    const small = width < 560, left = small ? 58 : 104, end = small ? 26 : 44, wide = width - left - end - 10, first = 20, gap = 8, tall = (h - first - 12 - 2 * gap) / 3, front = calm.matches ? 768 : Math.min(768, Math.floor((t - born) / 2.6));
    for (; done < front; done++) { const v = row[done] * scale * step; if (v) for (let o = 0; o < 192; o++) out[o] += v * w[o * 768 + done]; }
    x.imageSmoothingEnabled = true; x.textAlign = 'left'; label(x, who, 0, first / 2, left - 6, small ? 11 : 14, MARK, 700); x.drawImage(strip, left, 0, wide, first - 3);
    NAMES.forEach(([name, dutch], k) => {
      const y = first + 9 + k * (tall + gap); label(x, name, 0, y + tall / 2 - 6, left - 6, small ? 10 : 13, '#dcebe2', 700); label(x, dutch, 0, y + tall / 2 + 8, left - 6, small ? 8 : 9);
      x.globalAlpha = 0.5; x.drawImage(picture, 0, k * 64, 768, 64, left, y, wide, tall);
      if (front < 768) { x.globalAlpha = 1; x.drawImage(picture, Math.max(0, front - 40), k * 64, 40, 64, left + Math.max(0, front - 40) / 768 * wide, y, 40 / 768 * wide, tall); }
      x.globalAlpha = 1;
      for (let o = 0; o < 64; o++) { const v = out[k * 64 + o]; x.fillStyle = `rgba(${v < 0 ? DOWN : UP},${0.06 + 0.94 * Math.min(1, Math.abs(v) / top[k]) ** 0.8})`; x.fillRect(left + wide + 10, y + o * tall / 64, end, Math.max(0.8, tall / 64 - 0.4)); }
    });
    if (front < 768) { x.fillStyle = MARK; x.fillRect(left + front / 768 * wide, 0, 1.5, h); }
    return front < 768;
  });
}
