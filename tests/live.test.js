'use strict';

process.env.DISABLE_TOPGG_POST = '1';

const assert = require('node:assert/strict');
const { Events } = require('discord.js');
const { createBot } = require('../src/main');
const Lang = require('../src/lang');

const TEST_GUILD_ID = process.env.TEST_GUILD_ID || '787840495292383282';
const TEST_CHANNEL_ID = process.env.TEST_CHANNEL_ID || '1058490308788240484';

function makeMockInteraction({ commandName, subcommandGroup = null, subcommand = null, options = {}, user, member, guild, channel }) {
    const replies = [];
    const sentMessages = [];
    let replied = false;
    let deferred = false;

    const sendReal = async (payload) => {
        const clean = { ...payload };
        delete clean.flags;
        delete clean.fetchReply;
        delete clean.ephemeral;
        if (!clean.content && !clean.embeds?.length && !clean.components?.length && !clean.files?.length) {
            clean.content = '(empty payload)';
        }
        const m = await channel.send(clean);
        if (m?.delete) sentMessages.push(m);
        return m;
    };

    const interaction = {
        commandName,
        user,
        member,
        guild,
        channel,
        channelId: channel.id,
        guildId: guild.id,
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
            getUser: (k) => (options[k]?.user ?? options[k] ?? null),
            getMember: (k) => (options[k]?.user ? options[k] : null),
            getRole: (k) => options[k] ?? null,
            getChannel: (k) => options[k] ?? null,
        },
        async reply(payload) {
            replied = true;
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push(p);
            return sendReal(p);
        },
        async deferReply() {
            deferred = true;
        },
        async editReply(payload) {
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push(p);
            return sendReal(p);
        },
        async followUp(payload) {
            const p = typeof payload === 'string' ? { content: payload } : payload;
            replies.push(p);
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
    let originalGuildRow = null;
    let tempReminderId = null;

    const record = (name, ok, detail = '') => {
        results.push({ name, ok, detail });
        console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
    };

    try {
        if (!client.isReady()) {
            await new Promise((resolve) => client.once(Events.ClientReady, resolve));
        }
        let wait = 0;
        while (!client.webServer && wait < 30) {
            await new Promise((r) => setTimeout(r, 200));
            wait++;
        }
        assert.ok(client.webServer, 'Admin Panel did not start');
        const panelUrl = `http://127.0.0.1:${client.config.web.panelPort}`;
        record('Bot + Admin Panel Ready', true, `${client.user.tag} (${client.commands.size} cmds) on ${panelUrl}`);

        const guild = await client.guilds.fetch(TEST_GUILD_ID);
        const channel = await guild.channels.fetch(TEST_CHANNEL_ID);
        const ownerMember = await guild.members.fetch(client.config.owner);
        const ownerUser = ownerMember.user;
        const botMember = guild.members.me;
        const botUser = client.user;
        originalGuildRow = (await client.db.guilds.ensure(guild.id, '$')).guild;

        const runCmd = async (name, subcommand = null, options = {}, { subcommandGroup = null, label = null } = {}) => {
            const cmd = client.commands.get(name);
            assert.ok(cmd, `Missing command: ${name}`);
            const { guild: guildData } = await client.db.guilds.ensure(guild.id, '$');
            const usedLang = Lang.getUsedLanguage(guildData, 'en');
            const ctx = {
                client,
                db: client.db,
                config: client.config,
                guildData,
                prefix: guildData.prefix || '$',
                rank: 'superadmin',
                isSlash: true,
                lang: usedLang,
                translation: usedLang?.commands?.[name]?.content || {},
            };
            const mock = makeMockInteraction({
                commandName: name,
                subcommandGroup,
                subcommand,
                options,
                user: ownerUser,
                member: ownerMember,
                guild,
                channel,
            });
            await cmd.execute(mock.interaction, ctx);
            sentToCleanup.push(...mock.sentMessages);
            assert.ok(mock.replies.length > 0, `Command ${name} did not reply`);
            record(`cmd /${label || name + (subcommandGroup ? ' ' + subcommandGroup : '') + (subcommand ? ' ' + subcommand : '')}`, true);
            return mock;
        };

        // Test core + new commands
        await runCmd('ping');
        await runCmd('stats');
        await runCmd('meme');
        await runCmd('8ball', null, { question: 'Will Firefly v2 rock?' });
        await runCmd('coinflip');
        await runCmd('banner', null, { target: botUser });
        await runCmd('quote', 'random');
        await runCmd('embed', null, { title: 'Native Embed Test', description: 'Zero public website needed!', color: '#5865F2' });
        await runCmd('premium');
        await runCmd('afk', null, { reason: 'Testing AFK' });
        await client.db.afk.clear(guild.id, ownerUser.id);
        await runCmd('remind', 'set', { in: '2h', message: 'Live test reminder' });
        const rems = await client.db.reminders.listByUser(ownerUser.id);
        const testRem = rems.find((r) => r.message === 'Live test reminder');
        if (testRem) tempReminderId = testRem.id;
        await runCmd('remind', 'list');
        await runCmd('config', 'view');
        await runCmd('ban', null, { member: botMember, reason: 'self-guard' });
        await runCmd('timeout', null, { member: botMember, minutes: 1 });

        // Test Admin Panel API (auto-login on loopback)
        const homeRes = await fetch(`${panelUrl}/`);
        assert.equal(homeRes.status, 200);
        const cookie = (homeRes.headers.get('set-cookie') || '').split(';')[0];
        assert.ok(cookie.includes('session_id='), 'Missing session_id cookie');
        const headers = { Cookie: cookie, 'Content-Type': 'application/json' };

        const ovRes = await fetch(`${panelUrl}/api/overview`, { headers });
        assert.equal(ovRes.status, 200);
        const ov = await ovRes.json();
        assert.ok(ov.totals.guilds > 0);
        record('Admin Panel /api/overview', true, `${ov.totals.guilds} guilds, ${ov.totals.totalMembers} members`);

        const gRes = await fetch(`${panelUrl}/api/guilds`, { headers });
        assert.equal(gRes.status, 200);
        const guilds = await gRes.json();
        assert.ok(Array.isArray(guilds) && guilds.length > 0);
        record('Admin Panel /api/guilds', true);

        // Grant + verify Premium + test /rank Canvas card + revoke/restore
        const premGrant = await fetch(`${panelUrl}/api/guilds/${guild.id}/premium`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ premium: true, type: 'lifetime', note: 'live-test' }),
        });
        assert.equal(premGrant.status, 200);
        await runCmd('rank');
        record('Admin Panel Grant Premium + /rank Canvas card', true);

        // Verify broadcast presets + dry-run (NEVER sends to all guilds!)
        const pRes = await fetch(`${panelUrl}/api/broadcast/presets`, { headers });
        assert.equal(pRes.status, 200);
        const presets = await pRes.json();
        const comeback = presets.find((p) => p.slug === 'comeback-free-premium');
        assert.ok(comeback, 'Comeback preset missing');
        assert.ok(comeback.message.includes('#free-premium'));
        assert.ok(comeback.message.includes('3 server names'));

        const dryRes = await fetch(`${panelUrl}/api/broadcast/send`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                targetMode: 'all',
                title: comeback.title,
                message: comeback.message,
                color: comeback.color,
                footer: comeback.footer,
                presetSlug: comeback.slug,
                dryRun: true,
            }),
        });
        assert.equal(dryRes.status, 200);
        const dryJson = await dryRes.json();
        assert.equal(dryJson.broadcast.dryRun, true);
        assert.equal(dryJson.broadcast.devMessageSent, true);
        assert.ok(dryJson.broadcast.delayMs >= 1000);
        assert.ok(Array.isArray(dryJson.broadcast.recentFeed) && dryJson.broadcast.recentFeed.length > 0);
        assert.equal(dryJson.broadcast.total, client.guilds.cache.size);
        record('Broadcast preset + Dry-Run -> dev channel (0 guild messages sent)', true, `${dryJson.broadcast.total} guilds simulated`);

        // Cleanup messages in test channel
        const ids = [...new Set(sentToCleanup.map((m) => m.id))];
        for (let i = 0; i < ids.length; i += 50) {
            await channel.bulkDelete(ids.slice(i, i + 50), true).catch(() => null);
        }

        await channel.send({
            embeds: [
                {
                    title: '✅ Firefly v2.2 — Pro Verification Complete',
                    color: 0x10b981,
                    description: `All **${results.length}** live tests passed!`,
                    fields: [
                        { name: 'Commands', value: `\`${client.commands.size} slash commands\``, inline: true },
                        { name: 'Guilds', value: `\`${client.guilds.cache.size}\``, inline: true },
                        { name: 'Admin Panel', value: '`Active (Admin-Only)`', inline: true },
                    ],
                    timestamp: new Date().toISOString(),
                },
            ],
        });

        console.log(`\nALL ${results.length} LIVE TESTS PASSED!`);
    } finally {
        if (tempReminderId) await client.db.reminders.delete(tempReminderId).catch(() => null);
        if (originalGuildRow) {
            await client.db.guilds.setPremium(originalGuildRow.id, {
                premium: Boolean(originalGuildRow.premium),
                type: originalGuildRow.premium_type,
                expiresAt: originalGuildRow.premium_expires_at,
                note: originalGuildRow.premium_note,
            }).catch(() => null);
        }
        await client.shutdown().catch(() => null);
    }
}

run().catch((err) => {
    console.error('\nLIVE TEST FAILED:', err);
    process.exit(1);
});
