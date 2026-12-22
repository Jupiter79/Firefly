'use strict';

const { Events, ActivityType } = require('discord.js');
const colors = require('../utils/colors');

const ACTIVITY_TYPE_MAP = {
    PLAYING: ActivityType.Playing,
    STREAMING: ActivityType.Streaming,
    LISTENING: ActivityType.Listening,
    WATCHING: ActivityType.Watching,
    COMPETING: ActivityType.Competing,
};

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        const presence = client.config.discord.presence || {};
        client.user.setActivity(presence.name || 'Firefly Bot', {
            type: ACTIVITY_TYPE_MAP[String(presence.type || 'PLAYING').toUpperCase()] ?? ActivityType.Playing,
        });

        // Ensure all current guilds exist in PostgreSQL
        for (const guild of client.guilds.cache.values()) {
            await client.db.guilds.ensure(guild.id, client.config.defaultPrefix || '$');
        }

        // Start web server + Socket.IO if enabled
        if (client.config.web.enabled && !client.webServer) {
            const startWebServer = require('../web/server');
            client.webServer = await startWebServer(client);
        }

        client.statsService.start();
        client.schedulerService.start();
        await client.reactionRolesService.loadAll();

        await client.loggerService.logEvent(
            6,
            `[System] Bot started as ${client.user.tag} (${client.guilds.cache.size} guilds, ${client.commands.size} commands)`
        );

        console.log(
            colors.green('Bot started successfully!\n') +
                colors.red('Logged in as: ') +
                colors.yellow(client.user.tag) +
                colors.gray(` (${client.guilds.cache.size} guilds, ${client.commands.size} commands)`)
        );
    },
};
