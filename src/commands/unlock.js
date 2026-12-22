'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('unlock')
        .setDescription('Unlock the current channel so @everyone can send messages again')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .setDMPermission(false),
    help: {
        name: 'unlock',
        description: 'Unlocks the current channel for @everyone',
        permission: 'MANAGE_CHANNELS',
        category: 'Moderation',
        usage: 'unlock',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        try {
            await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
                SendMessages: null,
            });
            await interaction.reply('🔓 Channel unlocked.');
        } catch {
            await interaction.reply({ content: "I don't have permission to unlock this channel.", flags: MessageFlags.Ephemeral });
        }
    },
};
