'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { applyWildcards, createEmbed } = require('../utils/discord');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('custom')
        .setDescription('Execute a server custom command (works without Message Content Intent)')
        .setDMPermission(false)
        .addStringOption((opt) =>
            opt.setName('name').setDescription('Custom command name (without !)').setRequired(true)
        )
        .addUserOption((opt) =>
            opt.setName('member').setDescription('Optional member for the {member} wildcard')
        ),
    help: {
        name: 'custom',
        description: 'Executes a custom command via slash command',
        permission: 'None',
        category: 'Utility',
        usage: 'custom <name> [@member]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const name = interaction.options.getString('name', true).replace(/^!/, '').toLowerCase();
        const customCmd = await ctx.db.commands.getOne(interaction.guild.id, name);
        if (!customCmd) {
            await interaction.reply({
                content: `Custom command \`!${name}\` doesn't exist!`,
                flags: MessageFlags.Ephemeral,
            });
            return;
        }
        const owner = await interaction.guild.fetchOwner().catch(() => null);
        const target = interaction.options.getMember('member');
        const text = applyWildcards(customCmd.response, {
            member: target,
            author: interaction.user,
            guild: interaction.guild,
            ownerTag: owner?.user?.tag || 'Unknown',
        });
        await interaction.reply({ embeds: [createEmbed({ description: text })] });
    },
};
