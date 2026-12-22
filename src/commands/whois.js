'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed, truncate } = require('../utils/discord');

const IPV4_IPV6_REGEX = /^((([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])|([0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4})$/;
const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

async function buildWhoisPayload(target, apiKey) {
    if (!target) return { content: 'You need to enter an IPv4, IPv6, or domain!' };

    if (IPV4_IPV6_REGEX.test(target)) {
        try {
            const res = await fetch(
                `https://ipinfo.io/${encodeURIComponent(target)}/json?token=${encodeURIComponent(apiKey)}`,
                { signal: AbortSignal.timeout(7000) }
            );
            const body = await res.json();
            if (!res.ok || body.error || body.bogon) {
                return { content: 'Invalid IP-address!' };
            }
            const embed = createEmbed({
                title: 'IP-Address Information',
                color: 0xff0000,
                description: `**${body.ip}**${body.hostname ? ` (${body.hostname})` : ''}`,
                timestamp: true,
            }).addFields(
                { name: 'City', value: `\`${body.city || 'N/A'} (ZIP: ${body.postal || 'N/A'})\``, inline: true },
                { name: 'Region', value: `\`${body.region || 'N/A'}\``, inline: true },
                { name: 'Country', value: `\`${body.country || 'N/A'}\``, inline: true },
                { name: 'Coordinates', value: `\`${body.loc ? body.loc.split(',').join(', ') : 'N/A'}\``, inline: true },
                { name: 'Timezone', value: `\`${body.timezone ? body.timezone.toUpperCase() : 'N/A'}\``, inline: true }
            );
            return { embeds: [embed] };
        } catch {
            return { content: 'Failed to reach ipinfo.io!' };
        }
    }

    if (DOMAIN_REGEX.test(target)) {
        try {
            const res = await fetch(
                `https://host.io/api/dns/${encodeURIComponent(target)}?token=${encodeURIComponent(apiKey)}`,
                { signal: AbortSignal.timeout(7000) }
            );
            const body = await res.json();
            if (!res.ok || !body.domain) {
                return { content: 'Invalid Domain!' };
            }
            const embed = createEmbed({
                title: 'Domain DNS-Entries',
                color: 0x0066ff,
                description: `**${body.domain}**`,
            });
            for (const [k, v] of Object.entries(body)) {
                if (k !== 'domain' && Array.isArray(v) && v.length > 0) {
                    embed.addFields({ name: `**${k.toUpperCase()}**`, value: `\`${truncate(v.join('\n'), 1000)}\`` });
                }
            }
            return { embeds: [embed] };
        } catch {
            return { content: 'Invalid Domain!' };
        }
    }

    return { content: 'You need to enter a valid IPv4, IPv6 or Domain!' };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('whois')
        .setDescription('Detailed IP/Domain lookup (OP only)')
        .addStringOption((opt) => opt.setName('target').setDescription('IPv4, IPv6, or domain').setRequired(true)),
    help: {
        name: 'whois',
        description: 'Detailed IP/Domain info',
        permission: 'OP',
        category: null,
        usage: 'whois <ipv4/ipv6/domain>',
    },
    async execute(interaction, ctx) {
        await interaction.deferReply();
        const payload = await buildWhoisPayload(
            interaction.options.getString('target', true),
            ctx.config.apis.hostio
        );
        await interaction.editReply(payload);
    },
    async run(message, args, ctx) {
        const payload = await buildWhoisPayload(args[0], ctx.config.apis.hostio);
        await message.reply(payload);
    },
};
