'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');

async function buildInvitesEmbed(guild, user) {
    const invites = await guild.invites.fetch();
    const userInvites = invites.filter((inv) => inv.inviter?.id === user.id);
    const totalUses = userInvites.reduce((sum, inv) => sum + (inv.uses || 0), 0);

    return createEmbed({
        author: { name: user.tag, iconURL: user.displayAvatarURL() },
        color: 0x00a346,
    }).addFields(
        { name: 'Invited users', value: `\`${totalUses}\``, inline: true },
        { name: 'Invites', value: `\`${userInvites.size}\``, inline: true }
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('invites')
        .setDescription('Shows invite statistics for yourself or a member')
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to inspect')),
    help: {
        name: 'invites',
        description: 'Lets you see the invites of a user',
        permission: 'None',
        category: 'Utility',
        usage: 'invites <@member>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const user = interaction.options.getUser('member') || interaction.user;
        try {
            const embed = await buildInvitesEmbed(interaction.guild, user);
            await interaction.reply({ embeds: [embed] });
        } catch {
            await interaction.reply({
                content: 'I cannot fetch the invites of this server! Check the permissions my role has.',
                flags: MessageFlags.Ephemeral,
            });
        }
    },
    async run(message, args) {
        let user = message.author;
        if (args[0]) {
            const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
            if (!member) {
                await message.reply(`${args[0]} is not a valid member!`);
                return;
            }
            user = member.user;
        }
        try {
            const embed = await buildInvitesEmbed(message.guild, user);
            await message.reply({ embeds: [embed] });
        } catch {
            await message.reply('I cannot fetch the invites of this server! Check the permissions my role has.');
        }
    },
};
