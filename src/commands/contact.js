'use strict';

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('contact')
        .setDescription('Sends the invite link for the support server'),
    help: {
        name: 'contact',
        description: 'Sends the invite link for the support server',
        permission: 'None',
        category: 'Bot',
        usage: 'contact',
    },
    async execute(interaction, ctx) {
        await interaction.reply(
            `To contact us, please join our support server:\n${ctx.config.supportServerURL}`
        );
    },
    async run(message, args, ctx) {
        await message.channel.send(
            `To contact us, please join our support server:\n${ctx.config.supportServerURL}`
        );
    },
};
