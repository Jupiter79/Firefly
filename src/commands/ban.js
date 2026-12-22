'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');

async function handleModlog(guild, guildData, fallbackReply, embed) {
    if (!guildData?.modlog) {
        return { embeds: [embed] };
    }
    const modLog = guild.channels.cache.get(guildData.modlog);
    if (modLog && modLog.isTextBased()) {
        await modLog.send({ embeds: [embed] }).catch(() => null);
        return { content: fallbackReply };
    }
    await guild.systemChannel
        ?.send(`<@${guild.ownerId}> can't send messages into the modlog channel cause the channel got deleted! Please setup again!`)
        .catch(() => null);
    return { content: fallbackReply, embeds: [embed] };
}

async function performBan({ guild, actorMember, actorTag, targetMember, reason, client, guildData }) {
    if (!targetMember) return { content: 'You have to mention a valid member! e.g. @member' };
    if (targetMember.user.id === client.user.id) return { content: 'I wont ban myself :D' };

    try {
        await targetMember.ban({ reason: `Ban by ${actorTag} (${reason || 'None'})` });
        const embed = createEmbed({
            color: 0xff0000,
            title: 'Member Banned',
            timestamp: true,
        }).addFields(
            { name: 'Member', value: `\`${targetMember.user.tag}\`` },
            { name: 'Moderator', value: actorMember.toString() },
            { name: 'Reason', value: `\`${reason || 'None'}\`` }
        );
        return handleModlog(guild, guildData, 'User banned!', embed);
    } catch {
        return {
            content: `I cannot ban ${targetMember} cause their role is higher than mine or I don't have the permission \`BAN_MEMBERS\``,
        };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Bans the defined member with an optional reason')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to ban').setRequired(true))
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason for the ban')),
    help: {
        name: 'ban',
        description: 'Bans the defined member with the given reason',
        permission: 'BAN_MEMBERS',
        category: 'Moderation',
        usage: 'ban <@member> <reason>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const member = interaction.options.getMember('member');
        const reason = interaction.options.getString('reason');
        const res = await performBan({
            guild: interaction.guild,
            actorMember: interaction.member,
            actorTag: interaction.user.tag,
            targetMember: member,
            reason,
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
        const reason = args.slice(1).join(' ') || null;
        const res = await performBan({
            guild: message.guild,
            actorMember: message.member,
            actorTag: message.author.tag,
            targetMember: member,
            reason,
            client: ctx.client,
            guildData: ctx.guildData,
        });
        await message.reply(res);
    },
};
