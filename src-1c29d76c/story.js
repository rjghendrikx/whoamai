// The tour. Every stop: predict, do it, see it, and see the sum behind it (sheet.js). Numbers come from the data; tools/export.py verifies the claims.
import { PROMPTS, percent, word } from './data.js';

const { spoon, bridge } = PROMPTS;
const says = (d, name = '') => percent(d.runs[name].p);
const lookAt = (d, b, h, piece) => percent(d.look(b, h, d.tokens.length - 1)[d.tokens.indexOf(piece)]);
const others = percent(spoon.control.reduce((a, b) => a + b) / spoon.control.length);

// Rings that can be the hidden fault: without them the spoon is gone, and the first change shows in their own block.
export const FAULTS = ['a9', 'a7', 'a11', 'm0', 'a10'];

export const STOPS = [
  { id: 'desk', closed: true, prompt: 'spoon', title: 'De kamer', text: [] }, // the way in: journey.js
  { // the first thing you do, with nothing else on: the sentence, the odds, one choice. The cable comes with the first swap, and then the machine lights up.
    id: 'spoon', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, sheet: 'fall', then: { prompt: 'bridge' }, title: 'Er is geen lepel',
    text: [`GPT-2 leest deze zin en gokt het volgende woord: spoon, met ${says(spoon)}. Kent het de film?`],
    ask: 'Zet bridge neer in plaats van spoon. Wat zegt het dan?',
    options: ['Nog steeds spoon', 'bridge', 'truth'], right: 1,
    reveal: ['Geen film nodig: het leest terug in jouw zin. Wat zet jij neer?',
      `Met alleen “There is no” zegt het ${word(spoon.bare[0])}, met ${percent(spoon.bare[1])}.`],
    cut: true, cable: [10, 0], swap: ['spoon', 'bridge', 'mirror'], // the head that fetches the word, and the words you can put there
  },
  // The cable of the spoon, taken apart. One sentence, one head, one step at a time; the machine stays dark until you have seen all of it.
  {
    id: 'match', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, dark: true, sheet: 'match', cable: [10, 0], then: { cabled: true }, title: 'Hoe weet de kabel waarheen?',
    text: ['Elk woord is hier een rij getallen. “no” stuurt een vraag rond (query), elk ander woord heeft een sleutel (key). Vermenigvuldig ze per paar en tel op.'],
    ask: 'Bij “the” komt daar −21,7 uit. Welke sleutel past het best?',
    options: ['truth', 'spoon', 'impossible'], right: 1,
    reveal: ['64 keer vermenigvuldigen en optellen: meer is zoeken hier niet. Probeer andere woorden.', 'Geen enkel paar beslist het. Het allergrootste duwt spoon zelfs omlaag.'],
  },
  {
    id: 'threads', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, dark: true, wired: true, sheet: 'threads', cable: [10, 0], title: 'Honderd draden',
    text: ['De scores verdelen de honderd draden van de kabel.'],
    ask: 'Spoon heeft 15,9, Do 13,4 en bend 7,9. Hoe verdeelt dat?',
    options: ['Alles naar spoon', '41, 30 en 15', 'Alle drie evenveel'], right: 1,
    reveal: ['Acht punten meer is 2,7 keer zoveel draden. Dus wint spoon, maar niet alles.', 'Dit heet softmax: deel de score door 8, neem e tot die macht, en maak het samen honderd. Alleen het verschil telt.'],
  },
  {
    id: 'value', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, dark: true, wired: true, sheet: 'value', cable: [10, 0], swap: ['spoon', 'bridge', 'mirror'], title: 'Wat komt er door de kabel?',
    text: ['Niet de sleutel, maar een derde rij van 64 getallen: de waarde (value). Die kunnen we terugvertalen naar woorden.'],
    ask: 'Wat stuurt spoon?',
    options: ['Alleen het woord spoon', 'spoon, en dingen eromheen', 'nothing'], right: 1,
    reveal: ['Ook culinary en bowls. De sleutel lokt de kabel, de waarde reist erdoor. Zet eens iets anders neer.', 'Van elk woord komt zoveel mee als het draden heeft. Samen worden ze één rij getallen, en die komt bij “no” terecht.'],
  },
  {
    id: 'tables', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, dark: true, wired: true, sheet: 'tables', cable: [10, 0], title: 'Wat is de matrix?',
    text: ['Vraag, sleutel en waarde: waar komen ze vandaan? De rij van een woord gaat door drie tabellen vol getallen. Zo’n tabel heet een matrix.'],
    ask: 'Wat verandert er als er een ander woord doorheen gaat?',
    options: ['De tabellen', 'Alleen wat eruit komt', 'Allebei'], right: 1,
    reveal: ['De tabellen staan vast. Daarin zit alles wat deze kop geleerd heeft. Stuur er maar een ander woord door.', 'Eén getal rechts is de hele rij erboven, keer één regel van de tabel, opgeteld. Net als bij de sleutels, maar dan 768 lang.'],
  },
  {
    id: 'grid', part: 'De kabel', prompt: 'spoon', guess: true, shown: true, dark: true, wired: true, sheet: 'grid', cable: [10, 0], title: 'Alles tegelijk',
    text: ['Dit is de rij van “no”. Maar elk woord stelt zijn eigen vraag, aan alle woorden ervoor.'],
    ask: 'Waar kijken de andere 23 woorden naar?',
    options: ['Naar het woord ervoor', 'Vooral naar het eerste woord', 'Ook naar spoon'], right: 1,
    reveal: ['Wie niets te vragen heeft, rust uit op het eerste woord. Alleen “no” breekt uit, naar spoon.', 'Alle vragen keer alle sleutels, in één klap: dat is matrixvermenigvuldiging, en daar zijn videokaarten goed in. De helft blijft dicht, want vooruitkijken mag niet.'],
  },
  // All of them.
  {
    id: 'habits', part: 'Meer kabels', prompt: 'spoon', focus: 'a4', head: 11, sheet: 'attend', step: 3, title: 'Honderdvierenveertig',
    text: ['In de machine zit zo’n kabel in een zwarte ring. Officieel heet hij een kop. Er zitten er twaalf in elke ring, 144 in totaal, en elk stelt zijn eigen vraag.'],
    ask: 'Wat zoekt deze, kop 12 in blok 5?',
    options: ['Dingen', 'Het woord ervoor', 'Het begin van de zin'], right: 1,
    reveal: ['Altijd één terug, vanaf elk woord. Klik maar op een ander woord in de ring.',
      'Probeer andere koppen. Veel ervan rusten op het eerste woord: aandacht moet samen 100% zijn, dus ook wie niets zoekt, kijkt ergens naar.'],
  },
  {
    id: 'dial', part: 'Meer kabels', prompt: 'spoon', focus: 'a10', head: 0, dial: true, then: { focus: null, guess: true, out: { 'h10.0': 1 } }, title: 'Knip er meer',
    text: [`Zonder onze kabel zakte spoon naar ${says(spoon, 's1')}, maar het bleef bovenaan. Er lopen er meer naar de lepel.`],
    ask: 'We knippen ze één voor één, de sterkste eerst. Wanneer wint een ander woord?',
    options: ['Bij de tweede', 'Bij de vijfde', 'Pas bij de achtste'], right: 0,
    reveal: ['Bij de tweede al: “there is no such”. Knip verder en spoon verdwijnt.', `Na acht is er nog ${says(spoon, 's8')} over. Acht willekeurige andere uit dezelfde blokken: dan blijft gemiddeld ${others} staan. Een geknipte kabel geeft alleen nog zijn gemiddelde door.`],
  },
  {
    id: 'brake', part: 'Meer kabels', prompt: 'bridge', focus: 'a10', head: 7, shown: true, sheet: 'attend', step: 4, late: true, then: { focus: null, guess: true, out: { 'h10.7': 1 } }, title: 'Eentje trekt terug',
    text: [`Vlak naast onze kabel, in dezelfde ring, zit er nog een die naar het voorwerp kijkt. Bij bridge met ${lookAt(bridge, 10, 7, ' bridge')}.`],
    ask: 'Wat gebeurt er met bridge als je die knipt?',
    options: ['Die zakt', 'Bijna niets', 'Die stijgt'], right: 2,
    reveal: [`Van ${says(bridge)} naar ${says(bridge, 'h10.7')}. Deze kabel is een rem: hij duwt bridge juist omlaag.`,
      'Onderzoekers noemen dat copy suppression: niet te snel herhalen wat er al staat. Waar een kabel naar kijkt, vertelt dus nog niet wat hij ermee doet.'],
  },
  // The rest of the machine, still on the same sentence.
  {
    id: 'growing', part: 'De machine', prompt: 'spoon', guess: true, scrub: true, title: 'Een gok die groeit',
    text: ['Twaalf blokken achter elkaar, en onze kabel zit in blok 11. We vragen na elk blok: wat zou je nu zeggen? Een beetje vals spelen, want ze is nog niet klaar.'],
    ask: 'Wat zegt ze halverwege, na blok 6?',
    options: ['spoon, maar zachter', 'longer', 'bridge'], right: 1,
    reveal: ['“There is no longer…” Sleep het licht door de machine. Pas in blok 11 verschijnt spoon: daar komt de kabel binnen.',
      'De kolommen tonen de kans op spoon. Je ziet waar het opduikt, niet waar het vandaan komt. In het laatste blok zakt die weer wat.'],
  },
  {
    id: 'sum', part: 'De machine', prompt: 'spoon', guess: true, sheet: 'sum', title: 'Eén lange optelsom',
    text: ['Elk woord heeft een eigen stroom van 768 getallen: de draden door de machine. Elke ring leest die stroom en telt er iets bij op.'],
    ask: 'Welke ring duwt het hardst naar spoon?',
    options: ['De allereerste', 'Die met onze kabel', 'De allerlaatste'], right: 1,
    reveal: ['De zwarte ring in blok 11. Geen lopende band dus, maar een kladblok waar iedereen op bijkrabbelt.',
      'Dit is de hele som: alle bijdragen samen zijn precies de uitkomst. Wijs een balk aan en zie welke ring het is.'],
  },
  {
    id: 'neuron', part: 'De machine', prompt: 'spoon', focus: 'm11', sheet: 'neurons', title: 'Wat een rode ring toevoegt',
    text: ['Na elke zwarte ring komt een rode. Die kijkt niet terug, maar verwerkt wat er is opgehaald, met 3072 neuronen.'],
    ask: 'Neuron 965 staat aan. Welke woorden duwt het omhoog?',
    options: ['herbal, foods, nutrition', 'metal, steel, iron', 'movie, actor, scene'], right: 0,
    reveal: ['Eten. Dat past wel bij een lepel.', 'De meeste neuronen zijn lastiger te lezen, omdat ze op meerdere dingen reageren.'],
  },
  {
    id: 'exit', part: 'De machine', prompt: 'spoon', focus: 'output', sheet: 'exit', title: 'Van stroom naar kansen',
    text: ['Aan het eind wordt de stroom vergeleken met alle 50.257 stukjes die het model kent. Elk stukje krijgt een score.'],
    ask: 'Spoon krijgt −111. Is dat slecht?',
    options: ['Ja, het hoort boven nul te zijn', 'Dat zegt niets, alleen verschillen tellen', 'Ja, dus het twijfelt'], right: 1,
    reveal: ['Tel bij alle scores 100 op en de kansen blijven gelijk. Het gaat erom hoeveel een stukje voorligt op de rest.',
      'Elk punt verschil scheelt een factor 2,7. Draai aan de temperatuur. Laag maakt verschillen groter, hoog maakt ze kleiner. Dit is dezelfde knop als bij de eerste wand.',
      'Waar komen al die vaste getallen vandaan? Ze zijn vooraf ingesteld, door eindeloos vaak het volgende stukje te laten raden. Tijdens het lezen verandert daar niets aan. Alleen de stroom is nieuw.'],
  },
  {
    id: 'memory', part: 'De machine', prompt: 'spoon', focus: 'a4', head: 11, sheet: 'memory', title: 'En dan opnieuw',
    text: ['Er is een woord gekozen. Dat komt achter de zin, en alles begint opnieuw. Zo gaat het bij elk stukje tekst dat je ooit van een chatbot kreeg.'],
    ask: 'Wat moet het uitrekenen als er één woord bij komt?',
    options: ['De hele zin', 'Alleen het nieuwe woord', 'De laatste helft'], right: 1,
    reveal: ['Alleen het nieuwe. Een woord kijkt nooit vooruit, dus voor de oude verandert er niets.',
      'Zet er een stukje bij en schakel het geheugen uit om het verschil te zien. Dit is ook waarom lange gesprekken geheugen kosten: van elk stukje blijven in elk blok de sleutels en waarden bewaard.'],
  },
  {
    id: 'broken', part: 'Zelf', prompt: 'spoon', guess: true, fault: true, title: 'De machine is stuk',
    text: ['Eén ring reageert nergens meer op, en de lepel is weg. Zoek waar de gok voor het eerst afwijkt van een gezonde machine: in dat blok zit de kapotte ring. Klik de ring aan die je verdenkt.'],
  },
  {
    id: 'understand', part: 'Zelf', prompt: 'spoon', guess: true, title: 'Begrijpt het dit?',
    text: ['Je hebt het model van binnen gezien. Waar rust jouw antwoord op?'],
    evidence: [
      ['Het geeft goede antwoorden', 'Spoon was goed. Maar het zegt net zo makkelijk “there is no bridge”. Een goed antwoord vertelt niet hoe het tot stand kwam.'],
      ['Het heeft een werkwijze', 'Die zag je: een kabel die zoekt, een rem die tegenhoudt, en een kladblok waar alles samenkomt. Of dat ook begrijpen is, hangt af van wat je met begrijpen bedoelt.'],
      ['Het kent de wereld niet', 'Het heeft alleen tekst gezien, nooit een lepel. Toch stuurt spoon ook culinary mee. Is dat kennis van lepels, of van zinnen over lepels?'],
    ],
  },
  {
    id: 'bench', part: 'Zelf', prompt: 'count', guess: true, bench: true, title: 'De werkbank',
    text: ['De machine is nu van jou. Klik een ring aan en je ziet zijn berekening. Welke ring kan Friday niet missen?'],
  },
];
