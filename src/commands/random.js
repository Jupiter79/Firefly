'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');

function pickRandom(guild, type) {
    if (type === 'yesno') {
        return `The answer is: ${Math.random() < 0.5 ? 'Yes' : 'No'}`;
    }
    if (type === 'member' || type === 'members') {
        const chosen = guild.members.cache.random();
        return chosen ? `The random member is => ${chosen.toString()}` : 'No cached members found!';
    }
    if (type === 'channel' || type === 'channels') {
        const chosen = guild.channels.cache.random();
        return chosen ? `The random channel is => ${chosen.toString()}` : 'No channels found!';
    }
    if (type === 'role' || type === 'roles') {
        const roles = guild.roles.cache.filter((r) => r.name !== '@everyone');
        const chosen = roles.random();
        return chosen ? `The random role is => ${chosen.toString()}` : 'No roles found!';
    }
    return 'Please enter member/channel/role/yesno';
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('random')
        .setDescription('Sends a random thing of what you defined')
        .setDMPermission(false)
        .addStringOption((opt) =>
            opt
                .setName('type')
                .setDescription('The thing you want to randomize')
                .setRequired(true)
                .addChoices(
                    { name: 'Random member of this server', value: 'member' },
                    { name: 'Random channel of this server', value: 'channel' },
                    { name: 'Random role of this server', value: 'role' },
                    { name: 'Yes or No', value: 'yesno' }
                )
        ),
    help: {
        name: 'random',
        description: 'Sends a random thing of what you defined',
        permission: 'None',
        category: 'Utility',
        usage: 'random <member/channel/role/yesno>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const type = interaction.options.getString('type', true);
        await interaction.reply(pickRandom(interaction.guild, type));
    },
    async run(message, args) {
        const type = args[0]?.toLowerCase();
        if (!type || !['member', 'members', 'channel', 'channels', 'role', 'roles', 'yesno'].includes(type)) {
            await message.reply('Please enter member/channel/role/yesno');
            return;
        }
        await message.reply(pickRandom(message.guild, type));
    },
};
