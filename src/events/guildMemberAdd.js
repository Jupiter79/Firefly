'use strict';

const { Events } = require('discord.js');
const { getOrdinal } = require('../utils/discord');
const Lang = require('../lang');

module.exports = {
    name: Events.GuildMemberAdd,
    async execute(member, client) {
        const guildData = await client.db.guilds.getById(member.guild.id);
        if (!guildData) return;

        if (guildData.welcome_channel) {
            const channel = member.guild.channels.cache.get(guildData.welcome_channel);
            if (channel && channel.isTextBased()) {
                const template =
                    Lang.getEventTranslation('greetUser', guildData.language) ||
                    `Hey {{user}}, welcome to {{guild}}!\nYou are the \`${getOrdinal(member.guild.memberCount)}\` member! 🎉`;
                const text = template
                    .replace('{{user}}', member.user.toString())
                    .replace('{{guild}}', `**${member.guild.name}**`);
                await channel.send(text).catch(() => {
                        member.guild.systemChannel
                            ?.send(
                                `<@${member.guild.ownerId}> can't send a welcome message cause I can't write in the channel ${channel.name}! Please ensure that my role has the right permission to write into the mentioned channel!`
                            )
                            .catch(() => null);
                    });
            } else {
                member.guild.systemChannel
                    ?.send(
                        `<@${member.guild.ownerId}> can't send a welcome message cause the channel got deleted! Please setup again!`
                    )
                    .catch(() => null);
            }
        }

        if (guildData.autorole) {
            const role = member.guild.roles.cache.get(guildData.autorole);
            if (role) {
                const botRole = member.guild.members.me?.roles.highest;
                if (botRole && botRole.position > role.position) {
                    await member.roles.add(role).catch(() => null);
                } else {
                    member.guild.systemChannel
                        ?.send(
                            `<@${member.guild.ownerId}> can't give the role! Please ensure that I have the MANAGE_ROLES permission and my role is above the autorole!`
                        )
                        .catch(() => null);
                }
            } else {
                member.guild.systemChannel
                    ?.send(
                        `<@${member.guild.ownerId}> the autorole got deleted! Please set a new one with ${guildData.prefix}config autorole @role`
                    )
                    .catch(() => null);
            }
        }
    },
};
