// Edge Function do Supabase: move os jogadores entre os canais de voz do Discord.
//
// O site chama com a senha do grupo e os nomes dos jogadores:
//   { secret, action: 'split', teams: [[5 nomes], [5 nomes]] }  -> cada time na sua call
//   { secret, action: 'join',  teams: [[...], [...]] }          -> todo mundo na call geral
//
// Os IDs do Discord vêm do banco (coluna players.discord_id), não do navegador.
// Segredos (Supabase -> Edge Functions -> Secrets), nunca no código: o repositório é público.
//   DISCORD_BOT_TOKEN    token do bot (Developer Portal -> Bot -> Reset Token)
//   DISCORD_GUILD_ID     ID do servidor
//   DISCORD_VOICE_TEAM1  ID do canal de voz do Time 1
//   DISCORD_VOICE_TEAM2  ID do canal de voz do Time 2
//   DISCORD_VOICE_LOBBY  ID do canal de voz geral (para juntar todo mundo)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já fornece sozinho.

const env = (k: string) => Deno.env.get(k) ?? '';

const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function db(path: string) {
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!res.ok) throw Error(`banco: ${res.status} ${await res.text()}`);
    return res.json();
}

const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const keyOf = (s: string) => s.trim().toLowerCase();

// Nome (oficial ou apelido, como no site) -> ID do Discord.
async function discordIds(names: string[]) {
    const keys = [...new Set(names.map(keyOf))];
    const list = keys.map(quote).join(',');
    const ids = new Map<string, string>();

    const players = await db(`players?select=name_key,discord_id&name_key=in.(${encodeURIComponent(list)})`);
    for (const p of players) if (p.discord_id) ids.set(p.name_key, p.discord_id);

    const aliases = await db(`player_aliases?select=alias_key,players(discord_id)&alias_key=in.(${encodeURIComponent(list)})`);
    for (const a of aliases) if (a.players?.discord_id && !ids.has(a.alias_key)) ids.set(a.alias_key, a.players.discord_id);

    return ids;
}

// Muda o usuário de canal de voz. Só funciona com quem já está em alguma call do servidor.
async function move(userId: string, channelId: string): Promise<'ok' | 'offline' | 'erro'> {
    for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(`https://discord.com/api/v10/guilds/${env('DISCORD_GUILD_ID')}/members/${userId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bot ${env('DISCORD_BOT_TOKEN')}`,
                'Content-Type': 'application/json',
                'X-Audit-Log-Reason': '5x5 Craques: separar times'
            },
            body: JSON.stringify({ channel_id: channelId })
        });

        if (res.ok) return 'ok';

        const body = await res.json().catch(() => ({}));

        if (res.status === 429) {
            await new Promise(r => setTimeout(r, Math.ceil((body.retry_after ?? 1) * 1000)));
            continue;
        }

        // 40032: não está em call. 10007: não está no servidor.
        if (body.code === 40032 || body.code === 10007) return 'offline';

        console.error('discord', res.status, JSON.stringify(body));
        return 'erro';
    }
    return 'erro';
}

Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return reply({ error: 'use POST' }, 405);

    try {
        const { secret, action, teams } = await req.json();

        if (typeof secret !== 'string' || !secret) return reply({ error: 'senha inválida' }, 401);
        const ok = await db(`app_secret?select=secret&secret=eq.${encodeURIComponent(secret)}`);
        if (!ok.length) return reply({ error: 'senha inválida' }, 401);

        if (!Array.isArray(teams) || teams.length !== 2 || teams.some(t => !Array.isArray(t) || t.length > 10)) {
            return reply({ error: 'times inválidos' }, 400);
        }
        if (action !== 'split' && action !== 'join') return reply({ error: 'ação inválida' }, 400);

        const target = action === 'split'
            ? [env('DISCORD_VOICE_TEAM1'), env('DISCORD_VOICE_TEAM2')]
            : [env('DISCORD_VOICE_LOBBY'), env('DISCORD_VOICE_LOBBY')];

        if (!env('DISCORD_BOT_TOKEN') || !env('DISCORD_GUILD_ID') || target.some(c => !c)) {
            return reply({ error: 'bot não configurado (faltam segredos na função)' }, 500);
        }

        const names: string[] = teams.flat().filter((n: unknown) => typeof n === 'string' && n.trim());
        const ids = await discordIds(names);

        const result = { moved: [] as string[], offline: [] as string[], noId: [] as string[], failed: [] as string[] };
        const seen = new Set<string>();

        for (let t = 0; t < 2; t++) {
            for (const name of teams[t]) {
                if (typeof name !== 'string' || !name.trim()) continue;
                const id = ids.get(keyOf(name));
                if (!id) { result.noId.push(name); continue; }
                if (seen.has(id)) continue;
                seen.add(id);

                const status = await move(id, target[t]);
                if (status === 'ok') result.moved.push(name);
                else if (status === 'offline') result.offline.push(name);
                else result.failed.push(name);
            }
        }

        return reply(result);
    } catch (err) {
        console.error(err);
        return reply({ error: String((err as Error).message ?? err) }, 500);
    }
});
