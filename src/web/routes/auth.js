'use strict';

const express = require('express');

module.exports = (client) => {
    const router = express.Router();

    const getRedirectUri = (req) => {
        const host = req.get('host');
        const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
        return `${proto}://${host}/auth/callback`;
    };

    router.get('/', async (req, res) => {
        const sessionId = req.cookies?.session_id;
        if (sessionId) {
            const session = await client.db.webSessions.getById(sessionId);
            if (session) {
                const destination = req.cookies?.destination;
                if (destination != null) res.clearCookie('destination');
                const target =
                    destination && destination.split('?')[0] !== '/logout' ? destination : '/';
                return res.redirect(302, target);
            }
            res.clearCookie('session_id');
        }
        const redirectUri = encodeURIComponent(getRedirectUri(req));
        const clientId = client.config.discord.clientId;
        res.redirect(
            `https://discord.com/api/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=identify`
        );
    });

    router.get('/callback', async (req, res) => {
        const code = req.query.code;
        if (!code) return res.send('You declined to login!');

        if (!client.config.discord.secret) {
            return res.status(500).send('DISCORD_CLIENT_SECRET is not configured in .env.');
        }

        try {
            const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: client.config.discord.clientId,
                    client_secret: client.config.discord.secret,
                    code: String(code),
                    grant_type: 'authorization_code',
                    redirect_uri: getRedirectUri(req),
                }),
            });
            const tokenBody = await tokenRes.json();
            if (!tokenRes.ok || tokenBody.error) {
                return res.send('Error invalid token!');
            }

            const userRes = await fetch('https://discord.com/api/users/@me', {
                headers: { Authorization: `Bearer ${tokenBody.access_token}` },
            });
            const user = await userRes.json();
            if (!user.mfa_enabled) {
                return res.send(
                    `You need to have 2-factor authentication enabled for your account!<br>` +
                        `<a href="https://support.discord.com/hc/en-us/articles/219576828-Setting-up-Two-Factor-Authentication">Click here to see how to do that</a>`
                );
            }

            const tag =
                user.discriminator && user.discriminator !== '0'
                    ? `${user.username}#${user.discriminator}`
                    : user.username;
            const session = await client.db.webSessions.create(user.id, tag, user.avatar);
            const expires = new Date();
            expires.setDate(expires.getDate() + 7);
            res.cookie('session_id', session.session_id, { expires, httpOnly: false, sameSite: 'lax' });
            res.redirect('/auth');
        } catch (err) {
            console.error('[OAuth Callback]', err);
            res.status(500).send('Authentication error.');
        }
    });

    return router;
};
