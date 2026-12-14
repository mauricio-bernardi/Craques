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
                name: `${lane}${plain(laneNote(i, r))}`,
                value: team[lane].join('  •  ') || '—'
            }))
        });
    });

    return embeds;
}

// Imagem da partida com as fotos dos campeões (o texto do Discord não aceita foto ao lado do nome).
function loadPhoto(name) {
    return new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = imgUrl(name);
    });
}

async function matchImage() {
    const names = [...new Set(last.flatMap(team => lanes.flatMap(lane => team[lane])))];
    const photos = new Map(await Promise.all(names.map(async n => [n, await loadPhoto(n)])));
    // Sem nenhuma foto, o texto serve melhor.
    if (![...photos.values()].some(Boolean)) return null;

    const roles = activeCard?.roles;
    const namesPerLane = roles && !Array.isArray(roles[0][0]);
    const perLane = Math.max(3, ...last.flatMap(team => lanes.map(lane => team[lane].length)));

    const CELL = 104, PHOTO = 72, CENTER = 460, PAD = 20, ROW = 116;
    const side = perLane * CELL;
    const width = side * 2 + CENTER + PAD * 2;
    const top = namesPerLane ? 70 : 100;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = top + ROW * lanes.length + PAD;
    const ctx = canvas.getContext('2d');

    const write = (text, x, y, { size = 15, color = '#f2f3f5', align = 'center', bold = false, max } = {}) => {
        ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, sans-serif`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.fillText(text, x, y, max);
    };
    const colors = ['#7ba6e0', '#e0776c'];
    const middle = width / 2;

    ctx.fillStyle = '#17181c';
    ctx.fillRect(0, 0, width, canvas.height);

    for (const t of [0, 1]) {
        const x = t ? width - PAD - side / 2 : PAD + side / 2;
        const team = $('team' + (t + 1)).value.trim() || 'Time ' + (t + 1);
        write(team.toUpperCase(), x, 44, { size: 30, color: colors[t], bold: true, max: side });
        if (!namesPerLane && playerTeams) {
            write(playerTeams[t].join('  •  '), x, 74, { color: '#b5bac1', max: side + 60 });
        }
    }
    write('vs', middle, 44, { size: 20, color: '#8b8f98' });

    lanes.forEach((lane, r) => {
        const y = top + ROW * r;
        ctx.fillStyle = '#2b2d33';
        ctx.fillRect(PAD, y, width - PAD * 2, 1);

        write(lane, middle, y + 46, { size: 24, color: '#d4af5f', bold: true });
        if (activeCard?.name === 'Inversão de Rotas' && SWAP[lane]) {
            write(`campeões de ${SWAP[lane]}`, middle, y + 68, { size: 13, color: '#b5bac1' });
        }

        for (const t of [0, 1]) {
            const value = roles?.[t][r];
            if (value) {
                const text = Array.isArray(value) ? value.join(' + ') : value.replace('\n', ' ');
                const x = t ? middle + 74 : middle - 74;
                write(text, x, y + 60, { color: colors[t], align: t ? 'left' : 'right', bold: true, max: CENTER / 2 - 80 });
            }

            const list = last[t][lane];
            const start = t ? width - PAD - side : PAD;
            list.forEach((name, i) => {
                const x = start + CELL * i + (side - CELL * list.length) / 2 + CELL / 2;
                const photo = photos.get(name);
                if (photo) {
                    ctx.drawImage(photo, x - PHOTO / 2, y + 14, PHOTO, PHOTO);
                } else {
                    ctx.fillStyle = '#2b2d33';
                    ctx.fillRect(x - PHOTO / 2, y + 14, PHOTO, PHOTO);
                }
                write(name, x, y + 104, { size: 14, color: '#b5bac1', max: CELL - 6 });
            });
        }
    });

    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

// Cartão da cartinha + imagem da partida; se a imagem falhar, vão os times em texto.
async function discordMessage() {
    const embeds = discordEmbeds();
    const image = await matchImage().catch(() => null);
    const base = { username: '5x5 Craques', allowed_mentions: { parse: [] } };

    if (!image) {
        return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, embeds }) };
    }

    const form = new FormData();
    form.append('payload_json', JSON.stringify({
        ...base,
        embeds: [...embeds.slice(0, -2), { color: 0xd4af5f, image: { url: 'attachment://partida.png' } }]
    }));
    form.append('files[0]', image, 'partida.png');
    return { body: form };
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
        const res = await fetch(url, { method: 'POST', ...await discordMessage() });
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
