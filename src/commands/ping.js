'use strict';

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Replies with Pong and bot latency'),
    help: {
        name: 'ping',
        description: 'Replies with Pong and bot latency',
        permission: 'None',
        category: 'Bot',
        usage: 'ping',
    },
    async execute(interaction, ctx) {
        const wsPing = Math.round(ctx.client.ws.ping);
        const rtt = Date.now() - interaction.createdTimestamp;
        await interaction.reply(`Pong! \`${rtt}ms\` (WebSocket: \`${wsPing}ms\`)`);
    },
    async run(message, args, ctx) {
        const wsPing = Math.round(ctx.client.ws.ping);
        const rtt = Date.now() - message.createdTimestamp;
        await message.reply(`Pong! \`${rtt}ms\` (WebSocket: \`${wsPing}ms\`)`);
    },
};
