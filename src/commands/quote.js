'use strict';

const path = require('node:path');
const { SlashCommandBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const Lang = require('../lang');

const FONT_PATH = path.join(__dirname, '..', 'assets', 'EBGaramond-VariableFont_wght.ttf');
try {
    GlobalFonts.registerFromPath(FONT_PATH, 'EB Garamond');
} catch {
    // fallback if already registered
}

const CONFIG = {
    width: 1000,
    height: 630,
    avatar: { size: 175, marginTop: 30 },
    text: { lineHeight: 48, charsPerLine: 46, maxChars: 250 },
};

const VALID_URL = /^https?:\/\/.+/i;

function wrapText(text, maxChars) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
        if (!current) {
            current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
            current += ` ${word}`;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines;
}

async function makeQuote(author, text, imageUrl = null) {
    const canvas = createCanvas(CONFIG.width, CONFIG.height);
    const ctx = canvas.getContext('2d');

    let loadedImage = null;
    if (imageUrl) {
        try {
            const res = await fetch(imageUrl, { signal: AbortSignal.timeout(7000) });
            if (!res.ok) return null;
            const arr = Buffer.from(await res.arrayBuffer());
            loadedImage = await loadImage(arr);
        } catch {
            return null;
        }
    }

    const pullUp = !loadedImage ? CONFIG.height / 2 - CONFIG.height / 3 : 0;

    ctx.fillStyle = '#191919';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'white';
    ctx.font = `${loadedImage ? 50 : 67}px Arial`;
    ctx.fillText(author, CONFIG.width / 2, CONFIG.height / 2 - 50 - pullUp);

    if (loadedImage) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(
            CONFIG.width / 2,
            CONFIG.avatar.marginTop + CONFIG.avatar.size / 2,
            CONFIG.avatar.size * 0.5,
            0,
            2 * Math.PI,
            false
        );
        ctx.clip();
        ctx.drawImage(
            loadedImage,
            CONFIG.width / 2 - CONFIG.avatar.size / 2,
            CONFIG.avatar.marginTop,
            CONFIG.avatar.size,
            CONFIG.avatar.size
        );
        ctx.restore();
    }

    ctx.font = `45px "EB Garamond"`;
    const lines = wrapText(text, CONFIG.text.charsPerLine);
    const totalHeight = (lines.length - 1) * CONFIG.text.lineHeight;
    const baseY = loadedImage ? (CONFIG.height / 3) * 2 + 20 : (CONFIG.height / 5) * 3;

    lines.forEach((line, i) => {
        const prefix = i === 0 ? '"' : '';
        const suffix = i === lines.length - 1 ? '"' : '';
        ctx.fillText(`${prefix}${line}${suffix}`, CONFIG.width / 2, baseY + i * CONFIG.text.lineHeight - totalHeight / 2);
    });

    return canvas.toBuffer('image/png');
}

async function fetchRandomQuote() {
    const sources = [
        {
            url: 'https://dummyjson.com/quotes/random',
            parse: (j) => (j?.quote && j?.author ? { author: j.author, text: j.quote } : null),
        },
        {
            url: 'https://api.quotable.io/random',
            parse: (j) => (j?.content && j?.author ? { author: j.author, text: j.content } : null),
        },
    ];
    for (const s of sources) {
        try {
            const res = await fetch(s.url, { signal: AbortSignal.timeout(7000) });
            if (!res.ok) continue;
            const data = await res.json();
            const parsed = s.parse(data);
            if (parsed) return parsed;
        } catch {
            // try fallback
        }
    }
    return null;
}

const name = 'quote';

module.exports = {
    data: new SlashCommandBuilder()
        .setName(name)
        .setDescription('Generates an image with a quote')
        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'description'))
        .addSubcommand((sub) =>
            sub
                .setName('user')
                .setDescription('Generates a quote from a Discord user')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'user.description'))
                .addUserOption((opt) =>
                    opt
                        .setName('user')
                        .setDescription('The author of the quote')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'user.user.description'))
                        .setRequired(true)
                )
                .addStringOption((opt) =>
                    opt
                        .setName('text')
                        .setDescription('The text of the quote')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'user.text.description'))
                        .setRequired(true)
                        .setMaxLength(CONFIG.text.maxChars)
                )
        )
        .addSubcommand((sub) =>
            sub
                .setName('person')
                .setDescription('Generates a quote from a real person')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'person.description'))
                .addStringOption((opt) =>
                    opt
                        .setName('person')
                        .setDescription('The name of that person')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'person.person.description'))
                        .setMaxLength(30)
                        .setRequired(true)
                )
                .addStringOption((opt) =>
                    opt
                        .setName('text')
                        .setDescription('The text of the quote')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'person.text.description'))
                        .setRequired(true)
                        .setMaxLength(CONFIG.text.maxChars)
                )
                .addStringOption((opt) =>
                    opt
                        .setName('image')
                        .setDescription('Optional URL of an image for this quote')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'person.image.description'))
                )
        )
        .addSubcommand((sub) =>
            sub
                .setName('random')
                .setDescription('Generates a random quote')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'random.description'))
        ),
    help: {
        name,
        description: 'Generates an image with a quote',
        permission: 'None',
        category: 'Fun',
        usage: 'quote <user/person/random>',
    },
    async execute(interaction, ctx) {
        const sub = interaction.options.getSubcommand();
        const t = ctx.translation || {};
        const filename = `${t.filename || 'quote'}.png`;

        if (sub === 'user') {
            await interaction.deferReply();
            const user = interaction.options.getUser('user', true);
            const text = interaction.options.getString('text', true);
            const avatar = user.displayAvatarURL({ size: 512, extension: 'png' });
            const buffer = await makeQuote(user.tag, text, avatar);
            if (!buffer) {
                await interaction.editReply(t.error_fetch_image || 'Could not fetch user avatar.');
                return;
            }
            await interaction.editReply({ files: [new AttachmentBuilder(buffer, { name: filename })] });
        } else if (sub === 'person') {
            const person = interaction.options.getString('person', true);
            const text = interaction.options.getString('text', true);
            const image = interaction.options.getString('image');
            if (image && !VALID_URL.test(image)) {
                await interaction.reply({
                    content: (t.valid_formats || 'Please provide a valid URL ({{formats}}).').replace(
                        '{{formats}}',
                        'PNG, JPG, GIF, WEBP'
                    ),
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            await interaction.deferReply();
            const buffer = await makeQuote(person, text, image || null);
            if (!buffer) {
                await interaction.editReply(t.error_fetch_image || 'Could not fetch the provided image!');
                return;
            }
            await interaction.editReply({ files: [new AttachmentBuilder(buffer, { name: filename })] });
        } else if (sub === 'random') {
            await interaction.deferReply();
            const q = await fetchRandomQuote();
            if (!q) {
                await interaction.editReply(t.error || 'Could not fetch a random quote right now!');
                return;
            }
            const buffer = await makeQuote(q.author, q.text, null);
            await interaction.editReply({ files: [new AttachmentBuilder(buffer, { name: filename })] });
        }
    },
};
