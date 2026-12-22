'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed } = require('../utils/discord');

async function buildWeatherPayload(location, apiKey) {
    if (!location) return { content: 'You need to define a location!' };
    try {
        const res = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&appid=${encodeURIComponent(apiKey)}&units=metric`,
            { signal: AbortSignal.timeout(7000) }
        );
        const body = await res.json();
        if (Number(body?.cod) !== 200) {
            return { content: `The location \`${location}\` hasn't been found!` };
        }
        const embed = createEmbed({
            title: `Weather for ${body.name} (${body.sys.country})`,
            thumbnail: `https://openweathermap.org/img/wn/${body.weather[0].icon}@4x.png`,
        }).addFields(
            { name: 'Coordinates', value: `\`${body.coord.lat}, ${body.coord.lon}\`` },
            {
                name: 'Description',
                value: `\`${body.weather[0].main.toUpperCase()} (${body.weather[0].description.toUpperCase()})\``,
            },
            {
                name: 'Temperature',
                value: `\`${body.main.temp} °C (feels like ${body.main.feels_like} °C)\``,
                inline: true,
            },
            { name: 'Humidity', value: `\`${body.main.humidity}%\``, inline: true },
            { name: 'Pressure', value: `\`${body.main.pressure} hPa\``, inline: true },
            { name: 'Wind Speed', value: `\`${(body.wind.speed * 3.6).toFixed(2)} kph\``, inline: true },
            { name: 'Clouds', value: `\`${body.clouds.all}%\``, inline: true },
            { name: 'Visibility', value: `\`${((body.visibility || 0) / 1000).toFixed(2)}km\`` }
        );
        return { embeds: [embed] };
    } catch {
        return { content: 'Failed to fetch weather data right now!' };
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('weather')
        .setDescription('Gives you the current weather for the selected location')
        .addStringOption((opt) =>
            opt.setName('location').setDescription('City or country').setRequired(true)
        ),
    help: {
        name: 'weather',
        description: 'Gives you the current weather for the selected location',
        permission: 'None',
        category: 'Fun',
        usage: 'weather <city/country>',
    },
    async execute(interaction, ctx) {
        await interaction.deferReply();
        const payload = await buildWeatherPayload(
            interaction.options.getString('location', true),
            ctx.config.apis.openweather
        );
        await interaction.editReply(payload);
    },
    async run(message, args, ctx) {
        const payload = await buildWeatherPayload(args.join(' '), ctx.config.apis.openweather);
        if (payload.embeds) await message.channel.send(payload);
        else await message.reply(payload);
    },
};
