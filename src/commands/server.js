'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, formatDuration, formatDateTime, truncate } = require('../utils/discord');

async function buildServerEmbed(guild) {
    const owner = await guild.fetchOwner().catch(() => null);
    const createdStr = `${formatDateTime(guild.createdAt)}\n(${formatDuration(Date.now() - guild.createdTimestamp).join(', ')} ago)`;

    const botsCollection = guild.members.cache.filter((m) => m.user.bot);
    const botsStr = botsCollection.map((m) => m.toString()).join(' ');
    const botsValue = botsStr && botsStr.length <= 1024 ? botsStr : String(botsCollection.size);

    let bansValue = '`<No perms to view>`';
    try {
        const bans = await guild.bans.fetch();
        bansValue = `\`${bans.size}\``;
    } catch {
        // missing ban perms
    }

    const rolesSorted = guild.roles.cache
        .filter((r) => r.name !== '@everyone')
        .sort((a, b) => b.position - a.position)
        .map((r) => r.toString())
        .join(' ');
    const rolesValue =
        rolesSorted && rolesSorted.length <= 1024
            ? rolesSorted
            : `\`${guild.roles.cache.size}\``;

    return createEmbed({
        author: { name: guild.name, iconURL: guild.iconURL() || undefined },
        color: 0xff0000,
        thumbnail: guild.iconURL({ size: 2048 }) || undefined,
        timestamp: true,
    }).addFields(
        { name: 'Owner', value: owner ? owner.toString() : 'Unknown', inline: true },
        { name: 'Security', value: `\`${guild.verificationLevel}\``, inline: true },
        { name: 'Created at', value: truncate(`\`${createdStr}\``, 1024) },
        { name: 'Members', value: `\`${guild.memberCount}\``, inline: true },
        { name: 'Channels', value: `\`${guild.channels.cache.size}\``, inline: true },
        { name: 'Bots', value: botsValue || '`0`', inline: true },
        { name: 'Bans', value: bansValue, inline: true },
        { name: 'Roles', value: rolesValue || '`None`' }
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('server')
        .setDescription('Displays stats and information about the Discord server')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false),
    help: {
        name: 'server',
        description: 'Displays stats and information about the discord server',
        permission: 'KICK_MEMBERS',
        category: 'Utility',
        usage: 'server',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.deferReply();
        const embed = await buildServerEmbed(interaction.guild);
        await interaction.editReply({ embeds: [embed] });
    },
    async run(message) {
        const embed = await buildServerEmbed(message.guild);
        await message.reply({ embeds: [embed] });
    },
};
