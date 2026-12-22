'use strict';

const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
} = require('discord.js');
const { createEmbed, resolveGuildMember } = require('../utils/discord');

function checkWinner(board) {
    const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
    ];
    for (const [a, b, c] of lines) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    if (board.every((cell) => cell !== '')) return 'DRAW';
    return null;
}

function buildComponents(board, disabled = false) {
    const rows = [];
    for (let r = 0; r < 3; r++) {
        const row = new ActionRowBuilder();
        for (let c = 0; c < 3; c++) {
            const idx = r * 3 + c;
            const val = board[idx];
            const btn = new ButtonBuilder()
                .setCustomId(`ttt_${idx}`)
                .setStyle(
                    val === 'X'
                        ? ButtonStyle.Primary
                        : val === 'O'
                          ? ButtonStyle.Success
                          : ButtonStyle.Secondary
                )
                .setLabel(val || '\u200b')
                .setDisabled(disabled || val !== '');
            row.addComponents(btn);
        }
        rows.push(row);
    }
    rows.push(
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('ttt_forfeit')
                .setLabel('Give up')
                .setEmoji('❌')
                .setStyle(ButtonStyle.Danger)
                .setDisabled(disabled)
        )
    );
    return rows;
}

async function startTicTacToe(target, player1, player2, isSlash) {
    if (!player2) {
        const payload = { content: 'You have to define an opponent! e.g. `/tictactoe @member`', ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) };
        return target.reply(payload);
    }
    if (player2.bot) {
        return target.reply({ content: "You can't play against me!\nI am too good 😎", ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }
    if (player2.id === player1.id) {
        return target.reply({ content: "You can't play against yourself!", ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }

    const board = Array(9).fill('');
    let turnIdx = Math.random() < 0.5 ? 0 : 1;
    const players = [player1, player2];
    const marks = ['X', 'O'];

    const makeEmbed = (statusText, winner = null) => {
        const embed = createEmbed({
            title: 'TicTacToe',
            description: `${players[0].toString()} (X) vs ${players[1].toString()} (O)`,
            color: winner ? 0x00a346 : 0x5865f2,
            thumbnail: winner ? winner.displayAvatarURL() : undefined,
        }).addFields({ name: winner ? 'Winner' : 'Status', value: statusText });
        return embed;
    };

    const payload = {
        embeds: [makeEmbed(`Current turn: ${players[turnIdx].toString()} (${marks[turnIdx]})`)],
        components: buildComponents(board, false),
    };

    const sent = isSlash
        ? await target.reply({ ...payload, fetchReply: true })
        : await target.channel.send(payload);

    const collector = sent.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 1000 * 60 * 5,
    });

    collector.on('collect', async (i) => {
        if (i.user.id !== players[0].id && i.user.id !== players[1].id) {
            await i.reply({ content: 'You are not part of this game!', flags: MessageFlags.Ephemeral });
            return;
        }
        if (i.customId === 'ttt_forfeit') {
            collector.stop('FORFEIT');
            await i.update({
                embeds: [makeEmbed(`${i.user.tag} gave up!`)],
                components: buildComponents(board, true),
            });
            return;
        }
        if (i.user.id !== players[turnIdx].id) {
            await i.reply({ content: "It's not your turn!", flags: MessageFlags.Ephemeral });
            return;
        }

        const idx = Number(i.customId.split('_')[1]);
        if (board[idx] !== '') {
            await i.reply({ content: 'That cell is already taken!', flags: MessageFlags.Ephemeral });
            return;
        }

        board[idx] = marks[turnIdx];
        const result = checkWinner(board);

        if (result === 'DRAW') {
            collector.stop('DRAW');
            await i.update({
                embeds: [makeEmbed('ENDED: Draw!')],
                components: buildComponents(board, true),
            });
        } else if (result === 'X' || result === 'O') {
            const winner = result === 'X' ? players[0] : players[1];
            collector.stop('WIN');
            await i.update({
                embeds: [makeEmbed(`${winner.toString()} (${result}) won!`, winner)],
                components: buildComponents(board, true),
            });
        } else {
            turnIdx = 1 - turnIdx;
            await i.update({
                embeds: [makeEmbed(`Current turn: ${players[turnIdx].toString()} (${marks[turnIdx]})`)],
                components: buildComponents(board, false),
            });
        }
    });

    collector.on('end', async (_, reason) => {
        if (reason === 'time') {
            await sent
                .edit({
                    embeds: [makeEmbed('ENDED: Time out (5 minutes)')],
                    components: buildComponents(board, true),
                })
                .catch(() => null);
        }
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tictactoe')
        .setDescription('Start an interactive button-based TicTacToe game')
        .setDMPermission(false)
        .addUserOption((opt) =>
            opt.setName('opponent').setDescription('Opponent to play against').setRequired(true)
        ),
    help: {
        name: 'tictactoe',
        description: 'TicTacToe game',
        permission: 'None',
        category: 'Game',
        usage: 'tictactoe <@member>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        await startTicTacToe(interaction, interaction.user, interaction.options.getUser('opponent', true), true);
    },
    async run(message, args) {
        if (!args[0]) {
            await message.reply('You have to define an opponent! e.g. `$tictactoe @member`');
            return;
        }
        const member = message.mentions.members.first() || (await resolveGuildMember(message.guild, args[0]));
        if (!member) {
            await message.reply('You entered an invalid member! Mention one with @member');
            return;
        }
        await startTicTacToe(message, message.author, member.user, false);
    },
};
