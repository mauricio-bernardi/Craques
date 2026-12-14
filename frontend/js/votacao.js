// Votação do jogo (MVP, Nice try e Lesado) por enquetes do Discord, com ranking de prêmios.

const VOTE_KEY = 'roleta_lol_votacao';
const VOTE_MINUTES = 5;
const AWARDS = [
    { key: 'mvp', label: '⭐ MVP', question: 'Quem foi o MVP do jogo?' },
    { key: 'nice', label: '👏 Nice try', question: 'Quem merece o Nice try?' },
    { key: 'lesado', label: '🤡 Lesado', question: 'Quem foi o Lesado do jogo?' }
];

let voteTimer = null;
let voteBusy = false;

// A votação em andamento fica no navegador: recarregar a página não perde as enquetes.
const voteState = () => readStored(VOTE_KEY, null);

function setVoteState(state) {
    writeStored(VOTE_KEY, state);
    $('voteBtn').textContent = !state ? 'Votação do jogo' : state.winners ? 'Salvar votação' : 'Apurar votação';
    clearTimeout(voteTimer);
    if (state && !state.winners) voteTimer = setTimeout(countVotes, Math.max(0, state.endsAt - Date.now()));
}

async function startVote() {
    const names = playerTeams && !spinning ? playerTeams.flat().filter(Boolean) : [];
    if (names.length < 2) {
        notify('⚠️ Sorteie os times com os nomes dos jogadores antes de abrir a votação.');
        return;
    }
    if (!await ask({
        title: 'Abrir a votação no Discord?',
        text: `Três enquetes (MVP, Nice try e Lesado). A apuração sai em ${VOTE_MINUTES} minutos com esta aba aberta.`,
        ok: 'Abrir votação'
    })) return;

    const polls = [];
    for (const award of AWARDS) {
        const sent = await sendDiscord({
            poll: {
                question: { text: `${award.label} · ${award.question}` },
                answers: names.map(name => ({ poll_media: { text: name.slice(0, 55) } })),
                duration: 1
            }
        }, false, true);
        if (!sent) return;
        polls.push({ key: award.key, id: sent.id });
    }

    setVoteState({ polls, names, endsAt: Date.now() + VOTE_MINUTES * 60 * 1000 });
    notify('🗳️ Votação aberta no Discord.');
}

// Nomes mais votados de uma enquete (empate devolve todos; sem votos, ninguém).
async function pollWinners(messageId, names) {
    const res = await fetch(`${savedWebhook()}/messages/${messageId}`);
    if (!res.ok) throw Error('enquete não encontrada');

    const { poll } = await res.json();
    const counts = poll.results?.answer_counts || [];
    const top = Math.max(0, ...counts.map(c => c.count));
    if (!top) return { names: [], votes: 0 };

    const winners = poll.answers
        .map((a, i) => counts.find(c => c.id === a.answer_id)?.count === top ? names[i] : null)
        .filter(Boolean);
    return { names: winners, votes: top };
}

async function countVotes() {
    const state = voteState();
    if (!state || state.winners || voteBusy) return;
    voteBusy = true;

    try {
        const winners = {};
        const lines = [];
        for (const poll of state.polls) {
            const award = AWARDS.find(a => a.key === poll.key);
            const result = await pollWinners(poll.id, state.names);
            winners[poll.key] = result.names;
            lines.push(`${award.label}: ${result.names.length
                ? `**${result.names.map(plain).join(', ')}** (${result.votes} ${result.votes === 1 ? 'voto' : 'votos'})`
                : 'sem votos'}`);
        }

        if (!await sendDiscord({ embeds: [{ title: '🗳️ Resultado da votação', description: lines.join('\n'), color: 0xd4af5f }] })) return;

        const voted = Object.values(winners).some(list => list.length);
        setVoteState(voted ? { winners } : null);
        if (voted && adminSecret) await saveVotes();
        else if (voted) notify('🗳️ Resultado enviado. Clique em "Salvar votação" para somar no ranking.');
    } catch {
        clearTimeout(voteTimer);
        if (await ask({
            title: 'Não consegui apurar',
            text: 'Tente de novo em instantes. Se as enquetes foram apagadas, descarte esta votação.',
            ok: 'Descartar votação',
            danger: true
        })) setVoteState(null);
    } finally {
        voteBusy = false;
    }
}

async function saveVotes() {
    const state = voteState();
    if (!state?.winners) return;

    try {
        await rpc('register_awards', {
            p_mvp: state.winners.mvp || [],
            p_nice: state.winners.nice || [],
            p_lesado: state.winners.lesado || []
        });
        setVoteState(null);
        notify('🏅 Votação somada no ranking de prêmios.');
        await renderAwards();
    } catch (err) {
        notify('⚠️ Não foi possível salvar: ' + err.message);
    }
}

async function renderAwards() {
    const body = $('awardBody');
    const note = $('awardNote');
    if (!backendOn()) return;

    try {
        const rows = await api('awards?select=category,players(name)&limit=10000');
        const table = new Map();
        for (const row of rows) {
            const name = row.players.name;
            if (!table.has(name)) table.set(name, { mvp: 0, nice: 0, lesado: 0 });
            table.get(name)[row.category]++;
        }

        body.replaceChildren(...[...table]
            .sort(([, a], [, b]) => b.mvp - a.mvp || b.nice - a.nice || a.lesado - b.lesado)
            .map(([name, total]) => {
                const tr = document.createElement('tr');
                tr.append(cell('td', name), ...AWARDS.map(a => cell('td', total[a.key], 'num')));
                return tr;
            }));
        note.textContent = rows.length ? '' : 'Nenhuma votação salva ainda.';
    } catch {
        body.replaceChildren();
        note.textContent = 'Para somar os prêmios, o dono do banco precisa rodar o backend/schema.sql atualizado.';
    }
}

$('voteBtn').addEventListener('click', async () => {
    const btn = $('voteBtn');
    btn.disabled = true;
    const state = voteState();

    if (!state) await startVote();
    else if (state.winners) await saveVotes();
    else if (await ask({ title: 'Encerrar a votação agora?', text: 'Os votos até este momento serão apurados.', ok: 'Apurar' })) await countVotes();

    btn.disabled = false;
});

$('refreshRank').addEventListener('click', renderAwards);

setVoteState(voteState());
renderAwards();
