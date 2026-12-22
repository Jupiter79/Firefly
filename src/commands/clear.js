'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('clear')
        .setDescription('Clear messages in a channel (max 100)')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false)
        .addIntegerOption((opt) =>
            opt
                .setName('amount')
                .setDescription('The amount of messages you want to clear (1-100)')
                .setMinValue(1)
                .setMaxValue(100)
                .setRequired(true)
        ),
    help: {
        name: 'clear',
        description: 'Deletes the given amount of messages in the channel (max 100)',
        permission: 'KICK_MEMBERS',
        category: 'Moderation',
        usage: 'clear <number of messages>',
    },
    async execute(interaction) {
        const amount = interaction.options.getInteger('amount', true);
        try {
            const messages = await interaction.channel.bulkDelete(amount, true);
            await interaction.reply({
                content:
                    messages.size > 0
                        ? `Cleared ${messages.size} ${messages.size === 1 ? 'message' : 'messages'}!`
                        : 'Could not delete messages because they are older than 14 days.',
                flags: MessageFlags.Ephemeral,
            });
            setTimeout(() => interaction.deleteReply().catch(() => null), 3000);
        } catch {
            await interaction.reply({
                content: "I don't have permissions to delete messages or they are older than 14 days.",
                flags: MessageFlags.Ephemeral,
            });
        }
    },
};
