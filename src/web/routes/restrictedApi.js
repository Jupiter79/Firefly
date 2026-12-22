'use strict';

const express = require('express');
const { ChannelType, PermissionFlagsBits, REST, Routes } = require('discord.js');
const Lang = require('../../lang');

const RANKS = [
    { id: 1, name: 'superadmin', fullName: 'superadmin', color: '#fe019a' },
    { id: 2, name: 'admin', fullName: 'admin', color: 'red' },
    { id: 3, name: 'coadmin', fullName: 'Co-Admin', color: 'orange' },
    { id: 4, name: 'mod', fullName: 'moderator', color: '#0062ff' },
    { id: 5, name: 'guest', fullName: 'guest', color: 'lime' },
];

const getRankObj = (name) => RANKS.find((r) => r.name === name) || RANKS[RANKS.length - 1];
const isPermitted = (currentRank, requiredId) => getRankObj(currentRank).id <= requiredId;

module.exports = (client) => {
    const router = express.Router();
    const requireRank = (requiredId) => (req, res, next) => {
        if (isPermitted(res.locals.rank, requiredId)) return next();
        return res.status(403).json({ status: 403, error: 'Insufficient permission' });
    };

    router.get('/session', async (req, res) => {
        const rankObj = getRankObj(res.locals.rank);
        const session = await client.db.webSessions.getById(res.locals.session_id).catch(() => null);
        res.json({
            discord_id: res.locals.discord_id,
            discord_tag: session?.discord_tag || 'Owner',
            discord_avatar: session?.discord_avatar_hash
                ? `https://cdn.discordapp.com/avatars/${session.discord_id}/${session.discord_avatar_hash}.png`
                : client.user?.displayAvatarURL() || null,
            rank: res.locals.rank,
            rankInfo: rankObj,
        });
    });

    router.get('/overview', async (req, res) => {
        try {
            const [
                guildRows,
                statsRows,
                bansRows,
                activeGiveaways,
                activeReminders,
                usageAnalytics,
            ] = await Promise.all([
                client.db.guilds.listAll(),
                client.db.stats.listAll(),
                client.db.bans.list(),
                client.db.giveaways.countActiveAll(),
                client.db.reminders.countActiveAll(),
                client.db.commandUsage.getAnalytics(),
            ]);

            const byId = new Map(guildRows.map((g) => [g.id, g]));
            let totalMembers = 0;
            let totalChannels = 0;
            let premiumGuilds = 0;
            let adminCount = 0;
            let nonAdminCount = 0;
            const langMap = {};
            const sizeBuckets = { '<10': 0, '10-49': 0, '50-199': 0, '200-999': 0, '1000+': 0 };

            for (const guild of client.guilds.cache.values()) {
                totalMembers += guild.memberCount || 0;
                totalChannels += guild.channels.cache.size || 0;
                const hasAdmin = guild.members.me?.permissions.has(PermissionFlagsBits.Administrator);
                if (hasAdmin) adminCount++;
                else nonAdminCount++;

                const dbG = byId.get(guild.id);
                if (dbG?.premium) premiumGuilds++;
                const langCode = dbG?.language || 'en';
                langMap[langCode] = (langMap[langCode] || 0) + 1;

                const mc = guild.memberCount || 0;
                if (mc < 10) sizeBuckets['<10']++;
                else if (mc < 50) sizeBuckets['10-49']++;
                else if (mc < 200) sizeBuckets['50-199']++;
                else if (mc < 1000) sizeBuckets['200-999']++;
                else sizeBuckets['1000+']++;
            }

            const languageDistribution = Object.entries(langMap)
                .map(([code, count]) => ({ code, name: Lang.getLanguageDisplayName(code), count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10);

            res.json({
                bot: {
                    tag: client.user?.tag,
                    id: client.user?.id,
                    avatar: client.user?.displayAvatarURL(),
                    version: client.config.version,
                    ping: Math.round(client.ws.ping),
                    uptimeMs: client.uptime || 0,
                    commandCount: client.commands.size,
                    intents: client.intentFlags,
                },
                totals: {
                    guilds: client.guilds.cache.size,
                    totalMembers,
                    totalChannels,
                    premiumGuilds,
                    activeBans: bansRows.length,
                    activeGiveaways,
                    activeReminders,
                    commandsTotal: usageAnalytics.totals.total,
                    commands24h: usageAnalytics.totals.last24h,
                    commands7d: usageAnalytics.totals.last7d,
                    slashCount: usageAnalytics.totals.slash_count,
                    prefixCount: usageAnalytics.totals.prefix_count,
                },
                charts: {
                    guildGrowth: statsRows.slice(-60),
                    topCommands: usageAnalytics.topCommands,
                    dailyCommands: usageAnalytics.dailyCommands,
                    languageDistribution,
                    guildSizeBuckets: sizeBuckets,
                    adminPermRatio: { admin: adminCount, noAdmin: nonAdminCount },
                },
            });
        } catch (err) {
            console.error('[AdminAPI /overview]', err);
            res.status(500).json({ error: err.message });
        }
    });

    router.get('/guilds', async (req, res) => {
        const rows = await client.db.guilds.listAll();
        const byId = new Map(rows.map((r) => [r.id, r]));
        const guilds = [...client.guilds.cache.values()].map((guild) => {
            const dbGuild = byId.get(guild.id);
            const owner = client.users.cache.get(guild.ownerId);
            return {
                id: guild.id,
                name: guild.name,
                owner: dbGuild?.owner_tag || (owner ? owner.tag : guild.ownerId),
                adminPerm: Boolean(guild.members.me?.permissions.has(PermissionFlagsBits.Administrator)),
                icon: guild.iconURL({ size: 64 }),
                memberCount: guild.memberCount || dbGuild?.member_count || 0,
                cachedMembers: Array.isArray(dbGuild?.members) ? dbGuild.members.length : 0,
                createdAt: guild.createdTimestamp,
                prefix: dbGuild?.prefix || '$',
                language: dbGuild?.language || 'en',
                premium: Boolean(dbGuild?.premium),
                premiumType: dbGuild?.premium_type || null,
                premiumExpiresAt: dbGuild?.premium_expires_at || null,
                premiumNote: dbGuild?.premium_note || '',
                embedColor: dbGuild?.embed_color || null,
            };
        });
        guilds.sort((a, b) => Number(b.premium) - Number(a.premium) || b.memberCount - a.memberCount);
        res.json(guilds);
    });

    router.post('/guilds/:guild_id/premium', requireRank(2), async (req, res) => {
        const guildId = req.params.guild_id;
        const { premium, type = 'lifetime', days = null, note = '' } = req.body || {};
        await client.db.guilds.ensure(guildId, client.config.defaultPrefix || '$');
        let expiresAt = null;
        if (premium && type === 'timed') {
            const d = Number(days);
            if (!Number.isFinite(d) || d <= 0) {
                return res.status(400).json({ error: 'days must be a positive number for timed premium' });
            }
            expiresAt = new Date(Date.now() + d * 86_400_000);
        }
        const updated = await client.db.guilds.setPremium(guildId, {
            premium: Boolean(premium),
            type: premium ? type : null,
            expiresAt,
            note: premium ? String(note || `Granted via Admin Panel by ${res.locals.discord_id}`) : null,
        });
        await client.loggerService.logEvent(
            6,
            `[Premium] ${premium ? 'Granted' : 'Revoked'} ${type} on guild ${guildId}`
        );
        res.json({ status: 200, guild: updated });
    });

    router.get('/guilds/:guild_id/invite', requireRank(4), async (req, res) => {
        const guild = client.guilds.cache.get(req.params.guild_id);
        if (!guild) return res.status(404).json({ error: 'Guild not found' });
        try {
            const invites = await guild.invites.fetch();
            if (invites.size > 0) return res.json({ status: 200, invite: invites.first().url });
            const ch = guild.channels.cache.find((c) => c.type === ChannelType.GuildText);
            if (!ch) return res.status(400).json({ error: 'No text channel available' });
            const invite = await ch.createInvite({ maxUses: 1, unique: true });
            res.json({ status: 200, invite: invite.url });
        } catch {
            res.status(403).json({ error: 'Insufficient permissions to create invite' });
        }
    });

    // --- Broadcast (Mass Message) ---
    router.get('/broadcast/presets', requireRank(2), async (req, res) => {
        res.json(await client.db.broadcastPresets.list());
    });

    router.post('/broadcast/presets', requireRank(2), async (req, res) => {
        const { slug, name, title, message, color, footer, imageUrl, image_url } = req.body || {};
        if (!slug || !name || !title || !message) {
            return res.status(400).json({ error: 'slug, name, title, and message are required' });
        }
        const safeSlug = String(slug).toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 64);
        const row = await client.db.broadcastPresets.upsert({
            slug: safeSlug,
            name,
            title,
            message,
            color: color || '#5865F2',
            footer: footer || 'Firefly Bot',
            imageUrl: imageUrl || image_url || null,
        });
        await client.loggerService.logEvent(
            5,
            `[Broadcast] ${res.locals.discord_id} saved preset "${row.name}" (${row.slug})`
        );
        res.json({ status: 200, preset: row });
    });

    router.delete('/broadcast/presets/:id', requireRank(2), async (req, res) => {
        const id = Number(req.params.id);
        const ok = await client.db.broadcastPresets.delete(id);
        if (ok) {
            await client.loggerService.logEvent(
                5,
                `[Broadcast] ${res.locals.discord_id} deleted preset id=${id}`
            );
        }
        res.json({ status: ok ? 200 : 404 });
    });

    router.get('/broadcast/status', requireRank(2), (req, res) => {
        res.json(client.broadcastService.getStatus());
    });

    router.get('/broadcast/history', requireRank(2), async (req, res) => {
        res.json(await client.db.broadcastLogs.list(30));
    });

    router.post('/broadcast/send', requireRank(1), async (req, res) => {
        const { targetMode, guildId, channelId, title, message, color, footer, imageUrl, image_url, presetSlug, dryRun } = req.body || {};
        if (!title || !message) {
            return res.status(400).json({ error: 'title and message are required' });
        }
        try {
            const status = await client.broadcastService.startBroadcast({
                targetMode: targetMode || 'single',
                guildId,
                channelId,
                title,
                message,
                color: color || '#5865F2',
                footer: footer || 'Firefly Bot',
                imageUrl: imageUrl || image_url || null,
                presetSlug: presetSlug || null,
                dryRun: Boolean(dryRun),
                initiatedBy: res.locals.discord_id,
            });
            await client.loggerService.logEvent(
                6,
                `[Broadcast] Started (${dryRun ? 'DRY-RUN' : targetMode || 'single'}) "${title}" by ${res.locals.discord_id}`
            );
            res.json({ status: 200, broadcast: status });
        } catch (err) {
            res.status(409).json({ error: err.message });
        }
    });

    router.post('/broadcast/cancel', requireRank(1), async (req, res) => {
        const cancelled = client.broadcastService.cancel();
        if (cancelled) {
            await client.loggerService.logEvent(
                6,
                `[Broadcast] Cancelled by ${res.locals.discord_id}`
            );
        }
        res.json({ status: 200, cancelled });
    });

    // --- Bans ---
    router.get('/bans', requireRank(4), async (req, res) => {
        res.json(await client.db.bans.list());
    });

    router.post('/bans', requireRank(4), async (req, res) => {
        const { user_id, reason, permanent } = req.body || {};
        if (!user_id || !reason) return res.status(400).json({ error: 'user_id and reason are required' });
        const result = await client.db.bans.add(String(user_id), res.locals.discord_id, String(reason), Boolean(permanent));
        if (!result.ok) return res.status(409).json({ error: 'User is already banned' });
        await client.loggerService.logEvent(
            5,
            `[GlobalBan] ${res.locals.discord_id} banned ${user_id} (permanent=${Boolean(permanent)}) — ${reason}`
        );
        res.json({ status: 200, ban: result.row });
    });

    router.delete('/bans/:user_id', requireRank(4), async (req, res) => {
        const removed = await client.db.bans.remove(req.params.user_id, {
            onlyNonPermanent: res.locals.rank !== 'superadmin',
        });
        if (!removed) return res.status(404).json({ error: 'Ban not found or requires superadmin' });
        await client.loggerService.logEvent(
            5,
            `[GlobalUnban] ${res.locals.discord_id} unbanned ${req.params.user_id}`
        );
        res.json({ status: 200 });
    });

    // --- Team ---
    router.get('/team', requireRank(4), async (req, res) => {
        const rows = await client.db.team.listAll();
        rows.sort((a, b) => getRankObj(a.rank).id - getRankObj(b.rank).id);
        res.json(rows);
    });

    router.post('/team', requireRank(1), async (req, res) => {
        const { user_id, note, rank } = req.body || {};
        if (!user_id || !RANKS.some((r) => r.name === rank)) {
            return res.status(400).json({ error: 'Valid user_id and rank are required' });
        }
        const row = await client.db.team.upsert(String(user_id), String(note || ''), rank);
        await client.loggerService.logEvent(
            5,
            `[Team] ${res.locals.discord_id} set ${user_id} rank=${rank}${note ? ` (${note})` : ''}`
        );
        res.json({ status: 200, member: row });
    });

    router.delete('/team/:user_id', requireRank(1), async (req, res) => {
        const ok = await client.db.team.delete(req.params.user_id);
        if (ok) {
            await client.loggerService.logEvent(
                5,
                `[Team] ${res.locals.discord_id} removed ${req.params.user_id}`
            );
        }
        res.json({ status: ok ? 200 : 404 });
    });

    // --- Premium Tokens ---
    router.get('/premium/tokens', requireRank(2), async (req, res) => {
        res.json(await client.db.premium.listTokens());
    });

    router.post('/premium/tokens/generate', requireRank(1), async (req, res) => {
        const count = Math.min(25, Math.max(1, Number(req.body?.count || 5)));
        const tokens = await client.db.premium.generateTokens(count);
        await client.loggerService.logEvent(
            5,
            `[Premium] ${res.locals.discord_id} generated ${tokens.length} token(s)`
        );
        res.json({ status: 200, tokens });
    });

    // --- Logs & Controls ---
    router.get('/logs', requireRank(4), async (req, res) => {
        res.json(await client.db.log.listAll(200));
    });

    router.post('/reload', requireRank(3), async (req, res) => {
        const count = client.reloadCommands();
        await client.loggerService.logEvent(6, `[Panel] ${res.locals.discord_id} reloaded ${count} commands`);
        res.json({ status: 200, msg: `Reloaded ${count} commands` });
    });

    router.post('/sync-db', requireRank(2), async (req, res) => {
        let added = 0;
        for (const g of client.guilds.cache.values()) {
            const { created } = await client.db.guilds.ensure(g.id, client.config.defaultPrefix || '$');
            if (created) added++;
        }
        await client.db.stats.add(client.guilds.cache.size);
        await client.db.reloadCache();
        await client.loggerService.logEvent(6, `[Panel] ${res.locals.discord_id} synced ${client.guilds.cache.size} guilds (${added} new)`);
        res.json({ status: 200, msg: `Synced ${client.guilds.cache.size} live guilds (${added} new)` });
    });

    router.post('/deploy-commands', requireRank(1), async (req, res) => {
        const body = [...client.commands.values()]
            .filter((c) => c.data && typeof c.data.toJSON === 'function')
            .map((c) => c.data.toJSON());
        const rest = new REST({ version: '10' }).setToken(client.config.discord.token);
        const data = await rest.put(Routes.applicationCommands(client.config.discord.clientId), { body });
        await client.loggerService.logEvent(6, `[Panel] ${res.locals.discord_id} deployed ${data.length} global slash commands`);
        res.json({ status: 200, msg: `Deployed ${data.length} global slash commands` });
    });

    router.post('/restart', requireRank(1), async (req, res) => {
        await client.loggerService.logEvent(6, `[Panel] ${res.locals.discord_id} triggered bot restart`);
        res.json({ status: 200, msg: 'Restarting Firefly...' });
        setTimeout(() => process.exit(1), 400);
    });

    router.use((req, res) => res.status(404).json({ status: 404, error: 'Not found' }));
    return router;
};
