'use strict';

const { Events } = require('discord.js');

module.exports = {
    name: Events.GuildDelete,
    async execute(guild, client) {
        await client.loggerService.logEvent(
            6,
            `(-) Left server: ${guild.name || guild.id} (${guild.id})`,
            Date.now()
        );
        await client.statsService.recordGuildCount();
    },
};
