'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed, formatDateTime, resolveGuildMember } = require('../utils/discord');

async function buildUserVoteEmbed(user, ctx) {
    const row = await ctx.db.votes.getByUserId(user.id);
    const embed = createEmbed({
        color: 0x4ceb34,
        author: { name: user.tag, iconURL: user.displayAvatarURL() },
        description: `**[Click here to vote](${ctx.config.voteURL})**`,
        timestamp: true,
    });

    if (row && row.voteCount > 0) {
        const lastVoted = new Date(row.lastVoted);
        const canVote = Date.now() - lastVoted.getTime() > 1000 * 60 * 60 * 12;
        embed.addFields(
            { name: 'Vote count', value: `\`${row.voteCount}\`` },
            { name: 'Last voted', value: `\`${formatDateTime(lastVoted)}\`` },
            { name: 'Can vote again', value: canVote ? '✅' : '❌' }
        );
    } else {
        embed.addFields(
            { name: 'Vote count', value: '`0`' },
            { name: 'Last voted', value: '`Never`' }
        );
    }
    return embed;
}

async function buildTopVotesEmbed(ctx) {
    const rows = await ctx.db.votes.top(10);
    const embed = createEmbed({
        title: 'Voting Toplist',
        color: 0xffd700,
        timestamp: true,
        description: `**[Click here to vote](${ctx.config.voteURL})**\n✅ => Can vote | ❌ => Can't vote`,
    });

    if (rows.length === 0) {
        embed.addFields({ name: 'No votes yet', value: 'Be the first to vote!' });
        return embed;
    }

    const now = Date.now();
    const resolved = await Promise.all(
        rows.map(async (r) => {
            const user = await ctx.client.users.fetch(r.user_id).catch(() => null);
            return {
                tag: user ? user.tag : `User ${r.user_id}`,
                voteCount: r.voteCount,
                lastVoted: new Date(r.lastVoted),
            };
        })
    );

    resolved.forEach((entry, i) => {
        const canVote = now - entry.lastVoted.getTime() > 1000 * 60 * 60 * 12;
        embed.addFields({
            name: `**#${i + 1}** ${entry.tag} ${canVote ? '✅' : '❌'}`,
            value: `${entry.voteCount} votes`,
        });
    });

    return embed;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('vote')
        .setDescription('Shows your vote stats, another user, or the voting leaderboard')
        .addSubcommand((sub) =>
            sub
                .setName('stats')
                .setDescription('Show vote stats for yourself or a user')
                .addUserOption((opt) => opt.setName('user').setDescription('User to inspect'))
        )
        .addSubcommand((sub) =>
            sub.setName('top').setDescription('Show the top 10 voters')
        ),
    help: {
        name: 'vote',
        description: 'Shows you your vote stats and the vote link',
        permission: 'None',
        category: 'Bot',
        usage: 'vote <top/@member>',
    },
    async execute(interaction, ctx) {
        const sub = interaction.options.getSubcommand();
        if (sub === 'top') {
            await interaction.deferReply();
            const embed = await buildTopVotesEmbed(ctx);
            await interaction.editReply({ embeds: [embed] });
            return;
        }
        const target = interaction.options.getUser('user') || interaction.user;
        const embed = await buildUserVoteEmbed(target, ctx);
        await interaction.reply({ embeds: [embed] });
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            const embed = await buildUserVoteEmbed(message.author, ctx);
            await message.reply({ embeds: [embed] });
            return;
        }
        if (args[0].toLowerCase() === 'top') {
            const embed = await buildTopVotesEmbed(ctx);
            await message.reply({ embeds: [embed] });
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        if (!member) {
            await message.reply(`\`${args[0]}\` is not a valid member!`);
            return;
        }
        const embed = await buildUserVoteEmbed(member.user, ctx);
        await message.reply({ embeds: [embed] });
    },
};
