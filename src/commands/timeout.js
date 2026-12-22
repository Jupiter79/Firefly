'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('timeout')
        .setDescription('Temporarily mute (timeout) a member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to timeout').setRequired(true))
        .addIntegerOption((opt) =>
            opt
                .setName('minutes')
                .setDescription('Duration in minutes (0 to remove timeout, max 40320 = 28d)')
                .setMinValue(0)
                .setMaxValue(40320)
                .setRequired(true)
        )
        .addStringOption((opt) => opt.setName('reason').setDescription('Reason for timeout')),
    help: {
        name: 'timeout',
        description: 'Timeouts a member for a specified number of minutes',
        permission: 'MODERATE_MEMBERS',
        category: 'Moderation',
        usage: 'timeout <@member> <minutes> [reason]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const member = interaction.options.getMember('member');
        const minutes = interaction.options.getInteger('minutes', true);
        const reason = interaction.options.getString('reason') || 'No reason provided';

        if (!member) {
            await interaction.reply({ content: 'Member not found in this server.', flags: MessageFlags.Ephemeral });
            return;
        }
        if (member.id === ctx.client.user.id) {
            await interaction.reply({ content: "I won't timeout myself :D", flags: MessageFlags.Ephemeral });
            return;
        }
        try {
            await member.timeout(minutes === 0 ? null : minutes * 60_000, `By ${interaction.user.tag}: ${reason}`);
            const embed = createEmbed({
                title: minutes === 0 ? 'Timeout Removed' : 'Member Timed Out',
                color: minutes === 0 ? 0x10b981 : 0xf59e0b,
                timestamp: true,
            }).addFields(
                { name: 'Member', value: `\`${member.user.tag}\`` },
                { name: 'Moderator', value: interaction.member.toString(), inline: true },
                { name: 'Duration', value: minutes === 0 ? '`Removed`' : `\`${minutes} min\``, inline: true },
                { name: 'Reason', value: `\`${reason}\`` }
            );
            if (ctx.guildData?.modlog) {
                const modLog = interaction.guild.channels.cache.get(ctx.guildData.modlog);
                if (modLog?.isTextBased()) {
                    await modLog.send({ embeds: [embed] }).catch(() => null);
                    await interaction.reply(minutes === 0 ? 'Timeout removed!' : 'Member timed out!');
                    return;
                }
            }
            await interaction.reply({ embeds: [embed] });
        } catch {
            await interaction.reply({
                content: `I cannot timeout ${member}. Ensure I have \`MODERATE_MEMBERS\` and my role is higher.`,
                flags: MessageFlags.Ephemeral,
            });
        }
    },
};
