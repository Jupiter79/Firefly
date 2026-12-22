'use strict';

function createStatsService(client) {
    let interval = null;

    async function recordGuildCount() {
        try {
            await client.db.stats.add(client.guilds.cache.size);
        } catch (err) {
            console.error('[Stats] Failed to record guild count:', err.message);
        }
    }

    function start() {
        recordGuildCount();
        interval = setInterval(recordGuildCount, 1000 * 60 * 60 * 6);
        if (typeof interval.unref === 'function') interval.unref();
    }

    function stop() {
        if (interval) {
            clearInterval(interval);
            interval = null;
        }
    }

    return { recordGuildCount, start, stop };
}

module.exports = createStatsService;
