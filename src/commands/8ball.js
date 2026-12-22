'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed } = require('../utils/discord');

const ANSWERS = [
    'It is certain.', 'Without a doubt.', 'Yes — definitely!', 'You may rely on it.',
    'As I see it, yes.', 'Most likely.', 'Outlook good.', 'Signs point to yes.',
    'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.',
    'Cannot predict now.', 'Concentrate and ask again.',
    "Don't count on it.", 'My reply is no.', 'My sources say no.',
    'Outlook not so good.', 'Very doubtful.',
];

function build8BallEmbed(question, color = 0x5865f2) {
    const answer = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
    return createEmbed({
        title: '🎱 Magic 8-Ball',
        color,
        timestamp: true,
    }).addFields(
        { name: 'Question', value: question.slice(0, 1000) },
        { name: 'Answer', value: `**${answer}**` }
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('8ball')
        .setDescription('Ask the magic 8-ball a yes/no question')
        .addStringOption((opt) =>
            opt.setName('question').setDescription('Your question').setRequired(true).setMaxLength(500)
        ),
    help: {
        name: '8ball',
        description: 'Ask the magic 8-ball a yes/no question',
        permission: 'None',
        category: 'Fun',
        usage: '8ball <question>',
    },
    async execute(interaction, ctx) {
        const q = interaction.options.getString('question', true);
        await interaction.reply({ embeds: [build8BallEmbed(q, ctx.guildData?.embed_color || 0x5865f2)] });
    },
    async run(message, args, ctx) {
        if (!args.length) {
            await message.reply('Please ask a question!');
            return;
        }
        await message.reply({ embeds: [build8BallEmbed(args.join(' '), ctx.guildData?.embed_color || 0x5865f2)] });
    },
};
