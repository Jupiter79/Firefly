'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');

async function performUnban({ guild, actorMember, targetQuery, guildData }) {
    if (!targetQuery) return { content: 'You have to enter a user (tag, username, or ID)!' };
    try {
        const bans = await guild.bans.fetch();
        const ban = bans.find(
            (b) =>
                b.user.id === targetQuery ||
                b.user.tag.toLowerCase() === targetQuery.toLowerCase() ||
                b.user.username.toLowerCase() === targetQuery.toLowerCase()
        );
        if (!ban) {
            return {
                content: `The user \`${targetQuery}\` isn't banned or doesn't exist!\nHave a look in the banlist to get the right name or ID.`,
            };
        }
        await guild.members.unban(ban.user);
        const embed = createEmbed({
            color: 0x46eb34,
            title: 'Member Unbanned',
            timestamp: true,
        }).addFields(
            { name: 'User', value: `\`${ban.user.tag}\`` },
            { name: 'Moderator', value: actorMember.toString() },
            { name: 'Original ban reason', value: `\`${ban.reason || 'None'}\`` }
        );

        if (!guildData?.modlog) {
            return { embeds: [embed] };
        }
        const modLog = guild.channels.cache.get(guildData.modlog);
        if (modLog && modLog.isTextBased()) {
            await modLog.send({ embeds: [embed] }).catch(() => null);
            return { content: 'User unbanned!' };
        }
        await guild.systemChannel
            ?.send(`<@${guild.ownerId}> can't send messages into the modlog channel cause the channel got deleted! Please setup again!`)
            .catch(() => null);
        return { content: 'User unbanned!', embeds: [embed] };
    } catch {
        return { content: `I cannot unban \`${targetQuery}\` cause of insufficient permissions!` };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Unbans the defined user by ID or username/tag')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('user').setDescription('User ID, username, or tag').setRequired(true)),
    help: {
        name: 'unban',
        description: 'Unbans the defined member',
        permission: 'BAN_MEMBERS',
        category: 'Moderation',
        usage: 'unban <userId/username>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const res = await performUnban({
            guild: interaction.guild,
            actorMember: interaction.member,
            targetQuery: interaction.options.getString('user', true),
            guildData: ctx.guildData,
        });
        await interaction.reply(res);
    },
    async run(message, args, ctx) {
        const res = await performUnban({
            guild: message.guild,
            actorMember: message.member,
            targetQuery: args[0],
            guildData: ctx.guildData,
        });
        await message.reply(res);
    },
};
