'use strict';

const { Events } = require('discord.js');
const { createEmbed } = require('../utils/discord');

module.exports = {
    name: Events.GuildCreate,
    async execute(guild, client) {
        await client.db.guilds.ensure(guild.id, client.config.defaultPrefix || '$');

        const embed = createEmbed({
            author: { name: client.user.tag, iconURL: client.user.displayAvatarURL() },
            description:
                'Hey!\nI am **FireFly**, use `/` in chat to see all my slash commands!',
            color: 0x00a346,
            image: client.user.displayAvatarURL({ size: 2048 }),
            timestamp: true,
        }).addFields({
            name: 'Useful Links',
            value: `[Invite me](${client.config.inviteURL})\n[Support](${client.config.supportServerURL})\n[Vote](${client.config.voteURL})`,
        });

        if (guild.systemChannel) {
            await guild.systemChannel.send({ embeds: [embed] }).catch(() => null);
        }

        await client.loggerService.logEvent(
            6,
            `(+) Joined server: ${guild.name} (${guild.id} | ${guild.memberCount} members | owner ${guild.ownerId})`,
            Date.now()
        );
        await client.statsService.recordGuildCount();
    },
};
