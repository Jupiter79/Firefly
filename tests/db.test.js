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
    const TEST_IP = '203.0.113.250';

    const cleanup = {
        embedKeys: [],
        sessionIds: [],
        tokens: [],
        logIds: [],
        statIds: [],
        uploadNames: [],
    };

    try {
        await db.loadTables();
        console.log('✓ Schema initialized and caches loaded');

        // 1. Guilds CRUD + used_prefixes view
        const gEnsured = await db.guilds.ensure(TEST_GUILD, '$');
        assert.equal(gEnsured.guild.id, TEST_GUILD);
        assert.equal(gEnsured.guild.prefix, '$');
        await db.guilds.setConfig(TEST_GUILD, 'prefix', '?');
        await db.guilds.setConfig(TEST_GUILD, 'welcomeChannel', TEST_CH);
        await db.guilds.setConfig(TEST_GUILD, 'autorole', TEST_ROLE);
        await db.guilds.setConfig(TEST_GUILD, 'modlog', TEST_CH);
        await db.guilds.setConfig(TEST_GUILD, 'language', 'de');
        await db.guilds.setConfig(TEST_GUILD, 'countingChannel', TEST_CH);
        await db.guilds.updateCounting(TEST_GUILD, TEST_USER, 7);
        const gUpdated = await db.guilds.getById(TEST_GUILD);
        assert.equal(gUpdated.prefix, '?');
        assert.equal(gUpdated.welcome_channel, TEST_CH);
        assert.equal(gUpdated.autorole, TEST_ROLE);
        assert.equal(gUpdated.modlog, TEST_CH);
        assert.equal(gUpdated.language, 'de');
        assert.equal(gUpdated.counting_channel, TEST_CH);
        assert.equal(gUpdated.counting_last_user, TEST_USER);
        assert.equal(gUpdated.counting_last_number, 7);
        await db.guilds.resetCounting(TEST_GUILD, true);
        const gReset = await db.guilds.getById(TEST_GUILD);
        assert.equal(gReset.counting_channel, null);
        assert.equal(gReset.counting_last_number, 0);
        const viewRes = await db.query("SELECT * FROM used_prefixes WHERE prefix = '?'");
        assert.ok(viewRes.rows.length > 0 && viewRes.rows[0].count >= 1);
        console.log('✓ guilds CRUD (incl. language & counting) & used_prefixes view');

        // 2. Bans CRUD + duplicate handling + permanent filter
        const banAdd = await db.bans.add(TEST_USER, TEST_MOD, 'test reason', true);
        assert.equal(banAdd.ok, true);
        assert.equal(db.bans.isBanned(TEST_USER), true);
        const banDup = await db.bans.add(TEST_USER, TEST_MOD, 'dup', false);
        assert.equal(banDup.ok, false);
        assert.equal(banDup.duplicate, true);
        assert.equal(await db.bans.remove(TEST_USER, { onlyNonPermanent: true }), false);
        assert.equal(await db.bans.remove(TEST_USER, { onlyNonPermanent: false }), true);
        console.log('✓ bans CRUD, duplicate guard, permanent check');

        // 3. Commands CRUD
        const cmdAdd = await db.commands.create(TEST_GUILD, 'Hello', 'World {member}');
        assert.equal(cmdAdd.ok, true);
        assert.equal((await db.commands.getOne(TEST_GUILD, 'hello')).response, 'World {member}');
        assert.equal((await db.commands.create(TEST_GUILD, 'hello', 'dup')).ok, false);
        await db.commands.update(TEST_GUILD, 'hello', 'Updated!');
        assert.equal((await db.commands.getOne(TEST_GUILD, 'hello')).response, 'Updated!');
        assert.equal(await db.commands.delete(TEST_GUILD, 'hello'), true);
        console.log('✓ commands CRUD (case-insensitive)');

        // 4. Embed creations CRUD + JSONB
        const emb = await db.embedCreations.create(TEST_USER, TEST_GUILD, TEST_CH);
        cleanup.embedKeys.push(emb.creation_key);
        assert.equal(emb.sent, false);
        const marked = await db.embedCreations.markSent(emb.creation_key, { title: 'Test' });
        assert.equal(marked.sent, true);
        assert.equal(marked.sent_data.title, 'Test');
        console.log('✓ embed_creations CRUD & JSONB');

        // 5. Level upsert & leaderboard
        assert.equal(await db.level.addPoints(TEST_GUILD, TEST_USER, 10), 10);
        assert.equal(await db.level.addPoints(TEST_GUILD, TEST_USER, 15), 25);
        assert.equal(await db.level.getPoints(TEST_GUILD, TEST_USER), 25);
        const top = await db.level.getTop(TEST_GUILD, 5);
        assert.equal(top[0].user_id, TEST_USER);
        assert.equal(top[0].points, 25);
        console.log('✓ level upsert & top query');

        // 6. Log
        const logRow = await db.log.add(1, 'db-test-entry');
        cleanup.logIds.push(logRow.id);
        assert.ok(logRow.id > 0);
        console.log('✓ log insert returning SERIAL id');

        // 7. Premium transactional redemption
        const gen = await db.premium.generateTokens(1);
        assert.equal(gen.length, 1);
        cleanup.tokens.push(gen[0].token);
        assert.equal(await db.premium.tokenExists(gen[0].token), true);
        assert.equal(await db.premium.redeemToken(TEST_GUILD, gen[0].token), true);
        assert.equal((await db.guilds.getById(TEST_GUILD)).premium, true);
        assert.equal(await db.premium.tokenExists(gen[0].token), false);
        console.log('✓ premium transactional redemption');

        // 8. Reaction roles
        await db.reactionRoles.create(TEST_MSG, TEST_GUILD, TEST_CH, TEST_ROLE);
        assert.equal((await db.reactionRoles.getByMessageId(TEST_MSG)).role_id, TEST_ROLE);
        assert.equal(await db.reactionRoles.delete(TEST_MSG), true);
        console.log('✓ reaction_roles CRUD');

        // 9. Stats
        const statRow = await db.stats.add(42);
        cleanup.statIds.push(statRow.id);
        assert.equal(statRow.guildCount, 42);
        console.log('✓ stats insert');

        // 10. Team
        await db.team.upsert(TEST_USER, 'Test note', 'mod');
        assert.equal((await db.team.getByUserId(TEST_USER)).rank, 'mod');
        await db.team.upsert(TEST_USER, 'Updated', 'admin');
        assert.equal((await db.team.getByUserId(TEST_USER)).rank, 'admin');
        assert.equal(await db.team.delete(TEST_USER), true);
        console.log('✓ team upsert/delete');

        // 11. Votes upsert
        const v1 = await db.votes.addVote(TEST_USER);
        assert.equal(v1.voteCount, 1);
        const v2 = await db.votes.addVote(TEST_USER);
        assert.equal(v2.voteCount, 2);
        assert.equal(await db.votes.delete(TEST_USER), true);
        console.log('✓ votes upsert/delete');

        // 12. Web blacklist, uploads, redirects, requests, sessions
        const bl = await db.webBlacklist.add(TEST_IP, 'test');
        assert.equal(bl.ok, true);
        assert.equal(db.webBlacklist.isBlacklisted(TEST_IP), true);
        assert.equal(await db.webBlacklist.remove(TEST_IP), true);

        const up = await db.webFileUploads.add('db_test_file.png', TEST_IP);
        cleanup.uploadNames.push(up.name);
        assert.equal(up.name, 'db_test_file.png');

        await db.webRedirects.upsert('__db_test_slug__', 'https://example.com');
        assert.equal(db.webRedirects.getTarget('__db_test_slug__'), 'https://example.com');
        await db.query("DELETE FROM web_redirects WHERE name = '__db_test_slug__'");

        await db.webRequests.add('http://test.local/ping', TEST_IP);
        const summary = await db.webRequests.visitsByIp(TEST_IP, 5);
        assert.ok(summary.some((r) => r.url === 'http://test.local/ping'));
        await db.query('DELETE FROM web_requests WHERE ip = $1', [TEST_IP]);

        const sess = await db.webSessions.create(TEST_USER, 'tester#0001', null);
        cleanup.sessionIds.push(sess.session_id);
        assert.equal((await db.webSessions.getById(sess.session_id)).discord_id, TEST_USER);
        assert.equal(await db.webSessions.delete(sess.session_id), true);
        console.log('✓ web_blacklist, web_file_uploads, web_redirects, web_requests, web_sessions');

        console.log('\nALL POSTGRESQL TESTS PASSED!');
    } finally {
        // Cleanup test records
        await db.level.deleteEntry(TEST_GUILD, TEST_USER).catch(() => null);
        await db.guilds.delete(TEST_GUILD).catch(() => null);
        for (const k of cleanup.embedKeys) await db.embedCreations.invalidate(k).catch(() => null);
        for (const id of cleanup.logIds) await db.log.deleteById(id).catch(() => null);
        for (const id of cleanup.statIds) await db.stats.deleteById(id).catch(() => null);
        for (const n of cleanup.uploadNames) await db.webFileUploads.deleteByName(n).catch(() => null);
        for (const t of cleanup.tokens) await db.premium.deleteToken(t).catch(() => null);
        for (const s of cleanup.sessionIds) await db.webSessions.delete(s).catch(() => null);
        db.stopTimers();
        await db.close();
    }
}

run().catch((err) => {
    console.error('DB TEST FAILED:', err);
    process.exit(1);
});
