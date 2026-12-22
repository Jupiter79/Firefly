'use strict';

const { SlashCommandBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { calcLevel } = require('../utils/discord');

function pointsForLevel(level, constant = 0.25) {
    return Math.ceil((level / constant) ** 2);
}

async function renderRankCard({ user, points, rankPos, constant, accentColor }) {
    const width = 880;
    const height = 240;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const level = calcLevel(points, constant);
    const currLevelXp = pointsForLevel(level, constant);
    const nextLevelXp = pointsForLevel(level + 1, constant);
    const xpInLevel = Math.max(0, points - currLevelXp);
    const xpNeeded = Math.max(1, nextLevelXp - currLevelXp);
    const progress = Math.min(1, xpInLevel / xpNeeded);

    // Dark background card
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Subtle accent stripe
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 12, height);

    // Avatar
    try {
        const res = await fetch(user.displayAvatarURL({ size: 256, extension: 'png' }), {
            signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
            const avatar = await loadImage(Buffer.from(await res.arrayBuffer()));
            ctx.save();
            ctx.beginPath();
            ctx.arc(115, 120, 74, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(avatar, 41, 46, 148, 148);
            ctx.restore();
        }
    } catch {
        // skip avatar if unavailable
    }

    // Ring around avatar
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(115, 120, 76, 0, Math.PI * 2);
    ctx.stroke();

    // Username
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 38px Arial';
    ctx.fillText(user.username.slice(0, 22), 230, 88);

    // Rank & Level badges
    ctx.font = 'bold 26px Arial';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`RANK #${rankPos || '-'}`, 230, 130);
    ctx.fillStyle = accentColor;
    ctx.fillText(`LEVEL ${level}`, 410, 130);

    // XP progress text
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '22px Arial';
    ctx.fillText(`${points} XP  (${xpInLevel} / ${xpNeeded})`, width - 48, 130);
    ctx.textAlign = 'left';

    // Progress bar track
    const barX = 230;
    const barY = 158;
    const barW = width - 278;
    const barH = 30;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 15);
    ctx.fill();

    // Progress bar fill
    if (progress > 0) {
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(30, barW * progress), barH, 15);
        ctx.fill();
    }

    return canvas.toBuffer('image/png');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rank')
        .setDescription('Display a sleek Canvas rank card for yourself or another member (Premium)')
        .setDMPermission(false)
        .addUserOption((opt) => opt.setName('member').setDescription('Member to inspect')),
    help: {
        name: 'rank',
        description: 'Shows a Canvas-rendered rank card with XP progress (Premium)',
        permission: 'None',
        category: 'Premium',
        usage: 'rank [@member]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        if (!ctx.guildData?.premium) {
            await interaction.reply({
                content: 'Rank cards are a **Firefly Premium** feature! Use `/premium` to learn how to unlock it.',
                flags: MessageFlags.Ephemeral,
            });
            return;
        }
        const target = interaction.options.getUser('member') || interaction.user;
        if (target.bot) {
            await interaction.reply({ content: 'Bots are excluded from the leveling system.', flags: MessageFlags.Ephemeral });
            return;
        }
        await interaction.deferReply();
        const points = await ctx.db.level.getPoints(interaction.guild.id, target.id);
        const top = await ctx.db.level.getTop(interaction.guild.id, 100);
        const rankIdx = top.findIndex((r) => r.user_id === target.id);
        const buffer = await renderRankCard({
            user: target,
            points,
            rankPos: rankIdx === -1 ? null : rankIdx + 1,
            constant: ctx.config.levelSystem.levelConstant,
            accentColor: ctx.guildData?.embed_color || '#f59e0b',
        });
        await interaction.editReply({ files: [new AttachmentBuilder(buffer, { name: 'rank.png' })] });
    },
};
