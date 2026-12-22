'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createEmbed, calcLevel, resolveGuildMember } = require('../utils/discord');

async function handleLevel({ guild, author, targetUser, showTop, ctx }) {
    if (!ctx.guildData?.premium) {
        return {
            content: `This server is not premium! Contact an administrator to execute \`${ctx.prefix}premium\`.`,
        };
    }

    const constant = ctx.config.levelSystem.levelConstant;

    if (showTop) {
        const rows = await ctx.db.level.getTop(guild.id, 10);
        if (rows.length === 0) return { content: 'Nobody has written yet' };

        const embed = createEmbed({
            title: `TOP 10 users of ${guild.name}`,
            color: 0xbdac00,
            timestamp: true,
        });

        const resolved = await Promise.all(
            rows.map(async (r) => {
                const user = await ctx.client.users.fetch(r.user_id).catch(() => null);
                return { tag: user ? user.tag : `User ${r.user_id}`, points: Number(r.points) };
            })
        );

        resolved.forEach((entry, i) => {
            embed.addFields({
                name: `#${i + 1} (Level ${calcLevel(entry.points, constant)} / ${entry.points} XP)`,
                value: `\`${entry.tag}\``,
            });
        });
        return { embeds: [embed] };
    }

    const user = targetUser || author;
    if (user.bot) return { content: 'Bots are excluded from the leveling system' };

    const points = await ctx.db.level.getPoints(guild.id, user.id);
    const level = calcLevel(points, constant);

    if (targetUser && targetUser.id !== author.id) {
        const embed = createEmbed({
            author: { name: user.tag, iconURL: user.displayAvatarURL() },
            color: 0xffff00,
        }).addFields(
            { name: 'Level', value: `\`${level}\``, inline: true },
            { name: 'XP', value: `\`${points}\``, inline: true }
        );
        return { embeds: [embed] };
    }

    return { content: `Your current level is: \`${level} (${points} XP)\`` };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('level')
        .setDescription('View your level, another member, or the server leaderboard (Premium)')
        .setDMPermission(false)
        .addSubcommand((sub) =>
            sub
                .setName('rank')
                .setDescription('View your own or another member level')
                .addUserOption((opt) => opt.setName('member').setDescription('Member to inspect'))
        )
        .addSubcommand((sub) => sub.setName('top').setDescription('View the top 10 leaderboard')),
    help: {
        name: 'level',
        description: 'Lets you view your current level or the toplist',
        permission: 'None',
        category: 'Premium',
        usage: 'level <@member/top>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const sub = interaction.options.getSubcommand();
        const payload = await handleLevel({
            guild: interaction.guild,
            author: interaction.user,
            targetUser: sub === 'rank' ? interaction.options.getUser('member') : null,
            showTop: sub === 'top',
            ctx,
        });
        await interaction.reply(payload);
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            const payload = await handleLevel({
                guild: message.guild,
                author: message.author,
                targetUser: null,
                showTop: false,
                ctx,
            });
            await message.reply(payload);
            return;
        }
        if (args[0].toLowerCase() === 'top') {
            const payload = await handleLevel({
                guild: message.guild,
                author: message.author,
                targetUser: null,
                showTop: true,
                ctx,
            });
            await message.reply(payload);
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        if (!member) {
            await message.reply('Invalid member entered! Please mention one with @');
            return;
        }
        const payload = await handleLevel({
            guild: message.guild,
            author: message.author,
            targetUser: member.user,
            showTop: false,
            ctx,
        });
        await message.reply(payload);
    },
};
