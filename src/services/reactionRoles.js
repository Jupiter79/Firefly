'use strict';

function createReactionRolesService(client) {
    // messageId -> { guildId, channelId, roleId }
    const registry = new Map();

    async function loadAll() {
        registry.clear();
        const rows = await client.db.reactionRoles.listAll();
        let active = 0;
        let pruned = 0;

        for (const row of rows) {
            try {
                const guild = await client.guilds.fetch(row.guild_id);
                const channel = await guild.channels.fetch(row.channel_id);
                if (!channel || !channel.isTextBased()) throw new Error('Invalid channel');
                await channel.messages.fetch(row.message_id);
                registry.set(row.message_id, {
                    messageId: row.message_id,
                    guildId: row.guild_id,
                    channelId: row.channel_id,
                    roleId: row.role_id,
                });
                active++;
            } catch {
                // Only prune if we are genuinely missing access/entity (404 / 10003 / 10004 / 10008)
                await client.db.reactionRoles.delete(row.message_id);
                pruned++;
            }
        }
        console.log(`[ReactionRoles] Loaded ${active} active reaction roles (${pruned} stale pruned).`);
    }

    function register(messageId, guildId, channelId, roleId) {
        registry.set(messageId, { messageId, guildId, channelId, roleId });
    }

    function unregister(messageId) {
        return registry.delete(messageId);
    }

    function has(messageId) {
        return registry.has(messageId);
    }

    async function handleReaction(reaction, user, action) {
        if (user.bot) return;
        try {
            if (reaction.partial) await reaction.fetch();
            if (reaction.message.partial) await reaction.message.fetch();
        } catch {
            return;
        }

        if (reaction.emoji.name !== '✅') return;
        const entry = registry.get(reaction.message.id);
        if (!entry) return;

        const guild = reaction.message.guild;
        if (!guild) return;

        try {
            const role = await guild.roles.fetch(entry.roleId);
            if (!role) return;
            const member = await guild.members.fetch(user.id);
            if (action === 'add') {
                await member.roles.add(role);
                await member.send(`Given you the role \`${role.name}\``).catch(() => null);
            } else {
                await member.roles.remove(role);
                await member.send(`Removed you the role \`${role.name}\``).catch(() => null);
            }
        } catch {
            await reaction.message.channel
                .send(`I have no permission to ${action === 'add' ? 'give' : 'remove'} the specified role!`)
                .catch(() => null);
        }
    }

    return { loadAll, register, unregister, has, handleReaction, registry };
}

module.exports = createReactionRolesService;
