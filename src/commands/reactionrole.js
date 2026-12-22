'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

async function createReactionRole({ channel, role, guildData, ctx }) {
    if (!role) return { content: 'Please mention a valid role with @role!' };
    if (role.managed) {
        return { content: 'This role is managed by an external service!\nI cannot assign it!' };
    }
    if (!role.editable) {
        return {
            content: `This role is too high or I have no permissions to give roles!\nPlease put my role **above** \`${role.name}\`.`,
        };
    }

    const existing = await ctx.db.reactionRoles.listByGuild(channel.guild.id);
    if (existing.length >= 3 && !guildData?.premium) {
        return { content: 'You can only have 3 reaction roles max on one server!\nBuy premium to get infinite!' };
    }

    const sent = await channel.send(`React with ✅ to get the role ${role.toString()}!`);
    await sent.react('✅');
    await ctx.db.reactionRoles.create(sent.id, sent.guild.id, sent.channel.id, role.id);
    ctx.client.reactionRolesService.register(sent.id, sent.guild.id, sent.channel.id, role.id);
    return { content: `Reaction role created for ${role.toString()}!`, message: sent };
}

async function deleteReactionRole({ guild, messageLink, ctx }) {
    if (!messageLink || !messageLink.includes('channels/')) {
        return { content: 'Please enter a valid message link to delete!' };
    }
    const parts = messageLink.split('channels/')[1].split('/');
    const channelId = parts[1];
    const messageId = parts[2]?.replace(/\D/g, '');
    if (!channelId || !messageId) return { content: 'Invalid link entered!' };

    try {
        const channel = await guild.channels.fetch(channelId);
        const fetched = await channel.messages.fetch(messageId);
        const entry = await ctx.db.reactionRoles.getByMessageId(fetched.id);
        if (!entry) return { content: "This isn't a reaction-role message!" };

        await ctx.db.reactionRoles.delete(fetched.id);
        ctx.client.reactionRolesService.unregister(fetched.id);
        await fetched.delete().catch(() => null);
        return {
            content: `The reaction-role message in \`${channel.name}\` has been successfully deactivated and deleted!`,
        };
    } catch {
        return { content: 'Invalid link entered!' };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('reactionrole')
        .setDescription('Create or delete a reaction-role message')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setDMPermission(false)
        .addSubcommand((sub) =>
            sub
                .setName('create')
                .setDescription('Create a reaction-role message in the current channel')
                .addRoleOption((opt) => opt.setName('role').setDescription('Role to assign').setRequired(true))
        )
        .addSubcommand((sub) =>
            sub
                .setName('delete')
                .setDescription('Delete a reaction-role message by link')
                .addStringOption((opt) => opt.setName('link').setDescription('Discord message link').setRequired(true))
        ),
    help: {
        name: 'reactionrole',
        description: 'Creates a message with an emoji that gives people the defined role',
        permission: 'ADMINISTRATOR',
        category: 'Moderation',
        usage: 'reactionrole <create/delete> [@role / message link to delete]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const sub = interaction.options.getSubcommand();
        if (sub === 'create') {
            const role = interaction.options.getRole('role', true);
            const res = await createReactionRole({
                channel: interaction.channel,
                role,
                guildData: ctx.guildData,
                ctx,
            });
            await interaction.reply({ content: res.content, flags: MessageFlags.Ephemeral });
        } else {
            const res = await deleteReactionRole({
                guild: interaction.guild,
                messageLink: interaction.options.getString('link', true),
                ctx,
            });
            await interaction.reply({ content: res.content, flags: MessageFlags.Ephemeral });
        }
    },
    async run(message, args, ctx) {
        const sub = args[0]?.toLowerCase();
        if (sub === 'create') {
            const res = await createReactionRole({
                channel: message.channel,
                role: message.mentions.roles.first(),
                guildData: ctx.guildData,
                ctx,
            });
            if (!res.message) await message.reply(res.content);
        } else if (sub === 'delete') {
            const res = await deleteReactionRole({
                guild: message.guild,
                messageLink: args[1],
                ctx,
            });
            await message.reply(res.content);
        } else {
            await message.reply('Please either define `create` or `delete`');
        }
    },
};
