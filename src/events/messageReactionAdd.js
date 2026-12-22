'use strict';

const { Events } = require('discord.js');

module.exports = {
    name: Events.MessageReactionAdd,
    async execute(reaction, user) {
        await reaction.client.reactionRolesService.handleReaction(reaction, user, 'add');
    },
};
