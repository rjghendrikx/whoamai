// Rule or habit: what GPT-2 says after a sequence, as 100 columns of falling code. First pick, then see.
// The numbers are in data/rule.json; tools/meaning.py checks the claims.
import { percent, word } from './data.js';
import { fall, groups } from './fall.js';

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(Boolean)); return e; };

// One sequence in `element`. Closed: the three answers to pick from, `pick(i)` is called with the choice.
// Open: the odds as falling code, with what the rule in the sequence would have given. `born` is when the code started to fall.
export function ruleSheet(element, seq, { open = false, picked = null, born = performance.now(), pick = () => {} } = {}) {
  const line = h('p', { className: 'sequence' }, seq.text, ' ', h('b', { className: open ? 'answer' : '' }, open ? word(seq.answer) : '?'));
  if (!open) return element.replaceChildren(line, h('div', { className: 'swap', role: 'group', ariaLabel: 'Wat zegt GPT-2?' }, seq.options.map((w, i) => h('button', { type: 'button', textContent: word(w), onclick: () => pick(i) }))));
  const g = groups(seq.columns), odds = Object.fromEntries(seq.logits.map(([w, v]) => [w, Math.exp(v - seq.logsum)])), kept = seq.answer === seq.rule;
  const canvas = h('canvas', { className: 'fall', role: 'img', ariaLabel: seq.logits.slice(0, 5).map(([w]) => `${word(w)} ${percent(odds[w])}`).join(', ') });
  fall(canvas, seq.columns, seq.answer, { born });
  element.replaceChildren(line, canvas,
    h('ul', { className: 'names' }, g.map((k) => h('li', { style: `--n:${k.n}`, className: k.rest ? 'rest' : k.w === seq.answer ? 'answer' : '' }, k.rest ? [k.n < 14 ? 'rest' : 'al het andere', h('b', {}, `${k.n}%`)] : k.n * 8 > Math.max(word(k.w).length, 5) * 6.4 ? [word(k.w), h('b', {}, percent(odds[k.w]))] : []))),
    h('p', {}, picked !== null && `${picked === seq.right ? 'Goed gegokt.' : `Jij koos ${word(seq.options[picked])}.`} `,
      kept ? `De regel geeft ${word(seq.rule)}, en dat zegt GPT-2 ook: ${percent(seq.odds[seq.answer])}.`
        : `De regel geeft ${word(seq.rule)}: ${percent(seq.odds[seq.rule])}. GPT-2 zegt ${word(seq.answer)}: ${percent(seq.odds[seq.answer])}.`));
}

// The stop, in the shape of src/story.js. It opens on the tens, asks about the days, and then lets the visitor swap.
export const ruleStop = ({ sequences: s, kept }) => ({
  part: 'Betekenis', sheet: 'rule', guess: true, shown: true, title: 'Regel of gewoonte?',
  text: [`Na “${s[0].text}” zegt GPT-2 ${word(s[0].answer)}, met ${percent(s[0].odds[s[0].answer])}. Het lijkt de regel te snappen.`],
  ask: `En na “${s[1].text}”?`,
  options: s[1].options.map(word), right: s[1].right,
  reveal: [`${word(s[1].answer)}. De regel sloeg steeds een dag over, het antwoord niet. Welke regel zat er dan achter die ${word(s[0].answer)}? Gok bij de andere rijtjes eerst zelf.`,
    `Van deze ${s.length} rijtjes volgt het antwoord ${kept} keer de regel. Aan één goed antwoord zie je dus niet welke regel erachter zit: daarvoor heb je rijtjes nodig waar twee regels iets anders voorspellen.`],
  swap: s.map((q) => q.text),
});
