'use strict';

const express = require('express');
const { ChannelType, PermissionFlagsBits } = require('discord.js');

const RANKS = [
    { id: 1, name: 'superadmin', fullName: '⚡ superadmin', color: '#fe019a' },
    { id: 2, name: 'admin', fullName: '🛡️ admin', color: 'red' },
    { id: 3, name: 'coadmin', fullName: '🔧 Co-Admin', color: 'orange' },
    { id: 4, name: 'mod', fullName: '⚔️ moderator', color: '#0062ff' },
    { id: 5, name: 'guest', fullName: '🐸 guest', color: 'lime' },
];

const RankId = {
    SUPER_ADMIN: 1,
    ADMIN: 2,
    CO_ADMIN: 3,
    MOD: 4,
    GUEST: 5,
};

function getRankObj(name) {
    return RANKS.find((r) => r.name === name) || RANKS[RANKS.length - 1];
}

function isPermitted(currentRank, requiredRankId) {
    return getRankObj(currentRank).id <= requiredRankId;
}

module.exports = (client) => {
    const router = express.Router();

    const requireRank = (requiredId) => (req, res, next) => {
        if (isPermitted(res.locals.rank, requiredId)) return next();
        return res.json({ status: 401, error: 'Unauthorized! (no permission)' });
    };

    router.get('/', (req, res) => {
        res.json({ status: 200, msg: 'Firefly Restricted API', routes: '/routes' });
    });

    router.get('/routes', (req, res) => {
        const routes = router.stack
            .filter((layer) => layer.route != null)
            .map((layer) => ({
                path: '/api' + layer.route.path,
                method: Object.keys(layer.route.methods)[0].toUpperCase(),
            }));
        res.json({ status: 200, routes });
    });

    router.get('/ranks', (req, res) => {
        res.json({ status: 200, ranks: RANKS });
    });

    router.get('/rank', (req, res) => {
        const r = getRankObj(res.locals.rank);
        res.json({ rank: res.locals.rank, fullName: r.fullName, color: r.color });
    });

    router.get('/session', async (req, res) => {
        try {
            const session = await client.db.webSessions.getById(res.locals.session_id);
            if (!session) return res.status(401).json({ status: 401, error: 'Session not found' });
            res.json({
                discord_id: session.discord_id,
                discord_tag: session.discord_tag,
                discord_avatar: session.discord_avatar_hash
                    ? `https://cdn.discordapp.com/avatars/${session.discord_id}/${session.discord_avatar_hash}.png`
                    : null,
            });
        } catch (err) {
            console.error('[RestrictedAPI /session]', err);
            res.status(500).json({ status: 500, error: 'Database error' });
        }
    });

    router.get('/embeds', requireRank(RankId.MOD), async (req, res) => {
        const embeds = await client.db.embedCreations.listAll();
        res.json({ status: 200, embeds });
    });

    router.get('/embeds/:key/data', requireRank(RankId.MOD), async (req, res) => {
        const record = await client.db.embedCreations.getByKey(req.params.key);
        if (!record) return res.json({ status: 1, error: 'Invalid creation-key entered!' });
        res.json(record.sent_data || {});
    });

    router.delete('/sessions', requireRank(RankId.SUPER_ADMIN), async (req, res) => {
        const count = await client.db.webSessions.deleteAll();
        res.json({ status: 200, count });
    });

    router.post('/shutdown', requireRank(RankId.ADMIN), (req, res) => {
        console.log(`[SHUTDOWN] BY: ${res.locals.discord_id}`);
        res.json({ status: 200, msg: 'Shutdown initiated!' });
        setTimeout(() => client.shutdown().then(() => process.exit(0)), 500);
    });

    router.post('/restart', requireRank(RankId.ADMIN), (req, res) => {
        console.log(`[RESTART] BY: ${res.locals.discord_id}`);
        res.json({ status: 200, msg: 'Restart initiated!' });
        setTimeout(() => process.exit(1), 500);
    });

    router.post('/reload', requireRank(RankId.CO_ADMIN), (req, res) => {
        client.reloadCommands();
        res.json({ status: 200, msg: 'All commands have been reloaded!' });
    });

    router.get('/guilds', async (req, res) => {
        const rows = await client.db.guilds.listAll();
        const byId = new Map(rows.map((r) => [r.id, r]));
        const guilds = [];
        for (const guild of client.guilds.cache.values()) {
            const dbGuild = byId.get(guild.id);
            if (!dbGuild) continue;
            const owner = client.users.cache.get(guild.ownerId);
            guilds.push({
                id: guild.id,
                name: guild.name,
                owner: owner ? owner.tag : guild.ownerId,
                adminPerm: guild.members.me
                    ? guild.members.me.permissions.has(PermissionFlagsBits.Administrator)
                    : null,
                icon: guild.iconURL(),
                memberCount: guild.memberCount,
                created_at: guild.createdTimestamp,
                prefix: dbGuild.prefix || 'Not found',
                premium: Boolean(dbGuild.premium),
            });
        }
        res.json(guilds);
    });

    router.get('/guilds/:guild_id', requireRank(RankId.MOD), async (req, res) => {
        if (!/^\d+$/.test(req.params.guild_id)) {
            return res.json({ status: 1, error: 'The guild id must be a number!' });
        }
        try {
            const guild = await client.guilds.fetch(req.params.guild_id);
            const owner = await guild.fetchOwner();
            res.json({
                status: 200,
                guild: {
                    name: guild.name,
                    owner: owner.user.tag,
                    icon: guild.iconURL(),
                    memberCount: guild.memberCount,
                    created: guild.createdAt,
                },
            });
        } catch {
            res.json({ status: 2, error: 'No guild was found!' });
        }
    });

    router.get('/guilds/:guild_id/invite', requireRank(RankId.MOD), async (req, res) => {
        if (!/^\d+$/.test(req.params.guild_id)) {
            return res.json({ status: 1, error: 'The guild id must be a number!' });
        }
        const guild = client.guilds.cache.get(req.params.guild_id);
        if (!guild) return res.json({ status: 2, error: 'No guild was found!' });
        try {
            const invites = await guild.invites.fetch();
            if (invites.size > 0) {
                return res.json({ status: 200, invite: invites.first().url });
            }
            const firstChannel = guild.channels.cache.find((c) => c.type === ChannelType.GuildText);
            if (!firstChannel) return res.json({ status: 3, error: 'No text channel found!' });
            const invite = await firstChannel.createInvite({ maxUses: 1, unique: true });
            res.json({ status: 200, invite: invite.url });
        } catch {
            res.json({ status: 3, error: 'An invite could not be generated due to insufficient permissions!' });
        }
    });

    router.get('/users/:user_id', requireRank(RankId.MOD), async (req, res) => {
        if (!/^\d+$/.test(req.params.user_id)) {
            return res.json({ status: 1, error: 'The user id must be a number!' });
        }
        try {
            const user = await client.users.fetch(req.params.user_id);
            res.json({
                status: 200,
                user: {
                    id: user.id,
                    tag: user.tag,
                    avatar: user.displayAvatarURL(),
                    created: user.createdAt,
                },
            });
        } catch {
            res.json({ status: 400, error: 'No user was found!' });
        }
    });

    router.get('/bans', async (req, res) => {
        res.json(await client.db.bans.list());
    });

    router.put('/bans', requireRank(RankId.MOD), async (req, res) => {
        const { user_id, reason, permanent } = req.body || {};
        if (typeof user_id !== 'string') return res.json({ status: 0, error: 'No user-id was defined!' });
        try {
            await client.users.fetch(user_id);
        } catch {
            return res.json({ status: 1, error: 'Invalid user-id entered!' });
        }
        if (typeof reason !== 'string') return res.json({ status: 2, error: 'A reason needs to be defined!' });
        if (typeof permanent !== 'boolean') return res.json({ status: 6, error: 'Permanent is not a boolean!' });
        if (permanent && !isPermitted(res.locals.rank, RankId.CO_ADMIN)) {
            return res.json({ status: 4, error: 'Only a co-admin, admin or superadmin can permanently ban!' });
        }

        const result = await client.db.bans.add(user_id, res.locals.discord_id, reason, permanent);
        if (!result.ok) return res.json({ status: 5, error: 'User is already banned!' });
        res.json({ status: 200, msg: 'User successfully banned!' });
    });

    router.delete('/bans/:user_id', requireRank(RankId.MOD), async (req, res) => {
        const userId = req.params.user_id;
        if (!userId) return res.json({ status: 0, error: 'No user-id was defined!' });
        const onlyNonPermanent = res.locals.rank !== 'superadmin';
        const removed = await client.db.bans.remove(userId, { onlyNonPermanent });
        if (!removed) {
            return res.json({
                status: 2,
                error: onlyNonPermanent ? 'The ban is either permanent or no user was found!' : 'No user was found!',
            });
        }
        res.json({
            status: 200,
            msg: onlyNonPermanent ? 'User successfully unbanned!' : 'User successfully super-admin unbanned!',
        });
    });

    router.get('/stats', async (req, res) => {
        res.json(await client.db.stats.listAll());
    });

    router.get('/team', requireRank(RankId.MOD), async (req, res) => {
        const rows = await client.db.team.listAll();
        rows.sort((a, b) => getRankObj(a.rank).id - getRankObj(b.rank).id);
        res.json(rows);
    });

    router.post('/team/update', requireRank(RankId.ADMIN), async (req, res) => {
        if (!Array.isArray(req.body) || req.body.length === 0) {
            return res.json({ status: 100, error: 'No changes were made!' });
        }
        const validRanks = [...RANKS.map((r) => r.name), 'delete'];
        if (req.body.some((x) => !validRanks.includes(x.rank))) {
            return res.json({ status: 400, error: 'Tried to apply invalid rank!' });
        }

        const currentTeam = await client.db.team.listAll();
        const superadminIds = currentTeam.filter((t) => t.rank === 'superadmin').map((t) => t.user_id);
        const adminIds = currentTeam.filter((t) => t.rank === 'admin').map((t) => t.user_id);
        const reqIds = req.body.map((x) => x.user_id);

        if (
            (reqIds.some((id) => superadminIds.includes(id)) || req.body.some((x) => x.rank === 'superadmin')) &&
            res.locals.rank !== 'superadmin'
        ) {
            return res.json({ status: 401, error: 'You cannot recruit/modify/kick a superadmin!' });
        }
        if (
            (reqIds.some((id) => adminIds.includes(id)) || req.body.some((x) => x.rank === 'admin')) &&
            res.locals.rank !== 'superadmin'
        ) {
            return res.json({ status: 401, error: 'Only a superadmin can recruit/modify/kick admins!' });
        }
        if (req.body.some((x) => x.rank !== 'delete' && (x.note == null || String(x.note).length >= 100))) {
            return res.json({ status: 401, error: 'Too long note!' });
        }

        for (const item of req.body) {
            if (item.rank === 'delete') {
                await client.db.team.delete(item.user_id);
            } else {
                await client.db.team.upsert(item.user_id, item.note, item.rank);
            }
        }
        res.json({ status: 200 });
    });

    router.get('/premium/tokens', requireRank(RankId.ADMIN), async (req, res) => {
        const tokens = await client.db.premium.listTokens();
        res.json({ status: 200, tokens });
    });

    router.post('/premium/tokens/generate', requireRank(RankId.SUPER_ADMIN), async (req, res) => {
        const tokens = await client.db.premium.generateTokens(10);
        res.json({ status: 200, msg: `${tokens.length} new tokens have been generated!`, tokens });
    });

    router.get('/web/requests', requireRank(RankId.ADMIN), async (req, res) => {
        const rows = await client.db.webRequests.summaryByIp(500);
        res.json({
            status: 200,
            requests: rows.map((x) => ({
                ip: x.ip.startsWith('::ffff:') ? x.ip.slice(7) : x.ip,
                requests: x.requests,
            })),
        });
    });

    router.get('/web/requests/:ip', requireRank(RankId.SUPER_ADMIN), async (req, res) => {
        const visits = await client.db.webRequests.visitsByIp(req.params.ip, 500);
        if (visits.length === 0) return res.json({ status: 0, error: 'No requests were found!' });
        res.json({ status: 200, visits });
    });

    router.get('/ipinfo/:ip', requireRank(RankId.ADMIN), async (req, res) => {
        try {
            const response = await fetch(
                `https://ipinfo.io/${encodeURIComponent(req.params.ip)}/json?token=${encodeURIComponent(client.config.apis.hostio)}`,
                { signal: AbortSignal.timeout(7000) }
            );
            const body = await response.json();
            if (!response.ok || body.error) return res.json({ status: 0, error: 'Invalid IP-address!' });
            res.json({ status: 200, info: body });
        } catch {
            res.json({ status: 0, error: 'Invalid IP-address!' });
        }
    });

    router.get('/ip/blacklist', requireRank(RankId.ADMIN), async (req, res) => {
        res.json(await client.db.webBlacklist.listAll());
    });

    router.put('/ip/blacklist', requireRank(RankId.ADMIN), async (req, res) => {
        const { ip, reason } = req.body || {};
        if (typeof ip !== 'string' || typeof reason !== 'string') {
            return res.json({ status: 0, error: 'No IP or reason provided!' });
        }
        const result = await client.db.webBlacklist.add(ip, reason);
        if (!result.ok) return res.json({ status: 1, error: 'IP is already on the blacklist!' });
        res.json({ status: 200, msg: 'Successfully added the IP-address to the blacklist!' });
    });

    router.delete('/ip/blacklist', requireRank(RankId.ADMIN), async (req, res) => {
        const { ip } = req.body || {};
        if (typeof ip !== 'string') return res.json({ status: 0, error: 'No IP provided!' });
        const removed = await client.db.webBlacklist.remove(ip);
        if (!removed) return res.json({ status: 1, error: 'IP is not on blacklist!' });
        res.json({ status: 200, msg: 'IP successfully removed from blacklist' });
    });

    router.use((req, res) => {
        res.status(404).json({ status: 404, error: 'Not found' });
    });

    return router;
};
