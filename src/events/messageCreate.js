'use strict';

const { Events } = require('discord.js');
const Lang = require('../lang');

module.exports = {
    name: Events.MessageCreate,
    async execute(message, client) {
        if (message.author.bot) return;
        if (client.db.bans.isBanned(message.author.id)) {
            if (!message.inGuild()) {
                await client.loggerService.logEvent(
                    4,
                    `[DM][BANNED] ${message.author.tag} (${message.author.id}) > ${message.content || '[no content]'}`,
                    message.createdTimestamp
                );
            }
            return;
        }

        if (!message.inGuild()) {
            const attList = [...(message.attachments?.values() || [])].map((a) => a.url);
            const attText = attList.length > 0 ? ` [attachments: ${attList.join(', ')}]` : '';
            const content = message.content || (attList.length > 0 ? '' : '[no content]');
            await client.loggerService.logEvent(
                3,
                `[DM] ${message.author.tag} (${message.author.id}) > ${content}${attText}`,
                message.createdTimestamp
            );
            return;
        }

        const { guild: guildData } = await client.db.guilds.ensure(
            message.guild.id,
            client.config.defaultPrefix || '$'
        );

        // AFK auto-clear & mention notification
        const ownAfk = await client.db.afk.get(message.guild.id, message.author.id).catch(() => null);
        if (ownAfk) {
            await client.db.afk.clear(message.guild.id, message.author.id).catch(() => null);
            await message.reply(`Welcome back ${message.author}! I removed your AFK status.`).catch(() => null);
        }
        if (message.mentions?.users?.size > 0) {
            const ids = [...message.mentions.users.keys()].filter((id) => id !== message.author.id);
            const afkMatches = await client.db.afk.getMany(message.guild.id, ids).catch(() => []);
            if (afkMatches.length > 0) {
                const lines = afkMatches.map(
                    (a) =>
                        `<@${a.user_id}> is AFK: **${a.reason}** (<t:${Math.floor(new Date(a.since).getTime() / 1000)}:R>)`
                );
                await message.reply(lines.join('\n')).catch(() => null);
            }
        }

        // Counting Game channel handling
        if (guildData.counting_channel && guildData.counting_channel === message.channel.id) {
            const lang = Lang.getEventTranslation('countingGame', guildData.language) || {};
            const number = Number.parseInt((message.content || '').trim(), 10);

            if (Number.isNaN(number)) {
                await message.delete().catch(() => null);
                const warn = await message.channel.send(lang.only_numbers || 'Only numbers are allowed!').catch(() => null);
                if (warn) setTimeout(() => warn.delete().catch(() => null), 2000);
                return;
            }
            if (message.author.id === guildData.counting_last_user) {
                await message.delete().catch(() => null);
                const warn = await message.channel.send(lang.other_user || 'Wait for another user to count!').catch(() => null);
                if (warn) setTimeout(() => warn.delete().catch(() => null), 2000);
                return;
            }
            if (guildData.counting_last_number === 0 && number !== 1) {
                const warn = await message.reply(lang.start_with_one || 'Start counting with `1`!').catch(() => null);
                if (warn) setTimeout(() => warn.delete().catch(() => null), 2000);
                return;
            }
            if (number !== guildData.counting_last_number + 1) {
                const last = guildData.counting_last_number;
                await client.db.guilds.resetCounting(message.guild.id, false);
                await message.channel
                    .send(
                        (lang.reset || '{{user}} ruined it at {{number}}! Starting over at 1.')
                            .replace('{{user}}', message.author.toString())
                            .replace('{{number}}', String(last))
                    )
                    .catch(() => null);
            } else {
                await client.db.guilds.updateCounting(message.guild.id, message.author.id, number);
            }
            return;
        }

        // Premium XP Leveling
        await client.levelingService.awardMessageXp(message);
    },
};
