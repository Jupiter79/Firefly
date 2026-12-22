'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');

async function performSoftban({ guild, actorMember, actorTag, targetMember, days, client, guildData }) {
    if (!targetMember) return { content: 'You have to mention a valid member! e.g. @member' };
    if (targetMember.user.id === client.user.id) return { content: 'I wont softban myself :D' };
    if (!Number.isInteger(days) || days < 1 || days > 7) {
        return { content: 'The days have to be between 1 and 7' };
    }

    try {
        const user = targetMember.user;
        await targetMember.ban({
            reason: `Softban by ${actorTag}`,
            deleteMessageSeconds: days * 86400,
        });
        await guild.members.unban(user.id);

        const embed = createEmbed({
            color: 0xff0000,
            title: 'Member Softbanned',
            timestamp: true,
        }).addFields(
            { name: 'Member', value: `\`${user.tag}\`` },
            { name: 'Moderator', value: actorMember.toString() },
            { name: 'Duration of message deletion (days)', value: `\`${days}\`` }
        );

        if (!guildData?.modlog) return { embeds: [embed] };
        const modLog = guild.channels.cache.get(guildData.modlog);
        if (modLog && modLog.isTextBased()) {
            await modLog.send({ embeds: [embed] }).catch(() => null);
            return { content: 'User softbanned!' };
        }
        await guild.systemChannel
            ?.send(`<@${guild.ownerId}> can't send messages into the modlog channel cause the channel got deleted! Please setup again!`)
            .catch(() => null);
        return { content: 'User softbanned!', embeds: [embed] };
    } catch {
        return {
            content: `I cannot softban ${targetMember} cause their role is higher than mine or I don't have the permission \`BAN_MEMBERS\``,
        };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('softban')
        .setDescription('Bans and immediately unbans a member to delete their recent messages')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to softban').setRequired(true))
        .addIntegerOption((opt) =>
            opt
                .setName('days')
                .setDescription('Days of messages to delete (1-7, default 7)')
                .setMinValue(1)
                .setMaxValue(7)
        ),
    help: {
        name: 'softban',
        description: 'Bans and unbans the defined member to delete messages from the last 1-7 days',
        permission: 'BAN_MEMBERS',
        category: 'Moderation',
        usage: 'softban <@member> <days (default = 7)>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const res = await performSoftban({
            guild: interaction.guild,
            actorMember: interaction.member,
            actorTag: interaction.user.tag,
            targetMember: interaction.options.getMember('member'),
            days: interaction.options.getInteger('days') ?? 7,
            client: ctx.client,
            guildData: ctx.guildData,
        });
        await interaction.reply(res);
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            await message.reply('You have to mention a member!');
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        const days = args[1] ? Number.parseInt(args[1], 10) : 7;
        const res = await performSoftban({
            guild: message.guild,
            actorMember: message.member,
            actorTag: message.author.tag,
            targetMember: member,
            days,
            client: ctx.client,
            guildData: ctx.guildData,
        });
        await message.reply(res);
    },
};
