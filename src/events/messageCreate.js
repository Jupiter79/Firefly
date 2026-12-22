'use strict';

const { Events, PermissionFlagsBits } = require('discord.js');
const { hasCommandPermission, applyWildcards, createEmbed } = require('../utils/discord');
const Lang = require('../lang');

module.exports = {
    name: Events.MessageCreate,
    async execute(message, client) {
        if (message.author.bot) return;

        // Check bot-level ban
        if (client.db.bans.isBanned(message.author.id)) return;

        const teamRow = client.db.team.find('user_id', message.author.id);
        const rank = teamRow ? teamRow.rank : null;
        message.author.rank = rank;

        if (!message.inGuild()) {
            if (!rank || rank === 'guest') {
                await client.loggerService.logEvent(
                    3,
                    `${message.author.tag} > ${message.content || '[no content]'}`,
                    message.createdTimestamp
                );
            }
            return;
        }

        const { guild: guildData } = await client.db.guilds.ensure(
            message.guild.id,
            client.config.defaultPrefix || '$'
        );
        const prefix = guildData.prefix || client.config.defaultPrefix || '$';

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
                const lines = afkMatches.map((a) => `<@${a.user_id}> is AFK: **${a.reason}** (<t:${Math.floor(new Date(a.since).getTime() / 1000)}:R>)`);
                await message.reply(lines.join('\n')).catch(() => null);
            }
        }

        // Counting Game channel handling (from Jupiter79/Firefly main)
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

        // Support both configured prefix and @BotMention prefix (works even without MessageContent intent!)
        const rawContent = (message.content || '').trim();
        const mentionPrefix = `<@${client.user.id}>`;
        const mentionNickPrefix = `<@!${client.user.id}>`;
        let effectiveContent = rawContent;
        let usedPrefix = null;

        if (rawContent.startsWith(mentionPrefix)) {
            effectiveContent = rawContent.slice(mentionPrefix.length).trim();
            usedPrefix = prefix;
        } else if (rawContent.startsWith(mentionNickPrefix)) {
            effectiveContent = rawContent.slice(mentionNickPrefix.length).trim();
            usedPrefix = prefix;
        } else if (rawContent.startsWith(prefix)) {
            effectiveContent = rawContent.slice(prefix.length);
            usedPrefix = prefix;
        }

        let logCode = null;

        if (usedPrefix !== null && effectiveContent.length > 0) {
            const messageArray = effectiveContent.split(/\s+/g);
            const commandName = messageArray[0].toLowerCase();
            const args = messageArray.slice(1);
            const cmd = client.commands.get(commandName);

            if (cmd && typeof cmd.run === 'function') {
                const allowed = hasCommandPermission({
                    permission: cmd.help?.permission,
                    member: message.member,
                    userId: message.author.id,
                    rank,
                    ownerId: client.config.owner,
                });

                if (allowed) {
                    const perms = message.channel.permissionsFor(client.user);
                    if (
                        perms &&
                        perms.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])
                    ) {
                        logCode = 1;
                        const ctx = {
                            client,
                            db: client.db,
                            config: client.config,
                            guildData,
                            prefix,
                            rank,
                            isSlash: false,
                        };
                        try {
                            await cmd.run(message, args, ctx);
                            client.db.commandUsage.record(commandName, message.guild.id, message.author.id, false).catch(() => null);
                        } catch (err) {
                            console.error(`[PrefixCommand Error] ${prefix}${commandName}:`, err);
                            await message.reply('There was an error while executing this command!').catch(() => null);
                        }

                        // Original Firefly 1-in-10,000,000 easter egg
                        const lucky = Math.floor(Math.random() * 10 ** 7) + 1;
                        if (lucky === 7777777) {
                            await message.reply(
                                "OMG!\nYou would not believe your eyes\n**If ten million fireflies**\nLit up the world as I fell asleep\n'Cause they fill the open air\nOk enough lyrics xD\nA RANDOM number between 1 and 10.000.000 has been generated and you exactly hit 7777777 (that's a possibility of 0,00001%)\nGo listen this beautiful song!: https://www.youtube.com/watch?v=psuRGfAaju4"
                            ).catch(() => null);
                        }
                    } else {
                        const owner = await message.guild.fetchOwner().catch(() => null);
                        await message.author
                            .send(
                                `I am not allowed to send messages into the channel \`#${message.channel.name}\` cause of the channel permissions.\nPlease contact an administrator of the server or the owner \`${owner?.user?.tag || 'unknown'}\``
                            )
                            .catch(() => null);
                    }
                } else {
                    logCode = 4;
                    await message.reply(
                        `You need to have the \`${cmd.help?.permission}\` permission to execute this command!`
                    ).catch(() => null);
                }
            }
        } else if (rawContent.startsWith('!') && rawContent.length > 1) {
            const parts = rawContent.split(/\s+/g);
            const customName = parts[0].slice(1).toLowerCase();
            const customCmd = await client.db.commands.getOne(message.guild.id, customName);
            if (customCmd) {
                logCode = 2;
                const owner = await message.guild.fetchOwner().catch(() => null);
                const text = applyWildcards(customCmd.response, {
                    member: message.mentions.members.first(),
                    author: message.author,
                    guild: message.guild,
                    ownerTag: owner?.user?.tag || 'Unknown',
                });
                await message.channel.send({ embeds: [createEmbed({ description: text })] }).catch(() => null);
            }
        } else {
            await client.levelingService.awardMessageXp(message);
        }

        if (logCode !== null && (!rank || rank === 'guest')) {
            const msg = `${message.guild.name} / #${message.channel.name} @ ${message.author.tag} > ${rawContent}`;
            await client.loggerService.logEvent(logCode, msg, message.createdTimestamp);
        }
    },
};
