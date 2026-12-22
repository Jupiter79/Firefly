'use strict';

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('upload')
        .setDescription('Get the link to easily upload images up to 50MB'),
    help: {
        name: 'upload',
        description: 'Easily upload images up to 50MB',
        permission: 'None',
        category: 'Utility',
        usage: 'upload',
    },
    async execute(interaction, ctx) {
        await interaction.reply(ctx.config.web.uploadUrl);
    },
    async run(message, args, ctx) {
        await message.channel.send(ctx.config.web.uploadUrl);
    },
};
