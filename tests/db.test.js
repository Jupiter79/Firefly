'use strict';

const assert = require('node:assert/strict');
const createDatabase = require('../src/database');

async function run() {
    const db = createDatabase();
    const TEST_GUILD = '999999999999999901';
    const TEST_USER = '999999999999999902';
    const TEST_MOD = '999999999999999903';
    const TEST_MSG = '999999999999999904';
    const TEST_CH = '999999999999999905';
    const TEST_ROLE = '999999999999999906';

    try {
        await db.loadTables();
        console.log('✓ Schema initialized and caches loaded');

        // Guilds + language + counting + premium
        await db.guilds.ensure(TEST_GUILD, '$');
        await db.guilds.setConfig(TEST_GUILD, 'language', 'de');
        await db.guilds.setConfig(TEST_GUILD, 'countingChannel', TEST_CH);
        await db.guilds.updateCounting(TEST_GUILD, TEST_USER, 5);
        await db.guilds.setPremium(TEST_GUILD, { premium: true, type: 'lifetime', note: 'unit-test' });
        const g = await db.guilds.getById(TEST_GUILD);
        assert.equal(g.language, 'de');
        assert.equal(g.counting_last_number, 5);
        assert.equal(g.premium, true);
        assert.equal(g.premium_type, 'lifetime');
        await db.guilds.resetCounting(TEST_GUILD, true);
        await db.guilds.setConfig(TEST_GUILD, 'embedColor', '#F59E0B');
        console.log('✓ guilds CRUD (language, counting, premium, embedColor)');

        // Command usage analytics
        await db.commandUsage.record('ping', TEST_GUILD, TEST_USER, true);
        const analytics = await db.commandUsage.getAnalytics();
        assert.ok(analytics.totals.total >= 1);
        assert.ok(Array.isArray(analytics.dailyCommands) && analytics.dailyCommands.length === 14);
        await db.query('DELETE FROM command_usage WHERE guild_id = $1', [TEST_GUILD]);
        console.log('✓ command_usage analytics');

        // Giveaways
        await db.giveaways.create({
            messageId: TEST_MSG,
            guildId: TEST_GUILD,
            channelId: TEST_CH,
            hostId: TEST_MOD,
            prize: 'Test Prize',
            winnerCount: 1,
            endsAt: new Date(Date.now() + 60_000),
        });
        const t1 = await db.giveaways.toggleEntry(TEST_MSG, TEST_USER);
        assert.equal(t1.joined, true);
        assert.equal(t1.count, 1);
        const t2 = await db.giveaways.toggleEntry(TEST_MSG, TEST_USER);
        assert.equal(t2.joined, false);
        assert.equal(t2.count, 0);
        await db.giveaways.markEnded(TEST_MSG, [TEST_USER]);
        assert.equal((await db.giveaways.get(TEST_MSG)).ended, true);
        await db.giveaways.delete(TEST_MSG);
        console.log('✓ giveaways CRUD & entry toggle');

        // Reminders
        const rem = await db.reminders.create({
            userId: TEST_USER,
            guildId: TEST_GUILD,
            channelId: TEST_CH,
            message: 'Test reminder',
            remindAt: new Date(Date.now() + 60_000),
        });
        assert.ok((await db.reminders.listByUser(TEST_USER)).some((r) => r.id === rem.id));
        await db.reminders.markSent(rem.id);
        await db.reminders.delete(rem.id);
        console.log('✓ reminders CRUD');

        // AFK
        await db.afk.set(TEST_GUILD, TEST_USER, 'Lunch');
        assert.equal((await db.afk.get(TEST_GUILD, TEST_USER)).reason, 'Lunch');
        await db.afk.clear(TEST_GUILD, TEST_USER);
        assert.equal(await db.afk.get(TEST_GUILD, TEST_USER), null);
        console.log('✓ afk_users CRUD');

        // Broadcast presets & logs
        const presets = await db.broadcastPresets.list();
        assert.ok(presets.some((p) => p.slug === 'comeback-free-premium'), 'Missing comeback-free-premium preset');
        const customPreset = await db.broadcastPresets.upsert({
            slug: '__test_preset__',
            name: 'Test',
            title: 'Title',
            message: 'Body',
        });
        await db.broadcastPresets.delete(customPreset.id);
        console.log('✓ broadcast_presets (incl. comeback-free-premium)');

        // Bans, commands, reaction roles, team, votes, premium tokens
        assert.equal((await db.bans.add(TEST_USER, TEST_MOD, 'test', true)).ok, true);
        assert.equal(await db.bans.remove(TEST_USER, { onlyNonPermanent: true }), false);
        assert.equal(await db.bans.remove(TEST_USER, { onlyNonPermanent: false }), true);

        await db.commands.create(TEST_GUILD, 'hi', 'hello');
        assert.equal(await db.commands.delete(TEST_GUILD, 'hi'), true);

        await db.reactionRoles.create(TEST_MSG, TEST_GUILD, TEST_CH, TEST_ROLE);
        assert.equal(await db.reactionRoles.delete(TEST_MSG), true);

        await db.team.upsert(TEST_USER, 'unit', 'mod');
        assert.equal(await db.team.delete(TEST_USER), true);

        await db.votes.addVote(TEST_USER);
        assert.equal(await db.votes.delete(TEST_USER), true);

        const tok = await db.premium.generateTokens(1);
        assert.equal(await db.premium.redeemToken(TEST_GUILD, tok[0].token), true);
        console.log('✓ bans, commands, reaction_roles, team, votes, premium tokens');

        console.log('\nALL POSTGRESQL TESTS PASSED!');
    } finally {
        await db.guilds.delete(TEST_GUILD).catch(() => null);
        db.stopTimers();
        await db.close();
    }
}

run().catch((err) => {
    console.error('DB TEST FAILED:', err);
    process.exit(1);
});
