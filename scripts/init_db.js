'use strict';

const db = require('../src/database/pool');

(async () => {
    try {
        await db.initSchema();
        console.log('PostgreSQL schema initialized successfully.');
    } catch (err) {
        console.error('Failed to initialize PostgreSQL schema:', err);
        process.exitCode = 1;
    } finally {
        await db.close();
    }
})();
