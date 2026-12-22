'use strict';

const { SlashCommandBuilder, ChannelType, MessageFlags } = require('discord.js');

async function handleAdminAction({ action, arg, ctx, user }) {
    const allowedRanks = ['superadmin', 'admin'];
    if (user.id !== ctx.config.owner && !allowedRanks.includes(ctx.rank)) {
        return 'Unauthorized! Only bot admins/superadmins can use this command.';
    }

    switch (action) {
        case 'panel':
            return ctx.config.web.panelUrl;
        case 'reload': {
            const count = ctx.client.reloadCommands();
            return `All ${count} commands have been reloaded!`;
        }
        case 'fetch': {
            if (!arg) return 'Please specify a user-id!';
            try {
                const u = await ctx.client.users.fetch(arg);
                return u.tag;
            } catch {
                return 'Invalid user-id entered!';
            }
        }
        case 'geninvite': {
            if (!arg) return 'You need to enter a guild name or ID';
            const guild =
                ctx.client.guilds.cache.get(arg) ||
                ctx.client.guilds.cache.find((g) => g.name.toLowerCase() === arg.toLowerCase());
            if (!guild) return `The guild \`${arg}\` does not exist!`;
            try {
                const invites = await guild.invites.fetch();
                if (invites.size > 0) return invites.first().url;
                const ch = guild.channels.cache.find((c) => c.type === ChannelType.GuildText);
                if (!ch) return 'No text channel found to create an invite.';
                const inv = await ch.createInvite({ maxUses: 1, unique: true });
                return `Created invite on guild ${guild.name}: ${inv.url}`;
            } catch {
                return "I couldn't generate an invite due to insufficient permissions!";
            }
        }
        case 'ban': {
            if (!arg) return 'Please specify `<userId> [reason]`!';
            const [targetId, ...reasonParts] = arg.split(/\s+/);
            const reason = reasonParts.join(' ') || 'Banned by admin command';
            const res = await ctx.db.bans.add(targetId, user.id, reason, false);
            if (res.ok) {
                await ctx.client.loggerService.logEvent(
                    5,
                    `[GlobalBan] ${user.tag} (${user.id}) banned ${targetId} — Reason: ${reason}`
                );
            }
            return res.ok ? `Banned \`${targetId}\` from bot usage.` : 'User is already banned!';
        }
        case 'unban': {
            if (!arg) return 'Please specify a user-id!';
            const ok = await ctx.db.bans.remove(arg, {
                onlyNonPermanent: user.id !== ctx.config.owner && ctx.rank !== 'superadmin',
            });
            if (ok) {
                await ctx.client.loggerService.logEvent(
                    5,
                    `[GlobalUnban] ${user.tag} (${user.id}) unbanned ${arg}`
                );
            }
            return ok ? `Unbanned \`${arg}\`!` : 'User not found or ban is permanent.';
        }
        case 'restart':
            await ctx.client.loggerService.logEvent(6, `[System] Bot restart requested by ${user.tag} (${user.id})`);
            setTimeout(() => process.exit(1), 500);
            return '♻ Bot is restarting now!';
        case 'shutdown':
            if (user.id !== ctx.config.owner && ctx.rank !== 'superadmin') {
                return 'Only the owner/superadmin can shut down the bot!';
            }
            await ctx.client.loggerService.logEvent(6, `[System] Bot shutdown requested by ${user.tag} (${user.id})`);
            setTimeout(() => ctx.client.shutdown().then(() => process.exit(0)), 500);
            return '⚠ Major shutdown has been initiated!';
        case 'test':
            return 'Test command — Firefly v2 admin system is operational!';
        default:
            return 'Valid options are: `panel`, `reload`, `fetch`, `geninvite`, `ban`, `unban`, `restart`, `shutdown`, `test`';
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('admin')
        .setDescription('Bot administration commands (Team Admins only)')
        .addStringOption((opt) =>
            opt
                .setName('action')
                .setDescription('Admin action to execute')
                .setRequired(true)
                .addChoices(
                    { name: 'panel', value: 'panel' },
                    { name: 'reload', value: 'reload' },
                    { name: 'fetch', value: 'fetch' },
                    { name: 'geninvite', value: 'geninvite' },
                    { name: 'ban', value: 'ban' },
                    { name: 'unban', value: 'unban' },
                    { name: 'restart', value: 'restart' },
                    { name: 'shutdown', value: 'shutdown' },
                    { name: 'test', value: 'test' }
                )
        )
        .addStringOption((opt) => opt.setName('arg').setDescription('Optional argument')),
    help: {
        name: 'admin',
        description: 'Administration stuff',
        permission: 'OP',
        category: null,
        usage: 'admin <panel/reload/fetch/geninvite/ban/unban/restart/shutdown/test> [arg]',
    },
    async execute(interaction, ctx) {
        const msg = await handleAdminAction({
            action: interaction.options.getString('action', true),
            arg: interaction.options.getString('arg'),
            ctx,
            user: interaction.user,
        });
        await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral });
    },
};
