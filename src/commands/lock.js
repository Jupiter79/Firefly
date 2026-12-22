'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('lock')
        .setDescription('Lock the current channel so @everyone cannot send messages')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('reason').setDescription('Optional reason')),
    help: {
        name: 'lock',
        description: 'Locks the current channel for @everyone',
        permission: 'MANAGE_CHANNELS',
        category: 'Moderation',
        usage: 'lock [reason]',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const reason = interaction.options.getString('reason');
        try {
            await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
                SendMessages: false,
            });
            await interaction.reply(`🔒 Channel locked.${reason ? ` Reason: **${reason}**` : ''}`);
        } catch {
            await interaction.reply({ content: "I don't have permission to lock this channel.", flags: MessageFlags.Ephemeral });
        }
    },
};
