// The tour. Every stop: predict, do it, see it, and see the sum behind it (sheet.js). Numbers come from the data; tools/export.py verifies the claims.
import { PROMPTS, percent } from './data.js';

const { starry, count, letter, reply, mirelda, romeo } = PROMPTS;
const says = (d, name = '') => percent(d.runs[name].p);
const RINGS = Array.from({ length: 24 }, (_, i) => `${i % 2 ? 'm' : 'a'}${i >> 1}`);
const kept = RINGS.filter((k) => count.runs[k].top[0][0] === count.answer).length;
const lookAt = (d, b, h, piece) => percent(d.look(b, h, d.tokens.length - 1)[d.tokens.indexOf(piece)]);
const others = percent(mirelda.control.reduce((a, b) => a + b) / mirelda.control.length);

// Rings that can be the hidden fault: without them the reply goes wrong, and the first change shows in their own block.
export const FAULTS = ['a8', 'm5', 'a9', 'm2', 'a11'];

export const STOPS = [
  { closed: true, prompt: 'starry', title: 'De kamer', text: [] }, // the way in: journey.js
  {
    part: 'Lezen', prompt: 'starry', focus: 'tokens', sheet: 'pieces', from: 1, title: 'Tekst wordt getallen',
    text: ['“The Starry Night was painted by Vincent van…” De machine leest geen letters en geen woorden. Ze knipt tekst in stukjes.'],
    ask: 'In hoeveel stukjes knipt ze “Starry”?',
    options: ['Eén', 'Twee', 'Zes, elke letter apart'], right: 1,
    reveal: ['“Star” en “ry”. Veel voorkomende stukken tekst hebben een eigen nummer, de rest wordt samengesteld.',
      'Achter elk nummer hangt een rij van 768 getallen, en die is geleerd. Elke stip hieronder is er een: groen boven nul, amber eronder. De plek in de zin wordt erbij opgeteld. Klik op een ander stukje.'],
  },
  {
    part: 'Lezen', prompt: 'starry', guess: true, scrub: true, title: 'Een gok die groeit',
    text: ['Die getallen stromen door twaalf blokken. We kunnen na elk blok vragen: wat zou je nu zeggen? Dat is een benadering, want het model is dan nog niet klaar.'],
    ask: '“…painted by Vincent van”. In blok 9 en 10 lezen we een andere naam af. Hoe gaat die verder?',
    options: ['van der …', 'van Dyck', 'van Rijn'], right: 0,
    reveal: ['Sleep het licht door de machine. Eerst herhaalt het “van”, dan een vaag “ney”, dan “van der”, en pas in blok 11 “Go”: het eerste stukje van Gogh.',
      'De kolommen tonen hoe waarschijnlijk het echte antwoord op dat punt is. Je ziet waar het zichtbaar wordt, niet waar het vandaan komt.'],
  },
  {
    part: 'Lezen', prompt: 'starry', guess: true, sheet: 'sum', title: 'Eén lange optelsom',
    text: ['De draden door de machine zijn stromen: elk stukje heeft zijn eigen stroom van 768 getallen. De felle is van het laatste stukje, want daar valt de gok. Geen ring vervangt een stroom. Elke ring leest hem, en telt er iets bij op.'],
    ask: 'Welke ring duwt zelf het hardst naar “Go”, van Gogh?',
    options: ['De allereerste', 'Ze doen allemaal evenveel', 'De allerlaatste'], right: 2,
    reveal: ['De laatste rode ring. Hieronder staat de hele som: alle bijdragen samen zijn precies de uitkomst.',
      'Dit is het belangrijkste idee van een transformer. Het is geen lopende band waar steeds iets nieuws uitkomt, maar een kladblok waar iedereen op bijschrijft. Wijs een balk aan en zie welke ring het is.'],
  },
  {
    part: 'Kijken', prompt: 'letter', guess: true, scrub: true, then: { prompt: 'reply' }, title: 'Een brief aan Theo',
    text: [`Vincent en Theo wonen ver uit elkaar. Vincent schrijft een brief aan… Het model zegt Theo, met ${says(letter)}. Dat is niet veel, maar wel zijn eerste keus.`],
    ask: 'Nu schrijft Theo de brief. Wat zegt het dan?',
    options: ['Nog steeds Theo', 'Vincent', 'Het raakt in de war'], right: 1,
    reveal: [`Vincent, met ${says(reply)}. Eén woord verandert, en het antwoord draait om.`,
      'Tot en met blok 7 is de gok bij beide zinnen gelijk. In blok 10 springt ineens de naam naar voren. Daarna zakt hij weer: halverwege is het antwoord nog niet af. In blok 10 gaan we kijken.'],
  },
  {
    part: 'Kijken', prompt: 'letter', focus: 'a9', head: 9, sheet: 'attend', title: 'Vraag, sleutel, waarde',
    text: ['Alleen in een zwarte ring raken de stromen elkaar: daar haalt elk stukje informatie op bij eerdere stukjes. Dat doen twaalf koppen naast elkaar. Dit is kop 10 van blok 10, en we kijken vanaf het laatste stukje: “to”.'],
    ask: 'Een brief aan… Naar welk stukje kijkt deze kop het meest?',
    options: ['letter', 'Vincent', 'Theo'], right: 2,
    reveal: [`Naar Theo, met ${lookAt(letter, 9, 9, ' Theo')}. Hieronder staat hoe dat gaat, in vijf stappen, met de getallen van deze kop. Loop ze door.`,
      'Vraag en sleutel bepalen waar hij kijkt. De waarde bepaalt wat hij meeneemt. Dat verschil wordt straks belangrijk.'],
  },
  {
    part: 'Kijken', prompt: 'letter', focus: 'a4', head: 11, sheet: 'attend', step: 3, title: 'Koppen hebben gewoonten',
    text: ['Elke kop heeft eigen vragen en sleutels, geleerd uit tekst. Sommige hebben een gewoonte die je zo kunt zien.'],
    ask: 'Wat doet kop 12 van blok 5?',
    options: ['Hij zoekt namen', 'Hij kijkt één stukje terug', 'Hij kijkt naar het begin'], right: 1,
    reveal: ['Altijd één stukje terug. Klik op een ander stukje en je ziet het verspringen.',
      'Probeer andere koppen. Veel ervan staren naar het eerste stukje. Dat is vaak een rustplek: aandacht moet samen 100% zijn, dus ook wie niets zoekt, kijkt ergens naar.'],
  },
  {
    part: 'Kijken', prompt: 'mirelda', focus: 'a5', head: 5, sheet: 'attend', step: 3, title: 'Een stad die niet bestaat',
    text: ['“The old map shows a town called Mirelda. Nobody remembers Mire…” Die stad hebben wij verzonnen, en toch maakt het model de naam goed af.'],
    ask: 'Hoe kan dat?',
    options: ['De naam stond in zijn training', 'Het zoekt in de zin zelf', 'Geluk'], right: 1,
    reveal: [`De naam bestaat uit drie stukjes: M, ire en lda. Deze kop kijkt vanaf “ire” voor ${lookAt(mirelda, 5, 5, 'lda')} naar “lda”: het stukje dat er de vorige keer achter kwam.`,
      'Zo’n kop heet een inductiekop. Hij zoekt: waar kwam “ire” al eens voor, en wat volgde? De kop van de vorige stop helpt hem: die noteert bij elk stukje wat ervoor stond. Dat is een werkwijze, geen herinnering.'],
  },
  {
    part: 'Ingrijpen', prompt: 'mirelda', focus: 'a5', head: 5, dial: true, then: { focus: null, guess: true, out: { 'h5.5': 1 } }, title: 'Haal die kop dan weg',
    text: ['Je hebt de kop gevonden die de naam terugvindt. Zonder hem moet het dus misgaan.'],
    ask: 'Wat gebeurt er als we alleen deze kop weghalen?',
    options: ['Het gokt een ander stukje', 'De zekerheid halveert', 'Bijna niets'], right: 2,
    reveal: [`Van ${says(mirelda)} naar ${says(mirelda, 's1')}. Meer koppen kijken naar “lda”; samen dragen ze het antwoord. Haal er meer weg. Wanneer breekt het?`,
      `Acht willekeurige andere koppen uit dezelfde blokken weghalen kost bijna niets: gemiddeld blijft ${others} over. Een weggehaalde kop geeft alleen nog zijn gemiddelde door.`],
  },
  {
    part: 'Ingrijpen', prompt: 'letter', focus: 'a10', head: 7, shown: true, sheet: 'attend', step: 4, late: true, then: { focus: null, guess: true, out: { 'h10.7': 1 } }, title: 'Kijken is nog geen helpen',
    text: [`Terug naar de brief. Kop 8 in blok 11 kijkt voor ${lookAt(letter, 10, 7, ' Theo')} naar Theo, nog harder dan kop 10 van blok 10. En Theo is de naam die wij verwachten.`],
    ask: 'Wat gebeurt er met Theo als we deze kop weghalen?',
    options: ['Hij verdwijnt', 'Hij wordt iets minder waarschijnlijk', 'Hij wordt juist waarschijnlijker'], right: 2,
    reveal: [`Hij stijgt van ${says(letter)} naar ${says(letter, 'h10.7')}. Kijk wat deze kop opschrijft: het hardst omlaag duwt hij… Theo.`,
      `Onderzoekers noemen dat copy suppression: niet te snel herhalen wat er al staat. Zonder kop 10 van blok 10 zakt Theo juist, naar ${says(letter, 'h9.9')}. Aandacht laat zien waar een kop kijkt, niet wat hij ermee doet.`],
  },
  {
    part: 'Weten', prompt: 'letter', focus: 'm11', sheet: 'neurons', title: 'Wat een rode ring toevoegt',
    text: ['Na het kijken komt het verwerken. Een rode ring kijkt niet meer naar andere stukjes. Hij heeft 3072 neuronen, die elk op iets in de stroom reageren.'],
    ask: 'Neuron 2652 staat hier aan. Welke woorden duwt het omlaag?',
    options: ['Theo en Vincent', 'he en his', 'brief en papier'], right: 1,
    reveal: ['“He” en “his”. Zo maakt het ruimte voor een naam, want “his” was de grootste concurrent van Theo.',
      'Bij Romeo en Julia en bij Theo’s antwoord doet het hetzelfde. Wat het omhoog duwt is veel zwakker en lijkt nergens op. Andere neuronen zijn lastiger te lezen, omdat ze op meerdere dingen reageren. Daarom zoeken onderzoekers naar betere eenheden dan losse neuronen.'],
  },
  {
    part: 'Kiezen', prompt: 'letter', focus: 'output', sheet: 'exit', title: 'Van stroom naar kansen',
    text: ['Aan het eind wordt de stroom vergeleken met alle 50.257 stukjes die het model kent. Elk stukje krijgt een score.'],
    ask: 'De score van Theo is −73. Is dat slecht?',
    options: ['Ja, het hoort boven nul te zijn', 'Dat zegt niets, alleen verschillen tellen', 'Ja, dus het twijfelt'], right: 1,
    reveal: ['Tel bij alle scores 100 op en de kansen blijven gelijk. Het gaat erom hoeveel een stukje voorligt op de rest. Elk punt verschil scheelt een factor 2,7.',
      'Draai aan de temperatuur. Laag maakt verschillen groter, hoog maakt ze kleiner. Dit is dezelfde knop als bij de eerste wand.',
      'Waar komen al die vaste getallen vandaan? Ze zijn vooraf ingesteld, door eindeloos vaak het volgende stukje te laten raden. Tijdens het lezen verandert daar niets aan. Alleen de stroom is nieuw.'],
  },
  {
    part: 'Kiezen', prompt: 'letter', focus: 'a4', head: 11, sheet: 'memory', title: 'Waarom het zo snel kan',
    text: ['Er is een stukje gekozen. Dat komt achter de zin, en het gaat weer door alle twaalf blokken. Zo gaat dat bij elk stukje tekst dat je ooit van een chatbot kreeg.'],
    ask: 'Wat moet het opnieuw uitrekenen als er één stukje bij komt?',
    options: ['De hele zin', 'Alleen het nieuwe stukje', 'De laatste helft'], right: 1,
    reveal: ['Alleen het nieuwe. Een stukje kijkt nooit vooruit, dus voor de oude verandert er niets. Zet er een stukje bij en schakel het geheugen uit om het verschil te zien.',
      'Dit is ook waarom lange gesprekken geheugen kosten: van elk stukje blijven in elk blok de sleutels en waarden bewaard.'],
  },
  {
    part: 'Zelf', prompt: 'count', guess: true, pull: 'm9', title: 'Trek er een ring uit',
    text: ['Nu jij. Haal je een ring weg, dan stroomt de rest gewoon door. Weg betekent hier: hij geeft alleen nog zijn gemiddelde, wat er ook binnenkomt.'],
    ask: 'Er zijn 24 ringen. Bij hoeveel blijft het antwoord “Friday” als je er één weghaalt?',
    options: ['3', '12', String(kept)], right: 2,
    reveal: [`Bij ${kept}. Maar niet zonder schade: zonder de zwarte ring in blok 2 zakt Friday van ${says(count)} naar ${says(count, 'a1')}.`,
      'Sleep een ring omhoog. Halverwege is hij half weg. Trek ook aan de allereerste rode: zonder die raakt het model meteen de weg kwijt. Zie je het antwoord kantelen?'],
  },
  {
    part: 'Zelf', prompt: 'reply', guess: true, fault: true, title: 'De machine is stuk',
    text: ['Eén ring reageert nergens meer op, en Theo’s brief komt niet meer aan. Zoek waar de gok voor het eerst afwijkt van een gezonde machine: bij deze fouten zit de kapotte ring in dat blok. Klik de ring aan die je verdenkt.'],
  },
  {
    part: 'Zelf', prompt: 'romeo', guess: true, goal: true, title: 'Een brief voor Julia',
    text: [`Deze machine is heel, maar ze twijfelt. Romeo schrijft een brief aan… “his”. Juliet staat op ${says(romeo)}, net tweede.`,
      'Haal één onderdeel weg, zodat de brief bij Juliet aankomt. Denk aan de kop die Theo omlaag duwde.'],
    solved: 'Aangekomen. Je hebt niets toegevoegd: Juliet zat er al in, en zonder dit onderdeel komt ze bovenaan.',
  },
  {
    part: 'Zelf', prompt: 'letter', guess: true, title: 'Begrijpt het dit?',
    text: ['Je hebt het model van binnen gezien. Waar rust jouw antwoord op?'],
    evidence: [
      ['Het geeft goede antwoorden', 'Bij Theo won de naam nipt, bij Romeo verloor hij nipt, terwijl de zin bijna hetzelfde is. Goede antwoorden alleen zeggen nog niet hoe ze tot stand komen.'],
      ['Het heeft een werkwijze', 'Dat zag je bij Mirelda: het vond een naam terug die het alleen uit deze zin kon halen. Of dat ook begrijpen is, hangt af van wat je met begrijpen bedoelt.'],
      ['Het zijn maar optellingen', 'Dat klopt deels: elke ring telt iets op bij de stroom, maar binnen een ring wordt ook vermenigvuldigd en gedrempeld. En geldt “maar” dan ook voor zenuwcellen? Waar iets van gemaakt is, zegt niet meteen wat het kan.'],
      ['Het kent de wereld niet', 'Het heeft alleen tekst gezien, nooit een brief of een sterrennacht. Dat zie je nergens in deze machine terug. Je antwoord rust dan op iets van buiten de machine.'],
    ],
  },
  {
    part: 'Zelf', prompt: 'west', guess: true, bench: true, title: 'De werkbank',
    text: ['De machine is nu van jou. Klik een ring aan en je ziet zijn berekening. Welke ring kan de zon niet missen?'],
  },
];
