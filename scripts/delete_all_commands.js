'use strict';

const { REST, Routes } = require('discord.js');
const config = require('../src/config');

const deleteGuild = process.argv.includes('--guild');
const guildId = config.test.guildId;

const rest = new REST({ version: '10' }).setToken(config.discord.token);

(async () => {
    try {
        const route = deleteGuild
            ? Routes.applicationGuildCommands(config.discord.clientId, guildId)
            : Routes.applicationCommands(config.discord.clientId);
        await rest.put(route, { body: [] });
        console.log(`Successfully deleted all ${deleteGuild ? `guild (${guildId})` : 'global'} commands.`);
    } catch (err) {
        console.error('Failed to delete commands:', err);
        process.exitCode = 1;
    }
})();
