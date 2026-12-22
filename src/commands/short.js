'use strict';

const { SlashCommandBuilder } = require('discord.js');

async function shortenUrl(url) {
    if (!url) return 'Please enter a URL!';
    try {
        const res = await fetch(
            `https://is.gd/create.php?format=simple&url=${encodeURIComponent(url)}`,
            { signal: AbortSignal.timeout(7000) }
        );
        const text = (await res.text()).trim();
        if (!res.ok || text.startsWith('Error:')) {
            return 'The URL you entered is not working!';
        }
        return text;
    } catch {
        return 'Failed to shorten URL right now. Please try again later!';
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('short')
        .setDescription('Shortens the entered URL via is.gd')
        .addStringOption((opt) => opt.setName('url').setDescription('URL to shorten').setRequired(true)),
    help: {
        name: 'short',
        description: 'Shortens the entered url',
        permission: 'None',
        category: 'Fun',
        usage: 'short <URL>',
    },
    async execute(interaction) {
        await interaction.deferReply();
        const result = await shortenUrl(interaction.options.getString('url', true));
        await interaction.editReply(result);
    },
    async run(message, args) {
        const result = await shortenUrl(args[0]);
        await message.reply(result);
    },
};
