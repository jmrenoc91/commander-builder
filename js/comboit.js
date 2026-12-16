// "Cosa fa" delle combo in italiano (v40): traduce le frasi di Commander Spellbook (feature, es. "Infinite colored
// mana that can only be spent to cast creature spells") con un dizionario e poche regole. Logica pura, testata.
// Struttura: [Near-]Infinite + testa + complemento + code ("for all players", "with haste"...):
// → testa + " all'infinito" / " quasi all'infinito" + complemento + code. Quello che non riconosce resta in inglese.

// Preposizioni articolate: art = articolo dell'oggetto (le, i, gli, la, il, l', un, una).
const PREP = {
  di: { le: 'delle', i: 'dei', gli: 'degli', la: 'della', il: 'del', "l'": "dell'", un: 'di un', una: 'di una', '': 'di' },
  da: { le: 'dalle', i: 'dai', gli: 'dagli', la: 'dalla', il: 'dal', "l'": "dall'", un: 'da un', una: 'da una', '': 'da' },
  su: { le: 'sulle', i: 'sui', gli: 'sugli', la: 'sulla', il: 'sul', "l'": "sull'", un: 'su un', una: 'su una', '': 'su' },
  a: { le: 'alle', i: 'ai', gli: 'agli', la: 'alla', il: 'al', "l'": "all'", un: 'a un', una: 'a una', '': 'a' },
  '': { le: 'le', i: 'i', gli: 'gli', la: 'la', il: 'il', "l'": "l'", un: 'un', una: 'una', '': '' },
};
const joinArt = (p, art, n) => { const a = PREP[p][art]; return a.endsWith("'") ? a + n : `${a} ${n}`.trim(); };

// Oggetti: inglese → [articolo, nome italiano]. "you control" → "che controlli", "opponents control" → "dei tuoi avversari".
const NOUNS = {
  lands: ['le', 'terre'], 'basic lands': ['le', 'terre base'], creatures: ['le', 'creature'], permanents: ['i', 'permanenti'],
  artifacts: ['gli', 'artefatti'], 'nontoken creatures': ['le', 'creature non pedina'], 'nontoken artifacts': ['gli', 'artefatti non pedina'],
  'legendary creatures': ['le', 'creature leggendarie'], 'legendary permanents': ['i', 'permanenti leggendari'], 'nonland permanents': ['i', 'permanenti non terra'],
  'enchanted permanents': ['i', 'permanenti incantati'], 'modified creatures': ['le', 'creature modificate'], 'creatures and lands': ['le', 'creature e terre'],
  'artifact creatures': ['le', 'creature artefatto'], 'noncreature permanents': ['i', 'permanenti non creatura'], 'nonlegendary creatures': ['le', 'creature non leggendarie'],
  'nonlegendary nonartifact creatures': ['le', 'creature non leggendarie e non artefatto'], 'legendary nonland permanents': ['i', 'permanenti leggendari non terra'],
  'nontoken creatures you control': ['le', 'creature non pedina che controlli'], tokens: ['le', 'pedine'], 'creature tokens': ['le', 'pedine creatura'],
  'artifact tokens': ['le', 'pedine artefatto'], 'attacking creatures': ['le', 'creature che attaccano'], 'nonartifact creature tokens': ['le', 'pedine creatura non artefatto'],
  'artifacts, creatures and lands': ['gli', 'artefatti, creature e terre'], 'artifacts and creatures': ['gli', 'artefatti e creature'],
  'creatures and lands you control': ['le', 'creature e terre che controlli'], 'nontoken Dragons': ['i', 'Draghi non pedina'],
  Myr: ['i', 'Myr'], Elves: ['gli', 'Elfi'], Forests: ['le', 'Foreste'], Samurai: ['i', 'Samurai'], Squirrels: ['gli', 'Scoiattoli'], Merfolk: ['i', 'Tritoni'],
  Golems: ['i', 'Golem'], Soldiers: ['i', 'Soldati'], Thopters: ['i', 'Thopter'], Allies: ['gli', 'Alleati'], Rats: ['i', 'Ratti'], Elementals: ['gli', 'Elementali'],
  'red creatures': ['le', 'creature rosse'], 'Bird tokens': ['le', 'pedine Uccello'], Deserts: ['i', 'Deserti'], Gates: ['i', 'Cancelli'], Vehicles: ['i', 'Veicoli'], Rooms: ['le', 'Stanze'],
  'a creature': ['una', 'creatura'], 'a creature token': ['una', 'pedina creatura'], 'a specific creature': ['una', 'creatura precisa'],
  'a specific artifact': ['un', 'artefatto preciso'], 'a specific enchantment': ['un', 'incantesimo preciso'], 'a specific land': ['una', 'terra precisa'],
  'a specific planeswalker': ['un', 'planeswalker preciso'], 'certain creatures': ['', 'alcune creature'], 'most creatures': ['', 'quasi tutte le creature'],
  'all creatures': ['', 'tutte le creature'], 'all permanents': ['', 'tutti i permanenti'], 'all tokens': ['', 'tutte le pedine'], 'all artifacts': ['', 'tutti gli artefatti'],
  'all Vehicles': ['', 'tutti i Veicoli'], 'all noncreature permanents': ['', 'tutti i permanenti non creatura'], 'all nonland permanents': ['', 'tutti i permanenti non terra'],
  'all noncreature nonartifact permanents': ['', 'tutti i permanenti non creatura e non artefatto'], 'nonlegendary enchantments': ['gli', 'incantesimi non leggendari'],
  'an infinite number of creature tokens': ['', 'un numero infinito di pedine creatura'], 'a near-infinite number of creature tokens': ['', 'un numero quasi infinito di pedine creatura'],
  'most legendary creatures': ['', 'quasi tutte le creature leggendarie'], 'most nontoken Dragons': ['', 'quasi tutti i Draghi non pedina'], 'most permanents': ['', 'quasi tutti i permanenti'],
  'most tokens': ['', 'quasi tutte le pedine'], 'any nontoken creatures': ['', 'qualsiasi creatura non pedina'], 'a selection of creatures': ['', 'alcune creature'],
  'Auras': ['le', 'Aure'], 'non-Wall creatures': ['le', 'creature non Muro'], 'a specific creature with haste': ['una', 'creatura precisa con rapidità'],
  'permanent spells': ['le', 'magie permanente'], 'instant or sorcery spells you cast': ['gli', 'istantanei e stregonerie che lanci'],
  'instant and sorcery spells on the stack': ['gli', 'istantanei e stregonerie in pila'], 'instant spells on the stack': ['gli', 'istantanei in pila'],
  'instants and sorceries': ['gli', 'istantanei e stregonerie'], 'abilities on the stack': ['le', 'abilità in pila'], 'abilities you control on the stack': ['le', 'tue abilità in pila'],
  'triggered abilities you control on the stack': ['le', 'tue abilità innescate in pila'], 'abilities with {X} in their cost': ['le', 'abilità con {X} nel costo'],
  'spells with {X} in their cost': ['le', 'magie con {X} nel costo'], 'the cast instant or sorcery': ['la', 'magia lanciata'],
  'one instant or sorcery': ['un', 'istantaneo o una stregoneria'], 'all creatures and lands': ['', 'tutte le creature e le terre'],
  'Zombie cards in your graveyard': ['le', 'carte Zombie nel tuo cimitero'], 'cards in your graveyard': ['le', 'carte nel tuo cimitero'],
  'artifact creatures you control': ['le', 'creature artefatto che controlli'], 'artifact creatures you cast': ['le', 'creature artefatto che lanci'],
  'the permanent cast infinite times': ['il', "permanente lanciato all'infinito"], 'a specific creature can': ['una', 'creatura precisa'],
};
// "X you control", "X opponents control", "X you control with haste"…
function nounIt(s) {
  let m;
  if (NOUNS[s]) return NOUNS[s];
  if ((m = s.match(/^(.+) you control$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} che controlli`]; }
  if ((m = s.match(/^(.+) opponents control$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} dei tuoi avversari`]; }
  if ((m = s.match(/^(.+) you control that entered the battlefield this turn$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} che controlli entrate in questo turno`]; }
  if ((m = s.match(/^(.+) you control that have a \+1\/\+1 counter on them$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} che controlli con un segnalino +1/+1`]; }
  if ((m = s.match(/^(.+) you control that enter the battlefield untapped$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} che controlli che entrano stappate`]; }
  if ((m = s.match(/^(.+) you control except ones that attacked or entered the battlefield this turn$/)) && NOUNS[m[1]]) { const [a, n] = NOUNS[m[1]]; return [a, `${n} che controlli, tranne quelle che hanno attaccato o sono entrate in questo turno`]; }
  if ((m = s.match(/^(.+) with haste$/))) { const x = nounIt(m[1]); if (x) return [x[0], `${x[1]} con rapidità`]; }
  return null;
}
const obj = (p, s) => { const x = nounIt(s); return x ? joinArt(p, x[0], x[1]) : null; };

const COLORS = { red: 'rosso', white: 'bianco', blue: 'blu', black: 'nero', green: 'verde', colored: 'colorato', colorless: 'incolore', 'non-blue': 'non blu' };
const SPELLS = { instant: 'istantanei', sorcery: 'stregonerie', 'instant and sorcery': 'istantanei e stregonerie', 'instant and/or sorcery': 'istantanei e stregonerie',
  creature: 'creature', artifact: 'artefatti', legendary: 'magie leggendarie', monocolored: 'magie monocolore', permanent: 'permanenti', noncreature: 'magie non creatura' };

// Code: si tolgono dalla fine, una alla volta, e si aggiungono in italiano dopo "all'infinito".
const TAILS = [
  [/ for all players$/, ' per tutti i giocatori'], [/ for any number of players$/, ' per quanti giocatori vuoi'],
  [/ for any number of opponents$/, ' per quanti avversari vuoi'], [/ for each opponent$/, ' per ogni avversario'], [/ for any player$/, ' per un giocatore a scelta'],
  [/ for target opponent$/, ' per un avversario'], [/ for up to two target opponents$/, ' per fino a due avversari'], [/ for up to two target players$/, ' per fino a due giocatori'],
  [/ for opponents that control a Wedding Ring$/, ' per gli avversari che controllano un Wedding Ring'],
  [/ to one opponent$/, ' a un avversario'], [/ to all players$/, ' a tutti i giocatori'], [/ to target player$/, ' a un giocatore'],
  [/ to any target$/, ' a qualsiasi bersaglio'], [/ to most opponents$/, ' a quasi tutti gli avversari'],
  [/ with haste$/, ' con rapidità'], [/ until end of turn$/, ' fino a fine turno'],
  [/ at the beginning of (?:your|the) next upkeep$/, ' al prossimo mantenimento'], [/ during the upkeep step$/, ' nel mantenimento'],
  [/ during each opponent's turn$/, ' nel turno di ogni avversario'], [/ after one turn cycle$/, ' dopo un giro di turni'],
  [/ if your opponent allows it$/, " se l'avversario lo permette"], [/ if you control an? (\w+) permanent$/, (m) => ` se controlli un permanente ${COLORS[m[1]] || m[1]}`],
  [/ that can only be spent to cast creature spells with mana value 4 or greater or creature spells with X in their mana cost$/, ' (solo per creature di valore di mana 4 o più o con X)'],
  [/ that can only be spent to cast ([\w/ ]+?) spells$/, (m) => ` (solo per lanciare ${SPELLS[m[1]] || m[1]})`],
  [/ that can only be spent to cast spells$/, ' (solo per lanciare magie)'], [/ that can only be spent to cast your commander$/, ' (solo per il comandante)'],
  [/ that can only be spent during combat phase$/, ' (solo durante il combattimento)'],
  [/ that can only be (?:spent|used) to activate abilities of (artifacts|creatures|certain creatures)$/, (m) => ` (solo per le abilità ${{ artifacts: 'degli artefatti', creatures: 'delle creature', 'certain creatures': 'di alcune creature' }[m[1]]})`],
  [/ that can only be spent to activate abilities$/, ' (solo per attivare abilità)'],
  [/ that can't be spent to pay generic mana costs$/, ' (non per i costi generici)'], [/ that (?:can't|cannot) be spent to cast spells from your hand$/, ' (non per le magie dalla mano)'],
  [/ that can't be spent to cast nonartifact spells$/, ' (solo per lanciare artefatti)'], [/ that can't be spent to activate abilities$/, ' (non per attivare abilità)'],
  [/ that can only be spent to cast spells from your graveyard$/, ' (solo per le magie dal cimitero)'],
  [/ except ones that attacked or entered the battlefield this turn$/, ', tranne quelle che hanno attaccato o sono entrate in questo turno'],
  [/ that are tapped and attacking$/, ' tappate e che attaccano'], [/ that are attacking$/, ' che attaccano'],
  [/ that are (near-)?infinitely (large|powerful)$/, (m) => ` con forza${m[2] === 'large' ? ' e costituzione' : ''} ${m[1] ? 'quasi ' : ''}infinit${m[2] === 'large' ? 'e' : 'a'}`],
];

const CASTS = {
  'instants and sorceries in your hand and graveyard': 'di istantanei e stregonerie da mano e cimitero',
  'any instants and/or sorcery cards in your hand or graveyard': 'di istantanei e stregonerie da mano o cimitero',
  'instant and sorcery cards in your graveyard': 'di istantanei e stregonerie dal cimitero', 'instants in your hand and graveyard': 'di istantanei da mano e cimitero',
  'instants in your graveyard and/or hand': 'di istantanei da mano e cimitero', 'a specific spell': 'di una magia precisa',
};
// Teste: core inglese (senza "Infinite " e senza code) → [testa, complemento] o funzione del match.
const HEADS = [
  [/^creature tokens$/, 'Pedine creatura'], [/^artifact tokens$/, 'Pedine artefatto'], [/^land creature tokens$/, 'Pedine terra creatura'],
  [/^(tapped )?(Treasure|Forest|Island|Mountain|Plains|Swamp|Gold|Lotus|Powerstone|Food|Clue|Blood|Map|Meteorite|Munitions|Heartwood) tokens$/, (m) =>
    [`Pedine ${{ Treasure: 'Tesoro', Forest: 'Foresta', Island: 'Isola', Mountain: 'Montagna', Plains: 'Pianura', Swamp: 'Palude', Gold: 'Oro', Food: 'Cibo', Clue: 'Indizio', Blood: 'Sangue', Map: 'Mappa' }[m[2]] || m[2]}${m[1] ? ' tappate' : ''}`]],
  [/^tapped (creature|artifact|land) tokens$/, (m) => [`Pedine ${{ creature: 'creatura', artifact: 'artefatto', land: 'terra' }[m[1]]} tappate`]],
  [/^(red|white|blue|black|green|colored|colorless|non-blue) mana$/, (m) => [`Mana ${COLORS[m[1]]}`]],
  [/^mana$/, 'Mana'],
  [/^(non-blue )?mana of colors among permanents you control$/, (m) => [`Mana${m[1] ? ' non blu' : ''}`, 'dei colori dei tuoi permanenti']],
  [/^mana among colors of legendary creatures and planeswalkers you control$/, ['Mana', 'dei colori delle tue creature leggendarie e dei tuoi planeswalker']],
  [/^mana among colors in your commander's color identity$/, ['Mana', "dei colori dell'identità del comandante"]],
  [/^mana among colors with which you have devotion$/, ['Mana', 'dei colori in cui hai devozione']],
  [/^mana (.+) can produce$/, (m) => { const o = obj('da', m[1]); return o && ['Mana', o]; }],
  [/^card draw$/, 'Pescate'], [/^card draw at the beginning of the next upkeep$/, ['Pescate', 'al prossimo mantenimento']],
  [/^lifegain triggers$/, 'Inneschi di guadagno di vita'], [/^lifegain$/, 'Guadagno di vita'], [/^lifeloss$/, 'Perdita di vita'],
  [/^damage$/, 'Danni'], [/^combat damage$/, 'Danni da combattimento'],
  [/^\+1\/\+1 counters on (.+)$/, (m) => { const o = obj('su', m[1]); return o && ['Segnalini +1/+1', o]; }],
  [/^self-mill$/, ['Macina', 'dal tuo grimorio']], [/^mill$/, 'Macina'],
  [/^combat phases$/, 'Fasi di combattimento'], [/^turns$/, 'Turni extra'], [/^looting$/, 'Peschi e scarti'], [/^rummaging$/, 'Scarti e peschi'],
  [/^surveil$/, 'Sorvegliare'], [/^scry$/, 'Profetizzare'], [/^proliferate$/, 'Proliferare'], [/^ventures into the dungeon$/, 'Avventure nel dungeon'],
  [/^commander casts$/, 'Lanci del comandante'], [/^planeswalker activations$/, 'Attivazioni dei planeswalker'],
  [/^activations of most planeswalkers$/, ['Attivazioni', 'di quasi tutti i planeswalker']], [/^experience counters$/, 'Segnalini esperienza'],
  [/^untap of (.+)$/, (m) => { const o = obj('', m[1]); return o && ['Stappi', o]; }],
  [/^untap of all creatures$/, ['Stappi', 'tutte le creature']],
  [/^copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie', o]; }],
  [/^tapped copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie tappate', o]; }],
  [/^token copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie pedina', o]; }],
  [/^creature copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie creatura', o]; }],
  [/^creature token copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie pedina creatura', o]; }],
  [/^noncreature artifact token copies of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Copie pedina artefatto non creatura', o]; }],
  [/^recursion of (.+)$/, (m) => { const o = obj('di', m[1]); return o && ['Recupero', o]; }],
  [/^casts of (.+)$/, (m) => { const o = CASTS[m[1]]; return o && ['Lanci', o]; }],
  [/^power and toughness for (.+)$/, (m) => { const o = obj('per', m[1]) || (m[1] === 'certain creatures' ? 'per alcune creature' : m[1] === 'most creatures you control' ? 'per quasi tutte le creature che controlli' : null); return o && ['Forza e costituzione', o]; }],
  [/^cascade with mana value equal to the next spell you cast$/, ['Cascata', 'pari al valore di mana della prossima magia']],
  [/^cast triggers for all spells in your library$/, ['Inneschi di lancio', 'per tutte le magie del tuo grimorio']],
  [/^instances of the tapped creature's ability$/, ['Usi', "dell'abilità della creatura tappata"]],
  [/^unlocking of Rooms you control$/, ['Sblocchi', 'delle Stanze che controlli']],
  [/^blinking of (.+)$/, (m) => ['Esili e rimetti in campo', m[1]]],
  [/^face-down creatures$/, 'Creature a faccia in giù'],
  // voci che Spellbook di solito nasconde (si vedono solo se la combo non ha altro)
  [/^(creature )?ETB$/, 'Entrate in campo'], [/^(creature )?LTB$/, 'Uscite dal campo'], [/^(creature )?death triggers$/, 'Inneschi di morte'],
  [/^(creature )?sacrifice triggers$/, 'Inneschi di sacrificio'], [/^(creature )?sacrifice$/, 'Sacrifici'], [/^magecraft triggers$/, 'Inneschi di magecraft'],
  [/^storm count$/, 'Tempesta'], [/^draw triggers$/, 'Inneschi di pescata'], [/^cast triggers$/, 'Inneschi di lancio'], [/^landfall triggers$/, 'Inneschi di approdo'],
  [/^discard triggers$/, 'Inneschi di scarto'], [/^mill triggers$/, 'Inneschi di macina'], [/^attack triggers$/, "Inneschi d'attacco"],
  [/^spells cast$/, 'Magie lanciate'], [/^tokens$/, 'Pedine'], [/^(colored )?mana$/, (m) => [m[1] ? 'Mana colorato' : 'Mana']],
];
PREP.per = { le: 'per le', i: 'per i', gli: 'per gli', la: 'per la', il: 'per il', "l'": "per l'", un: 'per un', una: 'per una', '': 'per' };

// Frasi intere (senza "Infinite").
const WHOLE = {
  'Exile your library': 'Esili il tuo grimorio', 'Draw your library': 'Peschi tutto il grimorio', 'Empty library': 'Grimorio vuoto',
  'Win the game': 'Vinci la partita', 'Win the game at the beginning of your next upkeep': 'Vinci la partita al tuo prossimo mantenimento',
  'Draw the game': 'La partita finisce in pareggio', 'Each opponent loses the game': 'Ogni avversario perde la partita',
  'Target opponent loses the game': 'Un avversario perde la partita', 'Target player loses the game': 'Un giocatore perde la partita',
  'Target opponent loses the game at the beginning of their next upkeep': 'Un avversario perde la partita al suo prossimo mantenimento',
  'Each opponent loses the game at the beginning of their next upkeep': 'Ogni avversario perde la partita al suo prossimo mantenimento',
  'Target player loses the game on each of your turns': 'Un giocatore perde la partita in ognuno dei tuoi turni',
  'Each opponent with an even life total loses the game': 'Ogni avversario con punti vita pari perde la partita',
  'Each opponent with 20 or more life loses the game': 'Ogni avversario con 20 o più punti vita perde la partita',
  "Each opponent's life total becomes 1": 'I punti vita di ogni avversario diventano 1',
  'Lock': 'Blocca gli avversari', 'Soft lock': 'Blocca quasi del tutto gli avversari', 'Hard lock': 'Blocca del tutto gli avversari',
  'Put all artifact cards and a subset of creature cards from your library onto the battlefield': 'Metti in campo dal grimorio tutti gli artefatti e parte delle creature',
  'Put all land cards from your library and graveyard onto the battlefield': 'Metti in campo tutte le terre del grimorio e del cimitero',
  "Put all land cards from your opponents' libraries onto the battlefield tapped under your control": 'Metti in campo sotto il tuo controllo, tappate, tutte le terre dei grimori avversari',
  'Put all lands from your hand and library onto the battlefield': 'Metti in campo tutte le terre della mano e del grimorio',
  'Put all lands from your hand and library onto the battlefield tapped': 'Metti in campo, tappate, tutte le terre della mano e del grimorio',
  'Put all lands from your library onto the battlefield tapped': 'Metti in campo, tappate, tutte le terre del grimorio',
  'Put all creature cards from your library onto the battlefield': 'Metti in campo tutte le creature del grimorio',
  'Put most creature cards from your library onto the battlefield': 'Metti in campo quasi tutte le creature del grimorio',
  'Put all artifact and creature cards from your library onto the battlefield': 'Metti in campo tutti gli artefatti e le creature del grimorio',
  'Put all Equipment cards from your library onto the battlefield': 'Metti in campo tutti gli Equipaggiamenti del grimorio',
  'Put all creature cards in your library onto the battlefield, then into your graveyard': 'Metti in campo tutte le creature del grimorio, poi nel cimitero',
  'Put all creature cards from your library into your hand': 'Prendi in mano tutte le creature del grimorio',
  'Put a selection of permanant cards from your library and graveyard onto the battlefield': 'Metti in campo alcuni permanenti dal grimorio e dal cimitero',
  'Put a selection of permanent cards from your library onto the battlefield': 'Metti in campo alcuni permanenti dal grimorio',
  'Cast all spells in your library': 'Lanci tutte le magie del grimorio', 'Cast a subset of spells in your library': 'Lanci parte delle magie del grimorio',
  'Cast a subset of spells in your graveyard': 'Lanci parte delle magie del cimitero', 'Cast all permanent cards in your graveyard': 'Lanci tutti i permanenti del cimitero',
  "Cast any number of spells from opponents' libraries": 'Lanci quante magie vuoi dai grimori avversari',
  'Cast any spell of your choice from your library': 'Lanci una magia a scelta dal grimorio',
  "Cast all instants and sorceries from opponents' graveyards infinite times": "Lanci all'infinito istantanei e stregonerie dai cimiteri avversari",
  'Cast all instants and sorceries with mana value 4 or less from your hand and graveyard': 'Lanci istantanei e stregonerie di valore di mana 4 o meno da mano e cimitero',
  'Return all creature cards from all graveyards to the battlefield under your control': 'Rimetti in campo sotto il tuo controllo le creature di tutti i cimiteri',
  "Return all permanents opponents control to their owner's hand": 'Fai tornare in mano tutti i permanenti avversari',
  'Return all nonland permanents opponents control to their hand on each of your turns': 'Fai tornare in mano i permanenti non terra avversari in ognuno dei tuoi turni',
  "Return all nonland permanents to owner's hand each turn": 'Fai tornare in mano tutti i permanenti non terra a ogni turno',
  'Return some artifact cards from your graveyard to your hand': 'Riprendi in mano alcuni artefatti dal cimitero',
  'Exile your library with the ability to play the exiled cards until end of turn': 'Esili il grimorio e puoi giocare quelle carte fino a fine turno',
  'Exile all permanents opponents control': 'Esili tutti i permanenti avversari', 'Exile all permanents': 'Esili tutti i permanenti',
  "Exile all of your opponents' permanents and hands": 'Esili permanenti e mani degli avversari',
  "Exile target opponent's library": "Esili il grimorio di un avversario", "Exile each opponent's library": 'Esili il grimorio di ogni avversario',
  'Each player may exile a portion of their library with the ability to play the exiled cards until the end of their next turn': 'Ogni giocatore esilia parte del grimorio e può giocare quelle carte fino alla fine del suo prossimo turno',
  'Arrange your library in any order': 'Riordini il grimorio come vuoi', 'Manifest your entire library': "Manifesti l'intero grimorio",
  'You control one opponent on each of their turns': 'Controlli un avversario durante ognuno dei suoi turni',
  'You control your opponents on each of their turns': 'Controlli gli avversari durante i loro turni',
  'Gain control of all permanents': 'Prendi il controllo di tutti i permanenti',
  'Gain control of all permanents an opponent controls during each of your turns': 'Prendi il controllo dei permanenti di un avversario in ognuno dei tuoi turni',
  "You can't lose the game due to having 0 or less life": 'Non puoi perdere la partita per avere 0 punti vita o meno',
  'You are unable to lose the game due to damage or lifeloss': 'Non puoi perdere la partita per danni o perdita di vita',
  "Your life total can't change during your opponents' turns": 'I tuoi punti vita non cambiano nei turni degli avversari',
  "You can't be dealt damage": 'Non puoi subire danni',
  'Skip all your future turns, causing your opponents to eventually draw from an empty library and lose the game': 'Salti tutti i tuoi turni: gli avversari finiscono il grimorio e perdono',
  'Each opponent skips their turn': 'Ogni avversario salta il suo turno', 'Boardwipe': 'Spazza il campo',
};

function strip(core) {
  const tails = [];
  for (let again = true; again;) {
    again = false;
    for (const [re, it] of TAILS) {
      const m = core.match(re);
      if (m && m.index > 0) { tails.unshift(typeof it === 'function' ? it(m) : it); core = core.slice(0, m.index); again = true; break; }
    }
  }
  return { core, tails: tails.join('') };
}
function head(core) {
  for (const [re, it] of HEADS) {
    const m = core.match(re);
    if (!m) continue;
    const r = typeof it === 'function' ? it(m) : it;
    if (r) return Array.isArray(r) ? r : [r, ''];
  }
  return null;
}

// Una frase di Spellbook in italiano (null se non la riconosce).
export function featureIt(name) {
  const s = String(name || '').trim();
  if (WHOLE[s]) return WHOLE[s];
  let m = s.match(/^(Near-)?[Ii]nfinite (.+)$/);
  if (m) {
    const { core, tails } = strip(m[2]);
    const h = head(core) || head(m[2]);
    if (!h) return null;
    const t = head(core) ? tails : '';
    return `${h[0]} ${m[1] ? "quasi all'infinito" : "all'infinito"}${h[1] ? ` ${h[1]}` : ''}${t}`;
  }
  m = s.match(/^(Near-)?[Ii]nfinitely (large|powerful) (.+)$/);
  if (m) {
    const { core, tails } = strip(m[3]);
    const o = obj('', core) || { creature: 'una creatura', creatures: 'le creature' }[core];
    if (!o) return null;
    const what = m[2] === 'large' ? 'Forza e costituzione' : 'Forza';
    return `${what} ${m[1] ? "quasi all'infinito" : "all'infinito"} per ${o}${tails}`;
  }
  return null;
}

// Funzioni nascoste da Spellbook nel sito (status H = "hidden utility", es. "Infinite ETB"): si mostrano solo se non c'è altro.
// Ordine: prima le vittorie e i danni, poi il resto come arriva.
const FIRST = [/loses? the game|^Win the game|^Each opponent/i, /damage|lifeloss/i, /^(Near-)?infinite (combat phases|turns)/i, /lock/i, /mill/i];
const rank = (r) => { const i = FIRST.findIndex((re) => re.test(r)); return i < 0 ? FIRST.length : i; };
export function comboResultsIt(results) {
  const out = [];
  for (const r of [...(results || [])].sort((a, b) => rank(a) - rank(b))) {
    const s = featureIt(r) || r;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}
