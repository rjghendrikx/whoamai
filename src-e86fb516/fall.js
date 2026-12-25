// The odds as falling code: 100 columns, each 1%, spelling the piece it stands for. Nothing in it is decoration.
import { word } from './data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), GAP = 5, INK = { answer: '#ffc877', other: '#8ff0b2', rest: '#5f9a79' };
document.fonts.load('700 16px "Martian Mono"').catch(() => {});

// Neighbours with the same piece belong together; from three columns on a piece gets its name, all others are the rest.
export function groups(columns) {
  const g = [];
  for (const w of columns) if (g.at(-1)?.w === w) g.at(-1).n++; else g.push({ w, n: 1 });
  const rest = g.filter((x) => x.n < 3).flatMap((x) => Array(x.n).fill(x.w));
  return [...g.filter((x) => x.n >= 3), ...(rest.length ? [{ rest, n: rest.length }] : [])];
}

// Paints until the canvas leaves the page. `born` is when the columns started to fall, `lit` the one column that was drawn.
export function fall(canvas, columns, answer, { born = performance.now(), lit = null, rows = 8 } = {}) {
  const g = groups(columns);
  let last = 0, seen = false;
  const frame = (t) => {
    if (canvas.isConnected) seen = true; else if (seen) return;
    requestAnimationFrame(frame);
    if (!canvas.clientWidth || t - last < 33) return;
    last = t;
    const total = canvas.clientWidth, narrow = total < 560, tall = narrow ? rows - (innerHeight <= 752 ? 4 : 3) : rows, per = narrow ? 50 : 100, W = (total - (narrow ? 0 : GAP * (g.length - 1))) / per;
    const S = Math.min(W * 1.75, 19), H = S * 1.12, deck = tall * H + 12, high = deck * (100 / per), r = Math.min(2, devicePixelRatio), x = canvas.getContext('2d');
    if (canvas.width !== Math.round(total * r) || canvas.height !== Math.round(high * r)) { canvas.width = Math.round(total * r); canvas.height = Math.round(high * r); canvas.style.height = `${high}px`; }
    x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, total, high); x.textAlign = 'center'; x.fontStretch = 'extra-condensed';
    let at = 0;
    g.forEach((k, gi) => { for (let j = 0; j < k.n; j++, at++) {
      const w = word(k.rest ? k.rest[j] : k.w), colour = (k.rest ? k.rest[j] : k.w) === answer ? INK.answer : k.rest ? INK.rest : INK.other, spell = k.rest ? w : `${w} `;
      const px = ((at % per) + 0.5) * W + (narrow ? 0 : gi * GAP), top = Math.floor(at / per) * deck, dim = lit === null || lit === at ? 1 : 0.16;
      const head = calm.matches ? 99 : ((t - born) / 1000 - ((at * 0.618) % 1) * 0.35) * 26;
      for (let i = 0; i < Math.min(tall, head); i++) {
        const c = k.rest ? spell[i] : spell[(i + j) % spell.length]; if (!c || c === ' ') continue;
        const flow = calm.matches ? 0.6 : (((i / tall - t * 0.00016 * (0.6 + ((at * 0.37) % 1)) + at * 0.618) % 1) + 1) % 1, first = !calm.matches && head - i < 2.5;
        x.globalAlpha = (first ? 1 : 0.62 + 0.38 * flow ** 3) * dim; x.fillStyle = first ? '#f2fff6' : colour;
        x.font = `${k.rest ? 400 : 700} ${S}px "Martian Mono"`; x.fillText(c, px, top + (i + 0.85) * H);
      }
      x.globalAlpha = dim; x.fillStyle = colour; x.fillRect(px - W / 2, top + tall * H + 4, W + 0.5, 2); x.globalAlpha = 1;
    } });
  };
  requestAnimationFrame(frame);
  return g;
}

// The cable: one wire for every 1% of attention, from the thing looked at to where it is looked from. `torn` 0..1: cut in the middle, the halves fall. Returns the middle.
export function cable(canvas, from, to, count, { grow = 1, torn = 0 } = {}) {
  const box = canvas.getBoundingClientRect(), r = Math.min(2, devicePixelRatio), x = canvas.getContext('2d');
  canvas.width = Math.round(box.width * r); canvas.height = Math.round(box.height * r); x.setTransform(r, 0, 0, r, 0, 0);
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), sx = a.left + a.width / 2 - box.left, sy = a.bottom - box.top + 1, ex = b.right - 14 - box.left, ey = b.top - box.top + 3;
  const step = Math.min(1.7, (a.width + 16) / count), wide = (count - 1) * step, side = ex > sx ? 1 : -1, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], f = torn * torn; x.lineWidth = step * 0.6; x.strokeStyle = INK.answer;
  for (let i = 0; i < count; i++) {
    const o = i * step - wide / 2, y = (sy + ey) / 2 - side * o * 0.22, A = [sx + o, sy], B = [sx + o, y + 6], C = [ex + o * 0.55, y - 6], D = [ex + o * 0.55, ey];
    x.globalAlpha = (i % 10 === 9 ? 0.25 : 0.75) * (1 - 0.45 * f); x.setLineDash([1600 * grow, 9000]); x.beginPath();
    if (!torn) { x.moveTo(...A); x.bezierCurveTo(...B, ...C, ...D); } else {
      const ab = mid(A, B), bc = mid(B, C), cd = mid(C, D), abc = mid(ab, bc), bcd = mid(bc, cd), m = mid(abc, bcd), fray = ((i * 0.618) % 1 - 0.5) * 10 * f, fall = (p, dx, dy) => [p[0] + dx * f, p[1] + dy * f];
      x.moveTo(...A); x.bezierCurveTo(...ab, ...fall(abc, -side * (m[0] - sx) * side * 0.6, 4), ...fall(m, -(m[0] - sx) * 0.85 + fray, 5 + fray * 0.3)); // hangs from the word
      x.moveTo(...D); x.bezierCurveTo(...cd, ...fall(bcd, (ex - m[0]) * 0.6, 8), ...fall(m, (ex - m[0]) * 0.8 + fray, (ey - m[1]) * 0.55 + fray * 0.3)); // lies on the ending
    }
    x.stroke();
  }
  return [Math.min(Math.max(sx, ex) + 64, box.width - 56), (sy + ey) / 2]; // beside it, so you see it break
}
