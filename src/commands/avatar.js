'use strict';

const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('avatar')
        .setDescription('Shows you the avatar of someone')
        .addUserOption((opt) =>
            opt
                .setName('target')
                .setDescription('The user whose avatar you want to view')
                .setRequired(true)
        )
        .addStringOption((opt) =>
            opt
                .setName('extension')
                .setDescription('The format in which you want to show the avatar')
                .addChoices(
                    { name: 'PNG', value: 'png' },
                    { name: 'JPG', value: 'jpg' },
                    { name: 'GIF', value: 'gif' },
                    { name: 'WEBP', value: 'webp' },
                    { name: 'JPEG', value: 'jpeg' }
                )
        ),
    help: {
        name: 'avatar',
        description: 'Sends the avatar-url of the given user',
        permission: 'None',
        category: 'Fun',
        usage: 'avatar <@member>',
    },
    async execute(interaction) {
        const user = interaction.options.getUser('target', true);
        const extension = interaction.options.getString('extension') || 'png';
        const url = user.displayAvatarURL({ size: 2048, extension });
        await interaction.reply(url);
    },
    async run(message, args) {
        if (!args[0]) {
            await message.reply('You have to mention a user!');
            return;
        }
        const user = message.mentions.users.first();
        if (!user) {
            await message.reply('You need to mention a member!');
            return;
        }
        await message.reply(user.displayAvatarURL({ size: 4096, extension: 'png' }));
    },
};
