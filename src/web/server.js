'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');
const favicon = require('serve-favicon');
const { isbot } = require('isbot');

const attachSocket = require('./socket');
const createPublicApi = require('./routes/publicApi');
const createRestrictedApi = require('./routes/restrictedApi');
const createAuthRouter = require('./routes/auth');
const createUploadRouter = require('./routes/upload');

function isLoopback(req) {
    const ip = req.socket.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function attachCommonMiddleware(app, client, staticRoot) {
    app.disable('x-powered-by');
    app.use(cors({ origin: true, credentials: true }));
    app.use(
        express.json({
            verify: (req, _res, buf) => {
                req.rawBody = buf;
            },
        })
    );
    app.use(cookieParser());
    app.use(compression());

    const icoPath = path.join(staticRoot, 'Firefly.ico');
    if (fs.existsSync(icoPath)) {
        app.use(favicon(icoPath));
    }

    app.use(
        rateLimit({
            windowMs: 60_000,
            max: 700,
            standardHeaders: true,
            legacyHeaders: false,
            message: 'Too many requests',
        })
    );

    // IP Blacklist (backed by PostgreSQL cache)
    app.use((req, res, next) => {
        let ip = req.socket.remoteAddress || '';
        if (ip.startsWith('::ffff:')) ip = ip.slice(7);
        if (client.db.webBlacklist.isBlacklisted(ip)) {
            return res.status(418).send("I'm a teapot");
        }
        next();
    });

    // Non-blocking request logger
    app.use((req, res, next) => {
        next();
        if (req.path === '/favicon.ico') return;
        const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        const ip = req.socket.remoteAddress || '';
        client.db.webRequests.add(fullUrl, ip).catch(() => null);
    });
}

async function startWebServer(client) {
    const staticRoot = path.join(__dirname, 'static');
    const { port, panelPort, panelUrl, localPanelAutoLogin } = client.config.web;

    const publicApi = createPublicApi(client);
    const restrictedApi = createRestrictedApi(client);
    const authRouter = createAuthRouter(client);
    const uploadRouter = createUploadRouter(client);

    // Panel auth middleware (supports local auto-login for loopback + session cookie)
    const sessionCache = new Map();
    let localOwnerSessionId = null;

    const ensureLocalOwnerSession = async () => {
        if (localOwnerSessionId) {
            const existing = await client.db.webSessions.getById(localOwnerSessionId);
            if (existing) return existing;
        }
        const ownerUser = await client.users.fetch(client.config.owner).catch(() => null);
        const tag = ownerUser ? ownerUser.tag : 'Owner';
        const avatar = ownerUser ? ownerUser.avatar : null;
        const session = await client.db.webSessions.create(client.config.owner, tag, avatar);
        localOwnerSessionId = session.session_id;
        return session;
    };

    const requirePanelSession = async (req, res, next) => {
        const ua = req.get('user-agent') || '';
        if (!isLoopback(req) && !req.path.startsWith('/api') && isbot(ua)) {
            return res.sendFile(path.join(staticRoot, 'panelMeta.html'));
        }

        let sessionId = req.cookies?.session_id;

        if (!sessionId && localPanelAutoLogin && isLoopback(req)) {
            try {
                const ownerSession = await ensureLocalOwnerSession();
                sessionId = ownerSession.session_id;
                const expires = new Date();
                expires.setDate(expires.getDate() + 7);
                // Readable by frontend JS so Socket.IO can pick it up from document.cookie
                res.cookie('session_id', sessionId, { expires, httpOnly: false, sameSite: 'lax' });
            } catch (err) {
                console.error('[Local Panel Auto-Login]', err);
            }
        }

        if (!sessionId) {
            const expires = new Date();
            expires.setHours(expires.getHours() + 6);
            res.cookie('destination', req.originalUrl, { expires });
            return res.redirect('/auth');
        }

        const cached = sessionCache.get(sessionId);
        if (cached && Date.now() < cached.expiresAt) {
            res.locals.session_id = sessionId;
            res.locals.discord_id = cached.discord_id;
            res.locals.rank = cached.rank;
            return next();
        }

        try {
            const session = await client.db.webSessions.getById(sessionId);
            if (!session) {
                res.clearCookie('session_id');
                if (localPanelAutoLogin && isLoopback(req)) {
                    const ownerSession = await ensureLocalOwnerSession();
                    sessionId = ownerSession.session_id;
                    const teamRow = await client.db.team.getByUserId(ownerSession.discord_id);
                    res.cookie('session_id', sessionId, { httpOnly: false, sameSite: 'lax' });
                    res.locals.session_id = sessionId;
                    res.locals.discord_id = ownerSession.discord_id;
                    res.locals.rank = teamRow ? teamRow.rank : 'superadmin';
                    return next();
                }
                return res.redirect('/auth');
            }
            const teamRow = await client.db.team.getByUserId(session.discord_id);
            const rank =
                teamRow?.rank || (session.discord_id === client.config.owner ? 'superadmin' : null);
            if (!rank) {
                return res.sendStatus(401);
            }
            res.locals.session_id = sessionId;
            res.locals.discord_id = session.discord_id;
            res.locals.rank = rank;
            sessionCache.set(sessionId, {
                discord_id: session.discord_id,
                rank,
                expiresAt: Date.now() + 10_000,
            });
            return next();
        } catch (err) {
            console.error('[Panel Auth]', err);
            return res.sendStatus(500);
        }
    };

    // -------------------------------------------------------------
    // 1. Main Public Web App (http://localhost:8080)
    // -------------------------------------------------------------
    const mainApp = express();
    attachCommonMiddleware(mainApp, client, staticRoot);

    mainApp.get('/createEmbed', async (req, res, next) => {
        if (!req.query.key) return res.redirect(302, '/');
        const record = await client.db.embedCreations.getByKey(String(req.query.key));
        if (!record) return res.status(404).sendFile(path.join(staticRoot, '404.html'));
        if (record.sent) return res.send('This embed has already been sent!');
        next();
    });

    mainApp.use('/api', publicApi);
    mainApp.use('/u', uploadRouter);
    mainApp.use('/panel', (_req, res) => res.redirect(302, panelUrl));
    mainApp.use('/assets', express.static(path.join(staticRoot, 'assets')));

    // Built-in & DB-backed short redirects
    mainApp.use((req, res, next) => {
        if (req.method !== 'GET') return next();
        const slug = req.path.slice(1).toLowerCase();
        if (!slug || slug.includes('/')) return next();

        const builtins = {
            invite: client.config.inviteURL,
            support: client.config.supportServerURL,
            vote: client.config.voteURL,
        };
        const target = builtins[slug] || client.db.webRedirects.getTarget(slug);
        if (target) return res.redirect(302, target);
        next();
    });

    mainApp.use('/', express.static(path.join(staticRoot, 'public_main')));
    mainApp.use((_req, res) => {
        const mainIndex = path.join(staticRoot, 'public_main', 'index.html');
        if (fs.existsSync(mainIndex)) return res.sendFile(mainIndex);
        res.status(404).sendFile(path.join(staticRoot, '404.html'));
    });

    // -------------------------------------------------------------
    // 2. Local Admin Panel App (http://localhost:8081)
    // -------------------------------------------------------------
    const panelApp = express();
    attachCommonMiddleware(panelApp, client, staticRoot);

    panelApp.use('/auth', authRouter);
    panelApp.use(requirePanelSession);
    panelApp.get('/logout', async (req, res) => {
        await client.db.webSessions.delete(res.locals.session_id);
        sessionCache.delete(res.locals.session_id);
        if (localOwnerSessionId === res.locals.session_id) localOwnerSessionId = null;
        res.clearCookie('session_id');
        res.send('You have been logged out!');
    });
    panelApp.use('/api', restrictedApi);
    panelApp.use('/v2', express.static(path.join(staticRoot, 'public_panel', 'v2')));
    panelApp.get('/v2', (_req, res) => {
        res.sendFile(path.join(staticRoot, 'public_panel', 'v2', 'index.html'));
    });
    panelApp.use('/assets', express.static(path.join(staticRoot, 'assets')));
    panelApp.use('/', express.static(path.join(staticRoot, 'public_panel')));
    panelApp.use((_req, res) => res.status(404).sendFile(path.join(staticRoot, '404.html')));

    const mainServer = http.createServer(mainApp);
    const panelServer = http.createServer(panelApp);

    await Promise.all([
        new Promise((resolve) => mainServer.listen(port, resolve)),
        new Promise((resolve) => panelServer.listen(panelPort, resolve)),
    ]);

    console.log(`[Web] Main site listening on  http://localhost:${port}`);
    console.log(`[Web] Admin panel listening on http://localhost:${panelPort}`);

    client.socket = attachSocket(panelServer, client);

    return {
        mainApp,
        panelApp,
        mainServer,
        panelServer,
        close: async () => {
            if (localOwnerSessionId) {
                await client.db.webSessions.delete(localOwnerSessionId).catch(() => null);
                localOwnerSessionId = null;
            }
            await Promise.all([
                new Promise((resolve) => mainServer.close(() => resolve())),
                new Promise((resolve) => panelServer.close(() => resolve())),
            ]);
        },
    };
}

module.exports = startWebServer;
