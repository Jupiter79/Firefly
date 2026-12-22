'use strict';

const { calcLevel } = require('../utils/discord');

function createLevelingService(client) {
    const cooldowns = new Set();

    async function awardMessageXp(message) {
        if (!message.guild || message.author.bot) return null;
        if (cooldowns.has(message.author.id)) return null;

        const guildData = await client.db.guilds.getById(message.guild.id);
        if (!guildData || !guildData.premium) return null;

        const { pointsPerMessage, levelConstant, cooldownMs } = client.config.levelSystem;
        const newPoints = await client.db.level.addPoints(
            message.guild.id,
            message.author.id,
            pointsPerMessage
        );
        const oldPoints = newPoints - pointsPerMessage;

        cooldowns.add(message.author.id);
        const timer = setTimeout(() => cooldowns.delete(message.author.id), cooldownMs || 4000);
        if (typeof timer.unref === 'function') timer.unref();

        const oldLevel = calcLevel(oldPoints, levelConstant);
        const newLevel = calcLevel(newPoints, levelConstant);
        if (newLevel > oldLevel) {
            let roleNote = '';
            const levelRoles = guildData.level_roles || {};
            const rewardRoleId = levelRoles[String(newLevel)];
            if (rewardRoleId && message.member) {
                const role = message.guild.roles.cache.get(rewardRoleId);
                if (role) {
                    await message.member.roles.add(role).then(() => {
                        roleNote = ` and unlocked ${role}!`;
                    }).catch(() => null);
                }
            }
            await message.reply(`You achieved level \`${newLevel}\`${roleNote}`).catch(() => null);
        }
        return { oldLevel, newLevel, points: newPoints };
    }

    return { awardMessageXp };
}

module.exports = createLevelingService;
