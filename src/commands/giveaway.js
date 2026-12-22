'use strict';

const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags,
} = require('discord.js');
const { createEmbed } = require('../utils/discord');

function parseDurationMs(input) {
    const m = String(input || '').trim().match(/^(\d+)\s*(s|m|h|d)$/i);
    if (!m) return null;
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
    const ms = val * mult;
    if (ms < 10_000 || ms > 30 * 86_400_000) return null;
    return ms;
}

function pickWinners(entries, count) {
    const pool = [...entries];
    const winners = [];
    while (winners.length < count && pool.length > 0) {
        const idx = Math.floor(Math.random() * pool.length);
        winners.push(pool.splice(idx, 1)[0]);
    }
    return winners;
}

async function finishGiveaway(client, gw) {
    const entries = Array.isArray(gw.entries) ? gw.entries : [];
    const winners = pickWinners(entries, gw.winner_count || 1);
    await client.db.giveaways.markEnded(gw.message_id, winners);

    try {
        const guild = await client.guilds.fetch(gw.guild_id);
        const channel = await guild.channels.fetch(gw.channel_id);
        if (!channel || !channel.isTextBased()) return winners;
        const msg = await channel.messages.fetch(gw.message_id).catch(() => null);
        const winnerText = winners.length > 0 ? winners.map((id) => `<@${id}>`).join(', ') : 'No valid entries.';

        const embed = createEmbed({
            title: `🎉 Giveaway Ended — ${gw.prize}`,
            color: 0x10b981,
            description: `**Winner(s):** ${winnerText}\n**Hosted by:** <@${gw.host_id}>\n**Entries:** ${entries.length}`,
            timestamp: true,
        });

        const disabledRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('gw_enter')
                .setLabel(`Ended (${entries.length})`)
                .setEmoji('🎉')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(true)
        );

        if (msg) await msg.edit({ embeds: [embed], components: [disabledRow] }).catch(() => null);
        if (winners.length > 0) {
            await channel.send(`Congratulations ${winnerText}! You won **${gw.prize}**! 🎉`).catch(() => null);
        } else {
            await channel.send(`Giveaway for **${gw.prize}** ended with no entries.`).catch(() => null);
        }
    } catch {
        // channel/guild unavailable
    }
    return winners;
}

module.exports = {
    finishGiveaway,
    pickWinners,
    data: new SlashCommandBuilder()
        .setName('giveaway')
        .setDescription('Start, end, or reroll persistent button giveaways')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .setDMPermission(false)
        .addSubcommand((sub) =>
            sub
                .setName('start')
                .setDescription('Start a new giveaway in the current channel')
                .addStringOption((opt) => opt.setName('duration').setDescription('Duration (e.g. 30s, 10m, 2h, 1d)').setRequired(true))
                .addStringOption((opt) => opt.setName('prize').setDescription('What you are giving away').setRequired(true).setMaxLength(200))
                .addIntegerOption((opt) => opt.setName('winners').setDescription('Number of winners (1-10)').setMinValue(1).setMaxValue(10))
        )
        .addSubcommand((sub) =>
            sub
                .setName('end')
                .setDescription('End an active giveaway immediately')
                .addStringOption((opt) => opt.setName('message_id').setDescription('Giveaway message ID').setRequired(true))
        )
        .addSubcommand((sub) =>
            sub
                .setName('reroll')
                .setDescription('Pick a new winner for an ended giveaway')
                .addStringOption((opt) => opt.setName('message_id').setDescription('Giveaway message ID').setRequired(true))
        ),
    help: {
        name: 'giveaway',
        description: 'Persistent giveaways with button entry (Free: max 2 active, Premium: unlimited)',
        permission: 'MANAGE_GUILD',
        category: 'Utility',
        usage: 'giveaway <start/end/reroll>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const sub = interaction.options.getSubcommand();

        if (sub === 'start') {
            const isPremium = Boolean(ctx.guildData?.premium);
            if (!isPremium) {
                const activeCount = await ctx.db.giveaways.countActiveByGuild(interaction.guild.id);
                if (activeCount >= 2) {
                    await interaction.reply({
                        content: 'Free servers can have up to **2 active giveaways**! Upgrade to **Firefly Premium** (`/premium`) for unlimited giveaways.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
            }

            const durationRaw = interaction.options.getString('duration', true);
            const ms = parseDurationMs(durationRaw);
            if (!ms) {
                await interaction.reply({
                    content: 'Invalid duration! Use formats like `30s`, `10m`, `2h`, or `1d` (between 10s and 30d).',
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            const prize = interaction.options.getString('prize', true);
            const winnerCount = interaction.options.getInteger('winners') || 1;
            const endsAt = new Date(Date.now() + ms);
            const endUnix = Math.floor(endsAt.getTime() / 1000);

            const embed = createEmbed({
                title: `🎉 ${prize}`,
                color: ctx.guildData?.embed_color || 0xf59e0b,
                description:
                    `Click **Enter** below to participate!\n\n` +
                    `**Ends:** <t:${endUnix}:R> (<t:${endUnix}:f>)\n` +
                    `**Winners:** ${winnerCount}\n` +
                    `**Hosted by:** ${interaction.user}\n` +
                    `**Entries:** 0`,
                timestamp: true,
            });

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('gw_enter').setLabel('Enter (0)').setEmoji('🎉').setStyle(ButtonStyle.Primary)
            );

            const sent = await interaction.channel.send({ embeds: [embed], components: [row] });
            await ctx.db.giveaways.create({
                messageId: sent.id,
                guildId: interaction.guild.id,
                channelId: interaction.channel.id,
                hostId: interaction.user.id,
                prize,
                winnerCount,
                endsAt,
            });

            await interaction.reply({ content: `Giveaway started! Message ID: \`${sent.id}\``, flags: MessageFlags.Ephemeral });
        } else if (sub === 'end') {
            const msgId = interaction.options.getString('message_id', true).trim();
            const gw = await ctx.db.giveaways.get(msgId);
            if (!gw || gw.guild_id !== interaction.guild.id) {
                await interaction.reply({ content: 'Giveaway not found on this server.', flags: MessageFlags.Ephemeral });
                return;
            }
            if (gw.ended) {
                await interaction.reply({ content: 'This giveaway has already ended.', flags: MessageFlags.Ephemeral });
                return;
            }
            await finishGiveaway(ctx.client, gw);
            await interaction.reply({ content: 'Giveaway ended!', flags: MessageFlags.Ephemeral });
        } else if (sub === 'reroll') {
            const msgId = interaction.options.getString('message_id', true).trim();
            const gw = await ctx.db.giveaways.get(msgId);
            if (!gw || gw.guild_id !== interaction.guild.id || !gw.ended) {
                await interaction.reply({ content: 'Ended giveaway not found on this server.', flags: MessageFlags.Ephemeral });
                return;
            }
            const entries = Array.isArray(gw.entries) ? gw.entries : [];
            const winners = pickWinners(entries, gw.winner_count || 1);
            if (!winners.length) {
                await interaction.reply({ content: 'No entries to reroll.', flags: MessageFlags.Ephemeral });
                return;
            }
            await interaction.reply(`🎉 Rerolled winner(s) for **${gw.prize}**: ${winners.map((id) => `<@${id}>`).join(', ')}!`);
        }
    },
};
