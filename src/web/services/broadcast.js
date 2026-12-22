'use strict';

const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require('discord.js');

const SAFE_DELAY_MS = 1200; // <= 0.83 req/s across distinct guilds, well below Discord limits
const MAX_FEED_ITEMS = 30;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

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
        devChannelId: null,
        devMessageSent: false,
        targetMode: null,
        title: null,
        total: 0,
        processed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        rateLimitWaits: 0,
        currentGuild: null,
        etaSeconds: 0,
        delayMs: SAFE_DELAY_MS,
        recentFeed: [],
        startedAt: null,
        finishedAt: null,
        lastError: null,
    };

    const pushFeed = (entry) => {
        state.recentFeed.push({ ...entry, time: new Date().toISOString() });
        if (state.recentFeed.length > MAX_FEED_ITEMS) {
            state.recentFeed.shift();
        }
    };

    const emitProgress = () => {
        if (client.socket && typeof client.socket.emit === 'function') {
            client.socket.emit('broadcastProgress', { ...state });
        }
    };

    async function sendWithRateLimitGuard(channel, payload) {
        try {
            await channel.send(payload);
            return { ok: true };
        } catch (err) {
            const retryAfterSec = err?.data?.retry_after ?? err?.rawError?.retry_after;
            if ((err?.status === 429 || retryAfterSec) && retryAfterSec > 0) {
                const waitMs = Math.ceil(Number(retryAfterSec) * 1000) + 500;
                state.rateLimitWaits++;
                pushFeed({
                    guild: channel.guild?.name || 'Unknown',
                    channel: `#${channel.name}`,
                    status: 'rate_limited',
                    detail: `Waiting ${Math.ceil(waitMs / 1000)}s (Discord 429)`,
                });
                emitProgress();
                await sleep(waitMs);
                await channel.send(payload);
                return { ok: true };
            }
            return { ok: false, error: err.message };
        }
    }

    async function startBroadcast({
        targetMode = 'all',
        guildId = null,
        channelId = null,
        title,
        message,
        color = '#5865F2',
        footer = 'Firefly Bot',
        imageUrl = null,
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
            rateLimitWaits: 0,
            currentGuild: null,
            etaSeconds: dryRun ? 0 : Math.ceil((targets.length * SAFE_DELAY_MS) / 1000),
            delayMs: SAFE_DELAY_MS,
            recentFeed: [],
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
                if (imageUrl && /^https?:\/\//i.test(String(imageUrl).trim())) {
                    embed.setImage(String(imageUrl).trim());
                }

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
                                pushFeed({
                                    guild: devCh.guild?.name || 'Support Guild',
                                    channel: `#${devCh.name}`,
                                    status: 'sent',
                                    detail: 'Dry-run preview sent once to dev channel',
                                });
                            }
                        } catch (err) {
                            state.lastError = `Dev channel (${devChId}): ${err.message}`;
                            pushFeed({
                                guild: 'Dev Channel',
                                channel: devChId,
                                status: 'failed',
                                detail: err.message,
                            });
                        }
                    }
                }

                for (let idx = 0; idx < targets.length; idx++) {
                    if (state.cancelled) break;
                    const guild = targets[idx];
                    state.currentGuild = guild.name;

                    let ch = null;
                    if (targetMode === 'single' && channelId) {
                        ch =
                            guild.channels.cache.get(String(channelId)) ||
                            (await guild.channels.fetch(String(channelId)).catch(() => null));
                    } else {
                        ch = findDefaultTextChannel(guild);
                    }

                    if (!ch) {
                        state.skipped++;
                        if (!dryRun || state.recentFeed.length < MAX_FEED_ITEMS) {
                            pushFeed({
                                guild: guild.name,
                                channel: '-',
                                status: 'skipped',
                                detail: 'No writable text channel',
                            });
                        }
                    } else if (dryRun) {
                        state.sent++;
                    } else {
                        const res = await sendWithRateLimitGuard(ch, { embeds: [embed] });
                        if (res.ok) {
                            state.sent++;
                            pushFeed({
                                guild: guild.name,
                                channel: `#${ch.name}`,
                                status: 'sent',
                                detail: 'Delivered',
                            });
                        } else {
                            state.failed++;
                            state.lastError = `${guild.name}: ${res.error}`;
                            pushFeed({
                                guild: guild.name,
                                channel: `#${ch.name}`,
                                status: 'failed',
                                detail: res.error,
                            });
                        }
                    }

                    state.processed++;
                    const remaining = Math.max(0, state.total - state.processed);
                    state.etaSeconds = dryRun ? 0 : Math.ceil((remaining * SAFE_DELAY_MS) / 1000);
                    emitProgress();

                    // Strict rate-limit spacing between real guild deliveries
                    if (!dryRun && targets.length > 1 && idx < targets.length - 1 && !state.cancelled) {
                        await sleep(SAFE_DELAY_MS);
                    }
                }
            } finally {
                state.running = false;
                state.currentGuild = null;
                state.etaSeconds = 0;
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
