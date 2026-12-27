'use strict';

const { Api: TopggApi } = require('@top-gg/sdk');

const DB_INTERVAL_MS = 1000 * 60 * 60 * 6;
const TOPGG_INTERVAL_MS = 1000 * 60 * 30;
const TOPGG_MIN_GAP_MS = 1000 * 60;

function createStatsService(client) {
    let dbInterval = null;
    let topggInterval = null;
    let topggDebounce = null;
    let lastTopggPostAt = 0;
    let lastPostedCount = null;

    const token = client.config?.apis?.topggApiToken || '';
    const topggApi = token ? new TopggApi(token) : null;

    async function postTopggStats({ force = false } = {}) {
        if (!topggApi || process.env.DISABLE_TOPGG_POST === '1') {
            return { ok: false, skipped: true };
        }

        const serverCount = client.guilds.cache.size;
        const shardCount = client.shard?.count || 1;
        if (serverCount <= 0) {
            return { ok: false, skipped: true };
        }

        if (!force && lastPostedCount === serverCount && Date.now() - lastTopggPostAt < TOPGG_INTERVAL_MS) {
            return { ok: false, skipped: true };
        }

        try {
            await topggApi.postStats({ serverCount, shardCount });
            lastTopggPostAt = Date.now();
            lastPostedCount = serverCount;
            console.log(`[Top.gg] Posted server count: ${serverCount} (shards: ${shardCount})`);
            await client.loggerService?.logEvent(6, `[Top.gg] Posted server count: ${serverCount}`).catch(() => null);
            return { ok: true, serverCount, shardCount };
        } catch (err) {
            console.error(`[Top.gg] Failed to post stats: ${err.message}`);
            return { ok: false, error: err.message };
        }
    }

    function scheduleTopggPost() {
        if (!topggApi || process.env.DISABLE_TOPGG_POST === '1') return;

        const elapsed = Date.now() - lastTopggPostAt;
        if (elapsed >= TOPGG_MIN_GAP_MS) {
            if (topggDebounce) {
                clearTimeout(topggDebounce);
                topggDebounce = null;
            }
            postTopggStats();
        } else if (!topggDebounce) {
            topggDebounce = setTimeout(() => {
                topggDebounce = null;
                postTopggStats();
            }, TOPGG_MIN_GAP_MS - elapsed);
            if (typeof topggDebounce.unref === 'function') topggDebounce.unref();
        }
    }

    async function recordGuildCount() {
        try {
            await client.db.stats.add(client.guilds.cache.size);
        } catch (err) {
            console.error('[Stats] Failed to record guild count:', err.message);
        }
        scheduleTopggPost();
    }

    function start() {
        recordGuildCount();
        dbInterval = setInterval(recordGuildCount, DB_INTERVAL_MS);
        if (typeof dbInterval.unref === 'function') dbInterval.unref();
        topggInterval = setInterval(() => postTopggStats({ force: true }), TOPGG_INTERVAL_MS);
        if (typeof topggInterval.unref === 'function') topggInterval.unref();
    }

    function stop() {
        if (dbInterval) {
            clearInterval(dbInterval);
            dbInterval = null;
        }
        if (topggInterval) {
            clearInterval(topggInterval);
            topggInterval = null;
        }
        if (topggDebounce) {
            clearTimeout(topggDebounce);
            topggDebounce = null;
        }
    }

    return { recordGuildCount, postTopggStats, start, stop };
}

module.exports = createStatsService;
