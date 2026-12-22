'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed } = require('../utils/discord');

async function fetchMeme() {
    try {
        const res = await fetch('https://api.imgflip.com/get_memes', {
            headers: { 'User-Agent': 'FireflyDiscordBot/2.2' },
            signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return null;
        const data = await res.json();
        const memes = data?.data?.memes;
        if (!Array.isArray(memes) || memes.length === 0) return null;
        const pick = memes[Math.floor(Math.random() * memes.length)];
        return { title: pick.name, image: pick.url, link: 'https://imgflip.com/memetemplates' };
    } catch {
        return null;
    }
}

async function buildMemePayload(authorTag, color = 0x5865f2) {
    const meme = await fetchMeme();
    if (!meme) {
        return { content: 'Could not fetch a meme right now. Please try again later!' };
    }
    return {
        embeds: [
            createEmbed({
                color,
                title: meme.title,
                image: meme.image,
                footer: { text: `Requested by ${authorTag} • imgflip` },
                timestamp: true,
            }),
        ],
    };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('meme')
        .setDescription('Sends a random popular meme template'),
    help: {
        name: 'meme',
        description: 'Sends a random popular meme',
        permission: 'None',
        category: 'Fun',
        usage: 'meme',
    },
    async execute(interaction, ctx) {
        await interaction.deferReply();
        const color = ctx.guildData?.embed_color || 0x5865f2;
        const payload = await buildMemePayload(interaction.user.tag, color);
        await interaction.editReply(payload);
    },
    async run(message, args, ctx) {
        const color = ctx.guildData?.embed_color || 0x5865f2;
        const payload = await buildMemePayload(message.author.tag, color);
        await message.reply(payload);
    },
};
