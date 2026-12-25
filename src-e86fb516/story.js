// The tour. Nobody is tested here: you do something, the picture changes, and a sentence says what that was. Numbers come from the data; tools/export.py verifies the claims.
import { t } from './lang.js';
import { PROMPTS, percent, word } from './data.js';

const { spoon, bridge } = PROMPTS;
const says = (d, name = '') => percent(d.runs[name].p);
const wiresAt = (d, b, h, piece) => Math.round(d.look(b, h, d.tokens.length - 1)[d.tokens.indexOf(piece)] * 100);
const others = percent(spoon.control.reduce((a, b) => a + b) / spoon.control.length);

// Rings that can be the hidden fault: without them the spoon is gone, and the first change shows in their own block.
export const FAULTS = ['a9', 'a7', 'a11', 'm0', 'a10'];

// One idea per stop. `text` sets the scene, `ask` says what to do, the picture answers, and only then `after` names what you saw. `more` and `deep` wait behind Deeper.
// `done(state)` says when it happened; without it the worksheet or the card tells.
export const STOPS = [
  { id: 'desk', closed: true, prompt: 'spoon', title: t('The room', 'De kamer'), text: [] }, // the way in: journey.js
  {
    id: 'spoon', part: t('The cable', 'De kabel'), prompt: 'spoon', guess: true, sheet: 'fall', cable: [10, 0], swap: ['spoon', 'bridge', 'mirror'], cut: true, title: t('There is no spoon', 'Er is geen lepel'), // its words are in card.js: they follow the cable
    text: [t(`Inside we use one fixed sentence, so we can take it apart. The model reads it and guesses the next word: spoon, at ${says(spoon)}. Has it seen the film?`, `Binnen werken we steeds met dezelfde zin, zodat we die helemaal kunnen uitpluizen. Het model leest hem en gokt het volgende woord: spoon, met ${says(spoon)}. Kent het de film?`)],
    more: [t(`Without the sentence before it, with only “There is no”, it says ${word(spoon.bare[0])}.`, `Zonder de zin ervoor, met alleen “There is no”, zegt het ${word(spoon.bare[0])}.`)],
  },
  // Attention, taken apart. One sentence, one head, one step at a time; the machine stays dark until you have seen all of it.
  {
    id: 'match', part: 'Attention', prompt: 'spoon', guess: true, wired: true, sheet: 'match', cable: [10, 0], title: t('How does the cable know where to go?', 'Hoe weet de kabel waarheen?'),
    text: [t('“no” is looking for something. Its question is a row of numbers, the query. Every word wears a row of numbers too, its key.', '“no” zoekt iets. Zijn vraag is een rij getallen, de query. Elk woord heeft ook een rij getallen: zijn key.')],
    ask: t('Try the question on spoon, then on Do.', 'Stel de vraag aan spoon, en dan aan Do.'),
    after: t('Searching is just multiplying and adding up. The better a key fits the question, the higher the sum. Spoon wins, but Do comes close. Remember that.', 'Zoeken is gewoon vermenigvuldigen en optellen. Hoe beter een key bij de vraag past, hoe hoger de som. Spoon wint, maar Do komt dichtbij. Onthoud dat.'),
    more: [t('Each row really has 64 numbers. You see the six where the question is strongest; the rest is added up in one box.', 'Elke rij heeft eigenlijk 64 getallen. Je ziet de zes waar de vraag het sterkst is; de rest staat opgeteld in één vakje.')],
  },
  {
    id: 'threads', part: 'Attention', prompt: 'spoon', guess: true, wired: true, sheet: 'threads', cable: [10, 0], title: t('A hundred wires', 'Honderd draden'),
    text: [t('Now every word has a score. The cable has a hundred wires to give away.', 'Elk woord heeft nu een score. De kabel heeft honderd draden te verdelen.')],
    ask: t('Divide them.', 'Verdeel ze.'),
    after: t('A higher score brings more wires. But it is not all or nothing: attention is divided. This way of dividing is called softmax.', 'Een hogere score levert meer draden op. Maar het is niet alles of niets: aandacht wordt verdeeld. Zo verdelen heet softmax.'),
    more: [t('First divide the score by 8, the square root of 64, the length of a row. Then softmax: raise e to that power, and scale it all to a hundred. Eight points more means 2.7 times as many wires.', 'Deel de score eerst door 8, de wortel van 64, de lengte van een rij. Dan softmax: neem e tot die macht, en maak het samen honderd. Acht punten meer is 2,7 keer zoveel draden.')],
  },
  {
    id: 'value', part: 'Attention', prompt: 'spoon', guess: true, wired: true, sheet: 'value', cable: [10, 0], swap: ['spoon', 'bridge', 'mirror'], title: t('What comes through the cable?', 'Wat komt er door de kabel?'),
    text: [t('Through its wires every word sends a parcel, the value. That is a row of numbers too, but we can roughly translate it back into words.', 'Door zijn draden stuurt elk woord een pakketje, de value. Ook dat is een rij getallen, maar we kunnen die ruwweg terugvertalen naar woorden.')],
    ask: t('Open the parcels.', 'Maak de pakketjes open.'),
    after: t('“Do” holds many wires, but its parcel is almost empty. All hundred wires must go somewhere; those with nothing to fetch end up here. So what arrives at “no” is {thing}, and what belongs to it.', '“Do” heeft veel draden, maar zijn pakketje is bijna leeg. Alle honderd draden moeten ergens heen; wie niets te halen heeft, komt hier terecht. Dus bij “no” komt {thing} aan, en wat daarbij hoort.'),
    more: [t('That is attention: a question, keys that fit more or less, and a mix of what they send. What arrives goes through one more table and is added to the row of numbers of “no” itself. Tap the word in the sentence to put something else there.', 'Dat is attention: een vraag, keys die meer of minder passen, en een mengsel van wat ze sturen. Wat aankomt gaat door nog één tabel en wordt opgeteld bij de rij getallen van “no” zelf. Tik op het woord in de zin om er iets anders neer te zetten.')],
  },
  {
    id: 'tables', part: 'Attention', prompt: 'spoon', guess: true, wired: true, sheet: 'tables', cable: [10, 0], title: t('What is the matrix?', 'Wat is de matrix?'),
    text: [t('Where does a key come from? A word goes in as a long row of numbers, passes through a table, and comes out as its key.', 'Waar komt een key vandaan? Een woord gaat erin als een lange rij getallen, gaat door een tabel, en komt eruit als zijn key.')],
    ask: t('Send other words through. Watch what changes.', 'Stuur er andere woorden door. Kijk wat er verandert.'),
    after: t('The table stayed the same. Nobody wrote it: it was tuned by making the model guess the next word, over and over. Such a table is a matrix. The query and the value each have their own.', 'De tabel bleef gelijk. Niemand schreef hem: hij is afgesteld door het model eindeloos het volgende woord te laten raden. Zo’n tabel heet een matrix. Query en value hebben er elk een.'),
    more: [t('The long row that goes in starts as the word’s own row from a fixed list, plus one for its place in the sentence; every ring before this one added to it. Just before the table it is brought to a standard size. The table is a corner: the whole one is 64 lines of 768 numbers. Choose another line to see its sum.', 'De lange rij die erin gaat, begint als de eigen rij van het woord uit een vaste lijst, plus een rij voor zijn plek in de zin; elke ring hiervoor telde er iets bij op. Vlak voor de tabel krijgt hij een vaste maat. De tabel is een hoekje: de hele is 64 regels van 768 getallen. Kies een andere regel om zijn som te zien.')],
  },
  {
    id: 'grid', part: 'Attention', prompt: 'spoon', guess: true, wired: true, sheet: 'grid', deep: 'memory', cable: [10, 0], title: t('All at once', 'Alles tegelijk'),
    text: [t('So far only “no” asked a question. This is its row: the brighter a cell, the more wires.', 'Tot nu toe stelde alleen “no” een vraag. Dit is zijn rij: hoe lichter een vakje, hoe meer draden.')],
    ask: t('Now let every word ask.', 'Laat nu elk woord vragen.'),
    after: t('Every word asks at once. The bright column is Do, the almost empty parcel: spare wires end up there. Many words also look back at spoon, just like “no”. The top right stays dark: no word can look ahead.', 'Elk woord vraagt tegelijk. De lichte kolom is Do, het bijna lege pakketje: daar belanden draden die over zijn. Veel woorden kijken ook terug naar spoon, net als “no”. Rechtsboven blijft donker: geen woord kan vooruitkijken.'),
    more: [t('Every question times every key, in one go: matrix multiplication. Here that is 24 × 24 cells of 64 multiplications, 36,864 in all. A word that comes later is shut out, so the old rows never change when a word is added, and you can keep them.', 'Elke vraag keer elke key, in één klap: matrixvermenigvuldiging. Hier zijn dat 24 × 24 vakjes van 64 vermenigvuldigingen, samen 36.864. Een woord dat later komt telt niet mee, dus de oude rijen veranderen niet als er een woord bij komt, en je kunt ze bewaren.')],
  },
  // All the heads, in the light.
  {
    id: 'dial', part: t('The machine', 'De machine'), prompt: 'spoon', guess: true, mute: true, dial: true, done: (s) => Object.keys(s.out).length > 1, title: t('One hundred and forty-four', 'Honderdvierenveertig'),
    text: [t(`This is the whole machine: twelve blocks, each a black ring and a red one. Black fetches from other words, red works on each word by itself. Every black ring holds twelve cables, 144 in all, each with its own question. In the trade they are called heads.`, `Dit is de hele machine: twaalf blokken, elk een zwarte en een rode ring. Zwart haalt op bij andere woorden, rood werkt aan elk woord apart. In elke zwarte ring zitten twaalf kabels, 144 in totaal, elk met een eigen vraag. In het vak heten ze koppen.`)],
    ask: t('Cut the ones that run to spoon, one by one.', 'Knip de kabels naar spoon door, één voor één.'),
    after: t('One cable does a lot, but not everything. A handful of the 144 do it together.', 'Eén kabel doet veel, maar niet alles. Een handvol van de 144 doet het samen.'),
    more: [t(`After eight, ${says(spoon, 's8')} is left. Cut eight random others from the same blocks and ${others} remains on average. A cable that is cut only passes on its average.`, `Na acht is er nog ${says(spoon, 's8')} over. Knip acht willekeurige andere uit dezelfde blokken en er blijft gemiddeld ${others} staan. Een geknipte kabel geeft alleen nog zijn gemiddelde door.`)],
  },
  {
    id: 'brake', part: t('The machine', 'De machine'), prompt: 'bridge', about: 'a10', head: 7, guess: true, mute: true, deep: 'attend', step: 4, late: true, snip: 'h10.7', done: (s) => s.out['h10.7'] > 0, title: t('The other cable', 'De andere kabel'),
    text: [t(`Back to bridge, your own word. In the same ring is another cable that looks at the thing: ${wiresAt(bridge, 10, 7, ' bridge')} wires on bridge.`, `Terug naar bridge, jouw eigen woord. In dezelfde ring zit nog een kabel die naar het voorwerp kijkt: ${wiresAt(bridge, 10, 7, ' bridge')} draden op bridge.`)],
    ask: t('Our cable is whole again. Cut only this one.', 'Onze kabel zit er weer aan. Knip alleen deze door.'),
    after: t('Bridge goes up! This cable was holding it back. The machine pulls both ways, and the answer is what is left.', 'Bridge stijgt! Deze kabel hield het tegen. De machine trekt twee kanten op, en het antwoord is wat overblijft.'),
    more: [t('Researchers call it copy suppression: don’t be too quick to repeat what is already there. So what a cable looks at does not tell you what it does with it.', 'Onderzoekers noemen dat copy suppression: niet te snel herhalen wat er al staat. Waar een kabel naar kijkt, vertelt dus nog niet wat hij ermee doet.')],
  },
  {
    id: 'growing', part: t('The machine', 'De machine'), prompt: 'spoon', guess: true, scrub: true, deep: 'sum', done: (s) => s.upto !== null && s.upto < 10, title: t('A guess that grows', 'Een gok die groeit'),
    text: [t('The sentence passes twelve blocks. After each one we ask: what would you say now?', 'De zin gaat door twaalf blokken. Na elk blok vragen we: wat zou je nu zeggen?')],
    ask: t('Drag the light back through the machine.', 'Schuif het licht terug naar het begin van de machine.'),
    after: t('The answer is not stored in one place: it grows. Most rings change little, and a few near the end put spoon on top.', 'Het antwoord ligt niet op één plek klaar: het groeit. De meeste ringen veranderen weinig, en een paar tegen het eind zetten spoon bovenaan.'),
    more: [t('Here is the whole sum, for spoon or for its rival, such. Each bar is what one ring adds, except three: the word, its place and a fixed amount. Black rings fetch, red rings work on what was fetched.', 'Hier is de hele som, voor spoon of voor zijn rivaal, such. Elke balk is wat één ring toevoegt, op drie na: het stukje, zijn plek en een vast bedrag. Zwarte ringen halen op, rode verwerken wat is opgehaald.')],
  },
  {
    id: 'exit', part: t('The machine', 'De machine'), prompt: 'spoon', focus: 'output', sheet: 'exit', deep: 'softmax', title: t('And then again', 'En dan opnieuw'),
    text: [t('At the end every possible next piece has its odds. A low temperature makes the top word nearly certain, a high one evens out the odds.', 'Aan het eind heeft elk mogelijk volgend stukje een kans. Een lage temperatuur maakt het bovenste woord bijna zeker, een hoge maakt de kansen gelijker.')],
    ask: t('Change the temperature, then draw a word.', 'Verzet de schuif, en laat het lot kiezen.'),
    after: t('The model gives the odds, chance picks. The word joins the sentence and the whole machine runs again. Almost every text a chatbot writes today is made like this.', 'Het model geeft de kansen, het lot kiest. Het woord komt achter de zin en de hele machine draait opnieuw. Zo maakt een chatbot vandaag bijna elke tekst.'),
    more: [t('The odds come from scores: one for each of the 50,257 pieces it knows. Only differences count; at temperature 1, a point more is 2.7 times as likely.', 'De kansen komen uit scores: één voor elk van de 50.257 stukjes die het kent. Alleen verschillen tellen; bij temperatuur 1 is een punt meer 2,7 keer zo waarschijnlijk.')],
  },
  {
    id: 'broken', part: t('You', 'Zelf'), prompt: 'spoon', guess: true, fault: true, title: t('The machine is broken', 'De machine is stuk'),
    text: [t('One ring is dead, and the spoon is gone. Below is the guess after each block. Where does it first go wrong?', 'Eén ring is dood, en de lepel is weg. Hieronder staat de gok na elk blok. Waar gaat het voor het eerst mis?')],
  },
  {
    id: 'understand', part: t('You', 'Zelf'), prompt: 'spoon', guess: true, title: t('Does it understand?', 'Begrijpt het dit?'),
    text: [t('You have seen the model from the inside. Which of these weighs most for you?', 'Je hebt het model vanbinnen gezien. Wat weegt voor jou het zwaarst?')],
    evidence: [
      [t('It gives good answers', 'Het geeft goede antwoorden'), t('Spoon was right. But it says “there is no bridge” just as easily. A good answer does not tell you how it came about.', 'Spoon was goed. Maar het zegt net zo makkelijk “there is no bridge”. Een goed antwoord vertelt niet hoe het tot stand kwam.')],
      [t('It has a way of working', 'Het heeft een werkwijze'), t('You saw it: a cable that searches, a brake that holds back, and a guess that takes shape near the end. Whether that is understanding depends on what you mean by it.', 'Die zag je: een kabel die zoekt, een rem die tegenhoudt, en een gok die pas tegen het eind vorm krijgt. Of dat ook begrijpen is, hangt af van wat je met begrijpen bedoelt.')],
      [t('It does not know the world', 'Het kent de wereld niet'), t('It has only seen text, never a spoon. Still, spoon sends culinary along. Is that knowledge of spoons, or of sentences about spoons?', 'Het heeft alleen tekst gezien, nooit een lepel. Toch stuurt spoon ook culinary mee. Is dat kennis van lepels, of van zinnen over lepels?')],
    ],
  },
  {
    id: 'bench', part: t('You', 'Zelf'), prompt: 'count', guess: true, bench: true, title: t('The workbench', 'De werkbank'),
    text: [t('The machine is yours now. Choose a ring, in the machine or by number, and take it out. Which ring can Friday not do without?', 'De machine is nu van jou. Kies een ring, in de machine of op nummer, en haal hem eruit. Zonder welke ring lukt Friday niet meer?')],
  },
];
