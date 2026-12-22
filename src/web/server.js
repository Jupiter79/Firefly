'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');

const attachSocket = require('./socket');
const createRestrictedApi = require('./routes/restrictedApi');
const createBroadcastService = require('./services/broadcast');

function isLoopback(req) {
    const ip = req.socket.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

async function startWebServer(client) {
    const publicDir = path.join(__dirname, 'public');
    const { panelPort, localPanelAutoLogin, adminPassword, githubWebhookSecret } = client.config.web;

    client.broadcastService = createBroadcastService(client);
    const app = express();

    app.disable('x-powered-by');
    app.use(cors({ origin: true, credentials: true }));
    app.use(
        express.json({
            limit: '2mb',
            verify: (req, _res, buf) => {
                req.rawBody = buf;
            },
        })
    );
    app.use(cookieParser());
    app.use(compression());
    app.use(
        rateLimit({
            windowMs: 60_000,
            max: 600,
            standardHeaders: true,
            legacyHeaders: false,
        })
    );

    // Optional GitHub push webhook (HMAC verified)
    app.post('/api/git/push', (req, res) => {
        const signature = req.headers['x-hub-signature'];
        if (!githubWebhookSecret || !signature) {
            return res.status(401).json({ code: 400, msg: 'Not authorized' });
        }
        const rawBody = req.rawBody ? req.rawBody : JSON.stringify(req.body);
        const expected = 'sha1=' + crypto.createHmac('sha1', githubWebhookSecret).update(rawBody).digest('hex');
        const sigBuf = Buffer.from(String(signature));
        const expBuf = Buffer.from(expected);
        const valid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
        if (valid && req.body?.ref === 'refs/heads/main') {
            res.json({ code: 200, msg: 'OK' });
            console.log('[GitWebhook] Push to main verified.');
        } else {
            res.status(401).json({ code: 400, msg: 'Not authorized' });
        }
    });

    const sessionCache = new Map();
    let localOwnerSessionId = null;

    const ensureOwnerSession = async () => {
        if (localOwnerSessionId) {
            const existing = await client.db.webSessions.getById(localOwnerSessionId);
            if (existing) return existing;
        }
        const ownerUser = await client.users.fetch(client.config.owner).catch(() => null);
        const session = await client.db.webSessions.create(
            client.config.owner,
            ownerUser ? ownerUser.tag : 'Owner',
            ownerUser ? ownerUser.avatar : null
        );
        localOwnerSessionId = session.session_id;
        return session;
    };

    // Remote password login endpoint
    app.post('/api/auth/login', async (req, res) => {
        const supplied = String(req.body?.password || '');
        if (!adminPassword || supplied !== adminPassword) {
            return res.status(401).json({ error: 'Invalid password' });
        }
        const ownerUser = await client.users.fetch(client.config.owner).catch(() => null);
        const session = await client.db.webSessions.create(
            client.config.owner,
            ownerUser ? ownerUser.tag : 'Owner',
            ownerUser ? ownerUser.avatar : null
        );
        const expires = new Date(Date.now() + 7 * 86_400_000);
        res.cookie('session_id', session.session_id, { expires, httpOnly: false, sameSite: 'lax' });
        res.json({ status: 200 });
    });

    app.get('/api/auth/logout', async (req, res) => {
        const sid = req.cookies?.session_id;
        if (sid) {
            await client.db.webSessions.delete(sid).catch(() => null);
            sessionCache.delete(sid);
            if (localOwnerSessionId === sid) localOwnerSessionId = null;
        }
        res.clearCookie('session_id');
        res.json({ status: 200 });
    });

    // Serve static frontend files (app itself handles login screen if remote & unauthenticated)
    app.use('/assets', express.static(path.join(publicDir)));
    app.use(express.static(publicDir, { index: false }));

    const requireApiAuth = async (req, res, next) => {
        let sessionId = req.cookies?.session_id;

        if (!sessionId && localPanelAutoLogin && isLoopback(req)) {
            const ownerSession = await ensureOwnerSession();
            sessionId = ownerSession.session_id;
            const expires = new Date(Date.now() + 7 * 86_400_000);
            res.cookie('session_id', sessionId, { expires, httpOnly: false, sameSite: 'lax' });
        }

        if (!sessionId) {
            return res.status(401).json({ status: 401, error: 'Authentication required' });
        }

        const cached = sessionCache.get(sessionId);
        if (cached && Date.now() < cached.expiresAt) {
            res.locals.session_id = sessionId;
            res.locals.discord_id = cached.discord_id;
            res.locals.rank = cached.rank;
            return next();
        }

        const session = await client.db.webSessions.getById(sessionId);
        if (!session) {
            res.clearCookie('session_id');
            if (localPanelAutoLogin && isLoopback(req)) {
                const ownerSession = await ensureOwnerSession();
                res.cookie('session_id', ownerSession.session_id, { httpOnly: false, sameSite: 'lax' });
                res.locals.session_id = ownerSession.session_id;
                res.locals.discord_id = ownerSession.discord_id;
                res.locals.rank = 'superadmin';
                return next();
            }
            return res.status(401).json({ status: 401, error: 'Session expired' });
        }

        const teamRow = await client.db.team.getByUserId(session.discord_id);
        const rank = teamRow?.rank || (session.discord_id === client.config.owner ? 'superadmin' : null);
        if (!rank) return res.status(403).json({ status: 403, error: 'Not authorized' });

        res.locals.session_id = sessionId;
        res.locals.discord_id = session.discord_id;
        res.locals.rank = rank;
        sessionCache.set(sessionId, { discord_id: session.discord_id, rank, expiresAt: Date.now() + 10_000 });
        next();
    };

    app.use('/api', requireApiAuth, createRestrictedApi(client));

    // SPA catch-all (also auto-sets session cookie on loopback requests)
    app.use(async (req, res) => {
        if (!req.cookies?.session_id && localPanelAutoLogin && isLoopback(req)) {
            const ownerSession = await ensureOwnerSession().catch(() => null);
            if (ownerSession) {
                const expires = new Date(Date.now() + 7 * 86_400_000);
                res.cookie('session_id', ownerSession.session_id, { expires, httpOnly: false, sameSite: 'lax' });
            }
        }
        res.sendFile(path.join(publicDir, 'index.html'));
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(panelPort, '0.0.0.0', resolve));
    console.log(`[Admin Panel] Listening on http://localhost:${panelPort}`);

    client.socket = attachSocket(server, client);

    return {
        app,
        server,
        close: async () => {
            if (localOwnerSessionId) {
                await client.db.webSessions.delete(localOwnerSessionId).catch(() => null);
                localOwnerSessionId = null;
            }
            await new Promise((resolve) => server.close(() => resolve()));
        },
    };
}

module.exports = startWebServer;
