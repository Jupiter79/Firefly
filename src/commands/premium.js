'use strict';

const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
} = require('discord.js');
const { createEmbed } = require('../utils/discord');

function buildPremiumStatusEmbed(guild, row) {
    const isLifetime = row.premium && (!row.premium_expires_at || row.premium_type === 'lifetime');
    const expiresText = isLifetime
        ? '`Lifetime`'
        : row.premium_expires_at
          ? `<t:${Math.floor(new Date(row.premium_expires_at).getTime() / 1000)}:R>`
          : '`Active`';

    return createEmbed({
        title: `💎 Firefly Premium — ${guild.name}`,
        color: row.premium ? 0xf59e0b : 0x5865f2,
        timestamp: true,
        description: row.premium
            ? 'This server has **Firefly Premium** unlocked! Thank you for supporting Firefly!'
            : 'Upgrade to **Firefly Premium** to unlock all exclusive features below!',
    }).addFields(
        { name: 'Status', value: row.premium ? `✅ Active (${expiresText})` : '❌ Not active', inline: true },
        ...(row.premium_note ? [{ name: 'Note', value: row.premium_note, inline: true }] : []),
        {
            name: 'Premium Perks',
            value: [
                '• 🏆 **Canvas Rank Cards** (`/rank`) & XP leveling system',
                '• 🎖️ **Automatic Level-Up Roles** (`/config levelrole`)',
                '• 🎨 **Custom Bot Embed Color** (`/config color`)',
                '• 🎉 **Unlimited Giveaways** (free: 2 active)',
                '• ⚡ **Unlimited Custom Commands** (free: 15)',
                '• ✅ **Unlimited Reaction Roles** (free: 3)',
            ].join('\n'),
        }
    );
}

async function handlePremium({ target, user, guild, token, ctx, isSlash }) {
    const guildData = await ctx.db.guilds.getById(guild.id);
    if (guildData?.premium) {
        const embed = buildPremiumStatusEmbed(guild, guildData);
        return target.reply({ embeds: [embed], ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }

    if (!token) {
        const embed = buildPremiumStatusEmbed(guild, guildData || { premium: false }).addFields({
            name: 'How to activate',
            value: `${ctx.config.premiumURL}\nJoin our Support Server: ${ctx.config.supportServerURL}\nAlready have a token? Use \`/premium token:<TOKEN>\`!`,
        });
        return target.reply({ embeds: [embed], ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }

    const valid = await ctx.db.premium.tokenExists(token);
    if (!valid) {
        return target.reply({
            content: `Invalid token entered! ${ctx.config.premiumURL}`,
            ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}),
        });
    }

    if (!isSlash) await target.delete().catch(() => null);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('prem_confirm').setLabel('Redeem').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('prem_cancel').setLabel('Cancel').setEmoji('❌').setStyle(ButtonStyle.Danger)
    );

    const promptText = `${user.toString()}, redeem this **Lifetime Premium** token for **${guild.name}**? (20s)`;
    const sent = isSlash
        ? await target.reply({ content: promptText, components: [row], flags: MessageFlags.Ephemeral, fetchReply: true })
        : await target.channel.send({ content: promptText, components: [row] });

    try {
        const btn = await sent.awaitMessageComponent({
            componentType: ComponentType.Button,
            filter: (i) => i.user.id === user.id,
            time: 20_000,
        });

        if (btn.customId === 'prem_confirm') {
            const ok = await ctx.db.premium.redeemToken(guild.id, token);
            if (ok) {
                await ctx.db.guilds.setPremium(guild.id, {
                    premium: true,
                    type: 'lifetime',
                    expiresAt: null,
                    note: `Redeemed token by ${user.tag}`,
                });
                await btn.update({
                    content: `🎉 ${user.toString()}, **Lifetime Premium** is now active on **${guild.name}**! Thank you for supporting Firefly!`,
                    components: [],
                });
            } else {
                await btn.update({ content: 'Token was already redeemed!', components: [] });
            }
        } else {
            await btn.update({ content: 'Token redemption cancelled.', components: [] });
        }
    } catch {
        const editPayload = { content: 'Token redemption timed out.', components: [] };
        if (isSlash) await target.editReply(editPayload).catch(() => null);
        else await sent.edit(editPayload).catch(() => null);
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('premium')
        .setDescription('Check server Premium status, perks, or redeem a token')
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('token').setDescription('Optional premium token to redeem (Admins only)')),
    help: {
        name: 'premium',
        description: 'Shows Premium status/perks or redeems a premium token',
        permission: 'None',
        category: 'Premium',
        usage: 'premium [token]',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const token = interaction.options.getString('token');
        if (token && !interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) && interaction.user.id !== ctx.config.owner) {
            await interaction.reply({ content: 'Only server administrators can redeem tokens.', flags: MessageFlags.Ephemeral });
            return;
        }
        await handlePremium({
            target: interaction,
            user: interaction.user,
            guild: interaction.guild,
            token,
            ctx,
            isSlash: true,
        });
    },
    async run(message, args, ctx) {
        await handlePremium({
            target: message,
            user: message.author,
            guild: message.guild,
            token: args[0] || null,
            ctx,
            isSlash: false,
        });
    },
};
