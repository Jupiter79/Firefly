'use strict';

const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/database/pool');

const DEFAULT_BACKUP = path.join(__dirname, '..', 'backups', '17.12.2022', 'firefly.sql');

// Mapping from MySQL column names to PostgreSQL column names + coercions
const TABLE_SPECS = {
    bans: {
        columns: { user_id: 'user_id', moderator_id: 'moderator_id', time: 'time', reason: 'reason', permanent: 'permanent' },
        booleans: ['permanent'],
        conflict: '(user_id) DO NOTHING',
    },
    commands: {
        columns: { guild_id: 'guild_id', command: 'command', response: 'response' },
        conflict: '(guild_id, command) DO NOTHING',
    },
    embed_creations: {
        columns: {
            creation_key: 'creation_key',
            user_id: 'user_id',
            guild_id: 'guild_id',
            channel_id: 'channel_id',
            time: 'time',
            sent: 'sent',
            sent_time: 'sent_time',
            sent_data: 'sent_data',
        },
        booleans: ['sent'],
        jsonCols: ['sent_data'],
        conflict: '(creation_key) DO NOTHING',
    },
    guilds: {
        columns: {
            id: 'id',
            prefix: 'prefix',
            welcomeChannel: 'welcome_channel',
            autorole: 'autorole',
            premium: 'premium',
            modlog: 'modlog',
        },
        booleans: ['premium'],
        conflict: '(id) DO NOTHING',
    },
    level: {
        columns: { guild_id: 'guild_id', user_id: 'user_id', points: 'points' },
        conflict: '(guild_id, user_id) DO NOTHING',
    },
    log: {
        columns: { id: 'id', code: 'code', msg: 'msg', timestamp: 'timestamp' },
        conflict: '(id) DO NOTHING',
        sequence: 'log',
    },
    premium: {
        columns: { id: 'id', token: 'token' },
        conflict: '(id) DO NOTHING',
        sequence: 'premium',
    },
    reaction_roles: {
        columns: { message_id: 'message_id', guild_id: 'guild_id', channel_id: 'channel_id', role_id: 'role_id' },
        conflict: '(message_id) DO NOTHING',
    },
    stats: {
        columns: { id: 'id', timestamp: 'timestamp', guildCount: 'guild_count' },
        conflict: '(id) DO NOTHING',
        sequence: 'stats',
    },
    team: {
        columns: { user_id: 'user_id', note: 'note', rank: 'rank' },
        conflict: '(user_id) DO NOTHING',
    },
    votes: {
        columns: { user_id: 'user_id', lastVoted: 'last_voted', voteCount: 'vote_count' },
        conflict: '(user_id) DO NOTHING',
    },
    web_blacklist: {
        columns: { ip: 'ip', reason: 'reason' },
        conflict: '(ip) DO NOTHING',
    },
    web_file_uploads: {
        columns: { name: 'name', ip: 'ip', time: 'time' },
        dedupeTable: true,
    },
    web_redirects: {
        columns: { id: 'id', name: 'name', target: 'target' },
        conflict: '(id) DO NOTHING',
        sequence: 'web_redirects',
    },
    web_requests: {
        columns: { id: 'id', url: 'url', ip: 'ip', time: 'time' },
        conflict: '(id) DO NOTHING',
        sequence: 'web_requests',
    },
    web_sessions: {
        columns: {
            session_id: 'session_id',
            discord_id: 'discord_id',
            discord_tag: 'discord_tag',
            discord_avatar_hash: 'discord_avatar_hash',
            created: 'created',
        },
        conflict: '(session_id) DO NOTHING',
    },
};

function parseInsertStatements(sql) {
    const results = [];
    let i = 0;
    const len = sql.length;

    while (i < len) {
        const idx = sql.indexOf('INSERT INTO `', i);
        if (idx === -1) break;

        let p = idx + 'INSERT INTO `'.length;
        const tableEnd = sql.indexOf('`', p);
        const table = sql.slice(p, tableEnd);
        p = tableEnd + 1;

        // Parse column list
        const colOpen = sql.indexOf('(', p);
        const colClose = sql.indexOf(')', colOpen);
        const rawCols = sql
            .slice(colOpen + 1, colClose)
            .split(',')
            .map((c) => c.trim().replace(/^`|`$/g, ''));
        p = colClose + 1;

        const valuesIdx = sql.indexOf('VALUES', p);
        p = valuesIdx + 'VALUES'.length;

        const rows = [];
        while (p < len) {
            while (p < len && /[\s,]/.test(sql[p])) p++;
            if (sql[p] === ';') {
                p++;
                break;
            }
            if (sql[p] !== '(') {
                throw new Error(`Unexpected char '${sql[p]}' while parsing INSERT for ${table} at index ${p}`);
            }
            p++; // skip '('

            const row = [];
            while (p < len) {
                while (p < len && /\s/.test(sql[p])) p++;
                if (sql[p] === "'") {
                    p++; // skip opening quote
                    let val = '';
                    while (p < len) {
                        const ch = sql[p];
                        if (ch === '\\') {
                            const next = sql[p + 1];
                            if (next === 'n') val += '\n';
                            else if (next === 'r') val += '\r';
                            else if (next === 't') val += '\t';
                            else if (next === '0') val += '\0';
                            else if (next === 'Z') val += '\x1a';
                            else val += next;
                            p += 2;
                        } else if (ch === "'" && sql[p + 1] === "'") {
                            val += "'";
                            p += 2;
                        } else if (ch === "'") {
                            p++; // skip closing quote
                            break;
                        } else {
                            val += ch;
                            p++;
                        }
                    }
                    row.push(val);
                } else {
                    let token = '';
                    while (p < len && sql[p] !== ',' && sql[p] !== ')') {
                        token += sql[p];
                        p++;
                    }
                    token = token.trim();
                    if (token.toUpperCase() === 'NULL') {
                        row.push(null);
                    } else if (/^-?\d+(\.\d+)?$/.test(token)) {
                        row.push(Number(token));
                    } else {
                        row.push(token);
                    }
                }

                while (p < len && /\s/.test(sql[p])) p++;
                if (sql[p] === ',') {
                    p++;
                    continue;
                }
                if (sql[p] === ')') {
                    p++;
                    break;
                }
            }
            rows.push(row);
        }

        results.push({ table, columns: rawCols, rows });
        i = p;
    }

    return results;
}

async function importBackup(sqlFile) {
    console.log(`Reading MySQL dump: ${sqlFile}`);
    const sql = fs.readFileSync(sqlFile, 'utf8');
    await db.initSchema();

    const statements = parseInsertStatements(sql);
    console.log(`Parsed ${statements.length} INSERT statements.`);

    const totals = {};
    const existingUploads = new Set(
        (await db.query('SELECT name FROM web_file_uploads')).rows.map((r) => r.name)
    );

    const BATCH_SIZE = 200;

    for (const stmt of statements) {
        const spec = TABLE_SPECS[stmt.table];
        if (!spec) {
            console.log(`Skipping unmapped table: ${stmt.table}`);
            continue;
        }

        const mappedCols = stmt.columns.map((c) => spec.columns[c]).filter(Boolean);
        const colIndices = stmt.columns
            .map((c, idx) => (spec.columns[c] ? idx : -1))
            .filter((idx) => idx !== -1);

        const filteredRows = spec.dedupeTable
            ? stmt.rows.filter((r) => {
                  const nameIdx = stmt.columns.indexOf('name');
                  const name = r[nameIdx];
                  if (existingUploads.has(name)) return false;
                  existingUploads.add(name);
                  return true;
              })
            : stmt.rows;

        if (filteredRows.length === 0) continue;

        let inserted = 0;
        for (let start = 0; start < filteredRows.length; start += BATCH_SIZE) {
            const chunk = filteredRows.slice(start, start + BATCH_SIZE);
            const params = [];
            const valueTuples = [];

            for (const row of chunk) {
                const placeholders = [];
                for (let k = 0; k < colIndices.length; k++) {
                    const mysqlCol = stmt.columns[colIndices[k]];
                    let val = row[colIndices[k]];

                    if (spec.booleans && spec.booleans.includes(mysqlCol)) {
                        val = val === null ? null : Boolean(Number(val));
                    } else if (spec.jsonCols && spec.jsonCols.includes(mysqlCol)) {
                        if (val !== null && typeof val === 'string') {
                            try {
                                JSON.parse(val);
                            } catch {
                                val = JSON.stringify({ raw: val });
                            }
                        }
                    } else if (val === '0000-00-00 00:00:00') {
                        val = null;
                    }

                    // Lowercase custom command names for consistent unique keys
                    if (stmt.table === 'commands' && mysqlCol === 'command' && typeof val === 'string') {
                        val = val.toLowerCase();
                    }

                    params.push(val);
                    placeholders.push(`$${params.length}`);
                }
                valueTuples.push(`(${placeholders.join(', ')})`);
            }

            const conflictClause = spec.conflict ? `ON CONFLICT ${spec.conflict}` : '';
            const insertSql = `INSERT INTO ${stmt.table} (${mappedCols.join(', ')}) VALUES ${valueTuples.join(', ')} ${conflictClause}`;
            const res = await db.query(insertSql, params);
            inserted += res.rowCount;
        }

        totals[stmt.table] = (totals[stmt.table] || 0) + inserted;
    }

    // Sync all SERIAL sequences
    const seqTables = ['log', 'premium', 'stats', 'web_file_uploads', 'web_redirects', 'web_requests'];
    for (const t of seqTables) {
        await db.query(
            `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 1), (SELECT COUNT(*) > 0 FROM ${t}))`,
            [t]
        );
    }

    console.log('\nImport complete (newly inserted rows):');
    for (const t of Object.keys(TABLE_SPECS)) {
        const countRes = await db.query(`SELECT COUNT(*)::int AS c FROM ${t}`);
        console.log(`  ${t.padEnd(18)} inserted=${String(totals[t] || 0).padStart(5)}  total_in_pg=${countRes.rows[0].c}`);
    }
}

(async () => {
    const fileArg = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_BACKUP;
    try {
        await importBackup(fileArg);
    } catch (err) {
        console.error('Import failed:', err);
        process.exitCode = 1;
    } finally {
        await db.close();
    }
})();
