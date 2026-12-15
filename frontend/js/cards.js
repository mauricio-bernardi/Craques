// Cartinha: aparece depois que os times são definidos. No "Soltar a cartinha",
// a imagem e o botão somem e a cartinha sorteada aparece no mesmo espaço.

// As cartinhas: nome e efeito (vale para os dois times). Edite à vontade.
// Nomes inspirados nas cartas do CBLOW (cblow.xyz), de YoDa e Bronziocre.
const CARDS = [
    ['ABCDraft', 'Só campeões com as iniciais sorteadas.'],
    ['Draft Invertido', 'Cada time monta a composição do outro.'],
    ['Invasão de Yuumi', 'O suporte joga de Yuumi.'],
    ['Inversão de Rotas', 'Jogue na rota da sua linha com os campeões da rota trocada.'],
    ['Todos de TP', 'Todos devem usar Teleporte.'],
    ['Sem Flash', 'Todos jogam sem Flash.'],
    ['Guerra de Classes', '{time1} → {classe1}\n{time2} → {classe2}'],
    ['Só Campeãs', 'Só pode campeão feminino.'],
    ['Só Yordles', 'Só pode campeão yordle.'],
    ['Espelho', 'Os dois times recebem os mesmos campeões.'],
    ['Melee', 'Só campeões corpo a corpo.'],
    ['Um Só Povo', '{time1} → {regiao1}\n{time2} → {regiao2}'],
    ['Pé no Chão', 'Ninguém compra botas.'],
    ['Feitiço Maluco', 'Feitiços sorteados: veja ao lado de cada lane.'],
    ['Negros e Gays', 'Só pode campeão negro ou gay.'],
    ['Carta Dupla', 'Duas cartinhas na mesma partida.'],
    ['Warmog Primeiro', 'O primeiro item de todos é a Armadura de Warmog.'],
    ['Coração de Aço Primeiro', 'O primeiro item de todos é o Coração de Aço.']
];

// Carta Dupla: uma cartinha que muda os campeões + uma regra que vale junto com qualquer uma.
const DOUBLE_EXTRA = ['Sem Flash', 'Todos de TP', 'Pé no Chão', 'Warmog Primeiro', 'Coração de Aço Primeiro'];
const DOUBLE_MAIN = ['ABCDraft', 'Invasão de Yuumi', 'Inversão de Rotas', 'Guerra de Classes', 'Só Campeãs',
    'Só Yordles', 'Espelho', 'Melee', 'Um Só Povo', 'Negros e Gays'];

// Sorteia uma das cartinhas da lista, evitando as bloqueadas.
function pickCard(names) {
    const free = names.filter(n => !blockedCards().includes(n));
    const name = shuffle(free.length ? free : names)[0];
    return CARDS.find(c => c[0] === name);
}

// Classes da "Guerra de Classes": cada time sorteia a sua, e pode repetir (menos Fadinha).
const CARD_CLASSES = ['Tanque', 'Lutador', 'Assassino', 'Mago', 'Atirador', 'Suporte', 'Suporte Fadinha'];

// Suportes de cura, escudo e buff (lista feita à mão; a Riot não tem essa classe no Data Dragon).
const FADINHAS = ['Ivern', 'Janna', 'Karma', 'Lulu', 'Milio', 'Nami', 'Renata Glasc', 'Seraphine',
    'Sona', 'Soraka', 'Yuumi', 'Zilean'];

function cardText(effect, picked, regions) {
    const pick = () => CARD_CLASSES[Math.floor(Math.random() * CARD_CLASSES.length)];
    const values = { time1: teamTitle(0), time2: teamTitle(1), classe1: pick(), classe2: pick() };
    // Não há fadinhas para os dois times: se repetir, o segundo sorteia outra.
    while (values.classe1 === 'Suporte Fadinha' && values.classe2 === 'Suporte Fadinha') values.classe2 = pick();
    const [regiao1, regiao2] = shuffle(Object.keys(REGIONS));
    Object.assign(values, { regiao1, regiao2 });
    if (regions) regions.push(regiao1, regiao2);
    if (picked) picked.push(values.classe1, values.classe2);

    return effect.replace(/\{(\w+)\}/g, (_, key) => values[key]);
}

// ---------- Sorteio de campeões respeitando a cartinha ----------
let activeCard = null; // { name, classes: [time1, time2], letters }

// Listas feitas à mão: confira e edite à vontade.
const FEMALE = ['Ahri', 'Akali', 'Ambessa', 'Anivia', 'Annie', 'Ashe', 'Aurora', "Bel'Veth", 'Briar',
    'Caitlyn', 'Camille', 'Cassiopeia', 'Diana', 'Elise', 'Evelynn', 'Fiora', 'Gwen', 'Illaoi', 'Irelia',
    'Janna', 'Jinx', "Kai'Sa", 'Kalista', 'Karma', 'Katarina', 'Kayle', 'LeBlanc', 'Leona', 'Lillia',
    'Lissandra', 'Lulu', 'Lux', 'Mel', 'Miss Fortune', 'Morgana', 'Naafiri', 'Nami', 'Neeko', 'Nidalee',
    'Nilah', 'Orianna', 'Poppy', 'Qiyana', 'Quinn', "Rek'Sai", 'Rell', 'Renata Glasc', 'Riven', 'Samira',
    'Sejuani', 'Senna', 'Seraphine', 'Shyvana', 'Sivir', 'Sona', 'Soraka', 'Syndra', 'Taliyah', 'Tristana',
    'Vayne', 'Vex', 'Vi', 'Xayah', 'Yunara', 'Yuumi', 'Zeri', 'Zoe', 'Zyra'];

// Yordles e as rotas de cada um.
const YORDLE_LANES = {
    'Amumu': ['JG', 'SUP'], 'Corki': ['MID', 'ADC'], 'Fizz': ['MID'], 'Gnar': ['TOP'],
    'Heimerdinger': ['MID', 'SUP'], 'Kennen': ['TOP', 'ADC'], 'Kled': ['TOP'], 'Lulu': ['SUP'],
    'Poppy': ['TOP', 'JG', 'SUP'], 'Rumble': ['TOP'], 'Teemo': ['TOP'], 'Tristana': ['ADC', 'MID'],
    'Veigar': ['MID', 'SUP'], 'Vex': ['MID'], 'Ziggs': ['MID']
};

let pendingWarning = ''; // aviso de repetição, mostrado junto do resultado

// 10 para cada time sem repetir; o que faltar para o segundo vem do primeiro.
function splitShort(pool) {
    if (pool.length < 20) pendingWarning = `Só há ${pool.length} campeões disponíveis para esta cartinha (com os bloqueios), então ${20 - pool.length} ${pool.length === 19 ? 'vai repetir' : 'vão repetir'} entre os times.`;
    const list = shuffle(pool);
    list.push(...shuffle(list.slice(0, 10)).slice(0, Math.max(0, 20 - list.length)));
    return [list.slice(0, 10), list.slice(10, 20)];
}

// Põe cada yordle numa das suas rotas, procurando a divisão mais equilibrada.
function yordleTeam(names) {
    let best = null, bestScore = -1;
    for (let k = 0; k < 100; k++) {
        const team = Object.fromEntries(lanes.map(lane => [lane, []]));
        for (const name of shuffle(names)) team[shuffle(YORDLE_LANES[name])[0]].push(name);
        const score = lanes.reduce((sum, lane) => sum + Math.min(team[lane].length, 2), 0);
        if (score > bestScore) [best, bestScore] = [team, score];
    }
    return best;
}

const REGIONS = {
    'Demacia': ['Fiora', 'Galio', 'Garen', 'Jarvan IV', 'Kayle', 'Lucian', 'Lux', 'Morgana', 'Poppy',
        'Quinn', 'Shyvana', 'Sona', 'Sylas', 'Vayne', 'Xin Zhao'],
    'Noxus': ['Ambessa', 'Annie', 'Cassiopeia', 'Darius', 'Draven', 'Katarina', 'Kled', 'LeBlanc',
        'Mordekaiser', 'Rell', 'Riven', 'Samira', 'Sion', 'Swain', 'Talon', 'Vladimir'],
    'Ionia': ['Ahri', 'Akali', 'Hwei', 'Irelia', 'Ivern', 'Jhin', 'Karma', 'Kayn', 'Kennen', 'Lee Sin',
        'Lillia', 'Master Yi', 'Rakan', 'Sett', 'Shen', 'Syndra', 'Varus', 'Wukong', 'Xayah', 'Yasuo',
        'Yone', 'Zed'],
    'Freljord': ['Anivia', 'Ashe', 'Aurora', 'Braum', 'Gnar', 'Gragas', 'Lissandra', 'Nunu e Willump',
        'Olaf', 'Ornn', 'Sejuani', 'Trundle', 'Tryndamere', 'Udyr', 'Volibear'],
    'Zaun e Piltover': ['Blitzcrank', 'Caitlyn', 'Camille', 'Dr. Mundo', 'Ekko', 'Ezreal', 'Heimerdinger',
        'Janna', 'Jayce', 'Jinx', 'Orianna', 'Renata Glasc', 'Seraphine', 'Singed', 'Twitch', 'Urgot',
        'Vi', 'Viktor', 'Warwick', 'Zac', 'Zeri', 'Ziggs'],
    'Shurima': ['Akshan', 'Amumu', 'Azir', "K'Sante", 'Naafiri', 'Nasus', 'Rammus', 'Renekton', 'Sivir',
        'Taliyah', 'Xerath'],
    'Águas de Sentina': ['Fizz', 'Gangplank', 'Graves', 'Illaoi', 'Miss Fortune', 'Nautilus', 'Nilah',
        'Pyke', 'Tahm Kench', 'Twisted Fate']
};

// Ícone em img/spells/ com o nome do feitiço sem acentos.
function spellIcon(spell) {
    const img = new Image(28, 28);
    img.src = `img/spells/${spell.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}.jpg`;
    img.alt = img.title = spell;
    img.className = 'spell';
    return img;
}

// Feitiço Maluco: dois por rota; o jungler sempre leva Golpear.
const SPELLS = ['Flash', 'Incendiar', 'Teleporte', 'Curar', 'Barreira', 'Exaustão', 'Purificar', 'Fantasma'];

function drawSpells() {
    return lanes.map(lane => lane === 'JG'
        ? ['Golpear', shuffle(SPELLS)[0]]
        : shuffle(SPELLS).slice(0, 2));
}

// Corpo a corpo (lista da categoria Melee Champion da Liquipedia).
const MELEE = [
    'Aatrox', 'Akali', 'Alistar', 'Ambessa', 'Amumu', "Bel'Veth", 'Blitzcrank', 'Briar', 'Camille',
    "Cho'Gath", 'Darius', 'Diana', 'Dr. Mundo', 'Ekko', 'Evelynn', 'Fiora', 'Fizz', 'Galio',
    'Gangplank', 'Garen', 'Gragas', 'Gwen', 'Hecarim', 'Illaoi', 'Irelia', 'Jarvan IV', 'Jax',
    "K'Sante", 'Kassadin', 'Katarina', 'Kayn', "Kha'Zix", 'Kled', 'Lee Sin',
    'Leona', 'Locke', 'Malphite', 'Maokai', 'Master Yi', 'Mordekaiser', 'Naafiri', 'Nasus',
    'Nautilus', 'Nilah', 'Nocturne', 'Olaf', 'Ornn', 'Pantheon', 'Poppy', 'Qiyana', 'Rammus',
    "Rek'Sai", 'Rell', 'Renekton', 'Rengar', 'Riven', 'Rumble', 'Sejuani', 'Sett', 'Shaco', 'Shen',
    'Shyvana', 'Singed', 'Sion', 'Skarner', 'Sylas', 'Tahm Kench', 'Talon', 'Taric', 'Trundle',
    'Tryndamere', 'Udyr', 'Vi', 'Viego', 'Volibear', 'Wukong', 'Xin Zhao', 'Yasuo', 'Yone',
    'Yorick', 'Zaahen', 'Zac', 'Zed'
];

// Campeões negros e LGBT+.
const DIVERSITY = ['Ambessa', 'Ekko', "K'Sante", 'Lucian', 'Mel', 'Rell', 'Senna',
    'Nidalee', 'Samira', 'Taliyah', 'Akshan',
    'Caitlyn', 'Diana', 'Graves', 'Leona', 'Neeko', 'Twisted Fate', 'Varus', 'Vi', 'Milio', 'Nilah', 'Illaoi', 'Taric', 'Wukong', 'Renata Glasc'];

// Classes vêm dos dados oficiais da Riot (precisa de internet). "Jungler" usa a lista da rota JG.
const CLASS_TAGS = { Tanque: 'Tank', Lutador: 'Fighter', Assassino: 'Assassin', Mago: 'Mage',
    Atirador: 'Marksman', Suporte: 'Support' };
let champTags = null;

async function loadTags() {
    if (champTags) return;
    const base = 'https://ddragon.leagueoflegends.com';
    const [version] = await (await fetch(base + '/api/versions.json')).json();
    const { data } = await (await fetch(`${base}/cdn/${version}/data/pt_BR/champion.json`)).json();
    champTags = new Map(Object.values(data).map(c => [searchKey(c.id), c.tags]));
}

// Ajustes nossos: quem sai de uma classe da Riot (continua nas outras que tem).
const CLASS_REMOVE = {
    'Tanque': ['Darius', 'Garen', 'Olaf', 'Trundle', 'Warwick', 'Wukong', 'Xin Zhao', 'Yorick', 'Illaoi',
        'Hecarim', 'Urgot'],
    'Lutador': ['Fizz', 'Vladimir', 'Rumble', 'Rengar'],
    'Assassino': ['Ahri', 'Ambessa', 'Aurora', 'Camille', 'Elise', 'Fiora', 'Irelia', 'Lucian', 'Riven',
        'Samira', 'Sylas', 'Tristana', 'Tryndamere', 'Twitch', 'Vayne', 'Vi'],
    'Mago': ["Cho'Gath", 'Malphite', 'Singed', 'Gragas', 'Ezreal', 'Jhin', "Kai'Sa", "Kog'Maw",
        'Miss Fortune', 'Smolder', 'Varus'],
    'Atirador': ['Azir', 'Jayce', 'Twisted Fate'],
    'Suporte': ['Amumu', 'Annie', 'Ashe', 'Heimerdinger', 'Hwei', 'Mel', 'Orianna', 'Taliyah', 'Fiddlesticks']
};

function classFilter(cls) {
    if (cls === 'Suporte Fadinha') return n => FADINHAS.includes(n);
    return n => !(CLASS_REMOVE[cls] || []).includes(n) &&
        (champTags.get(searchKey(ddId(n))) || []).includes(CLASS_TAGS[cls]);
}

// ABCDraft: sorteia 3 letras que juntas tenham pelo menos 20 campeões (10 por time).
function drawLetters() {
    const names = [...new Set(Object.values(sourcePools()).flat())].filter(n => !blocked.has(norm(n)));
    const initials = [...new Set(names.map(n => n[0]))];
    let letters;

    for (let k = 0; k < 500; k++) {
        letters = shuffle(initials).slice(0, 3);
        if (names.filter(n => letters.includes(n[0])).length >= 20) break;
    }
    return letters.sort();
}

// Monta os times segundo a cartinha. Devolve false se ela não muda os campeões.
function drawForCard() {
    if (!activeCard) return false;

    const { name, classes, letters, regions } = activeCard;
    const source = sourcePools();
    const all = [...new Set(Object.values(source).flat())];
    if (name === 'Só Yordles') {
        const pool = Object.keys(YORDLE_LANES).filter(n => !blocked.has(norm(n)));
        showTeams(splitShort(pool).map(yordleTeam), name);
        return true;
    }

    if (name === 'Negros e Gays') {
        const pool = all.filter(n => DIVERSITY.includes(n) && !blocked.has(norm(n)));
        const shared = splitShort(pool).map(list => {
            const team = Object.fromEntries(lanes.map(lane => [lane, []]));
            list.forEach((n, k) => team[lanes[k % 5]].push(n));
            return team;
        });
        showTeams(shared, name);
        return true;
    }

    const filters = [];

    if (name === 'Guerra de Classes') {
        if (!champTags && classes.some(c => c !== 'Suporte Fadinha')) {
            notify('⚠️ Não consegui carregar as classes. Verifique a internet e solte a cartinha de novo.');
            return true;
        }
        filters.push(...classes.map(classFilter));
    } else if (name === 'Só Campeãs') {
        const set = new Set(FEMALE.map(norm));
        filters.push(n => set.has(norm(n)), n => set.has(norm(n)));
    } else if (name === 'Melee') {
        filters.push(n => MELEE.includes(n), n => MELEE.includes(n));
    } else if (name === 'Espelho') {
        filters.push(() => true, () => true);
    } else if (name === 'Um Só Povo') {
        filters.push(...regions.map(r => n => REGIONS[r].includes(n)));
    } else if (name === 'ABCDraft') {
        filters.push(n => letters.includes(n[0]), n => letters.includes(n[0]));
    } else if (name === 'Invasão de Yuumi' || name === 'Inversão de Rotas') {
        filters.push(() => true, () => true);
    } else {
        return false;
    }

    // Na Guerra de Classes, Um Só Povo e ABCDraft saem 10 por time (2 por rota); nas demais, 15.
    const perLane = ['Guerra de Classes', 'Um Só Povo', 'ABCDraft'].includes(name) ? 2 : 3;

    let short = false;
    const teams = [{}, {}];
    const used = excludedNames();
    for (const lane of lanes) teams[0][lane] = [], teams[1][lane] = [];

    for (const lane of shuffle(lanes)) {
        // Fadinhas são poucas: o time delas escolhe antes, para o outro não levar nenhuma.
        const order = shuffle([0, 1]);
        if (name === 'Guerra de Classes') order.sort((a, b) => (classes[b] === 'Suporte Fadinha') - (classes[a] === 'Suporte Fadinha'));
        for (const t of order) {
            if (name === 'Invasão de Yuumi' && lane === 'SUP') {
                teams[t][lane] = ['Yuumi'];
                continue;
            }
            const ok = n => filters[t](n) && !used.has(norm(n)) &&
                !(name === 'Invasão de Yuumi' && n === 'Yuumi');
            // Primeiro os campeões da própria rota; se faltar, completa com os de outras.
            const own = shuffle(source[lane].filter(ok));
            const others = shuffle(all.filter(n => ok(n) && !own.includes(n)));
            const chosen = [...own, ...others].slice(0, perLane);
            // Faltou campeão: completa repetindo do outro time (nunca dentro do mesmo).
            if (chosen.length < perLane) {
                short = true;
                const mine = new Set([...Object.values(teams[t]).flat(), ...chosen].map(norm));
                chosen.push(...shuffle(all.filter(n => filters[t](n) && !mine.has(norm(n)) && !blocked.has(norm(n)) &&
                    !(name === 'Invasão de Yuumi' && n === 'Yuumi'))).slice(0, perLane - chosen.length));
            }
            chosen.forEach(n => used.add(norm(n)));
            teams[t][lane] = chosen;
        }
    }

    // Espelho: o segundo time copia o primeiro.
    if (name === 'Espelho') teams[1] = { ...teams[0] };

    // Inversão: cada linha recebe os campeões da rota trocada.
    if (name === 'Inversão de Rotas') {
        for (const t of [0, 1]) {
            teams[t] = Object.fromEntries(lanes.map(lane => [lane, teams[t][SWAP[lane] || lane]]));
        }
    }

    if (short && name !== 'Espelho') pendingWarning = 'Não havia campeões suficientes para esta cartinha (com os bloqueios), então alguns repetem entre os times.';
    showTeams(teams, name);
    return true;
}

function showTeams(teams, name) {
    last = teams;
    selected = [new Set(), new Set()];
    registered = false;
    render();
    notify(pendingWarning ? `⚠️ ${pendingWarning}` : `✅ Campeões sorteados pela cartinha: ${name}.`);
    pendingWarning = '';
}

// Baralho: nenhuma carta volta antes de todas as outras saírem.
const deckKey = 'roleta_lol_deck';

function nextCard(previous) {
    let used = [];
    try { used = JSON.parse(localStorage.getItem(deckKey) || '[]'); } catch (e) {}

    // Cartas bloqueadas ficam fora até clicar em "Limpar".
    const blockedNames = blockedCards();
    const free = CARDS.filter(c => !blockedNames.includes(c[0]));
    let left = free.filter(c => !used.includes(c[0]) && c[0] !== previous);
    if (!left.length) {
        used = [];
        left = free.filter(c => c[0] !== previous);
    }
    if (!left.length) left = free.length ? free : CARDS;

    const card = shuffle(left)[0];
    try { localStorage.setItem(deckKey, JSON.stringify([...used, card[0]])); } catch (e) {}
    return card;
}

// ---------- Bloquear cartinha ----------
const blockedCardsKey = 'roleta_lol_cartas_bloqueadas';

function blockedCards() {
    try { return JSON.parse(localStorage.getItem(blockedCardsKey) || '[]'); } catch (e) { return []; }
}

function setBlockedCards(names) {
    try { localStorage.setItem(blockedCardsKey, JSON.stringify(names)); } catch (e) {}
    paintBlockedCards();
}

// Atualiza o botão da carta e risca as bloqueadas na lista lateral.
function paintBlockedCards() {
    // Cartas de item (sozinhas ou na Carta Dupla): mostra o item dentro da cartinha.
    const item = cardItem();
    $('warmogImg').hidden = !item;
    if (item) {
        $('warmogImg').src = item.src;
        $('warmogImg').alt = item.alt;
    }

    const names = blockedCards();
    const isBlocked = names.includes($('cardName').textContent);

    $('blockCard').disabled = isBlocked;
    $('blockCard').textContent = isBlocked ? 'Cartinha bloqueada' : 'Bloquear cartinha';

    // Seção "Bloqueadas" da lista lateral, com um botão "Liberar" para cada uma.
    $('blockedCount').textContent = names.length;
    $('noBlocked').hidden = names.length > 0;
    $('freeAllCards').disabled = !names.length;
    $('blockedList').replaceChildren(...names.map(name => {
        const item = document.createElement('li');
        const label = document.createElement('span');
        const free = document.createElement('button');
        label.textContent = name;
        free.type = 'button';
        free.className = 'btn btn-quiet btn-drop';
        free.textContent = 'Liberar';
        free.addEventListener('click', () => setBlockedCards(blockedCards().filter(n => n !== name)));
        item.append(label, free);
        return item;
    }));

    for (const item of $('cardList').children) {
        item.classList.toggle('blocked', names.includes(item.querySelector('strong').textContent));
    }
}

// ---------- Manter a tela ao recarregar ----------
const cardKey = 'roleta_lol_card';
let cardReady = false; // só grava depois de restaurar, para não sobrescrever

function saveCard() {
    if (!cardReady) return;

    const board = $('board').classList;
    try {
        localStorage.setItem(cardKey, JSON.stringify({
            teams: playerTeams,
            veiled: board.contains('veiled'),
            opened: board.contains('opened'),
            card: activeCard,
            title: $('cardName').textContent,
            rule: $('cardRule').dataset.text,
            last,
            selected: selected.map(s => [...s]),
            registered
        }));
    } catch (e) {}
}

function restoreCard() {
    try {
        const s = JSON.parse(localStorage.getItem(cardKey) || 'null');

        // Só vale se os times ainda forem os mesmos.
        if (s?.last && JSON.stringify(s.teams) === JSON.stringify(playerTeams)) {
            activeCard = s.card;
            $('cardName').textContent = s.title;
            setRule(s.rule || '');
            $('board').classList.toggle('veiled', s.veiled);
            $('board').classList.toggle('opened', s.opened);
            last = s.last;
            selected = s.selected.map(names => new Set(names));
            registered = s.registered;
            render();
            paintBlockedCards();
        }
    } catch (e) {}

    cardReady = true;
    saveCard();
}

// Cada "## " abre uma caixa (uma por cartinha da Carta Dupla); "Time → valor" vira linha com a cor do time.
function setRule(text) {
    const make = (tag, className, content) => {
        const el = document.createElement(tag);
        el.className = className;
        if (content) el.textContent = content;
        return el;
    };

    $('cardRule').dataset.text = text;
    $('cardRule').replaceChildren();

    let box = $('cardRule');
    let team = 0;
    for (const line of text.split('\n')) {
        if (line.startsWith('## ')) {
            box = make('span', 'rule-box');
            box.append(make('span', 'rule-label', line.slice(3)));
            $('cardRule').append(box);
            continue;
        }
        const [name, value] = line.split(' → ');
        if (value === undefined) {
            box.append(make('span', 'rule-line', line));
            continue;
        }
        const row = make('span', 'rule-team ' + (team++ % 2 ? 'red' : 'blue'));
        row.append(make('span', 'rule-name', name), make('strong', '', value));
        box.append(row);
    }
}

// Texto da cartinha e das lanes para o botão "Copiar resultado".
function cardSummary() {
    if (!activeCard) return '';
    return `CARTINHA: ${$('cardName').textContent}\n${$('cardRule').dataset.text.replace(/## /g, '')}\n\n`;
}

function laneNote(team, r) {
    const value = activeCard?.roles?.[team][r];
    if (!value) return '';
    return ` [${Array.isArray(value) ? value.join(' + ') : value.replace('\n', ' ')}]`;
}

const CARD_ITEMS = [
    { alt: 'Armadura de Warmog', src: 'img/warmog.jpg' },
    { alt: 'Coração de Aço', src: 'img/coracao.jpg' }
];

function cardItem() {
    return CARD_ITEMS.find(item => $('cardRule').textContent.includes(item.alt));
}

// Chuva do item quando a cartinha sai.
function rainItem({ src }) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    for (let i = 0; i < 800; i++) {
        const img = new Image();
        const size = 22 + Math.random() * 34;
        img.src = src;
        img.alt = '';
        img.className = 'warmog-drop';
        img.style.cssText = `left:${Math.random() * 95}vw;width:${size}px;height:${size}px;` +
            `animation-delay:${Math.random() * 4}s;animation-duration:${1.8 + Math.random() * 1.5}s`;
        img.addEventListener('animationend', () => img.remove());
        document.body.append(img);
    }
}

// Sorteia uma cartinha (diferente da anterior), mostra o efeito e refaz os campeões.
function applyCard() {
    const previous = $('cardName').textContent;
    const [title, description] = nextCard(previous);
    const double = title === 'Carta Dupla';
    const [name, effect] = double ? pickCard(DOUBLE_MAIN) : [title, description];
    const extra = double ? pickCard(DOUBLE_EXTRA) : null;
    const classes = [];
    const letters = name === 'ABCDraft' ? drawLetters() : [];
    const regions = [];

    clearCard();
    $('cardName').textContent = title;
    const rule = cardText(effect, classes, regions) + (letters.length ? ` Letras: ${letters.join(', ')}.` : '');
    setRule(double ? `## ${name}\n${rule}\n## ${extra[0]}\n${extra[1]}` : rule);
    activeCard = { name, classes, letters, regions };
    // Inversão de Rotas: sorteia a rota em que cada jogador vai jogar.
    if (name === 'Inversão de Rotas') activeCard.roles = playerTeams.map(team => shuffle(team));
    paintBlockedCards();
    if (name === 'Feitiço Maluco') activeCard.roles = [drawSpells(), drawSpells()];
    draw();
    if (cardItem()) rainItem(cardItem());
}

loadTags().catch(() => {});

const SWAP = { TOP: 'ADC', ADC: 'TOP', MID: 'SUP', SUP: 'MID' };

// Nomes dos jogadores ao lado da lane (azul à esquerda, vermelho à direita).
function showRoles(tag, r) {
    if (!activeCard?.roles) return;

    const [blue, red] = activeCard.roles.map((team, i) => {
        const el = document.createElement('span');
        el.className = 'lane-player ' + (i ? 'red' : 'blue');
        if (Array.isArray(team[r])) el.append(...team[r].map(spellIcon));
        else el.textContent = el.title = team[r];
        return el;
    });

    // Inversão de Rotas: o centro mostra a rota e de onde vêm os campeões.
    const lane = lanes[r];
    if (activeCard.name === 'Inversão de Rotas' && SWAP[lane]) {
        tag.dataset.lane = lane;
        tag.textContent = `${lane}\ncampeões ${SWAP[lane]}`;
        tag.classList.add('swapped');
    }

    tag.classList.add('has-players');
    tag.prepend(blue);
    tag.append(red);
}

function clearCard() {
    activeCard = null;
    document.querySelectorAll('.lane-player').forEach(el => el.remove());
    document.querySelectorAll('.lane-tag.has-players').forEach(el => el.classList.remove('has-players'));
    document.querySelectorAll('.lane-tag.swapped').forEach(el => {
        el.textContent = el.dataset.lane;
        el.classList.remove('swapped');
    });
}

let cardOpening = false;

function dropCard() {
    const board = $('board');

    if (cardOpening || spinning) return;
    cardOpening = true;
    $('cardSlot').classList.add('leaving');

    setTimeout(async () => {
        await loadTags().catch(() => {});
        cardOpening = false;
        $('cardSlot').classList.remove('leaving');

        // Os times podem ter mudado durante a animação.
        if (!board.classList.contains('veiled') || spinning) return;

        board.classList.remove('veiled');
        board.classList.add('opened');
        applyCard();
    }, 450);
}

$('dropCard').addEventListener('click', dropCard);

$('redrawCard').addEventListener('click', () => {
    if (!spinning && $('board').classList.contains('opened')) applyCard();
});

// ---------- Lista lateral: como funciona cada cartinha ----------
const CARD_HELP = {
    'Coração de Aço Primeiro': 'Todos os jogadores fazem o Coração de Aço como primeiro item.',
    'Warmog Primeiro': 'Todos os jogadores fazem a Armadura de Warmog como primeiro item.',
    'Carta Dupla': 'Sorteia uma cartinha que muda os campeões e soma Sem Flash, Todos de TP, Pé no Chão, Warmog Primeiro ou Coração de Aço Primeiro.',
    'ABCDraft': 'O site sorteia 3 letras. Cada time recebe 10 campeões que começam com elas.',
    'Draft Invertido': 'Cada time monta a composição que o outro vai jogar.',
    'Invasão de Yuumi': 'O suporte dos dois times joga de Yuumi.',
    'Inversão de Rotas': 'Cada linha é a rota onde você joga, mas com campeões da rota trocada: no TOP use ADC, no ADC use TOP, no MID use SUP e no SUP use MID. O jungler não muda.',
    'Todos de TP': 'Todos levam Teleporte.',
    'Sem Flash': 'Ninguém leva Flash.',
    'Guerra de Classes': 'Cada time sorteia uma classe (pode repetir, menos Suporte Fadinha) e recebe 10 campeões dela.',
    'Só Campeãs': 'Só campeões femininos.',
    'Só Yordles': 'Só yordles, 10 por time. Só repete o que faltar.',
    'Espelho': 'Os dois times recebem os mesmos campeões.',
    'Melee': 'Só campeões corpo a corpo.',
    'Um Só Povo': 'Cada time sorteia uma região de Runeterra e recebe 10 campeões dela.',
    'Pé no Chão': 'Ninguém compra botas.',
    'Feitiço Maluco': 'O site sorteia os feitiços de cada lane. O jungler sempre leva Golpear.',
    'Negros e Gays': 'Só campeões negros ou gays (inclui lésbicas, bi e pan). Cada time recebe 10, sorteados do grupo.'
};

$('cardList').append(...CARDS.map(([name, effect]) => {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const text = document.createElement('span');
    title.textContent = name;
    text.textContent = CARD_HELP[name] || effect;
    item.append(title, text);
    return item;
}));
paintBlockedCards();

function setCardListOpen(open) {
    $('cardPanel').classList.toggle('open', open);
    $('cardPanel').inert = !open;
    $('cardListToggle').setAttribute('aria-expanded', String(open));
}

$('cardListToggle').addEventListener('click', () => setCardListOpen(!$('cardPanel').classList.contains('open')));
$('cardListClose').addEventListener('click', () => setCardListOpen(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setCardListOpen(false); });

$('blockCard').addEventListener('click', () => {
    const name = $('cardName').textContent;
    const names = blockedCards();

    // Sempre precisa sobrar uma carta para sortear.
    if (names.length >= CARDS.length - 1) {
        notify('⚠️ Só resta esta cartinha. Clique em "Limpar" para liberar as outras.');
        return;
    }

    setBlockedCards([...new Set([...names, name])]);
    notify(`✅ "${name}" não sai mais até você clicar em "Limpar".`);
});

$('clearPlayers').addEventListener('click', () => setBlockedCards([]));
$('freeAllCards').addEventListener('click', () => setBlockedCards([]));

// Tira só a cartinha: os jogadores, os times e as cartas bloqueadas continuam.
$('removeCard').addEventListener('click', () => {
    const board = $('board');
    if (spinning) return;
    if (!board.classList.contains('opened')) {
        notify('⚠️ Nenhuma cartinha solta no momento.');
        return;
    }

    clearCard();
    $('cardName').textContent = '';
    $('cardRule').textContent = '';
    board.classList.remove('opened');
    board.classList.add('veiled');
    draw(); // volta ao sorteio normal de campeões
});
