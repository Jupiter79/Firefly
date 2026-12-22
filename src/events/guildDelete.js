'use strict';

const { Events } = require('discord.js');

module.exports = {
    name: Events.GuildDelete,
    async execute(guild, client) {
        await client.loggerService.logEvent(6, `(-) ${guild.name || guild.id}`, Date.now());
        await client.statsService.recordGuildCount();
    },
};
