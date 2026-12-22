'use strict';

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('test')
        .setDescription('Test command for development purposes (OP only)'),
    help: {
        name: 'test',
        description: 'Test command for development purposes',
        permission: 'OP',
        category: null,
        usage: 'test',
    },
    async execute(interaction) {
        await interaction.reply('Ding Dong');
    },
    async run(message) {
        await message.channel.send('Ding Dong');
    },
};
