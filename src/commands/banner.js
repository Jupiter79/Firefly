'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const Lang = require('../lang');

const name = 'banner';

module.exports = {
    data: new SlashCommandBuilder()
        .setName(name)
        .setDescription('Show the banner of a user')
        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'description'))
        .addUserOption((opt) =>
            opt
                .setName('target')
                .setDescription('The user whose banner you want to view')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'target'))
                .setRequired(true)
        ),
    help: {
        name,
        description: 'Shows the banner URL of the given user',
        permission: 'None',
        category: 'Fun',
        usage: 'banner <@member>',
    },
    async execute(interaction, ctx) {
        const target = interaction.options.getUser('target', true);
        const user = await target.fetch(true);
        const bannerUrl = user.bannerURL({ size: 2048 });
        if (bannerUrl) {
            await interaction.reply(bannerUrl);
            return;
        }
        const noBanner = ctx.translation?.no_banner || 'This user has no banner set!';
        await interaction.reply({ content: noBanner, flags: MessageFlags.Ephemeral });
    },
    async run(message, args, ctx) {
        const target = message.mentions.users.first();
        if (!target) {
            await message.reply('You have to mention a user!');
            return;
        }
        const user = await target.fetch(true);
        const bannerUrl = user.bannerURL({ size: 2048 });
        if (bannerUrl) {
            await message.reply(bannerUrl);
            return;
        }
        const noBanner = ctx.translation?.no_banner || 'This user has no banner set!';
        await message.reply(noBanner);
    },
};
