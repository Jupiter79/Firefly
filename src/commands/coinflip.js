'use strict';

const path = require('node:path');
const { SlashCommandBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');
const Lang = require('../lang');

const HEADS_TAILS_IMAGE = path.join(__dirname, '..', 'assets', 'heads_tails.png');

function buildCoinflipPayload(initiator, opponent, t = {}) {
    const win = Math.random() < 0.5;
    const title = t.name || 'CoinFlip';
    const heads = t.heads || 'Heads';
    const tails = t.tails || 'Tails';
    const file = new AttachmentBuilder(HEADS_TAILS_IMAGE, { name: 'heads_tails.png' });

    if (!opponent) {
        const embed = createEmbed({
            title,
            color: 0xf2ba00,
            thumbnail: 'attachment://heads_tails.png',
        }).addFields({ name: t.result || 'Result', value: win ? heads : tails });
        return { embeds: [embed], files: [file] };
    }

    if (initiator.id === opponent.id) {
        return {
            content: t.error || "You can't play against yourself!",
            flags: MessageFlags.Ephemeral,
        };
    }

    const embed = createEmbed({
        title,
        color: 0xf2ba00,
        thumbnail: 'attachment://heads_tails.png',
    }).addFields(
        {
            name: t.players || 'Players',
            value: `${initiator.toString()} (${heads}) vs ${opponent.toString()} (${tails})`,
        },
        {
            name: t.winner || 'Winner',
            value: win ? `${initiator.toString()} (${heads})` : `${opponent.toString()} (${tails})`,
        }
    );
    return { embeds: [embed], files: [file] };
}

const name = 'coinflip';

module.exports = {
    data: new SlashCommandBuilder()
        .setName(name)
        .setDescription('Flip a coin')
        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'description'))
        .addUserOption((opt) =>
            opt
                .setName('opponent')
                .setDescription('The opponent you want to play against')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'opponent.description'))
        ),
    help: {
        name,
        description: 'Lets you flip a coin',
        permission: 'None',
        category: 'Game',
        usage: 'coinflip [@member]',
    },
    async execute(interaction, ctx) {
        const opponent = interaction.options.getUser('opponent');
        await interaction.reply(buildCoinflipPayload(interaction.user, opponent, ctx.translation));
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            await message.reply(buildCoinflipPayload(message.author, null, ctx.translation));
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        if (!member) {
            await message.reply(`${args[0]} is not a valid member!`);
            return;
        }
        await message.reply(buildCoinflipPayload(message.author, member.user, ctx.translation));
    },
};
