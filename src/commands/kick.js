'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');

async function performKick({ guild, actorMember, actorTag, targetMember, reason, client, guildData }) {
    if (!targetMember) return { content: 'You have to mention a valid member! e.g. @member' };
    if (targetMember.user.id === client.user.id) return { content: 'I wont kick myself :D' };

    try {
        await targetMember.kick(`Kick by ${actorTag} (${reason || 'None'})`);
        const embed = createEmbed({
            color: 0xffa500,
            title: 'Member Kicked',
            timestamp: true,
        }).addFields(
            { name: 'Member', value: `\`${targetMember.user.tag}\`` },
            { name: 'Moderator', value: actorMember.toString() },
            { name: 'Reason', value: `\`${reason || 'None'}\`` }
        );
        if (!guildData?.modlog) return { embeds: [embed] };
        const modLog = guild.channels.cache.get(guildData.modlog);
        if (modLog && modLog.isTextBased()) {
            await modLog.send({ embeds: [embed] }).catch(() => null);
            return { content: 'User kicked!' };
        }
        await guild.systemChannel
            ?.send(`<@${guild.ownerId}> can't send messages into the modlog channel cause the channel got deleted! Please setup again!`)
            .catch(() => null);
        return { content: 'User kicked!', embeds: [embed] };
    } catch {
        return {
            content: `I cannot kick ${targetMember} cause their role is higher than mine or I don't have the permission \`KICK_MEMBERS\``,
        };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Kicks the defined member with an optional reason')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to kick').setRequired(true))
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason for the kick')),
    help: {
        name: 'kick',
        description: 'Kicks the defined member with the given reason',
        permission: 'KICK_MEMBERS',
        category: 'Moderation',
        usage: 'kick <@member> <reason>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const res = await performKick({
            guild: interaction.guild,
            actorMember: interaction.member,
            actorTag: interaction.user.tag,
            targetMember: interaction.options.getMember('member'),
            reason: interaction.options.getString('reason'),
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
        const res = await performKick({
            guild: message.guild,
            actorMember: message.member,
            actorTag: message.author.tag,
            targetMember: member,
            reason: args.slice(1).join(' ') || null,
            client: ctx.client,
            guildData: ctx.guildData,
        });
        await message.reply(res);
    },
};
