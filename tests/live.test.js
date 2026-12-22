'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Events, MessageFlags } = require('discord.js');
const { createBot } = require('../src/main');

const TEST_GUILD_ID = process.env.TEST_GUILD_ID || '787840495292383282';
const TEST_CHANNEL_ID = process.env.TEST_CHANNEL_ID || '1058490308788240484';

function makeMockInteraction({ commandName, subcommandGroup = null, subcommand = null, options = {}, user, member, guild, channel }) {
    const replies = [];
    const sentMessages = [];
    let replied = false;
    let deferred = false;

    const recordMessage = (msg) => {
        if (msg && typeof msg.delete === 'function') sentMessages.push(msg);
        return msg;
    };

    const sendReal = async (payload) => {
        const clean = { ...payload };
        delete clean.flags;
        delete clean.fetchReply;
        delete clean.ephemeral;
        if (!clean.content && !clean.embeds?.length && !clean.components?.length && !clean.files?.length) {
            clean.content = '(empty payload)';
        }
        const m = await channel.send(clean);
        return recordMessage(m);
    };

    const interaction = {
        commandName,
        user,
        member,
        guild,
        channel,
        channelId: channel.id,
        createdTimestamp: Date.now(),
        get replied() { return replied; },
        get deferred() { return deferred; },
        inGuild: () => true,
        isChatInputCommand: () => true,
        isAutocomplete: () => false,
        options: {
            getSubcommandGroup: () => subcommandGroup,
            getSubcommand: () => subcommand,
            getString: (k) => (options[k] !== undefined ? String(options[k]) : null),
            getInteger: (k) => (options[k] !== undefined ? Number(options[k]) : null),
            getBoolean: (k) => (options[k] !== undefined ? Boolean(options[k]) : null),
            getUser: (k) => {
                const v = options[k];
                if (!v) return null;
                return v.user ?? v;
            },
            getMember: (k) => {
                const v = options[k];
                if (!v) return null;
                return v.user ? v : null;
            },
            getRole: (k) => options[k] ?? null,
            getChannel: (k) => options[k] ?? null,
        },
        async reply(payload) {
            replied = true;
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push({ type: 'reply', payload: p });
            return sendReal(p);
        },
        async deferReply() {
            deferred = true;
            replies.push({ type: 'defer' });
        },
        async editReply(payload) {
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push({ type: 'editReply', payload: p });
            return sendReal(p);
        },
        async followUp(payload) {
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push({ type: 'followUp', payload: p });
            return sendReal(p);
        },
        async deleteReply() {
            return null;
        },
    };

    return { interaction, replies, sentMessages };
}

async function run() {
    const client = await createBot();
    const sentToCleanup = [];
    const results = [];
    let tempSession = null;
    let tempEmbedKey = null;
    let tempUploadFile = null;
    let originalGuildRow = null;
    let reactionRoleMsgId = null;

    const record = (name, ok, detail = '') => {
        results.push({ name, ok, detail });
        console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
    };

    try {
        if (!client.isReady()) {
            await new Promise((resolve) => client.once(Events.ClientReady, resolve));
        }
        // Wait briefly for web server startup in ready.js
        let waitCount = 0;
        while (!client.webServer && waitCount < 30) {
            await new Promise((r) => setTimeout(r, 200));
            waitCount++;
        }
        assert.ok(client.webServer, 'Web server did not start');
        record('Bot ClientReady + Web Server', true, `${client.user.tag} on :${client.config.web.port}`);

        const guild = await client.guilds.fetch(TEST_GUILD_ID);
        const channel = await guild.channels.fetch(TEST_CHANNEL_ID);
        assert.ok(channel && channel.isTextBased(), 'Test channel not text-based');
        const ownerMember = await guild.members.fetch(client.config.owner);
        const ownerUser = ownerMember.user;
        const botMember = guild.members.me;
        const botUser = client.user;
        const sampleRole = guild.roles.cache.find((r) => r.name !== '@everyone' && !r.managed && r.editable) || null;

        originalGuildRow = (await client.db.guilds.ensure(guild.id, '$')).guild;

        const baseUrl = `http://127.0.0.1:${client.config.web.port}`;
        const panelUrl = `http://127.0.0.1:${client.config.web.panelPort}`;
        const runCmd = async (name, subcommand = null, options = {}, { user = ownerUser, member = ownerMember, label = null, subcommandGroup = null } = {}) => {
            const cmd = client.commands.get(name);
            assert.ok(cmd, `Command ${name} missing`);
            const { guild: guildData } = await client.db.guilds.ensure(guild.id, '$');
            const Lang = require('../src/lang');
            const usedLang = Lang.getUsedLanguage(guildData, 'en');
            const ctx = {
                client,
                db: client.db,
                config: client.config,
                guildData,
                prefix: guildData.prefix || '$',
                rank: user.id === client.config.owner ? 'superadmin' : null,
                isSlash: true,
                lang: usedLang,
                translation: usedLang?.commands?.[name]?.content || {},
            };
            const mock = makeMockInteraction({
                commandName: name,
                subcommandGroup,
                subcommand,
                options,
                user,
                member,
                guild,
                channel,
            });
            await cmd.execute(mock.interaction, ctx);
            sentToCleanup.push(...mock.sentMessages);
            assert.ok(mock.replies.length > 0, `Command ${name} produced no reply`);
            record(`cmd /${label || name + (subcommandGroup ? ' ' + subcommandGroup : '') + (subcommand ? ' ' + subcommand : '')}`, true);
            return mock;
        };

        // --- Core / Bot / Fun / Utility / Game Commands ---
        await runCmd('ping');
        await runCmd('help');
        await runCmd('help', null, { command: 'avatar' }, { label: 'help avatar' });
        await runCmd('stats');
        await runCmd('contact');
        await runCmd('avatar', null, { target: botUser, extension: 'png' });
        await runCmd('coinflip');
        await runCmd('coinflip', null, { opponent: botUser }, { label: 'coinflip vs' });
        await runCmd('countdown');
        await runCmd('countdown', null, { date: '01.01.2030' }, { label: 'countdown future' });
        await runCmd('random', null, { type: 'yesno' }, { label: 'random yesno' });
        await runCmd('random', null, { type: 'role' }, { label: 'random role' });
        await runCmd('random', null, { type: 'channel' }, { label: 'random channel' });
        await runCmd('random', null, { type: 'member' }, { label: 'random member' });
        await runCmd('server');
        await runCmd('info', null, { member: ownerMember });
        await runCmd('invites', null, { member: ownerUser });
        await runCmd('weather', null, { location: 'Berlin' });
        await runCmd('short', null, { url: 'https://example.com' });
        await runCmd('watch2gether');
        await runCmd('meme');
        await runCmd('notexist', null, { type: 'person' });
        await runCmd('vote', 'stats');
        await runCmd('vote', 'top');
        await runCmd('level', 'rank');
        await runCmd('premium');
        await runCmd('config', 'view');
        await runCmd('config', 'list', {}, { subcommandGroup: 'language' });
        await runCmd('config', 'view', {}, { subcommandGroup: 'language' });
        await runCmd('config', 'view', {}, { subcommandGroup: 'counting' });
        await runCmd('banner', null, { target: botUser });
        await runCmd('einsatz', null, {
            alarmtyp: 'Sirenenalarm',
            stichwort: 'B2',
            feuerwehr_typ: 'FF',
            feuerwehr: 'Teststadt',
            straße: 'Hauptstraße 1',
            ort: 'Teststadt',
            gemeinde: 'Testgemeinde',
        });
        await runCmd('quote', 'user', { user: ownerUser, text: 'Firefly v2 runs on PostgreSQL and localhost!' });
        await runCmd('quote', 'person', { person: 'Einstein', text: 'Imagination is more important than knowledge.' });
        await runCmd('quote', 'random');
        await runCmd('upload');
        await runCmd('poll', null, { question: 'Firefly v2 Test Poll?', options: 'Yes|Awesome' });
        await runCmd('whois', null, { target: '1.1.1.1' }, { label: 'whois ip' });
        await runCmd('whois', null, { target: 'example.com' }, { label: 'whois domain' });
        await runCmd('test');
        await runCmd('eval', null, { code: '1 + 1' });
        await runCmd('admin', null, { action: 'test' }, { label: 'admin test' });
        await runCmd('admin', null, { action: 'fetch', arg: client.config.owner }, { label: 'admin fetch' });
        await runCmd('admin', null, { action: 'panel' }, { label: 'admin panel' });

        // NSFW guard check on non-NSFW channel
        await runCmd('porn', null, { keyword: 'neko' }, { label: 'porn nsfw-guard' });

        // Games (validation path + button UI render)
        await runCmd('tictactoe', null, { opponent: botUser }, { label: 'tictactoe bot-guard' });
        await runCmd('fasttype', null, { opponent: botUser }, { label: 'fasttype bot-guard' });

        // Moderation safety guards (never kicking/banning real users)
        await runCmd('ban', null, { member: botMember, reason: 'self-test' }, { label: 'ban self-guard' });
        await runCmd('kick', null, { member: botMember, reason: 'self-test' }, { label: 'kick self-guard' });
        await runCmd('softban', null, { member: botMember, days: 1 }, { label: 'softban self-guard' });
        await runCmd('unban', null, { user: '000000000000000000' }, { label: 'unban missing-user' });
        await runCmd('role', null, { member: botMember, role: guild.roles.everyone }, { label: 'role guard' });

        // Custom commands full cycle (create -> list -> custom -> edit -> delete)
        await runCmd('commands', 'create', { name: 'v2test', response: 'Hello {member} in {server.name}!' });
        await runCmd('commands', 'list');
        await runCmd('custom', null, { name: 'v2test', member: ownerMember });
        await runCmd('commands', 'edit', { name: 'v2test', response: 'Edited {server.member_count}!' });
        await runCmd('commands', 'delete', { name: 'v2test' });

        // Reaction role create + delete (if an editable role exists)
        if (sampleRole) {
            const rrBefore = new Set((await client.db.reactionRoles.listByGuild(guild.id)).map((r) => r.message_id));
            await runCmd('reactionrole', 'create', { role: sampleRole });
            const rrAfter = await client.db.reactionRoles.listByGuild(guild.id);
            const createdRr = rrAfter.find((r) => !rrBefore.has(r.message_id));
            if (createdRr) {
                reactionRoleMsgId = createdRr.message_id;
                const link = `https://discord.com/channels/${guild.id}/${channel.id}/${createdRr.message_id}`;
                await runCmd('reactionrole', 'delete', { link });
                reactionRoleMsgId = null;
            }
        } else {
            record('cmd /reactionrole', true, 'skipped (no editable role below bot)');
        }

        // Embed Creator end-to-end: /embed -> PG key -> POST /api/createEmbed -> Discord message -> PG sent=true
        const embedRow = await client.db.embedCreations.create(ownerUser.id, guild.id, channel.id);
        tempEmbedKey = embedRow.creation_key;
        const embedPageRes = await fetch(`${baseUrl}/createEmbed?key=${tempEmbedKey}`);
        assert.equal(embedPageRes.status, 200);
        const createEmbedRes = await fetch(`${baseUrl}/api/createEmbed`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                key: tempEmbedKey,
                embed: {
                    title: 'Firefly v2 Embed Creator Test',
                    description: 'End-to-end PostgreSQL -> Express 5 -> Discord.js v14 test!',
                    color: '#00a346',
                    image: '',
                    fields: [{ name: 'Status', value: 'PASS', inline: true }],
                    author: 'Firefly v2 QA',
                    footer: 'Automated test',
                    includeTimestamp: true,
                },
            }),
        });
        const createEmbedJson = await createEmbedRes.json();
        assert.equal(createEmbedJson.status, 200, JSON.stringify(createEmbedJson));
        const verifyEmbedRow = await client.db.embedCreations.getByKey(tempEmbedKey);
        assert.equal(verifyEmbedRow.sent, true);
        record('Embed Creator E2E (/createEmbed -> PG -> Discord)', true);

        // Public API tests
        for (const ep of ['/api/', '/api/routes', '/api/stats', '/api/commands']) {
            const r = await fetch(`${baseUrl}${ep}`);
            assert.equal(r.status, 200, `${ep} returned ${r.status}`);
            const j = await r.json();
            assert.ok(j !== null);
        }
        const redirRes = await fetch(`${baseUrl}/ghostipy`, { redirect: 'manual' });
        assert.equal(redirRes.status, 302);
        assert.equal(redirRes.headers.get('location'), 'https://ghostipy.eu/');
        record('Public API + DB Redirects', true);

        // Upload test (1x1 transparent PNG)
        const pngBuf = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            'base64'
        );
        const form = new FormData();
        form.append('file', new Blob([pngBuf], { type: 'image/png' }), 'test.png');
        const upRes = await fetch(`${baseUrl}/u/upload`, { method: 'POST', body: form, redirect: 'manual' });
        assert.equal(upRes.status, 302);
        const upLoc = upRes.headers.get('location');
        assert.ok(upLoc && upLoc.startsWith('/u/'));
        tempUploadFile = path.basename(upLoc);
        const getUpRes = await fetch(`${baseUrl}${upLoc}`);
        assert.equal(getUpRes.status, 200);
        record('File Upload (/u/upload)', true, tempUploadFile);

        // GitHub Webhook HMAC test
        const oldSecret = client.config.web.githubWebhookSecret;
        client.config.web.githubWebhookSecret = 'test-webhook-secret';
        const ghBody = JSON.stringify({ ref: 'refs/heads/main' });
        const ghSig = 'sha1=' + crypto.createHmac('sha1', 'test-webhook-secret').update(ghBody).digest('hex');
        const ghRes = await fetch(`${baseUrl}/api/git/push`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-hub-signature': ghSig },
            body: ghBody,
        });
        assert.equal(ghRes.status, 200);
        client.config.web.githubWebhookSecret = oldSecret;
        record('GitHub Webhook HMAC verification', true);

        // Main site :8080 landing page + /panel redirect
        const mainHomeRes = await fetch(`${baseUrl}/`);
        assert.equal(mainHomeRes.status, 200);
        const mainPanelRedir = await fetch(`${baseUrl}/panel`, { redirect: 'manual' });
        assert.equal(mainPanelRedir.status, 302);
        assert.ok(mainPanelRedir.headers.get('location')?.includes('8081'));
        record('Main Webinterface (:8080) + /panel redirect', true);

        // Local Admin Panel :8081 auto-login + ALL UI pages + API endpoints
        const browserHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) FireflyTest/2.1' };
        const autoLoginRes = await fetch(`${panelUrl}/`, { headers: browserHeaders });
        assert.equal(autoLoginRes.status, 200);
        const setCookie = autoLoginRes.headers.get('set-cookie') || '';
        assert.ok(setCookie.includes('session_id='), 'Local auto-login did not set session_id cookie');
        const cookiePair = setCookie.split(';')[0];
        const authHeaders = { ...browserHeaders, Cookie: cookiePair };

        for (const ep of [
            '/',
            '/bans/',
            '/servers/',
            '/stats/',
            '/team/',
            '/tools/',
            '/live/',
            '/requests/',
            '/embeds/',
            '/v2/',
            '/api/',
            '/api/routes',
            '/api/ranks',
            '/api/rank',
            '/api/session',
            '/api/embeds',
            '/api/guilds',
            `/api/guilds/${guild.id}`,
            '/api/bans',
            '/api/stats',
            '/api/team',
            '/api/premium/tokens',
            '/api/web/requests',
            '/api/ip/blacklist',
        ]) {
            const r = await fetch(`${panelUrl}${ep}`, { headers: authHeaders });
            assert.equal(r.status, 200, `${panelUrl}${ep} returned ${r.status}`);
        }
        record('Local Admin Panel (:8081) auto-login, UI & API routes', true);

        // Test /clear by deleting our temporary test messages in channel 1058490308788240484
        let deletedTotal = 0;
        const toDeleteIds = [...new Set(sentToCleanup.map((m) => m.id))];
        for (let i = 0; i < toDeleteIds.length; i += 50) {
            const chunk = toDeleteIds.slice(i, i + 50);
            const del = await channel.bulkDelete(chunk, true).catch(() => null);
            if (del) deletedTotal += del.size;
        }
        record('Channel cleanup (bulkDelete)', true, `removed ${deletedTotal}/${toDeleteIds.length} test messages`);

        // Leave a single clean verification summary embed in the test channel
        const summaryEmbed = {
            title: '✅ Firefly v2 — Verification Complete',
            color: 0x00a346,
            description:
                `All **${results.length}** live tests passed against PostgreSQL & Discord API v10!`,
            fields: [
                { name: 'Bot', value: `\`${client.user.tag}\` (discord.js v14)`, inline: true },
                { name: 'Database', value: '`PostgreSQL 17`', inline: true },
                { name: 'Commands', value: `\`${client.commands.size} slash + prefix\``, inline: true },
                {
                    name: 'Privileged Intents',
                    value:
                        `MessageContent: ${client.intentFlags.enableMessageContent ? '✅' : '⚠️ Disabled in Dev Portal'}\n` +
                        `GuildMembers: ${client.intentFlags.enableMembers ? '✅' : '⚠️ Disabled in Dev Portal'}`,
                },
            ],
            timestamp: new Date().toISOString(),
        };
        await channel.send({ embeds: [summaryEmbed] });

        console.log(`\nALL ${results.length} LIVE TESTS PASSED!`);
    } finally {
        // Cleanup temporary DB / filesystem artifacts
        if (tempEmbedKey) await client.db.embedCreations.invalidate(tempEmbedKey).catch(() => null);
        if (tempSession) await client.db.webSessions.delete(tempSession.session_id).catch(() => null);
        if (tempUploadFile) {
            await client.db.webFileUploads.deleteByName(tempUploadFile).catch(() => null);
            const filePath = path.join(__dirname, '..', 'src', 'web', 'static', 'fileUpload', 'files', tempUploadFile);
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }
        if (reactionRoleMsgId) {
            await client.db.reactionRoles.delete(reactionRoleMsgId).catch(() => null);
        }
        if (originalGuildRow) {
            await client.db.guilds.setConfig(originalGuildRow.id, 'prefix', originalGuildRow.prefix).catch(() => null);
        }
        await client.shutdown().catch(() => null);
    }
}

run().catch((err) => {
    console.error('\nLIVE TEST FAILED:', err);
    process.exit(1);
});
