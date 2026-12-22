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
                'Hey!\nI am **FireFly**, to see a full list of all my commands just type `/help` or `$help`!',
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
            `(+) ${guild.name} (${guild.memberCount} members)`,
            Date.now()
        );
        await client.statsService.recordGuildCount();
    },
};
