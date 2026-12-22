'use strict';

const { Client, GatewayIntentBits, Events } = require('discord.js');
const config = require('../src/config');
const db = require('../src/database/pool');
const createDatabase = require('../src/database');
const { detectIntents } = require('../src/main');

async function runOneTimeScan() {
    const database = createDatabase();
    await database.loadTables();

    const { intents, enableMembers } = await detectIntents();
    // Only need Guilds (+ GuildMembers if enabled in Developer Portal)
    const scanIntents = enableMembers
        ? [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
        : [GatewayIntentBits.Guilds];

    const client = new Client({ intents: scanIntents });
    await new Promise((resolve, reject) => {
        client.once(Events.ClientReady, resolve);
        client.once(Events.Error, reject);
        client.login(config.discord.token).catch(reject);
    });

    try {
        const guilds = [...client.guilds.cache.values()];
        console.log(`One-time scan started for ${guilds.length} guilds (GuildMembers intent: ${enableMembers})...`);

        let scanned = 0;
        let membersTotal = 0;

        for (const guild of guilds) {
            // Skip if already scanned once (guarantees 1x only, never repeats!)
            const existing = await database.guilds.getById(guild.id);
            if (existing?.scanned_at) {
                continue;
            }

            let ownerTag = existing?.owner_tag || null;
            try {
                const owner = await guild.fetchOwner();
                ownerTag = owner?.user?.tag || ownerTag;
            } catch {
                // ignore owner fetch errors
            }

            let membersList = [];
            if (enableMembers) {
                try {
                    const fetched = await guild.members.fetch({ time: 10_000 });
                    membersList = [...fetched.values()].map((m) => ({
                        id: m.id,
                        tag: m.user.tag,
                        bot: Boolean(m.user.bot),
                    }));
                } catch {
                    membersList = [...guild.members.cache.values()].map((m) => ({
                        id: m.id,
                        tag: m.user.tag,
                        bot: Boolean(m.user.bot),
                    }));
                }
            } else {
                membersList = [...guild.members.cache.values()].map((m) => ({
                    id: m.id,
                    tag: m.user.tag,
                    bot: Boolean(m.user.bot),
                }));
            }

            await database.guilds.saveScanResult(guild.id, {
                name: guild.name,
                ownerId: guild.ownerId,
                ownerTag,
                memberCount: guild.memberCount || membersList.length,
                members: membersList,
            });
            scanned++;
            membersTotal += guild.memberCount || 0;
        }

        const countRes = await db.query('SELECT COUNT(*)::int AS total, COUNT(scanned_at)::int AS scanned FROM guilds');
        console.log(`One-time scan complete: newly scanned=${scanned}, total in DB=${countRes.rows[0].total}, total scanned=${countRes.rows[0].scanned}, sum memberCount=${membersTotal}`);
    } finally {
        database.stopTimers();
        client.destroy();
        await database.close();
    }
}

runOneTimeScan().catch((err) => {
    console.error('One-time scan failed:', err);
    process.exit(1);
});
