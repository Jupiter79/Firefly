'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, formatDateTime, resolveGuildMember, truncate } = require('../utils/discord');

function buildInfoEmbed(guild, user, member) {
    const roles = member
        ? member.roles.cache
              .filter((r) => r.id !== guild.id)
              .map((r) => r.toString())
              .join(' ') || 'None'
        : 'Not in server';

    return createEmbed({
        author: { name: user.tag, iconURL: user.displayAvatarURL() },
        thumbnail: user.displayAvatarURL(),
        color: Math.floor(Math.random() * 0xffffff),
        timestamp: true,
    }).addFields(
        { name: 'Account created at', value: `\`${formatDateTime(user.createdAt)}\`` },
        {
            name: 'User joined at',
            value: member?.joinedAt ? `\`${formatDateTime(member.joinedAt)}\`` : '`Unknown`',
        },
        { name: 'Roles', value: truncate(roles, 1024) },
        { name: 'ID', value: `\`${user.id}\`` }
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('info')
        .setDescription('Gives detailed information about a user')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to inspect').setRequired(true)),
    help: {
        name: 'info',
        description: 'Gives you much information about a user',
        permission: 'KICK_MEMBERS',
        category: 'Moderation',
        usage: 'info <@member>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const user = interaction.options.getUser('member', true);
        const member = interaction.options.getMember('member');
        await interaction.reply({ embeds: [buildInfoEmbed(interaction.guild, user, member)] });
    },
    async run(message, args) {
        if (!args[0]) {
            await message.reply('You have to mention a member!');
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        if (!member) {
            await message.reply('You need to mention a member!');
            return;
        }
        await message.reply({ embeds: [buildInfoEmbed(message.guild, member.user, member)] });
    },
};
