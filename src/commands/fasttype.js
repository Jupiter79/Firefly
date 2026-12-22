'use strict';

const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
} = require('discord.js');
const { createEmbed } = require('../utils/discord');

const BASE_WORDS = [
    'pepe', 'car', 'account', 'cliffford', 'whatsapp', 'instagram', 'facebook',
    'twitter', 'knife', 'iphone', 'spotify', 'minecraft', 'talk', 'recruit',
    'keyboard', 'computer', 'wifi', 'code', 'folder', 'directory', 'youtube',
    'fortnite', 'roblox', 'gmail', 'moon', 'date',
];

async function startFastType(target, player1, player2, isSlash) {
    if (!player2) {
        return target.reply({ content: 'You have to define an opponent!', ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }
    if (player2.bot) {
        return target.reply({ content: "You can't play against me!\nI am too good 😎", ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }
    if (player2.id === player1.id) {
        return target.reply({ content: "You can't play against yourself!", ...(isSlash ? { flags: MessageFlags.Ephemeral } : {}) });
    }

    const pool = [...BASE_WORDS];
    const scores = new Map([
        [player1.id, 0],
        [player2.id, 0],
    ]);
    let currentWord = '';

    const pickWord = () => {
        if (pool.length === 0) pool.push(...BASE_WORDS);
        const idx = Math.floor(Math.random() * pool.length);
        return pool.splice(idx, 1)[0];
    };

    const startEmbed = createEmbed({
        title: 'FastType',
        description: `${player1.toString()} vs ${player2.toString()}`,
        color: 0x5865f2,
    }).addFields(
        { name: 'Rules', value: 'The person who types the displayed word faster gains one point.\nThe first one with 5 points wins!' },
        { name: 'Start', value: `${player2.toString()}, click **Accept** below to start!` }
    );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ft_accept').setLabel('Accept').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('ft_decline').setLabel('Decline').setEmoji('❌').setStyle(ButtonStyle.Danger)
    );

    const sent = isSlash
        ? await target.reply({ embeds: [startEmbed], components: [row], fetchReply: true })
        : await target.channel.send({ embeds: [startEmbed], components: [row] });

    try {
        const btn = await sent.awaitMessageComponent({
            componentType: ComponentType.Button,
            filter: (i) => i.user.id === player2.id,
            time: 30_000,
        });

        if (btn.customId === 'ft_decline') {
            await btn.update({
                embeds: [createEmbed({ title: 'FastType', description: `${player2.toString()} declined the challenge.`, color: 0xff0000 })],
                components: [],
            });
            return;
        }

        await btn.update({
            embeds: [createEmbed({ title: 'FastType', description: `${player1.toString()} vs ${player2.toString()}` }).addFields({ name: 'Starting in', value: '`3`' })],
            components: [],
        });

        for (const sec of [2, 1]) {
            await new Promise((r) => setTimeout(r, 1000));
            await sent.edit({
                embeds: [createEmbed({ title: 'FastType', description: `${player1.toString()} vs ${player2.toString()}` }).addFields({ name: 'Starting in', value: `\`${sec}\`` })],
            }).catch(() => null);
        }

        await new Promise((r) => setTimeout(r, 1000));
        currentWord = pickWord();
        await sent.edit({
            embeds: [createEmbed({ title: 'FastType', description: `${player1.toString()} vs ${player2.toString()}`, color: 0xf2ba00 }).addFields({ name: 'Type this word!', value: `**${currentWord}**` })],
        }).catch(() => null);

        const collector = sent.channel.createMessageCollector({
            filter: (m) => scores.has(m.author.id) && m.content.trim().toLowerCase() === currentWord.toLowerCase(),
            time: 60_000,
        });

        collector.on('collect', async (msg) => {
            const newScore = (scores.get(msg.author.id) || 0) + 1;
            scores.set(msg.author.id, newScore);
            await msg.delete().catch(() => null);

            if (newScore >= 5) {
                collector.stop('WIN');
                await sent.edit({
                    embeds: [
                        createEmbed({
                            title: 'FastType — Finished!',
                            color: 0x00a346,
                            thumbnail: msg.author.displayAvatarURL(),
                        }).addFields(
                            {
                                name: 'Points',
                                value: `${player1.tag} => ${scores.get(player1.id)}\n${player2.tag} => ${scores.get(player2.id)}`,
                            },
                            { name: 'Winner', value: msg.author.toString() }
                        ),
                    ],
                }).catch(() => null);
                return;
            }

            currentWord = pickWord();
            await sent.edit({
                embeds: [
                    createEmbed({ title: 'FastType', description: `${player1.toString()} vs ${player2.toString()}`, color: 0xf2ba00 }).addFields(
                        { name: 'Points', value: `${player1.tag}: ${scores.get(player1.id)} | ${player2.tag}: ${scores.get(player2.id)}` },
                        { name: 'Type this word!', value: `**${currentWord}**` }
                    ),
                ],
            }).catch(() => null);
        });

        collector.on('end', async (_, reason) => {
            if (reason !== 'WIN') {
                await sent.edit({
                    embeds: [
                        createEmbed({ title: 'FastType — Timeout', color: 0xff0000 }).addFields(
                            { name: 'Reason', value: 'The game took longer than one minute.' },
                            { name: 'Points', value: `${player1.tag}: ${scores.get(player1.id)} | ${player2.tag}: ${scores.get(player2.id)}` }
                        ),
                    ],
                }).catch(() => null);
            }
        });
    } catch {
        await sent.edit({
            embeds: [createEmbed({ title: 'FastType', description: "The opponent hasn't accepted within 30 seconds so the game didn't start.", color: 0xff0000 })],
            components: [],
        }).catch(() => null);
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('fasttype')
        .setDescription('Challenge another member to a FastType game')
        .setDMPermission(false)
        .addUserOption((opt) =>
            opt.setName('opponent').setDescription('Opponent to challenge').setRequired(true)
        ),
    help: {
        name: 'fasttype',
        description: 'Creates a fasttype game with the defined user',
        permission: 'OP',
        category: null,
        usage: 'fasttype <@member>',
    },
    async execute(interaction) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        await startFastType(interaction, interaction.user, interaction.options.getUser('opponent', true), true);
    },
    async run(message, args) {
        const opponent = message.mentions.users.first();
        if (!args[0] || !opponent) {
            await message.reply('You have to define a valid opponent!');
            return;
        }
        await startFastType(message, message.author, opponent, false);
    },
};
