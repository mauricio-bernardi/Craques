// Envia times, campeões e cartinha para um canal do Discord por webhook.
// A URL é segredo: fica só neste navegador (localStorage), nunca no código.
const DISCORD_KEY = 'roleta_lol_discord';
const DISCORD_URL = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

function savedWebhook() {
    try { return localStorage.getItem(DISCORD_KEY) || ''; } catch { return ''; }
}

function askWebhook() {
    const url = (prompt('Cole a URL do webhook do Discord (fica salva só neste navegador):') || '').trim();
    if (!url) return '';
    if (!DISCORD_URL.test(url)) {
        notify('⚠️ Essa não parece ser uma URL de webhook do Discord.');
        return '';
    }
    try { localStorage.setItem(DISCORD_KEY, url); } catch { /* sem armazenamento: vale só este envio */ }
    return url;
}

// Nome com * ou _ não vira formatação no Discord.
const plain = text => String(text).replace(/([\\*_`~|>])/g, '\\$1');

// Endereço público de uma imagem do site (o Discord só baixa http/https).
const siteImage = path => location.protocol.startsWith('http') ? { url: new URL(path, location.href).href } : undefined;

// Um cartão dourado para a cartinha e um para cada time (azul e vermelho).
function discordEmbeds() {
    const embeds = [];

    if (cardSummary()) {
        const item = cardItem();
        embeds.push({
            title: `🃏 ${$('cardName').textContent}`,
            description: $('cardRule').dataset.text.replace(/^## (.*)$/gm, '\n__**$1**__').trim(),
            color: 0xd4af5f,
            thumbnail: siteImage(item ? item.src : 'img/cartinha.jpg')
        });
    }

    last.forEach((team, i) => {
        const name = $('team' + (i + 1)).value.trim() || 'Time ' + (i + 1);
        embeds.push({
            title: `${i ? '🔴' : '🔵'} ${name.toUpperCase()}`,
            description: playerTeams ? `👥 ${playerTeams[i].map(plain).join('  •  ')}` : undefined,
            color: i ? 0xe0776c : 0x7ba6e0,
            fields: lanes.map((lane, r) => ({
                name: `${lane}${plain(laneNote(i, r).replace(/^ \[(.*)\]$/, ' · $1'))}`,
                value: team[lane].join('  •  ') || '—'
            }))
        });
    });

    return embeds;
}

// ---------- Preferências deste navegador ----------
function readStored(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

function writeStored(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem armazenamento */ }
}

const discordIds = () => readStored('roleta_lol_discord_ids', {});

$('discordSetup').addEventListener('click', () => {
    $('discordIds').value = Object.entries(discordIds()).map(([name, id]) => `${name} = ${id}`).join('\n');
    $('discordPoll').checked = readStored('roleta_lol_discord_poll', false);
    $('discordDialog').returnValue = '';
    $('discordDialog').showModal();
});

$('discordDialog').addEventListener('close', () => {
    if ($('discordDialog').returnValue !== 'save') return;

    const ids = {};
    let ignored = 0;
    for (const line of $('discordIds').value.split('\n').filter(l => l.trim())) {
        const match = line.match(/^(.+?)\s*=\s*(\d{15,21})\s*$/);
        if (match) ids[match[1].trim()] = match[2];
        else ignored++;
    }

    writeStored('roleta_lol_discord_ids', ids);
    writeStored('roleta_lol_discord_poll', $('discordPoll').checked);
    notify(ignored ? `⚠️ ${ignored} linha(s) ignorada(s): use Nome = ID.` : '📨 Preferências do Discord salvas.');
});

// IDs de quem está na partida, comparando pelo nome oficial do jogador.
function matchMentions() {
    if (!playerTeams) return [];
    const byName = new Map(Object.entries(discordIds()).map(([name, id]) => [norm(canonicalName(name)), id]));
    return [...new Set(playerTeams.flat().map(n => byName.get(norm(canonicalName(n)))).filter(Boolean))];
}

// ---------- Envio ----------
// Devolve true (ou a mensagem criada, com wait) se o Discord aceitou. forceAsk troca o webhook salvo.
async function sendDiscord(payload, forceAsk, wait) {
    const url = (!forceAsk && savedWebhook()) || askWebhook();
    if (!url) return false;

    try {
        // parse vazio: nome com @everyone não marca ninguém; só os IDs listados.
        const { file, ...data } = payload;
        const json = JSON.stringify({ username: '5x5 Craques', allowed_mentions: { parse: [] }, ...data });
        let options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json };
        if (file) {
            const form = new FormData();
            form.append('payload_json', json);
            form.append('files[0]', file.blob, file.name);
            options = { method: 'POST', body: form };
        }
        const res = await fetch(wait ? `${url}?wait=true` : url, options);
        if (res.ok) return wait ? await res.json() : true;
        if (res.status === 401 || res.status === 404) {
            localStorage.removeItem(DISCORD_KEY);
            notify('⚠️ Webhook inválido ou apagado. Clique de novo e cole a URL nova.');
        } else {
            notify('⚠️ O Discord recusou o envio. Tente de novo em instantes.');
        }
    } catch {
        notify('⚠️ Sem conexão com o Discord.');
    }
    return false;
}

const POLL_MINUTES = 5;

// A enquete do Discord dura no mínimo 1 hora: aos 5 minutos o site anuncia o placar dos palpites.
// Só funciona se esta aba continuar aberta.
function closePollLater(messageId, teams) {
    setTimeout(async () => {
        let score = '';
        try {
            const res = await fetch(`${savedWebhook()}/messages/${messageId}`);
            const { poll } = await res.json();
            const votes = poll.answers.map(a => poll.results?.answer_counts.find(c => c.id === a.answer_id)?.count || 0);
            score = `\n${plain(teams[0])} **${votes[0]}** × **${votes[1]}** ${plain(teams[1])}`;
        } catch { /* sem placar: só avisa que encerrou */ }
        await sendDiscord({ content: `⏱️ Palpites encerrados!${score}` });
    }, POLL_MINUTES * 60 * 1000);
}

$('discord').addEventListener('click', async e => {
    if (!last) {
        notify('⚠️ Faça um sorteio antes de enviar.');
        return;
    }

    const btn = $('discord');
    btn.disabled = true;

    const users = matchMentions();
    const payload = { embeds: discordEmbeds() };
    if (users.length) {
        payload.content = users.map(id => `<@${id}>`).join(' ');
        payload.allowed_mentions = { parse: [], users };
    }

    // Shift + clique troca o webhook salvo.
    if (await sendDiscord(payload, e.shiftKey)) {
        let text = '📨 Enviado para o Discord.';
        if (readStored('roleta_lol_discord_poll', false)) {
            const teams = [0, 1].map(t => ($('team' + (t + 1)).value.trim() || 'Time ' + (t + 1)).slice(0, 55));
            const question = { text: `Palpite: quem vence? (vale por ${POLL_MINUTES} minutos)` };
            const answers = teams.map(name => ({ poll_media: { text: name } }));
            const sent = await sendDiscord({ poll: { question, answers, duration: 1 } }, false, true);
            if (sent) closePollLater(sent.id, teams);
            else text = '⚠️ Partida enviada, mas a enquete falhou.';
        }
        notify(text);
    }
    btn.disabled = false;
});

$('discordRank').addEventListener('click', async e => {
    const ranked = [...stats.values()].sort((a, b) => b.rating - a.rating || b.games - a.games);
    // Cadastrados sem partida entram no fim, sem posição (como na aba Ranking).
    const newcomers = roster.filter(p => !stats.has(norm(p.name))).map(p => p.name);
    if (!ranked.length && !newcomers.length) {
        notify('⚠️ Ainda não há ranking para enviar.');
        return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    const lines = ranked.map((p, i) =>
        `${medals[i] || `**${i + 1}.**`} ${plain(p.name)} · **${Math.round(p.rating)}** · ` +
        `${p.wins}V ${p.games - p.wins}D (${Math.round(100 * p.wins / p.games)}%)`)
        .concat(newcomers.map(name => `– ${plain(name)} · sem jogos`));

    if (await sendDiscord({ embeds: [{ title: '🏆 Ranking 5x5 Craques', description: lines.join('\n').slice(0, 4096), color: 0xd4af5f }] }, e.shiftKey)) {
        notify('📨 Ranking enviado para o Discord.');
    }
});

// ---------- Quiz: de qual campeão é a habilidade? ----------
const QUIZ_MINUTES = 2;

async function buildQuiz() {
    const names = shuffle([...new Set(Object.values(sourcePools()).flat())]).slice(0, 4);
    const answer = names[Math.floor(Math.random() * names.length)];
    const base = `https://ddragon.leagueoflegends.com/cdn/${ddVersion}`;

    const id = ddId(answer);
    const champ = (await (await fetch(`${base}/data/pt_BR/champion/${id}.json`)).json()).data[id];
    const abilities = [
        { key: 'Passiva', name: champ.passive.name, url: `${base}/img/passive/${champ.passive.image.full}` },
        ...champ.spells.map((s, i) => ({ key: 'QWER'[i], name: s.name, url: `${base}/img/spell/${s.image.full}` }))
    ];
    const ability = abilities[Math.floor(Math.random() * abilities.length)];

    // Vai como anexo: o endereço original do ícone entregaria o campeão.
    const image = await fetch(ability.url);
    if (!image.ok) throw Error('ícone indisponível');
    return { names, answer, ability, blob: await image.blob() };
}

function revealQuizLater(messageId, quiz) {
    setTimeout(async () => {
        let score = '';
        try {
            const { poll } = await (await fetch(`${savedWebhook()}/messages/${messageId}`)).json();
            const counts = poll.results?.answer_counts || [];
            const right = poll.answers[quiz.names.indexOf(quiz.answer)].answer_id;
            const total = counts.reduce((sum, c) => sum + c.count, 0);
            score = `\nAcertaram ${counts.find(c => c.id === right)?.count || 0} de ${total}.`;
        } catch { /* sem placar: só revela */ }
        await sendDiscord({ content: `✅ Era **${quiz.answer}** (${quiz.ability.key} · ${quiz.ability.name}).${score}` });
    }, QUIZ_MINUTES * 60 * 1000);
}

$('discordQuiz').addEventListener('click', async e => {
    const btn = $('discordQuiz');
    btn.disabled = true;
    try {
        const quiz = await buildQuiz();
        // O Discord não aceita arquivo e enquete na mesma mensagem: vão em duas.
        const posted = await sendDiscord({
            content: `❓ De qual campeão é esta habilidade? A resposta sai em ${QUIZ_MINUTES} minutos.`,
            file: { blob: quiz.blob, name: 'habilidade.png' }
        }, e.shiftKey);
        const sent = posted && await sendDiscord({
            poll: {
                question: { text: 'De qual campeão é?' },
                answers: quiz.names.map(name => ({ poll_media: { text: name } })),
                duration: 1
            }
        }, false, true);
        if (sent) {
            revealQuizLater(sent.id, quiz);
            notify('📨 Quiz enviado. Deixe esta aba aberta para a resposta sair.');
        }
    } catch {
        notify('⚠️ Não consegui montar o quiz. Tente de novo.');
    }
    btn.disabled = false;
});
