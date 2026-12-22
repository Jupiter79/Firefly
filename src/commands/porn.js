'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');

const HENTAI_ENDPOINTS = {
    tits: 'https://nekos.life/api/v2/img/tits',
    sexy: 'https://nekos.life/api/v2/img/lewdk',
    hentai: 'https://nekos.life/api/v2/img/hentai',
    cum: 'https://nekos.life/api/v2/img/cum_jpg',
    anal: 'https://nekos.life/api/v2/img/anal',
    classic: 'https://nekos.life/api/v2/img/classic',
    boobs: 'https://nekos.life/api/v2/img/boobs',
    eroyuri: 'https://nekos.life/api/v2/img/eroyuri',
    erron: 'https://nekos.life/api/v2/img/eron',
    feet: 'https://nekos.life/api/v2/img/feetg',
    femdom: 'https://nekos.life/api/v2/img/femdom',
    hgif: 'https://nekos.life/api/v2/img/Random_hentai_gif',
    keta: 'https://nekos.life/api/v2/img/keta',
    neko: 'https://nekos.life/api/v2/img/nsfw_neko_gif',
    solo: 'https://nekos.life/api/v2/img/solog',
    trap: 'https://nekos.life/api/v2/img/trap',
};

async function buildNsfwPayload(channel, keyword) {
    if (!channel.nsfw) {
        return { content: 'This is not a NSFW channel!', flags: MessageFlags.Ephemeral };
    }
    const key = String(keyword || '').toLowerCase();
    if (!key || !(key in HENTAI_ENDPOINTS)) {
        return {
            content: `You have to enter a valid keyword!\n\`${Object.keys(HENTAI_ENDPOINTS).join(' | ')}\``,
        };
    }
    try {
        const res = await fetch(HENTAI_ENDPOINTS[key], { signal: AbortSignal.timeout(7000) });
        const body = await res.json();
        const imageUrl = body?.url || body?.link;
        if (!imageUrl) {
            return { content: 'Could not retrieve image for that keyword right now.' };
        }
        return {
            embeds: [createEmbed({ color: 0x000000, image: imageUrl, timestamp: true })],
        };
    } catch {
        return { content: 'Failed to contact nekos.life API right now.' };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('porn')
        .setDescription('Sends an NSFW picture/gif of your chosen keyword (NSFW channels only)')
        .setNSFW(true)
        .addStringOption((opt) =>
            opt
                .setName('keyword')
                .setDescription('Category keyword')
                .setRequired(true)
                .addChoices(...Object.keys(HENTAI_ENDPOINTS).map((k) => ({ name: k, value: k })))
        ),
    help: {
        name: 'porn',
        description: 'Sends a porn picture/gif of your chosen keyword',
        permission: 'None',
        category: null,
        usage: 'porn <search>',
    },
    async execute(interaction) {
        if (!interaction.channel.nsfw) {
            await interaction.reply({ content: 'This is not a NSFW channel!', flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.deferReply();
        const payload = await buildNsfwPayload(interaction.channel, interaction.options.getString('keyword', true));
        await interaction.editReply({ embeds: payload.embeds, content: payload.content });
    },
    async run(message, args) {
        const payload = await buildNsfwPayload(message.channel, args[0]);
        await message.reply({ embeds: payload.embeds, content: payload.content });
    },
};
