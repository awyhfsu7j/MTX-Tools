// MTX Tools — Discord Membership Verification Worker (Cloudflare Workers)
//
// SETUP:
//   1. Create a Discord Application at https://discord.com/developers/applications
//   2. Under "OAuth2", add redirect URL: https://<your-worker>.workers.dev/callback
//   3. Under "Bot", create a bot and copy the token
//   4. Invite the bot to your server with URL:
//      https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&scope=bot&permissions=0
//   5. Deploy this worker:  npx wrangler deploy server/worker.js --name mtx-verify
//   6. Set secrets:
//      npx wrangler secret put DISCORD_CLIENT_ID
//      npx wrangler secret put DISCORD_CLIENT_SECRET
//      npx wrangler secret put DISCORD_BOT_TOKEN
//      npx wrangler secret put DISCORD_GUILD_ID
//      npx wrangler secret put VERIFY_SECRET        (any random string, e.g.: openssl rand -hex 32)
//   7. In client/js/main.js set DISCORD_VERIFY_URL to your worker URL

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        const cors = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        };

        if (request.method === 'OPTIONS') {
            return new Response(null, { headers: cors });
        }

        if (url.pathname === '/auth') {
            const port = url.searchParams.get('port') || '';
            const redirect = `${url.origin}/callback`;
            const discord = 'https://discord.com/api/oauth2/authorize' +
                '?client_id=' + env.DISCORD_CLIENT_ID +
                '&redirect_uri=' + encodeURIComponent(redirect) +
                '&response_type=code&scope=identify&state=' + port;
            return Response.redirect(discord, 302);
        }

        if (url.pathname === '/callback') {
            return handleCallback(url, env);
        }

        if (url.pathname === '/verify') {
            return handleVerify(url, env, cors);
        }

        return new Response('Not found', { status: 404 });
    }
};

async function handleCallback(url, env) {
    const code = url.searchParams.get('code');
    const port = url.searchParams.get('state') || '';

    if (!code) {
        return page('Authorization cancelled.', false, port);
    }

    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: env.DISCORD_CLIENT_ID,
            client_secret: env.DISCORD_CLIENT_SECRET,
            grant_type: 'authorization_code',
            code,
            redirect_uri: `${url.origin}/callback`,
        }),
    });

    if (!tokenRes.ok) {
        return page('Authorization failed. Try again.', false, port);
    }

    const { access_token } = await tokenRes.json();

    const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${access_token}` },
    });

    if (!userRes.ok) {
        return page('Could not retrieve your Discord account.', false, port);
    }

    const user = await userRes.json();

    const memberRes = await fetch(
        `https://discord.com/api/guilds/${env.DISCORD_GUILD_ID}/members/${user.id}`,
        { headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` } }
    );

    if (!memberRes.ok) {
        return page('You are not in the MTX Discord server. Join first, then try again.', false, port);
    }

    const payload = JSON.stringify({ uid: user.id, usr: user.username, t: Date.now() });
    const key = await hmacKey(env.VERIFY_SECRET);
    const sig = await crypto.subtle.sign('HMAC', key, enc(payload));
    const sigHex = hex(sig);
    const token = btoa(payload) + '.' + sigHex;

    if (port) {
        return Response.redirect(
            `http://127.0.0.1:${port}/discord-verified?token=${encodeURIComponent(token)}`,
            302
        );
    }

    return page('Verified! Copy the token below and paste it in the extension.', true, '', token);
}

async function handleVerify(url, env, cors) {
    const token = url.searchParams.get('token');
    if (!token) return Response.json({ valid: false }, { headers: cors });

    const dot = token.indexOf('.');
    if (dot === -1) return Response.json({ valid: false }, { headers: cors });

    let payload;
    try { payload = atob(token.substring(0, dot)); } catch { return Response.json({ valid: false }, { headers: cors }); }
    const sigHex = token.substring(dot + 1);

    const key = await hmacKey(env.VERIFY_SECRET);
    const sigBytes = new Uint8Array(sigHex.match(/.{2}/g).map(h => parseInt(h, 16)));
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, enc(payload));

    if (!valid) return Response.json({ valid: false }, { headers: cors });

    const data = JSON.parse(payload);

    const memberRes = await fetch(
        `https://discord.com/api/guilds/${env.DISCORD_GUILD_ID}/members/${data.uid}`,
        { headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` } }
    );

    return Response.json({ valid: memberRes.ok, username: data.usr }, { headers: cors });
}

function enc(s) { return new TextEncoder().encode(s); }
function hex(buf) { return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''); }
function hmacKey(secret) {
    return crypto.subtle.importKey('raw', enc(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function page(message, success, port, token) {
    const c = success ? '#57F287' : '#ED4245';
    return new Response(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>MTX Verify</title>
<style>
body{background:#080712;color:#e6e2f4;font-family:'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.b{text-align:center;padding:40px;max-width:440px}
.m{font-size:18px;color:${c};margin-bottom:12px}
.s{font-size:13px;color:#a89ec8}
.t{margin-top:16px;padding:12px 16px;background:rgba(255,255,255,0.06);border:1px solid rgba(157,78,221,0.3);border-radius:8px;font-family:monospace;font-size:10px;word-break:break-all;color:#c77dff;user-select:all;cursor:text}
</style></head><body><div class="b">
<div class="m">${message}</div>
<div class="s">${success ? 'You can close this tab.' : 'Close this tab and try again.'}</div>
${token ? `<div class="t">${token}</div><div class="s" style="margin-top:8px">If auto-verify didn't work, copy and paste this token into the extension.</div>` : ''}
</div></body></html>`, { headers: { 'Content-Type': 'text/html' } });
}
