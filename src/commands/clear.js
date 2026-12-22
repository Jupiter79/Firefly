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
    async run(message, args) {
        if (!args[0]) {
            await message.reply('You have to enter an amount!');
            return;
        }
        const amount = Number.parseInt(args[0], 10);
        if (Number.isNaN(amount)) {
            await message.reply('Please enter a valid amount!');
            return;
        }
        if (amount < 1 || amount > 100) {
            await message.reply('Enter an amount between `1-100`!');
            return;
        }
        await message.delete().catch(() => null);
        try {
            const messages = await message.channel.bulkDelete(amount, true);
            const count = messages.size;
            const replyMsg =
                count > 0
                    ? `Successfully deleted \`${count} ${count === 1 ? 'message' : 'messages'}\``
                    : `Could not delete the \`${amount === 1 ? 'message' : 'messages'}\` because ${amount === 1 ? 'it is' : 'they are'} older than 14 days`;
            const sent = await message.channel.send(replyMsg);
            setTimeout(() => sent.delete().catch(() => null), 2000);
        } catch {
            await message.channel.send("I don't have permissions to delete messages").catch(() => null);
        }
    },
};
