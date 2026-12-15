// Votação do jogo (MVP, Nice try e Lesado) por enquetes do Discord, com ranking de prêmios.

const VOTE_KEY = 'roleta_lol_votacao';
const PENDING_KEY = 'roleta_lol_premios'; // resultados apurados que ainda não foram salvos
const VOTE_MINUTES = 5;
const AWARDS = [
    { key: 'mvp', label: '⭐ MVP', question: 'Quem foi o MVP do jogo?', winners: true },
    { key: 'nice', label: '👏 Nice try', question: 'Quem merece o Nice try?' },
    { key: 'lesado', label: '🤡 Lesado', question: 'Quem foi o Lesado do jogo?' }
];

let voteTimer = null;
let voteBusy = false;

// A votação em andamento fica no navegador: recarregar a página não perde as enquetes.
const voteState = () => readStored(VOTE_KEY, null);

function setVoteState(state) {
    writeStored(VOTE_KEY, state);
    $('voteBtn').textContent = state ? 'Apurar votação' : 'Votação do jogo';
    clearTimeout(voteTimer);
    if (state) voteTimer = setTimeout(countVotes, Math.max(0, state.endsAt - Date.now()));
}

async function startVote() {
    const teams = playerTeams && !spinning ? playerTeams.map(team => team.filter(Boolean)) : [[], []];
    if (!teams[0].length || !teams[1].length) {
        notify('⚠️ Sorteie os times com os nomes dos jogadores antes de abrir a votação.');
        return;
    }
    const winner = await askWinner();
    if (winner === null) return;

    const polls = [];
    for (const award of AWARDS) {
        const sent = await sendDiscord({
            poll: {
                question: { text: `${award.label} · ${award.question}` },
                answers: teams[award.winners ? winner : 1 - winner].map(name => ({ poll_media: { text: name.slice(0, 55) } })),
                duration: 1
            }
        }, false, true);
        if (!sent) return;
        polls.push({ key: award.key, id: sent.id, names: teams[award.winners ? winner : 1 - winner] });
    }

    setVoteState({ polls, endsAt: Date.now() + VOTE_MINUTES * 60 * 1000 });
    notify('🗳️ Votação aberta no Discord.');
}

// Pergunta qual time venceu (já marcado se o resultado foi registrado). Devolve 0, 1 ou null.
async function askWinner() {
    const box = document.createElement('div');
    box.append(cell('p', `MVP sai do time vencedor; Nice try e Lesado, do perdedor. A apuração sai em ${VOTE_MINUTES} minutos com esta aba aberta.`));
    box.append(cell('p', 'Quem venceu?'));
    for (const t of [0, 1]) {
        const label = document.createElement('label');
        label.style.cssText = 'display:block;margin:6px 0;cursor:pointer';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'voteWinner';
        radio.value = t;
        radio.checked = matchSaved && matchWinner === t + 1;
        label.append(radio, ` ${teamTitle(t)}`);
        box.append(label);
    }

    if (!await ask({ title: 'Abrir a votação no Discord?', text: box, ok: 'Abrir votação' })) return null;

    const chosen = box.querySelector('input:checked');
    if (!chosen) notify('⚠️ Marque o time vencedor para abrir a votação.');
    return chosen ? Number(chosen.value) : null;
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
    if (!state || voteBusy) return;
    voteBusy = true;

    try {
        const winners = {};
        const lines = [];
        for (const poll of state.polls) {
            const award = AWARDS.find(a => a.key === poll.key);
            const result = await pollWinners(poll.id, poll.names || state.names);
            winners[poll.key] = result.names;
            lines.push(`${award.label}: ${result.names.length
                ? `**${result.names.map(plain).join(', ')}** (${result.votes} ${result.votes === 1 ? 'voto' : 'votos'})`
                : 'sem votos'}`);
        }

        if (!await sendDiscord({ embeds: [{ title: '🗳️ Resultado da votação', description: lines.join('\n'), color: 0xd4af5f }] })) return;

        const voted = Object.values(winners).some(list => list.length);
        // Resultado anunciado: a votação já fica livre, mesmo que salvar falhe.
        setVoteState(null);
        if (voted) {
            setPending([...pendingVotes(), winners]);
            await saveVotes();
        }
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

const pendingVotes = () => readStored(PENDING_KEY, []);

function setPending(list) {
    writeStored(PENDING_KEY, list);
    $('votePending').hidden = !list.length;
    $('votePending').textContent = `Salvar prêmios (${list.length})`;
}

// Soma no ranking tudo o que está pendente, um resultado por vez.
async function saveVotes() {
    try {
        while (pendingVotes().length) {
            const [winners, ...rest] = pendingVotes();
            await rpc('register_awards', {
                p_mvp: winners.mvp || [],
                p_nice: winners.nice || [],
                p_lesado: winners.lesado || []
            });
            setPending(rest);
        }
        notify('🏅 Votação somada no ranking de prêmios.');
        await renderAwards();
    } catch (err) {
        notify('⚠️ Não salvou no ranking: ' + err.message);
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
    else if (await ask({ title: 'Encerrar a votação agora?', text: 'Os votos até este momento serão apurados.', ok: 'Apurar' })) await countVotes();

    btn.disabled = false;
});

$('votePending').addEventListener('click', saveVotes);
$('refreshRank').addEventListener('click', renderAwards);

const old = voteState();
if (old?.winners) {
    writeStored(PENDING_KEY, [...pendingVotes(), old.winners]);
    writeStored(VOTE_KEY, null);
}
setPending(pendingVotes());
setVoteState(voteState());
renderAwards();
