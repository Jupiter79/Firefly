'use strict';

const { finishGiveaway } = require('../commands/giveaway');
const { createEmbed } = require('../utils/discord');

function createSchedulerService(client) {
    let interval = null;
    let running = false;

    async function tick() {
        if (running || !client.isReady()) return;
        running = true;
        try {
            // 1. Finalize due giveaways
            const dueGiveaways = await client.db.giveaways.listDue();
            for (const gw of dueGiveaways) {
                const winners = await finishGiveaway(client, gw).catch((err) => {
                    console.error('[Scheduler] Giveaway end error:', err.message);
                    return [];
                });
                await client.loggerService.logEvent(
                    2,
                    `[Giveaway] Ended "${gw.prize}" in guild ${gw.guild_id} (${winners.length} winner(s))`
                );
            }

            // 2. Deliver due reminders
            const dueReminders = await client.db.reminders.listDue();
            for (const rem of dueReminders) {
                await client.db.reminders.markSent(rem.id);
                await client.loggerService.logEvent(
                    2,
                    `[Reminder] Delivered #${rem.id} to user ${rem.user_id}`
                );
                const embed = createEmbed({
                    title: '⏰ Reminder!',
                    description: rem.message,
                    color: 0x5865f2,
                    timestamp: true,
                });
                let delivered = false;
                try {
                    const ch = await client.channels.fetch(rem.channel_id);
                    if (ch?.isTextBased()) {
                        await ch.send({ content: `<@${rem.user_id}>`, embeds: [embed] });
                        delivered = true;
                    }
                } catch {
                    // channel inaccessible
                }
                if (!delivered) {
                    const user = await client.users.fetch(rem.user_id).catch(() => null);
                    if (user) await user.send({ embeds: [embed] }).catch(() => null);
                }
            }
        } catch (err) {
            console.error('[Scheduler] Tick error:', err.message);
        } finally {
            running = false;
        }
    }

    function start() {
        if (interval) return;
        interval = setInterval(() => tick(), 15_000);
        if (typeof interval.unref === 'function') interval.unref();
    }

    function stop() {
        if (interval) {
            clearInterval(interval);
            interval = null;
        }
    }

    return { start, stop, tick };
}

module.exports = createSchedulerService;
