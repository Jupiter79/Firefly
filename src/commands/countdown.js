'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed } = require('../utils/discord');

function getTimeUntil(date) {
    const today = new Date();
    if (today.getDate() === date.getDate() && today.getMonth() === date.getMonth() && today.getFullYear() === date.getFullYear()) {
        return [null, `${today.getDate()}.${today.getMonth() + 1}.${today.getFullYear()}`];
    }

    const diff = date.getTime() - today.getTime();
    if (diff <= 0) return false;

    const yearsR = diff % (1000 * 60 * 60 * 24 * 365);
    const years = Math.floor(diff / (1000 * 60 * 60 * 24 * 365));
    const monthsR = yearsR % (1000 * 60 * 60 * 24 * 30);
    const months = Math.floor(yearsR / (1000 * 60 * 60 * 24 * 30));
    const daysR = monthsR % (1000 * 60 * 60 * 24);
    const days = Math.floor(monthsR / (1000 * 60 * 60 * 24));
    const hoursR = daysR % (1000 * 60 * 60);
    const hours = Math.floor(daysR / (1000 * 60 * 60));
    const minutesR = hoursR % (1000 * 60);
    const minutes = Math.floor(hoursR / (1000 * 60));
    const seconds = Math.round(minutesR / 1000);

    const parts = Object.entries({ Year: years, Month: months, Day: days, Hour: hours, Minute: minutes, Second: seconds })
        .filter(([, v]) => v !== 0)
        .map(([k, v]) => (v > 1 ? `${v} ${k}s` : `${v} ${k}`));

    return [parts, `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`];
}

function getNext(day, month) {
    const now = new Date();
    const target = new Date(now.getFullYear(), month - 1, day);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (target.getTime() < todayStart.getTime()) {
        target.setFullYear(now.getFullYear() + 1);
    }
    return target;
}

function buildCountdownPayload(dateStr, prefix) {
    if (dateStr) {
        const parts = dateStr.split('.');
        if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) {
            return { content: 'Invalid date entered! Please use the following format: `DD.MM.YYYY`' };
        }
        const day = Number(parts[0]);
        const month = Number(parts[1]);
        const year = Number(parts[2]);
        const target = new Date(year, month - 1, day);
        if (
            Number.isNaN(target.getTime()) ||
            target.getFullYear() !== year ||
            target.getMonth() !== month - 1 ||
            target.getDate() !== day
        ) {
            return { content: 'Invalid date entered! Please use the following format: `DD.MM.YYYY`' };
        }

        const result = getTimeUntil(target);
        if (result === false) {
            return { content: 'Please enter a date in the future' };
        }

        const embed = createEmbed({
            title: 'Countdown',
            color: 0xffffff,
            timestamp: true,
        }).addFields(
            { name: 'Defined date', value: `\`${result[1]}\`` },
            { name: 'Time', value: result[0] ? `\`${result[0].join(', ')}\`` : '`Today`' }
        );
        return { embeds: [embed] };
    }

    const dates = [
        ['🎄 Christmas', getNext(24, 12)],
        ['🎆 New Year', getNext(1, 1)],
        ["💝 Valentine's day", getNext(14, 2)],
        ['<:Cliffford:787949474143141888> Cliffford Birthday', getNext(28, 3)],
    ];

    const embed = createEmbed({
        title: 'Default Countdowns',
        color: 0xffffff,
        timestamp: true,
        footer: { text: `You can define your own date with ${prefix}countdown <DD.MM.YYYY (future)>` },
    });

    dates
        .sort((a, b) => a[1].getTime() - b[1].getTime())
        .forEach(([label, d]) => {
            const time = getTimeUntil(d);
            embed.addFields({
                name: `${label} (${time[1]})`,
                value: time[0] ? `\`${time[0].join(', ')}\`` : '`Today`',
            });
        });

    return { embeds: [embed] };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('countdown')
        .setDescription('Shows the remaining time until a specific date')
        .addStringOption((opt) =>
            opt.setName('date').setDescription('Date in format DD.MM.YYYY')
        ),
    help: {
        name: 'countdown',
        description: 'Sends the time left until the default-dates or your defined date',
        permission: 'None',
        category: 'Fun',
        usage: 'countdown <date e.g. 5.5.2030>',
    },
    async execute(interaction, ctx) {
        const dateStr = interaction.options.getString('date');
        await interaction.reply(buildCountdownPayload(dateStr, ctx.prefix));
    },
    async run(message, args, ctx) {
        await message.reply(buildCountdownPayload(args[0] || null, ctx.prefix));
    },
};
