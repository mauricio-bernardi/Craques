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
            body: JSON.stringify({ content: formatted().slice(0, 2000), allowed_mentions: { parse: [] } })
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
