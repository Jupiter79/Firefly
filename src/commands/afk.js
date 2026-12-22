'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('afk')
        .setDescription('Set your AFK status in this server')
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('reason').setDescription('Optional AFK reason').setMaxLength(200)),
    help: {
        name: 'afk',
        description: 'Marks you as AFK and notifies anyone who mentions you',
        permission: 'None',
        category: 'Utility',
        usage: 'afk [reason]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const reason = interaction.options.getString('reason') || 'AFK';
        await ctx.db.afk.set(interaction.guild.id, interaction.user.id, reason);
        await interaction.reply(`💤 ${interaction.user}, I set your AFK status: **${reason}**`);
    },
    async run(message, args, ctx) {
        const reason = args.join(' ').trim() || 'AFK';
        await ctx.db.afk.set(message.guild.id, message.author.id, reason);
        await message.reply(`💤 ${message.author}, I set your AFK status: **${reason}**`);
    },
};
