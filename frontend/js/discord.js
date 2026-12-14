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
            // "##" e "###" são os títulos do Discord: única forma de aumentar a letra.
            description: $('cardRule').dataset.text.split('\n')
                .map(line => line.startsWith('## ') ? line : `### ${line}`).join('\n'),
            color: 0xd4af5f,
            thumbnail: siteImage(item ? item.src : 'img/cartinha.jpg')
        });
    }

    last.forEach((team, i) => {
        const name = $('team' + (i + 1)).value.trim() || 'Time ' + (i + 1);
        embeds.push({
            title: `${i ? '🔴' : '🔵'} ${name.toUpperCase()}`,
            description: [
                playerTeams ? `👥 ${playerTeams[i].map(plain).join('  •  ')}` : '',
                ...lanes.map((lane, r) => {
                    const note = laneNote(i, r).replace(/^ \[(.*)\]$/, ' · $1');
                    return `## ${lane}${plain(note)}\n### ${team[lane].join('  •  ') || '—'}`;
                })
            ].filter(Boolean).join('\n')
        });
    });

    return embeds;
}

$('discord').addEventListener('click', async e => {
    if (!last) {
        notify('⚠️ Faça um sorteio antes de enviar.');
        return;
    }

    // Shift + clique troca o webhook salvo.
    const url = (!e.shiftKey && savedWebhook()) || askWebhook();
    if (!url) return;

    const btn = $('discord');
    btn.disabled = true;
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // allowed_mentions vazio: nome de jogador com @everyone não marca ninguém.
            body: JSON.stringify({ username: '5x5 Craques', embeds: discordEmbeds(), allowed_mentions: { parse: [] } })
        });
        if (res.status === 401 || res.status === 404) {
            localStorage.removeItem(DISCORD_KEY);
            notify('⚠️ Webhook inválido ou apagado. Clique de novo e cole a URL nova.');
        } else if (!res.ok) {
            notify('⚠️ O Discord recusou o envio. Tente de novo em instantes.');
        } else {
            notify('📨 Enviado para o Discord.');
        }
    } catch {
        notify('⚠️ Sem conexão com o Discord.');
    } finally {
        btn.disabled = false;
    }
});
