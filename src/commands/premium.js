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

async function handlePremium({ target, user, guild, token, ctx, isSlash }) {
    const guildData = await ctx.db.guilds.getById(guild.id);
    if (guildData?.premium) {
        return target.reply({
            content: 'This server is already premium! Thank you for supporting this bot! ❤',
            ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}),
        });
    }

    if (!token) {
        return target.reply({
            content: `You can buy a premium token: ${ctx.config.premiumURL}\nIf you already have one, simply type \`${ctx.prefix}premium <token here>\` or \`/premium token:<token>\` to redeem it.`,
            ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}),
        });
    }

    const valid = await ctx.db.premium.tokenExists(token);
    if (!valid) {
        return target.reply({
            content: `Invalid token entered! ${ctx.config.premiumURL}`,
            ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}),
        });
    }

    if (!isSlash) {
        await target.delete().catch(() => null);
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('prem_confirm').setLabel('Redeem').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('prem_cancel').setLabel('Cancel').setEmoji('❌').setStyle(ButtonStyle.Danger)
    );

    const promptText = `${user.toString()}, are you sure you want to redeem this token for **${guild.name}**? You **cannot** transfer premium to another server! (20s)`;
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
                await ctx.db.guilds.cacheRows(true);
                await btn.update({
                    content: `${user.toString()}, your token has been successfully redeemed! Thank you for supporting this bot ❤`,
                    components: [],
                });
            } else {
                await btn.update({ content: 'Token was already redeemed!', components: [] });
            }
        } else {
            await btn.update({ content: `${user.toString()}, token not redeemed.`, components: [] });
        }
    } catch {
        const editPayload = { content: `${user.toString()}, token not redeemed (timed out).`, components: [] };
        if (isSlash) await target.editReply(editPayload).catch(() => null);
        else await sent.edit(editPayload).catch(() => null);
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('premium')
        .setDescription('Check premium status or redeem a premium token')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setDMPermission(false)
        .addStringOption((opt) => opt.setName('token').setDescription('Optional premium token to redeem')),
    help: {
        name: 'premium',
        description: 'Lets you redeem a premium token or sends your current premium status',
        permission: 'ADMINISTRATOR',
        category: 'Premium',
        usage: 'premium <token>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        await handlePremium({
            target: interaction,
            user: interaction.user,
            guild: interaction.guild,
            token: interaction.options.getString('token'),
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
