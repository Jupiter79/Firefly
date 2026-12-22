'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

const NUMBERS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

async function sendPoll(channel, question, options) {
    if (!question) {
        throw new Error('Please enter a question!');
    }
    if (options.length > 10) {
        throw new Error('Please enter a maximum of 10 options');
    }

    if (options.length > 0) {
        const body = `**${question}**\n\n${options.map((opt, i) => `${NUMBERS[i]} ${opt}`).join('\n')}`;
        const msg = await channel.send(body);
        for (let i = 0; i < options.length; i++) {
            await msg.react(NUMBERS[i]);
        }
        return msg;
    }

    const msg = await channel.send(`**${question}**`);
    await msg.react('✅');
    await msg.react('❌');
    return msg;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('poll')
        .setDescription('Creates a yes/no or multiple-choice poll')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('question').setDescription('Poll question').setRequired(true))
        .addStringOption((opt) =>
            opt.setName('options').setDescription("Optional options separated by '|' (max 10)")
        ),
    help: {
        name: 'poll',
        description: 'Creates a poll with the given arguments',
        permission: 'KICK_MEMBERS',
        category: 'Utility',
        usage: "poll <'Question'> <'Option1'> <'Option2'> (with the ')",
    },
    async execute(interaction) {
        const question = interaction.options.getString('question', true);
        const rawOptions = interaction.options.getString('options');
        const options = rawOptions
            ? rawOptions
                  .split('|')
                  .map((s) => s.trim())
                  .filter(Boolean)
            : [];
        if (options.length > 10) {
            await interaction.reply({ content: 'Please enter a maximum of 10 options', flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.reply({ content: 'Poll created!', flags: MessageFlags.Ephemeral });
        await sendPoll(interaction.channel, question, options).catch(() =>
            interaction.followUp({ content: 'Cannot react with emotes!', flags: MessageFlags.Ephemeral })
        );
    },
};
