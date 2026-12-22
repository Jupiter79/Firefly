'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed, formatDuration } = require('../utils/discord');

async function buildStatsEmbed(createdTimestamp, ctx) {
    const { client, db, config } = ctx;
    const [commandsCount, customCount, ownerUser] = await Promise.all([
        db.log.countCommands(),
        db.commands.countAll(),
        client.users.fetch(config.owner).catch(() => null),
    ]);

    const thousand =
        Math.round((((client.guilds.cache.size / 1000) * 100) + Number.EPSILON) * 100) / 100;
    const uptimeParts = formatDuration(client.uptime || 0);

    return createEmbed({
        title: 'Bot statistics and information',
        color: 0xffff00,
        timestamp: true,
        footer: {
            text: "The owner is the only person allowed to eval code.\nOP's have access to all commands regardless of server roles.",
        },
    }).addFields(
        { name: 'Owner', value: `\`${ownerUser ? ownerUser.tag : config.owner}\``, inline: true },
        { name: 'Commands', value: `\`${client.commands.size}\``, inline: true },
        { name: 'Custom commands', value: `\`${customCount}\``, inline: true },
        { name: 'Ping', value: `\`${Date.now() - createdTimestamp}ms\``, inline: true },
        { name: 'Current servers', value: `\`${client.guilds.cache.size} (${thousand}% of 1000)\``, inline: true },
        { name: 'Logged users', value: `\`${client.users.cache.size}\``, inline: true },
        { name: 'Executed commands', value: `\`${commandsCount}\``, inline: true },
        { name: 'Uptime', value: `\`${uptimeParts.length ? uptimeParts.join(', ') : 'Just started'}\``, inline: true },
        { name: 'Database', value: '`PostgreSQL`', inline: true },
        { name: 'Version', value: `\`${config.version}\`` }
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('Sends bot statistics and information'),
    help: {
        name: 'stats',
        description: 'Sends the bot stats and information',
        permission: 'None',
        category: 'Bot',
        usage: 'stats',
    },
    async execute(interaction, ctx) {
        const embed = await buildStatsEmbed(interaction.createdTimestamp, ctx);
        await interaction.reply({ embeds: [embed] });
    },
    async run(message, args, ctx) {
        const embed = await buildStatsEmbed(message.createdTimestamp, ctx);
        await message.reply({ embeds: [embed] });
    },
};
