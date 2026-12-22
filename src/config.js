'use strict';

require('dotenv').config({ quiet: true });
const raw = require('../config.json');

const parseBool = (val) => {
    if (val === undefined || val === null || val === '') return undefined;
    return ['1', 'true', 'yes', 'on'].includes(String(val).toLowerCase());
};

const webPort = Number(process.env.WEB_PORT || 8080);
const panelPort = Number(process.env.PANEL_PORT || 8081);
const webBaseUrl = (process.env.WEB_BASE_URL || `http://localhost:${webPort}`).replace(/\/+$/, '');
const webPanelUrl = (process.env.WEB_PANEL_URL || `http://localhost:${panelPort}`).replace(/\/+$/, '');
const webUploadUrl = (process.env.WEB_UPLOAD_URL || `${webBaseUrl}/u`).replace(/\/+$/, '');

const config = {
    ...raw,
    discord: {
        ...raw.discord,
        token: process.env.BOT_TOKEN || '',
        clientId: process.env.CLIENT_ID || raw.discord.clientId,
        secret: process.env.DISCORD_CLIENT_SECRET || '',
        enableGuildMembersIntent: parseBool(process.env.ENABLE_GUILD_MEMBERS_INTENT),
        enableMessageContentIntent: parseBool(process.env.ENABLE_MESSAGE_CONTENT_INTENT),
    },
    database: {
        connectionString:
            process.env.DATABASE_URL ||
            `postgresql://${encodeURIComponent(process.env.POSTGRES_USER || 'firefly')}:${encodeURIComponent(process.env.POSTGRES_PASSWORD || 'firefly_pg_password')}@127.0.0.1:${process.env.POSTGRES_PORT || 5432}/${process.env.POSTGRES_DB || 'firefly'}`,
    },
    web: {
        enabled: parseBool(process.env.WEB_ENABLED) !== false,
        port: webPort,
        panelPort,
        baseUrl: webBaseUrl,
        panelUrl: webPanelUrl,
        uploadUrl: webUploadUrl,
        localPanelAutoLogin: parseBool(process.env.LOCAL_PANEL_AUTO_LOGIN) !== false,
        githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET || '',
    },
    logger: {
        guildId: process.env.LOGGER_GUILD || '',
        channelId: process.env.LOGGER_CHANNEL || '',
    },
    apis: {
        hostio: process.env.HOSTIO_API_KEY || raw.apis.hostio,
        openweather: process.env.OPENWEATHER_API_KEY || raw.apis.openweather,
        topgg: process.env.TOPGG_WEBHOOK_SECRET || raw.apis.topgg,
        watch2gether: process.env.WATCH2GETHER_API_KEY || raw.apis.watch2gether,
    },
    test: {
        guildId: process.env.TEST_GUILD_ID || '787840495292383282',
        channelId: process.env.TEST_CHANNEL_ID || '1058490308788240484',
    },
};

module.exports = config;
