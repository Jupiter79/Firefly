'use strict';

const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const PERMISSION_MAP = {
    ADMINISTRATOR: PermissionFlagsBits.Administrator,
    BAN_MEMBERS: PermissionFlagsBits.BanMembers,
    KICK_MEMBERS: PermissionFlagsBits.KickMembers,
    MANAGE_ROLES: PermissionFlagsBits.ManageRoles,
    MANAGE_MESSAGES: PermissionFlagsBits.ManageMessages,
    MANAGE_CHANNELS: PermissionFlagsBits.ManageChannels,
    MANAGE_GUILD: PermissionFlagsBits.ManageGuild,
    VIEW_CHANNEL: PermissionFlagsBits.ViewChannel,
    SEND_MESSAGES: PermissionFlagsBits.SendMessages,
};

const ELEVATED_RANKS = ['superadmin', 'admin', 'coadmin'];

function mapPermission(permission) {
    if (!permission || permission === 'None' || permission === 'OP') return null;
    return PERMISSION_MAP[permission] ?? null;
}

function hasCommandPermission({ permission, member, userId, rank, ownerId }) {
    if (!permission || permission === 'None') return true;
    if (userId && ownerId && userId === ownerId) return true;
    if (rank && ELEVATED_RANKS.includes(rank)) return true;
    if (permission === 'OP') return false;
    const bit = mapPermission(permission);
    if (!bit) return false;
    return Boolean(member?.permissions?.has(bit));
}

function makeId(length) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < length; i++) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

function getOrdinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatDuration(ms) {
    if (ms <= 0) return [];
    const yearsR = ms % (1000 * 60 * 60 * 24 * 365);
    const years = Math.floor(ms / (1000 * 60 * 60 * 24 * 365));
    const monthsR = yearsR % (1000 * 60 * 60 * 24 * 30);
    const months = Math.floor(yearsR / (1000 * 60 * 60 * 24 * 30));
    const daysR = monthsR % (1000 * 60 * 60 * 24);
    const days = Math.floor(monthsR / (1000 * 60 * 60 * 24));
    const hoursR = daysR % (1000 * 60 * 60);
    const hours = Math.floor(daysR / (1000 * 60 * 60));
    const minutesR = hoursR % (1000 * 60);
    const minutes = Math.floor(hoursR / (1000 * 60));
    const seconds = Math.round(minutesR / 1000);

    const values = { Year: years, Month: months, Day: days, Hour: hours, Minute: minutes, Second: seconds };
    return Object.entries(values)
        .filter(([, v]) => v !== 0)
        .map(([k, v]) => (v > 1 ? `${v} ${k}s` : `${v} ${k}`));
}

function formatDateTime(input) {
    const d = input instanceof Date ? input : new Date(input);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

function calcLevel(points, constant = 0.25) {
    return Number((constant * Math.floor(Math.sqrt(Math.max(0, Number(points) || 0)))).toFixed(0));
}

function truncate(str, max = 1024) {
    const s = String(str ?? '');
    if (s.length <= max) return s;
    return `${s.slice(0, max - 3)}...`;
}

function createEmbed(options = {}) {
    const embed = new EmbedBuilder();
    if (options.color !== undefined) embed.setColor(options.color);
    if (options.title) embed.setTitle(truncate(options.title, 256));
    if (options.description) embed.setDescription(truncate(options.description, 4096));
    if (options.author) embed.setAuthor(options.author);
    if (options.footer) embed.setFooter(options.footer);
    if (options.thumbnail) embed.setThumbnail(options.thumbnail);
    if (options.image) embed.setImage(options.image);
    if (options.timestamp) embed.setTimestamp(options.timestamp === true ? new Date() : options.timestamp);
    return embed;
}

function applyWildcards(template, { member, author, guild, ownerTag }) {
    const replacements = {
        member: member ? member.toString() : author.toString(),
        'server.member_count': String(guild.memberCount),
        'server.name': guild.name,
        'server.owner': ownerTag,
        random: String(Math.floor(Math.random() * 10) + 1),
    };
    let out = String(template);
    for (const [key, val] of Object.entries(replacements)) {
        out = out.replaceAll(`{${key}}`, val);
    }
    return out;
}

async function resolveGuildMember(guild, input) {
    if (!guild || !input) return null;
    const idMatch = String(input).match(/(\d{17,22})/);
    if (!idMatch) return null;
    try {
        return await guild.members.fetch(idMatch[1]);
    } catch {
        return null;
    }
}

async function safeReply(target, payload) {
    if ('replied' in target && 'deferred' in target) {
        if (target.replied || target.deferred) {
            return target.followUp(payload);
        }
    }
    return target.reply(payload);
}

module.exports = {
    PERMISSION_MAP,
    ELEVATED_RANKS,
    mapPermission,
    hasCommandPermission,
    makeId,
    getOrdinal,
    formatDuration,
    formatDateTime,
    calcLevel,
    truncate,
    createEmbed,
    applyWildcards,
    resolveGuildMember,
    safeReply,
};
