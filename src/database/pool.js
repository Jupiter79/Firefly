'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Pool, types } = require('pg');
const config = require('../config');

// Parse INT8/BIGINT (OID 20) as JS numbers for counts and XP points.
// Discord IDs are stored as VARCHAR(30) so they remain exact strings.
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));

const pool = new Pool({
    connectionString: config.database.connectionString,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
    console.error('[PostgreSQL] Unexpected idle client error:', err.message);
});

async function query(text, params = []) {
    return pool.query(text, params);
}

async function withTransaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function initSchema() {
    const schemaPath = path.join(__dirname, '..', '..', 'db', 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(sql);
}

async function close() {
    await pool.end();
}

module.exports = {
    pool,
    query,
    withTransaction,
    initSchema,
    close,
};
