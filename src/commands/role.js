'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { resolveGuildMember } = require('../utils/discord');

async function toggleRole({ guild, actorMember, targetMember, role }) {
    if (!targetMember) return 'You have to mention a valid member!';
    if (!role) return 'You have to mention a role! e.g. @example';
    if (role.managed) return 'This role is managed by an external service and cannot be assigned!';

    if (actorMember.roles.highest.position <= role.position && guild.ownerId !== actorMember.id) {
        return `Your role ${actorMember.roles.highest.toString()} has to be over the role you want to add or remove from the member!`;
    }

    const me = guild.members.me;
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles) || me.roles.highest.position <= role.position) {
        return `My role (${me?.roles.highest.toString() || 'unknown'}) has to have \`MANAGE_ROLES\` and be over the role you want to give to the user!`;
    }

    try {
        if (targetMember.roles.cache.has(role.id)) {
            await targetMember.roles.remove(role.id);
            return `Successfully removed the role ${role.toString()} from ${targetMember.toString()}!`;
        }
        await targetMember.roles.add(role.id);
        return `Successfully given ${targetMember.toString()} the role ${role.toString()}!`;
    } catch {
        return `I can't modify ${role.toString()} for ${targetMember.toString()}! Ensure I have \`MANAGE_ROLES\` and try again!`;
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('role')
        .setDescription('Adds or removes the specified role from the specified member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Target member').setRequired(true))
        .addRoleOption((opt) => opt.setName('role').setDescription('Role to toggle').setRequired(true)),
    help: {
        name: 'role',
        description: 'Adds or removes the specified role from the specified member',
        permission: 'MANAGE_ROLES',
        category: 'Utility',
        usage: 'role <@member> <@role>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const targetMember = interaction.options.getMember('member');
        const role = interaction.options.getRole('role', true);
        const msg = await toggleRole({
            guild: interaction.guild,
            actorMember: interaction.member,
            targetMember,
            role,
        });
        await interaction.reply(msg);
    },
    async run(message, args) {
        if (!args[0]) {
            await message.reply('You have to mention a member');
            return;
        }
        const targetMember = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        const role = message.mentions.roles.first();
        const msg = await toggleRole({
            guild: message.guild,
            actorMember: message.member,
            targetMember,
            role,
        });
        await message.reply(msg);
    },
};
