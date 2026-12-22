'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits, Events } = require('discord.js');
const config = require('../src/config');
const db = require('../src/database/pool');

async function syncLiveDatabase() {
    if (!config.discord.token) {
        throw new Error('BOT_TOKEN is missing in .env');
    }

    await db.initSchema();

    const client = new Client({ intents: [GatewayIntentBits.Guilds] });
    await new Promise((resolve, reject) => {
        client.once(Events.ClientReady, resolve);
        client.once(Events.Error, reject);
        client.login(config.discord.token).catch(reject);
    });

    try {
        const liveGuildIds = [...client.guilds.cache.keys()];
        console.log(`Connected as ${client.user.tag}. Live guilds: ${liveGuildIds.length}`);

        const result = await db.withTransaction(async (pg) => {
            // 1. Ensure every current live guild exists in PostgreSQL (preserving existing configs)
            let insertedGuilds = 0;
            for (const gid of liveGuildIds) {
                const res = await pg.query(
                    `INSERT INTO guilds (id, prefix)
                     VALUES ($1, $2)
                     ON CONFLICT (id) DO NOTHING`,
                    [gid, config.defaultPrefix || '$']
                );
                insertedGuilds += res.rowCount;
            }

            // 2. Remove stale guilds (and guild-scoped rows) where the bot is no longer present
            const delGuilds = await pg.query(
                'DELETE FROM guilds WHERE NOT (id = ANY($1::varchar[]))',
                [liveGuildIds]
            );
            const delCommands = await pg.query(
                'DELETE FROM commands WHERE NOT (guild_id = ANY($1::varchar[]))',
                [liveGuildIds]
            );
            const delLevels = await pg.query(
                'DELETE FROM level WHERE NOT (guild_id = ANY($1::varchar[]))',
                [liveGuildIds]
            );
            const delReactionRoles = await pg.query(
                'DELETE FROM reaction_roles WHERE NOT (guild_id = ANY($1::varchar[]))',
                [liveGuildIds]
            );

            // 3. Clean outdated 2022 telemetry/session/log tables while preserving team, bans, redirects, blacklist, votes, premium
            const delLogs = await pg.query('DELETE FROM log');
            const delStats = await pg.query('DELETE FROM stats');
            const delRequests = await pg.query('DELETE FROM web_requests');
            const delSessions = await pg.query('DELETE FROM web_sessions');
            const delEmbeds = await pg.query('DELETE FROM embed_creations');
            const delUploads = await pg.query('DELETE FROM web_file_uploads');

            // Re-index any files currently present in src/web/static/fileUpload/files
            const uploadDir = path.join(__dirname, '..', 'src', 'web', 'static', 'fileUpload', 'files');
            let keptUploads = 0;
            if (fs.existsSync(uploadDir)) {
                const files = fs.readdirSync(uploadDir).filter((f) => !f.startsWith('.'));
                for (const file of files) {
                    await pg.query('INSERT INTO web_file_uploads (name, ip) VALUES ($1, $2)', [file, '127.0.0.1']);
                    keptUploads++;
                }
            }

            // 4. Reset SERIAL sequences & insert fresh initial live stats + startup log
            for (const t of ['log', 'stats', 'web_requests', 'web_file_uploads']) {
                await pg.query(
                    `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 1), (SELECT COUNT(*) > 0 FROM ${t}))`,
                    [t]
                );
            }

            await pg.query('INSERT INTO stats (timestamp, guild_count) VALUES (NOW(), $1)', [
                liveGuildIds.length,
            ]);
            await pg.query('INSERT INTO log (code, msg, timestamp) VALUES (6, $1, NOW())', [
                `Synced ${liveGuildIds.length} live guilds into PostgreSQL`,
            ]);

            return {
                liveGuilds: liveGuildIds.length,
                insertedGuilds,
                removedStaleGuilds: delGuilds.rowCount,
                removedStaleCommands: delCommands.rowCount,
                removedStaleLevels: delLevels.rowCount,
                removedStaleReactionRoles: delReactionRoles.rowCount,
                clearedLogs: delLogs.rowCount,
                clearedStats: delStats.rowCount,
                clearedRequests: delRequests.rowCount,
                clearedSessions: delSessions.rowCount,
                clearedEmbeds: delEmbeds.rowCount,
                clearedUploads: delUploads.rowCount,
                keptUploads,
            };
        });

        console.log('Sync summary:', result);

        // Print final table counts
        const tables = [
            'team',
            'bans',
            'guilds',
            'commands',
            'level',
            'reaction_roles',
            'votes',
            'premium',
            'web_redirects',
            'web_blacklist',
            'web_file_uploads',
            'stats',
            'log',
            'embed_creations',
            'web_requests',
            'web_sessions',
        ];
        console.log('\nFinal PostgreSQL table counts:');
        for (const t of tables) {
            const c = await db.query(`SELECT COUNT(*)::int AS count FROM ${t}`);
            console.log(`  ${t.padEnd(18)} ${c.rows[0].count}`);
        }
    } finally {
        client.destroy();
        await db.close();
    }
}

syncLiveDatabase().catch((err) => {
    console.error('Live DB sync failed:', err);
    process.exit(1);
});
