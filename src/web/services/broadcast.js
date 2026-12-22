'use strict';

const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

function findDefaultTextChannel(guild) {
    const me = guild.members.me;
    if (!me) return null;

    const canSend = (ch) => {
        if (!ch || (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement)) return false;
        const perms = ch.permissionsFor(me);
        return Boolean(
            perms &&
                perms.has(PermissionFlagsBits.ViewChannel) &&
                perms.has(PermissionFlagsBits.SendMessages) &&
                perms.has(PermissionFlagsBits.EmbedLinks)
        );
    };

    if (guild.systemChannel && canSend(guild.systemChannel)) return guild.systemChannel;
    if (guild.publicUpdatesChannel && canSend(guild.publicUpdatesChannel)) return guild.publicUpdatesChannel;

    const preferredNames = ['announcements', 'news', 'updates', 'general', 'chat', 'bot-commands', 'bot'];
    for (const name of preferredNames) {
        const match = guild.channels.cache.find((ch) => canSend(ch) && ch.name.toLowerCase().includes(name));
        if (match) return match;
    }

    return guild.channels.cache.find((ch) => canSend(ch)) || null;
}

function createBroadcastService(client) {
    let state = {
        running: false,
        cancelled: false,
        dryRun: false,
        targetMode: null,
        title: null,
        total: 0,
        processed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        startedAt: null,
        finishedAt: null,
        lastError: null,
    };

    const emitProgress = () => {
        if (client.socket && typeof client.socket.emit === 'function') {
            client.socket.emit('broadcastProgress', { ...state });
        }
    };

    async function startBroadcast({
        targetMode = 'all',
        guildId = null,
        channelId = null,
        title,
        message,
        color = '#5865F2',
        footer = 'Firefly Bot',
        presetSlug = null,
        dryRun = false,
        initiatedBy = null,
    }) {
        if (state.running) {
            throw new Error('A broadcast is already running!');
        }

        const allGuildRows = await client.db.guilds.listAll();
        const guildMeta = new Map(allGuildRows.map((g) => [g.id, g]));

        let targets = [...client.guilds.cache.values()];
        if (targetMode === 'single') {
            if (!guildId) throw new Error('guildId is required for single target mode.');
            const g = client.guilds.cache.get(String(guildId));
            if (!g) throw new Error(`Guild ${guildId} not found in bot cache.`);
            targets = [g];
        } else if (targetMode === 'premium') {
            targets = targets.filter((g) => Boolean(guildMeta.get(g.id)?.premium));
        } else if (targetMode === 'non_premium') {
            targets = targets.filter((g) => !guildMeta.get(g.id)?.premium);
        }

        const renderedMessage = String(message || '')
            .replaceAll('{{supportURL}}', client.config.supportServerURL || '')
            .replaceAll('{{inviteURL}}', client.config.inviteURL || '')
            .replaceAll('{{voteURL}}', client.config.voteURL || '');

        state = {
            running: true,
            cancelled: false,
            dryRun: Boolean(dryRun),
            devChannelId: client.config.devChannelId || client.config.test?.channelId || null,
            devMessageSent: false,
            targetMode,
            title,
            total: targets.length,
            processed: 0,
            sent: 0,
            failed: 0,
            skipped: 0,
            startedAt: new Date().toISOString(),
            finishedAt: null,
            lastError: null,
        };
        emitProgress();

        const runLoop = async () => {
            try {
                const embed = new EmbedBuilder()
                    .setTitle(String(title || 'Announcement').slice(0, 256))
                    .setDescription(renderedMessage.slice(0, 4096))
                    .setColor(/^#?[0-9a-f]{6}$/i.test(color) ? (color.startsWith('#') ? color : `#${color}`) : '#5865F2')
                    .setTimestamp();
                if (footer) embed.setFooter({ text: String(footer).slice(0, 512) });

                if (dryRun) {
                    const devChId = client.config.devChannelId || client.config.test?.channelId;
                    if (devChId) {
                        try {
                            const devCh = client.channels.cache.get(devChId) || (await client.channels.fetch(devChId));
                            if (devCh?.isTextBased()) {
                                const dryEmbed = EmbedBuilder.from(embed).setFooter({
                                    text: `${footer || 'Firefly Bot'} • [DRY RUN -> Dev Channel]`,
                                });
                                await devCh.send({ embeds: [dryEmbed] });
                                state.devMessageSent = true;
                            }
                        } catch (err) {
                            state.lastError = `Dev channel (${devChId}): ${err.message}`;
                        }
                    }
                }

                for (const guild of targets) {
                    if (state.cancelled) break;

                    let ch = null;
                    if (targetMode === 'single' && channelId) {
                        ch = guild.channels.cache.get(String(channelId)) || (await guild.channels.fetch(String(channelId)).catch(() => null));
                    } else {
                        ch = findDefaultTextChannel(guild);
                    }

                    if (!ch) {
                        state.skipped++;
                    } else if (dryRun) {
                        state.sent++;
                    } else {
                        try {
                            await ch.send({ embeds: [embed] });
                            state.sent++;
                        } catch (err) {
                            state.failed++;
                            state.lastError = `${guild.name}: ${err.message}`;
                        }
                        // Rate-limit friendly spacing (~120ms per guild)
                        if (targets.length > 1) {
                            await new Promise((r) => setTimeout(r, 120));
                        }
                    }

                    state.processed++;
                    if (state.processed % 5 === 0 || state.processed === state.total) {
                        emitProgress();
                    }
                }
            } finally {
                state.running = false;
                state.finishedAt = new Date().toISOString();
                emitProgress();
                if (!dryRun) {
                    await client.db.broadcastLogs
                        .add({
                            presetSlug,
                            title,
                            targetMode,
                            totalGuilds: state.total,
                            sentCount: state.sent,
                            failedCount: state.failed,
                            skippedCount: state.skipped,
                            initiatedBy,
                        })
                        .catch(() => null);
                }
            }
        };

        // For single target or dry-run, await completion so the caller gets immediate feedback
        if (targetMode === 'single' || dryRun) {
            await runLoop();
        } else {
            runLoop().catch((err) => {
                console.error('[Broadcast] Fatal error:', err);
                state.running = false;
                state.lastError = err.message;
                emitProgress();
            });
        }

        return { ...state };
    }

    function cancel() {
        if (!state.running) return false;
        state.cancelled = true;
        return true;
    }

    function getStatus() {
        return { ...state };
    }

    return { startBroadcast, cancel, getStatus, findDefaultTextChannel };
}

module.exports = createBroadcastService;
