'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');

const HEX_COLOR = /^#?[0-9a-f]{6}$/i;

module.exports = {
    data: new SlashCommandBuilder()
        .setName('embed')
        .setDescription('Create and send a custom embed message directly in this channel')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .setDMPermission(false)
        .addStringOption((opt) =>
            opt.setName('description').setDescription('Main text of the embed').setRequired(true).setMaxLength(4000)
        )
        .addStringOption((opt) => opt.setName('title').setDescription('Embed title').setMaxLength(256))
        .addStringOption((opt) => opt.setName('color').setDescription('Hex color, e.g. #5865F2'))
        .addStringOption((opt) => opt.setName('footer').setDescription('Footer text').setMaxLength(512))
        .addStringOption((opt) => opt.setName('image').setDescription('Image URL (https://...)'))
        .addStringOption((opt) => opt.setName('thumbnail').setDescription('Thumbnail URL (https://...)'))
        .addBooleanOption((opt) => opt.setName('timestamp').setDescription('Include current timestamp')),
    help: {
        name: 'embed',
        description: 'Creates and sends a custom embed message in the current channel',
        permission: 'MANAGE_MESSAGES',
        category: 'Utility',
        usage: 'embed <description> [title/color/footer/image/thumbnail]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const title = interaction.options.getString('title');
        const description = interaction.options.getString('description', true);
        const colorRaw = interaction.options.getString('color') || ctx.guildData?.embed_color || '#5865F2';
        const footer = interaction.options.getString('footer');
        const image = interaction.options.getString('image');
        const thumbnail = interaction.options.getString('thumbnail');
        const timestamp = interaction.options.getBoolean('timestamp') ?? false;

        if (!HEX_COLOR.test(colorRaw)) {
            await interaction.reply({ content: 'Invalid hex color! Use format `#5865F2`.', flags: MessageFlags.Ephemeral });
            return;
        }
        if (image && !/^https?:\/\//i.test(image)) {
            await interaction.reply({ content: 'Image URL must start with `http://` or `https://`.', flags: MessageFlags.Ephemeral });
            return;
        }
        if (thumbnail && !/^https?:\/\//i.test(thumbnail)) {
            await interaction.reply({ content: 'Thumbnail URL must start with `http://` or `https://`.', flags: MessageFlags.Ephemeral });
            return;
        }

        const embed = createEmbed({
            title: title || undefined,
            description,
            color: colorRaw.startsWith('#') ? colorRaw : `#${colorRaw}`,
            footer: footer ? { text: footer } : undefined,
            image: image || undefined,
            thumbnail: thumbnail || undefined,
            timestamp,
        });

        await interaction.channel.send({ embeds: [embed] });
        await interaction.reply({ content: 'Embed sent!', flags: MessageFlags.Ephemeral });
    },
    async run(message, args, ctx) {
        const description = args.join(' ');
        if (!description) {
            await message.reply(`Usage: \`${ctx.prefix}embed <text>\` or use \`/embed\` for full options!`);
            return;
        }
        const embed = createEmbed({
            description,
            color: ctx.guildData?.embed_color || '#5865F2',
            timestamp: true,
        });
        await message.channel.send({ embeds: [embed] });
    },
};
