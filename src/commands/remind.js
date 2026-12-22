'use strict';

const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');

function parseDurationMs(input) {
    const m = String(input || '').trim().match(/^(\d+)\s*(s|m|h|d)$/i);
    if (!m) return null;
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
    const ms = val * mult;
    if (ms < 5_000 || ms > 365 * 86_400_000) return null;
    return ms;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remind')
        .setDescription('Set, list, or delete personal reminders')
        .addSubcommand((sub) =>
            sub
                .setName('set')
                .setDescription('Set a new reminder')
                .addStringOption((opt) => opt.setName('in').setDescription('Time from now (e.g. 30s, 10m, 2h, 1d)').setRequired(true))
                .addStringOption((opt) => opt.setName('message').setDescription('What to remind you about').setRequired(true).setMaxLength(500))
        )
        .addSubcommand((sub) => sub.setName('list').setDescription('List your active reminders'))
        .addSubcommand((sub) =>
            sub
                .setName('delete')
                .setDescription('Delete one of your reminders by ID')
                .addIntegerOption((opt) => opt.setName('id').setDescription('Reminder ID').setRequired(true))
        ),
    help: {
        name: 'remind',
        description: 'Set, list, or delete personal reminders',
        permission: 'None',
        category: 'Utility',
        usage: 'remind <set/list/delete>',
    },
    async execute(interaction, ctx) {
        const sub = interaction.options.getSubcommand();
        if (sub === 'set') {
            const ms = parseDurationMs(interaction.options.getString('in', true));
            if (!ms) {
                await interaction.reply({
                    content: 'Invalid duration! Use formats like `30s`, `10m`, `2h`, or `1d`.',
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            const message = interaction.options.getString('message', true);
            const remindAt = new Date(Date.now() + ms);
            const row = await ctx.db.reminders.create({
                userId: interaction.user.id,
                guildId: interaction.guildId,
                channelId: interaction.channelId,
                message,
                remindAt,
            });
            const unix = Math.floor(remindAt.getTime() / 1000);
            await interaction.reply({
                content: `⏰ Reminder **#${row.id}** set for <t:${unix}:R> (<t:${unix}:f>): \`${message}\``,
                flags: MessageFlags.Ephemeral,
            });
        } else if (sub === 'list') {
            const list = await ctx.db.reminders.listByUser(interaction.user.id);
            if (!list.length) {
                await interaction.reply({ content: 'You have no active reminders.', flags: MessageFlags.Ephemeral });
                return;
            }
            const embed = createEmbed({
                title: '⏰ Your Reminders',
                color: ctx.guildData?.embed_color || 0x5865f2,
                description: list
                    .map((r) => `**#${r.id}** — <t:${Math.floor(new Date(r.remind_at).getTime() / 1000)}:R>: ${r.message}`)
                    .join('\n')
                    .slice(0, 4000),
            });
            await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        } else if (sub === 'delete') {
            const id = interaction.options.getInteger('id', true);
            const ok = await ctx.db.reminders.delete(id, interaction.user.id);
            await interaction.reply({
                content: ok ? `Deleted reminder **#${id}**.` : `Reminder **#${id}** not found.`,
                flags: MessageFlags.Ephemeral,
            });
        }
    },
};
