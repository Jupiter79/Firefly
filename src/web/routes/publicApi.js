'use strict';

const express = require('express');
const crypto = require('node:crypto');
const { EmbedBuilder } = require('discord.js');
const { Webhook } = require('@top-gg/sdk');

module.exports = (client) => {
    const router = express.Router();
    const topggWebhook = new Webhook(client.config.apis.topgg);

    router.get('/', (req, res) => {
        res.json({ status: 200, msg: 'Firefly Public API', routes: '/routes' });
    });

    router.get('/routes', (req, res) => {
        const routes = router.stack
            .filter((layer) => layer.route != null)
            .map((layer) => ({
                path: layer.route.path,
                method: Object.keys(layer.route.methods)[0].toUpperCase(),
            }));
        res.json({ status: 200, routes });
    });

    // Short TTL response cache
    const cacheMap = new Map();
    const getCached = (key) => {
        const entry = cacheMap.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) {
            cacheMap.delete(key);
            return null;
        }
        return entry.data;
    };
    const setCached = (key, data, ttlMs = 10_000) => {
        cacheMap.set(key, { data, expiresAt: Date.now() + ttlMs });
    };

    router.get('/stats', async (req, res) => {
        const cached = getCached('stats');
        if (cached) return res.json(cached);

        try {
            const [commandsCount, databaseGuilds] = await Promise.all([
                client.db.log.countCommands(),
                client.db.guilds.countAll(),
            ]);
            const data = {
                commands_count: commandsCount,
                guilds: client.guilds.cache.size,
                databaseGuilds,
            };
            setCached('stats', data);
            res.json(data);
        } catch (err) {
            console.error('[PublicAPI /stats]', err);
            res.status(500).json({ status: 500, error: 'Database error' });
        }
    });

    router.post('/createEmbed', async (req, res) => {
        const data = req.body;
        if (!data?.key || !data?.embed) {
            return res.json({ status: 0, error: 'Invalid form data!' });
        }
        const embedData = data.embed;
        const requiredKeys = ['title', 'description', 'color', 'image', 'fields', 'author', 'footer', 'includeTimestamp'];
        if (requiredKeys.some((k) => embedData[k] === undefined || embedData[k] === null)) {
            return res.json({ status: 1, error: 'Invalid embed form data!' });
        }
        if (!Array.isArray(embedData.fields) || embedData.fields.length > 25) {
            return res.json({ status: 2, error: 'Only up to 25 embed-fields are allowed!' });
        }

        try {
            const record = await client.db.embedCreations.getByKey(data.key);
            if (!record) return res.json({ status: 401, error: 'Invalid key!' });
            if (record.sent) return res.json({ status: 409, error: 'This embed has already been sent!' });

            const guild = client.guilds.cache.get(record.guild_id) || (await client.guilds.fetch(record.guild_id));
            const channel = guild.channels.cache.get(record.channel_id) || (await guild.channels.fetch(record.channel_id));
            if (!channel || !channel.isTextBased()) {
                return res.json({ status: 3, error: 'Target channel not found!' });
            }

            const embed = new EmbedBuilder();
            if (embedData.title) embed.setTitle(String(embedData.title).slice(0, 256));
            if (embedData.description) embed.setDescription(String(embedData.description).slice(0, 4096));
            if (embedData.color) embed.setColor(embedData.color);
            if (embedData.image) embed.setImage(embedData.image);
            if (embedData.author) embed.setAuthor({ name: String(embedData.author).slice(0, 256) });
            if (embedData.footer) embed.setFooter({ text: String(embedData.footer).slice(0, 2048) });
            if (embedData.includeTimestamp) embed.setTimestamp(new Date());
            if (embedData.fields.length > 0) {
                embed.addFields(
                    embedData.fields.map((f) => ({
                        name: String(f.name || '\u200b').slice(0, 256),
                        value: String(f.value || '\u200b').slice(0, 1024),
                        inline: Boolean(f.inline),
                    }))
                );
            }

            await channel.send({ embeds: [embed] });
            const savedPayload = embed.toJSON();
            await client.db.embedCreations.markSent(data.key, savedPayload);
            return res.json({ status: 200 });
        } catch (err) {
            return res.json({ status: 3, error: err.toString() });
        }
    });

    router.get('/commands', (req, res) => {
        const cached = getCached('commands');
        if (cached) return res.json(cached);

        const data = [...client.commands.values()]
            .filter((c) => c.help?.category != null)
            .map((c) => ({ help: c.help }));
        setCached('commands', data);
        res.json(data);
    });

    router.post(
        '/votes/new',
        topggWebhook.listener(async (vote) => {
            try {
                await client.db.votes.addVote(vote.user);
                const user = await client.users.fetch(vote.user).catch(() => null);
                await client.loggerService.logEvent(5, user ? user.tag : vote.user, Date.now());
            } catch (err) {
                console.error('[TopGG Webhook]', err);
            }
        })
    );

    // GitHub push webhook (ported from 19.12.2022)
    router.post('/git/push', (req, res) => {
        const secret = client.config.web.githubWebhookSecret;
        const signature = req.headers['x-hub-signature'];
        if (!secret || !signature) {
            return res.status(401).json({ code: 400, msg: 'Not authorized' });
        }
        const rawBody = req.rawBody ? req.rawBody : JSON.stringify(req.body);
        const expected = 'sha1=' + crypto.createHmac('sha1', secret).update(rawBody).digest('hex');
        const sigBuf = Buffer.from(String(signature));
        const expBuf = Buffer.from(expected);
        const valid = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

        if (valid && req.body?.ref === 'refs/heads/main') {
            res.json({ code: 200, msg: 'OK' });
            console.log('[GitWebhook] Verified push to main received.');
        } else {
            res.status(401).json({ code: 400, msg: 'Not authorized' });
        }
    });

    router.use((req, res) => {
        res.status(404).json({ status: 404, error: 'Not found' });
    });

    return router;
};
