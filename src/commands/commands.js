'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed, truncate } = require('../utils/discord');

const CMD_REGEX = /^[A-Za-z0-9]+$/;
const MAX_COMMANDS = 15;

async function listCommands(guildId, ctx) {
    const rows = await ctx.db.commands.listByGuild(guildId);
    const embed = createEmbed({
        title: 'Command list',
        color: 0x00a346,
        timestamp: true,
        description: `Note: Those are **CUSTOM** commands!\nType \`${ctx.prefix}help\` to see the standard commands.`,
        footer: {
            text: `CREATE: ${ctx.prefix}commands create <name> <response> | EDIT: ${ctx.prefix}commands edit <name> <response> | DELETE: ${ctx.prefix}commands delete <name>`,
        },
    });
    if (rows.length === 0) {
        embed.addFields({ name: 'Empty', value: 'No custom commands have been created on this server yet.' });
    } else {
        for (const row of rows) {
            embed.addFields({ name: `!${row.command}`, value: truncate(row.response, 1024) });
        }
    }
    return { embeds: [embed] };
}

async function createCustomCommand(guildId, rawName, response, ctx) {
    const name = String(rawName || '').replace(/^!/, '').toLowerCase();
    if (!name || !CMD_REGEX.test(name)) {
        return { content: 'You have to enter a valid alphanumeric command name!' };
    }
    if (!response) {
        return { content: 'You have to enter a response!' };
    }
    const existing = await ctx.db.commands.getOne(guildId, name);
    if (existing) {
        return { content: 'This command already exists!' };
    }
    const isPremium = Boolean(ctx.guildData?.premium);
    if (!isPremium) {
        const count = await ctx.db.commands.countByGuild(guildId);
        if (count >= MAX_COMMANDS) {
            return {
                content: `Free servers can create up to ${MAX_COMMANDS} custom commands! Upgrade to **Firefly Premium** (\`/premium\`) for **unlimited** custom commands!`,
            };
        }
    }
    await ctx.db.commands.create(guildId, name, response);
    return { content: `The command \`!${name}\` with the response \`${response}\` has been successfully added!` };
}

async function editCustomCommand(guildId, rawName, response, ctx) {
    const name = String(rawName || '').replace(/^!/, '').toLowerCase();
    if (!name) return { content: 'You have to enter a valid command!' };
    if (!response) return { content: 'You have to enter a new response!' };
    const updated = await ctx.db.commands.update(guildId, name, response);
    if (!updated) return { content: "This command doesn't exist!" };
    return { content: `The response of the command \`!${name}\` has been successfully set to \`${response}\`!` };
}

async function deleteCustomCommand(guildId, rawName, ctx) {
    const name = String(rawName || '').replace(/^!/, '').toLowerCase();
    if (!name) return { content: 'You have to enter a command name!' };
    const deleted = await ctx.db.commands.delete(guildId, name);
    if (!deleted) return { content: "This command doesn't exist!" };
    return { content: `The command \`!${name}\` has been successfully deleted!` };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('commands')
        .setDescription('List, create, edit, or delete custom server commands')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false)
        .addSubcommand((sub) => sub.setName('list').setDescription('List all custom commands'))
        .addSubcommand((sub) =>
            sub
                .setName('create')
                .setDescription('Create a new custom command')
                .addStringOption((opt) => opt.setName('name').setDescription('Alphanumeric name').setRequired(true))
                .addStringOption((opt) =>
                    opt
                        .setName('response')
                        .setDescription('Wildcards: {member}, {server.member_count}, {server.name}, {server.owner}, {random}')
                        .setRequired(true)
                )
        )
        .addSubcommand((sub) =>
            sub
                .setName('edit')
                .setDescription('Edit an existing custom command')
                .addStringOption((opt) => opt.setName('name').setDescription('Command name').setRequired(true))
                .addStringOption((opt) => opt.setName('response').setDescription('New response').setRequired(true))
        )
        .addSubcommand((sub) =>
            sub
                .setName('delete')
                .setDescription('Delete a custom command')
                .addStringOption((opt) => opt.setName('name').setDescription('Command name').setRequired(true))
        ),
    help: {
        name: 'commands',
        description: 'Creates custom commands, edits or deletes them',
        permission: 'KICK_MEMBERS',
        category: 'Utility',
        usage: 'commands <create/edit/delete> <command name> <response wildcards: {member}, {server.member_count}, {server.name}, {server.owner}, {random}>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const sub = interaction.options.getSubcommand();
        if (sub === 'list') {
            await interaction.reply(await listCommands(interaction.guild.id, ctx));
        } else if (sub === 'create') {
            await interaction.reply(
                await createCustomCommand(
                    interaction.guild.id,
                    interaction.options.getString('name', true),
                    interaction.options.getString('response', true),
                    ctx
                )
            );
        } else if (sub === 'edit') {
            await interaction.reply(
                await editCustomCommand(
                    interaction.guild.id,
                    interaction.options.getString('name', true),
                    interaction.options.getString('response', true),
                    ctx
                )
            );
        } else if (sub === 'delete') {
            await interaction.reply(
                await deleteCustomCommand(
                    interaction.guild.id,
                    interaction.options.getString('name', true),
                    ctx
                )
            );
        }
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            await message.reply(await listCommands(message.guild.id, ctx));
            return;
        }
        const action = args[0].toLowerCase();
        if (['add', 'create'].includes(action)) {
            await message.reply(
                await createCustomCommand(message.guild.id, args[1], args.slice(2).join(' '), ctx)
            );
        } else if (['delete', 'remove'].includes(action)) {
            await message.reply(await deleteCustomCommand(message.guild.id, args[1], ctx));
        } else if (['edit', 'modify'].includes(action)) {
            await message.reply(
                await editCustomCommand(message.guild.id, args[1], args.slice(2).join(' '), ctx)
            );
        } else {
            await message.reply('You must enter create, edit or delete!');
        }
    },
};
