'use strict';

const { query, withTransaction, initSchema, close, pool } = require('./pool');

function makeId(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < length; i++) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

class CachedTable {
    constructor(tableName, orderBy = null, cacheTimeMs = 60_000, cacheAfterModify = true) {
        this.tableName = tableName;
        this.orderBy = orderBy;
        this.cacheTimeMs = cacheTimeMs;
        this.cacheAfterModify = cacheAfterModify;
        this.rows = [];
        this._timer = null;
    }

    async cacheRows(automatic = false) {
        if (!automatic && !this.cacheAfterModify) return;
        const sql = this.orderBy
            ? `SELECT * FROM ${this.tableName} ORDER BY ${this.orderBy}`
            : `SELECT * FROM ${this.tableName}`;
        const res = await query(sql);
        this.rows = res.rows;
    }

    async init() {
        await this.cacheRows(true);
        if (this.cacheTimeMs > 0 && !this._timer) {
            this._timer = setInterval(() => {
                this.cacheRows(true).catch((err) => {
                    console.error(`[DB Cache] Failed refreshing ${this.tableName}:`, err.message);
                });
            }, this.cacheTimeMs);
            if (typeof this._timer.unref === 'function') this._timer.unref();
        }
    }

    stop() {
        if (this._timer) {
            clearInterval(this._timer);
            this._timer = null;
        }
    }

    get() {
        return this.rows;
    }

    find(column, value) {
        return this.rows.find((row) => row[column] == value);
    }

    includes(column, value) {
        return this.find(column, value) != null;
    }
}

class BansRepo extends CachedTable {
    async list() {
        const res = await query('SELECT * FROM bans ORDER BY time DESC');
        return res.rows;
    }

    async getByUserId(userId) {
        const res = await query('SELECT * FROM bans WHERE user_id = $1', [userId]);
        return res.rows[0] || null;
    }

    async add(userId, moderatorId, reason, permanent = false) {
        try {
            const res = await query(
                `INSERT INTO bans (user_id, moderator_id, reason, permanent)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [userId, moderatorId, reason, Boolean(permanent)]
            );
            await this.cacheRows();
            return { ok: true, row: res.rows[0] };
        } catch (err) {
            if (err.code === '23505') return { ok: false, duplicate: true };
            throw err;
        }
    }

    async remove(userId, { onlyNonPermanent = false } = {}) {
        const sql = onlyNonPermanent
            ? 'DELETE FROM bans WHERE user_id = $1 AND permanent = FALSE'
            : 'DELETE FROM bans WHERE user_id = $1';
        const res = await query(sql, [userId]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }

    isBanned(userId) {
        return this.includes('user_id', userId);
    }
}

class CommandsRepo extends CachedTable {
    async listByGuild(guildId) {
        const res = await query(
            'SELECT * FROM commands WHERE guild_id = $1 ORDER BY command ASC',
            [guildId]
        );
        return res.rows;
    }

    async getOne(guildId, command) {
        const res = await query(
            'SELECT * FROM commands WHERE guild_id = $1 AND LOWER(command) = LOWER($2)',
            [guildId, command]
        );
        return res.rows[0] || null;
    }

    async countByGuild(guildId) {
        const res = await query(
            'SELECT COUNT(*)::int AS count FROM commands WHERE guild_id = $1',
            [guildId]
        );
        return res.rows[0].count;
    }

    async countAll() {
        const res = await query('SELECT COUNT(*)::int AS count FROM commands');
        return res.rows[0].count;
    }

    async create(guildId, command, response) {
        const cmd = command.toLowerCase();
        const existing = await this.getOne(guildId, cmd);
        if (existing) return { ok: false, exists: true };
        const res = await query(
            `INSERT INTO commands (guild_id, command, response)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [guildId, cmd, response]
        );
        await this.cacheRows();
        return { ok: true, row: res.rows[0] };
    }

    async update(guildId, command, response) {
        const res = await query(
            `UPDATE commands SET response = $1
             WHERE guild_id = $2 AND LOWER(command) = LOWER($3)
             RETURNING *`,
            [response, guildId, command]
        );
        if (res.rowCount > 0) await this.cacheRows();
        return res.rows[0] || null;
    }

    async delete(guildId, command) {
        const res = await query(
            'DELETE FROM commands WHERE guild_id = $1 AND LOWER(command) = LOWER($2)',
            [guildId, command]
        );
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }
}

class EmbedCreationsRepo extends CachedTable {
    async listAll() {
        const res = await query('SELECT * FROM embed_creations ORDER BY time DESC');
        return res.rows;
    }

    async getByKey(key) {
        const res = await query('SELECT * FROM embed_creations WHERE creation_key = $1', [key]);
        return res.rows[0] || null;
    }

    async create(userId, guildId, channelId) {
        const key = makeId(25);
        const res = await query(
            `INSERT INTO embed_creations (creation_key, user_id, guild_id, channel_id)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [key, userId, guildId, channelId]
        );
        await this.cacheRows();
        return res.rows[0];
    }

    async markSent(key, sentData) {
        const res = await query(
            `UPDATE embed_creations
             SET sent = TRUE, sent_time = NOW(), sent_data = $2::jsonb
             WHERE creation_key = $1
             RETURNING *`,
            [key, JSON.stringify(sentData)]
        );
        if (res.rowCount > 0) await this.cacheRows();
        return res.rows[0] || null;
    }

    async invalidate(key) {
        const res = await query('DELETE FROM embed_creations WHERE creation_key = $1', [key]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }
}

class GuildsRepo extends CachedTable {
    async listAll() {
        const res = await query('SELECT * FROM guilds');
        return res.rows;
    }

    async countAll() {
        const res = await query('SELECT COUNT(*)::int AS count FROM guilds');
        return res.rows[0].count;
    }

    async getById(guildId) {
        const res = await query('SELECT * FROM guilds WHERE id = $1', [guildId]);
        return res.rows[0] || null;
    }

    async ensure(guildId, defaultPrefix = '$') {
        const existing = await this.getById(guildId);
        if (existing) return { guild: existing, created: false };
        const res = await query(
            `INSERT INTO guilds (id, prefix)
             VALUES ($1, $2)
             ON CONFLICT (id) DO NOTHING
             RETURNING *`,
            [guildId, defaultPrefix]
        );
        await this.cacheRows();
        if (res.rows[0]) return { guild: res.rows[0], created: true };
        const retry = await this.getById(guildId);
        return { guild: retry, created: false };
    }

    async setConfig(guildId, property, value) {
        const allowedColumns = {
            prefix: 'prefix',
            welcomeChannel: 'welcome_channel',
            welcome_channel: 'welcome_channel',
            autorole: 'autorole',
            modlog: 'modlog',
            premium: 'premium',
            language: 'language',
            countingChannel: 'counting_channel',
            counting_channel: 'counting_channel',
            countingLastUser: 'counting_last_user',
            counting_last_user: 'counting_last_user',
            countingLastNumber: 'counting_last_number',
            counting_last_number: 'counting_last_number',
        };
        const col = allowedColumns[property];
        if (!col) throw new Error(`Unsupported guild config property: ${property}`);
        const res = await query(
            `UPDATE guilds SET ${col} = $1 WHERE id = $2 RETURNING *`,
            [value, guildId]
        );
        if (res.rowCount > 0) await this.cacheRows();
        return res.rows[0] || null;
    }

    async updateCounting(guildId, userId, number) {
        const res = await query(
            `UPDATE guilds
             SET counting_last_user = $1, counting_last_number = $2
             WHERE id = $3
             RETURNING *`,
            [userId, number, guildId]
        );
        if (res.rowCount > 0) await this.cacheRows();
        return res.rows[0] || null;
    }

    async resetCounting(guildId, clearChannel = false) {
        const sql = clearChannel
            ? `UPDATE guilds SET counting_channel = NULL, counting_last_user = NULL, counting_last_number = 0 WHERE id = $1 RETURNING *`
            : `UPDATE guilds SET counting_last_user = NULL, counting_last_number = 0 WHERE id = $1 RETURNING *`;
        const res = await query(sql, [guildId]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rows[0] || null;
    }

    async delete(guildId) {
        const res = await query('DELETE FROM guilds WHERE id = $1', [guildId]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }
}

class LevelRepo extends CachedTable {
    async getPoints(guildId, userId) {
        const res = await query(
            'SELECT points FROM level WHERE guild_id = $1 AND user_id = $2',
            [guildId, userId]
        );
        return res.rows[0] ? Number(res.rows[0].points) : 0;
    }

    async getTop(guildId, limit = 10) {
        const res = await query(
            `SELECT user_id, points FROM level
             WHERE guild_id = $1
             ORDER BY points DESC
             LIMIT $2`,
            [guildId, limit]
        );
        return res.rows;
    }

    async addPoints(guildId, userId, points) {
        const res = await query(
            `INSERT INTO level (guild_id, user_id, points)
             VALUES ($1, $2, $3)
             ON CONFLICT (guild_id, user_id)
             DO UPDATE SET points = level.points + EXCLUDED.points
             RETURNING points`,
            [guildId, userId, points]
        );
        return Number(res.rows[0].points);
    }

    async deleteEntry(guildId, userId) {
        const res = await query(
            'DELETE FROM level WHERE guild_id = $1 AND user_id = $2',
            [guildId, userId]
        );
        return res.rowCount > 0;
    }
}

class LogRepo extends CachedTable {
    async listAll(limit = 500) {
        const res = await query(
            'SELECT id, code, msg, timestamp FROM log ORDER BY id DESC LIMIT $1',
            [limit]
        );
        return res.rows.reverse();
    }

    async countCommands() {
        const res = await query('SELECT COUNT(*)::int AS count FROM log WHERE code = 1');
        return res.rows[0].count;
    }

    async countAll() {
        const res = await query('SELECT COUNT(*)::int AS count FROM log');
        return res.rows[0].count;
    }

    async add(code, msg, timestamp = new Date()) {
        const res = await query(
            `INSERT INTO log (code, msg, timestamp)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [code, String(msg), timestamp instanceof Date ? timestamp : new Date(timestamp)]
        );
        return res.rows[0];
    }

    async deleteById(id) {
        const res = await query('DELETE FROM log WHERE id = $1', [id]);
        return res.rowCount > 0;
    }
}

class PremiumRepo extends CachedTable {
    async listTokens() {
        const res = await query('SELECT id, token FROM premium ORDER BY id ASC');
        return res.rows;
    }

    async generateTokens(count = 10) {
        const created = [];
        for (let i = 0; i < count; i++) {
            const token = makeId(15);
            const res = await query(
                `INSERT INTO premium (token) VALUES ($1)
                 ON CONFLICT (token) DO NOTHING
                 RETURNING id, token`,
                [token]
            );
            if (res.rows[0]) created.push(res.rows[0]);
        }
        return created;
    }

    async tokenExists(token) {
        const res = await query('SELECT id FROM premium WHERE token = $1', [token]);
        return res.rowCount > 0;
    }

    async deleteToken(token) {
        const res = await query('DELETE FROM premium WHERE token = $1', [token]);
        return res.rowCount > 0;
    }

    async redeemToken(guildId, token) {
        return withTransaction(async (client) => {
            const del = await client.query(
                'DELETE FROM premium WHERE token = $1 RETURNING id',
                [token]
            );
            if (del.rowCount === 0) return false;
            await client.query('UPDATE guilds SET premium = TRUE WHERE id = $1', [guildId]);
            return true;
        });
    }
}

class ReactionRolesRepo extends CachedTable {
    async listAll() {
        const res = await query('SELECT * FROM reaction_roles');
        return res.rows;
    }

    async listByGuild(guildId) {
        const res = await query('SELECT * FROM reaction_roles WHERE guild_id = $1', [guildId]);
        return res.rows;
    }

    async getByMessageId(messageId) {
        const res = await query('SELECT * FROM reaction_roles WHERE message_id = $1', [messageId]);
        return res.rows[0] || null;
    }

    async create(messageId, guildId, channelId, roleId) {
        const res = await query(
            `INSERT INTO reaction_roles (message_id, guild_id, channel_id, role_id)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [messageId, guildId, channelId, roleId]
        );
        await this.cacheRows();
        return res.rows[0];
    }

    async delete(messageId) {
        const res = await query('DELETE FROM reaction_roles WHERE message_id = $1', [messageId]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }
}

class StatsRepo extends CachedTable {
    async listAll() {
        const res = await query(
            'SELECT id, timestamp, guild_count AS "guildCount" FROM stats ORDER BY id ASC'
        );
        return res.rows;
    }

    async add(guildCount) {
        const res = await query(
            `INSERT INTO stats (timestamp, guild_count)
             VALUES (NOW(), $1)
             RETURNING id, timestamp, guild_count AS "guildCount"`,
            [guildCount]
        );
        return res.rows[0];
    }

    async deleteById(id) {
        const res = await query('DELETE FROM stats WHERE id = $1', [id]);
        return res.rowCount > 0;
    }
}

class TeamRepo extends CachedTable {
    async listAll() {
        const res = await query('SELECT * FROM team');
        return res.rows;
    }

    async getByUserId(userId) {
        const res = await query('SELECT * FROM team WHERE user_id = $1', [userId]);
        return res.rows[0] || null;
    }

    async upsert(userId, note, rank) {
        const res = await query(
            `INSERT INTO team (user_id, note, rank)
             VALUES ($1, $2, $3)
             ON CONFLICT (user_id)
             DO UPDATE SET note = EXCLUDED.note, rank = EXCLUDED.rank
             RETURNING *`,
            [userId, note ?? '', rank]
        );
        await this.cacheRows();
        return res.rows[0];
    }

    async delete(userId) {
        const res = await query('DELETE FROM team WHERE user_id = $1', [userId]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }
}

class VotesRepo extends CachedTable {
    async getByUserId(userId) {
        const res = await query(
            'SELECT user_id, last_voted AS "lastVoted", vote_count AS "voteCount" FROM votes WHERE user_id = $1',
            [userId]
        );
        return res.rows[0] || null;
    }

    async top(limit = 10) {
        const res = await query(
            `SELECT user_id, last_voted AS "lastVoted", vote_count AS "voteCount"
             FROM votes
             ORDER BY vote_count DESC
             LIMIT $1`,
            [limit]
        );
        return res.rows;
    }

    async addVote(userId) {
        const res = await query(
            `INSERT INTO votes (user_id, last_voted, vote_count)
             VALUES ($1, NOW(), 1)
             ON CONFLICT (user_id)
             DO UPDATE SET last_voted = NOW(), vote_count = votes.vote_count + 1
             RETURNING user_id, last_voted AS "lastVoted", vote_count AS "voteCount"`,
            [userId]
        );
        return res.rows[0];
    }

    async delete(userId) {
        const res = await query('DELETE FROM votes WHERE user_id = $1', [userId]);
        return res.rowCount > 0;
    }
}

class WebBlacklistRepo extends CachedTable {
    async listAll() {
        const res = await query('SELECT * FROM web_blacklist ORDER BY ip ASC');
        return res.rows;
    }

    async add(ip, reason) {
        try {
            const res = await query(
                `INSERT INTO web_blacklist (ip, reason)
                 VALUES ($1, $2)
                 RETURNING *`,
                [ip, reason]
            );
            await this.cacheRows();
            return { ok: true, row: res.rows[0] };
        } catch (err) {
            if (err.code === '23505') return { ok: false, duplicate: true };
            throw err;
        }
    }

    async remove(ip) {
        const res = await query('DELETE FROM web_blacklist WHERE ip = $1', [ip]);
        if (res.rowCount > 0) await this.cacheRows();
        return res.rowCount > 0;
    }

    isBlacklisted(ip) {
        return this.includes('ip', ip);
    }
}

class WebFileUploadsRepo extends CachedTable {
    async add(name, ip) {
        const res = await query(
            `INSERT INTO web_file_uploads (name, ip)
             VALUES ($1, $2)
             RETURNING *`,
            [name, ip]
        );
        return res.rows[0];
    }

    async deleteByName(name) {
        const res = await query('DELETE FROM web_file_uploads WHERE name = $1', [name]);
        return res.rowCount > 0;
    }
}

class WebRedirectsRepo extends CachedTable {
    getTarget(name) {
        const row = this.find('name', name);
        return row ? row.target : null;
    }

    async upsert(name, target) {
        const res = await query(
            `INSERT INTO web_redirects (name, target)
             VALUES ($1, $2)
             ON CONFLICT (name) DO UPDATE SET target = EXCLUDED.target
             RETURNING *`,
            [name, target]
        );
        await this.cacheRows();
        return res.rows[0];
    }
}

class WebRequestsRepo extends CachedTable {
    async add(url, ip) {
        await query(
            'INSERT INTO web_requests (url, ip, time) VALUES ($1, $2, NOW())',
            [url, ip]
        );
    }

    async summaryByIp(limit = 500) {
        const res = await query(
            `SELECT ip, COUNT(*)::int AS requests
             FROM web_requests
             GROUP BY ip
             ORDER BY requests DESC
             LIMIT $1`,
            [limit]
        );
        return res.rows;
    }

    async visitsByIp(ip, limit = 500) {
        const res = await query(
            `SELECT url, COUNT(*)::int AS times_visited
             FROM web_requests
             WHERE ip LIKE '%' || $1 || '%'
             GROUP BY url
             ORDER BY times_visited DESC
             LIMIT $2`,
            [ip, limit]
        );
        return res.rows;
    }
}

class WebSessionsRepo extends CachedTable {
    async getById(sessionId) {
        const res = await query('SELECT * FROM web_sessions WHERE session_id = $1', [sessionId]);
        return res.rows[0] || null;
    }

    async create(discordId, discordTag, discordAvatarHash = null) {
        const sessionId = makeId(50);
        const res = await query(
            `INSERT INTO web_sessions (session_id, discord_id, discord_tag, discord_avatar_hash)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [sessionId, discordId, discordTag, discordAvatarHash]
        );
        return res.rows[0];
    }

    async delete(sessionId) {
        const res = await query('DELETE FROM web_sessions WHERE session_id = $1', [sessionId]);
        return res.rowCount > 0;
    }

    async deleteAll() {
        const res = await query('DELETE FROM web_sessions');
        return res.rowCount;
    }
}

function createDatabase() {
    const tables = {
        bans: new BansRepo('bans', null, 60_000, true),
        commands: new CommandsRepo('commands', null, 60_000, true),
        embed_creations: new EmbedCreationsRepo('embed_creations', 'time DESC', 60_000, true),
        guilds: new GuildsRepo('guilds', null, 60_000, true),
        level: new LevelRepo('level', null, 60_000, false),
        log: new LogRepo('log', 'id DESC', 600_000, false),
        premium: new PremiumRepo('premium', 'id ASC', 60_000, false),
        reaction_roles: new ReactionRolesRepo('reaction_roles', null, 60_000, true),
        stats: new StatsRepo('stats', 'id ASC', 60_000, false),
        team: new TeamRepo('team', null, 60_000, true),
        votes: new VotesRepo('votes', 'vote_count DESC', 60_000, false),
        web_blacklist: new WebBlacklistRepo('web_blacklist', null, 60_000, true),
        web_file_uploads: new WebFileUploadsRepo('web_file_uploads', null, 600_000, false),
        web_redirects: new WebRedirectsRepo('web_redirects', 'id ASC', 60_000, true),
        web_requests: new WebRequestsRepo('web_requests', null, 0, false),
        web_sessions: new WebSessionsRepo('web_sessions', null, 0, false),
    };

    return {
        pool,
        query,
        withTransaction,
        initSchema,
        close,
        tables,
        // Clean camelCase aliases for application code
        bans: tables.bans,
        commands: tables.commands,
        embedCreations: tables.embed_creations,
        guilds: tables.guilds,
        level: tables.level,
        log: tables.log,
        premium: tables.premium,
        reactionRoles: tables.reaction_roles,
        stats: tables.stats,
        team: tables.team,
        votes: tables.votes,
        webBlacklist: tables.web_blacklist,
        webFileUploads: tables.web_file_uploads,
        webRedirects: tables.web_redirects,
        webRequests: tables.web_requests,
        webSessions: tables.web_sessions,
        async loadTables() {
            await initSchema();
            // Only cache compact, hot-path tables (never dump tens of thousands of web_requests into RAM)
            await Promise.all([
                tables.bans.init(),
                tables.guilds.init(),
                tables.reaction_roles.init(),
                tables.team.init(),
                tables.web_blacklist.init(),
                tables.web_redirects.init(),
            ]);
        },
        async reloadCache() {
            await Promise.all([
                tables.bans.cacheRows(true),
                tables.guilds.cacheRows(true),
                tables.reaction_roles.cacheRows(true),
                tables.team.cacheRows(true),
                tables.web_blacklist.cacheRows(true),
                tables.web_redirects.cacheRows(true),
            ]);
        },
        stopTimers() {
            Object.values(tables).forEach((t) => t.stop());
        },
    };
}

module.exports = createDatabase;
