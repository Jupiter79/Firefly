'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('slowmode')
        .setDescription('Set slowmode delay for the current channel (0 to disable)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .setDMPermission(false)
        .addIntegerOption((opt) =>
            opt
                .setName('seconds')
                .setDescription('Delay in seconds (0 - 21600)')
                .setMinValue(0)
                .setMaxValue(21600)
                .setRequired(true)
        ),
    help: {
        name: 'slowmode',
        description: 'Sets channel slowmode in seconds (0 disables it)',
        permission: 'MANAGE_CHANNELS',
        category: 'Moderation',
        usage: 'slowmode <seconds>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const seconds = interaction.options.getInteger('seconds', true);
        try {
            await interaction.channel.setRateLimitPerUser(seconds);
            await interaction.reply(
                seconds === 0 ? 'Slowmode disabled for this channel.' : `Slowmode set to **${seconds}s** for this channel.`
            );
        } catch {
            await interaction.reply({ content: "I don't have permission to edit this channel's slowmode.", flags: MessageFlags.Ephemeral });
        }
    },
};
