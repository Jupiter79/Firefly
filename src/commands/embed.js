'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

const cooldowns = new Set();

async function createEmbedSession({ user, guild, channel, ctx, preferEphemeral = false }) {
    if (cooldowns.has(user.id)) {
        return {
            content: 'To prevent abuse, you can create one embed once a minute!',
            ...(preferEphemeral ? { flags: MessageFlags.Ephemeral } : {}),
        };
    }

    const row = await ctx.db.embedCreations.create(user.id, guild.id, channel.id);
    const link = `${ctx.config.web.baseUrl}/createEmbed/?key=${row.creation_key}`;

    cooldowns.add(user.id);
    const timer = setTimeout(() => cooldowns.delete(user.id), 60_000);
    if (typeof timer.unref === 'function') timer.unref();

    const dmText =
        `**EMBED Creator** started!\n` +
        `Server: \`${guild.name}\`\n` +
        `Channel: \`#${channel.name}\`\n` +
        `Link to the Embed-Creator: ${link}\n` +
        `The link will expire after you send the embed!`;

    try {
        await user.send(dmText);
        return {
            content: 'View PM for the link to the embed creator!',
            ...(preferEphemeral ? { flags: MessageFlags.Ephemeral } : {}),
        };
    } catch {
        return {
            content: preferEphemeral
                ? `${dmText}\n*(DMs are closed, so the link is shown ephemerally to you only.)*`
                : 'I cannot send you private messages!\nPlease enable "Allow direct messages from server members" in Privacy & Safety settings!',
            ...(preferEphemeral ? { flags: MessageFlags.Ephemeral } : {}),
        };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('embed')
        .setDescription('Creates an embed link for the current channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
        .setDMPermission(false),
    help: {
        name: 'embed',
        description: 'Creates an embed for the current channel',
        permission: 'KICK_MEMBERS',
        category: 'Utility',
        usage: 'embed',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const res = await createEmbedSession({
            user: interaction.user,
            guild: interaction.guild,
            channel: interaction.channel,
            ctx,
            preferEphemeral: true,
        });
        await interaction.reply(res);
    },
    async run(message, args, ctx) {
        const res = await createEmbedSession({
            user: message.author,
            guild: message.guild,
            channel: message.channel,
            ctx,
            preferEphemeral: false,
        });
        await message.reply(res);
    },
};
