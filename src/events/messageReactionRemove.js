'use strict';

const { Events } = require('discord.js');

module.exports = {
    name: Events.MessageReactionRemove,
    async execute(reaction, user) {
        await reaction.client.reactionRolesService.handleReaction(reaction, user, 'remove');
    },
};
