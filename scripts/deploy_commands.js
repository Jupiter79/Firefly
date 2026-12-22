'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');
const config = require('../src/config');
const Lang = require('../src/lang');

Lang.init();

const deployToGuild = process.argv.includes('--guild');
const guildIdArgIdx = process.argv.indexOf('--guild-id');
const guildId = guildIdArgIdx !== -1 ? process.argv[guildIdArgIdx + 1] : config.test.guildId;

const commandsPath = path.join(__dirname, '..', 'src', 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter((f) => f.endsWith('.js')).sort();
const commands = [];

for (const file of commandFiles) {
    const cmd = require(path.join(commandsPath, file));
    if (cmd.data && typeof cmd.data.toJSON === 'function') {
        commands.push(cmd.data.toJSON());
    }
}

const rest = new REST({ version: '10' }).setToken(config.discord.token);

(async () => {
    try {
        const route = deployToGuild
            ? Routes.applicationGuildCommands(config.discord.clientId, guildId)
            : Routes.applicationCommands(config.discord.clientId);

        const scopeLabel = deployToGuild ? `guild ${guildId}` : 'global';
        console.log(`Deploying ${commands.length} slash commands (${scopeLabel})...`);
        const data = await rest.put(route, { body: commands });
        console.log(`Successfully deployed ${data.length} slash commands (${scopeLabel}).`);
    } catch (err) {
        console.error('Failed to deploy slash commands:', err);
        process.exitCode = 1;
    }
})();
