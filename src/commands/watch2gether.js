'use strict';

const { SlashCommandBuilder } = require('discord.js');

async function createRoom(apiKey) {
    try {
        const res = await fetch('https://api.w2g.tv/rooms/create.json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                w2g_api_key: apiKey,
                bg_color: '#121013',
            }),
            signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return 'Could not create a Watch2Gether room right now!';
        const data = await res.json();
        if (!data.streamkey) return 'Watch2Gether did not return a room key!';
        return `Room created!\nhttps://w2g.tv/rooms/${data.streamkey}`;
    } catch {
        return 'Failed to reach Watch2Gether API!';
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('watch2gether')
        .setDescription('Creates a Watch2Gether room'),
    help: {
        name: 'watch2gether',
        description: 'Creates a Watch2Gether room',
        permission: 'None',
        category: 'Fun',
        usage: 'watch2gether',
    },
    async execute(interaction, ctx) {
        await interaction.deferReply();
        const msg = await createRoom(ctx.config.apis.watch2gether);
        await interaction.editReply(msg);
    },
    async run(message, args, ctx) {
        const msg = await createRoom(ctx.config.apis.watch2gether);
        await message.reply(msg);
    },
};
