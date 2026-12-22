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

const CHOICES = {
    rock: { label: 'Rock', emoji: '🪨', beats: 'scissors' },
    paper: { label: 'Paper', emoji: '📄', beats: 'rock' },
    scissors: { label: 'Scissors', emoji: '✂️', beats: 'paper' },
};

function makeButtons(disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('rps_rock').setLabel('Rock').setEmoji('🪨').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId('rps_paper').setLabel('Paper').setEmoji('📄').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
        new ButtonBuilder().setCustomId('rps_scissors').setLabel('Scissors').setEmoji('✂️').setStyle(ButtonStyle.Secondary).setDisabled(disabled)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rps')
        .setDescription('Play Rock-Paper-Scissors with interactive buttons')
        .addUserOption((opt) =>
            opt.setName('opponent').setDescription('Optional member to challenge (default: Firefly Bot)')
        ),
    help: {
        name: 'rps',
        description: 'Play Rock-Paper-Scissors against the bot or another member',
        permission: 'None',
        category: 'Game',
        usage: 'rps [@member]',
    },
    async execute(interaction, ctx) {
        const opponent = interaction.options.getUser('opponent');
        const color = ctx.guildData?.embed_color || 0x5865f2;

        if (opponent && opponent.id === interaction.user.id) {
            await interaction.reply({ content: "You can't play against yourself!", flags: MessageFlags.Ephemeral });
            return;
        }

        const vsBot = !opponent || opponent.bot;
        const embed = createEmbed({
            title: '🪨 📄 ✂️ Rock-Paper-Scissors',
            color,
            description: vsBot
                ? `${interaction.user} vs **Firefly** — pick your move!`
                : `${interaction.user} vs ${opponent} — both players pick a move!`,
        });

        const msg = await interaction.reply({ embeds: [embed], components: [makeButtons()], fetchReply: true });
        const picks = new Map();

        const collector = msg.createMessageComponentCollector({
            componentType: ComponentType.Button,
            time: 60_000,
        });

        collector.on('collect', async (i) => {
            const validPlayers = vsBot ? [interaction.user.id] : [interaction.user.id, opponent.id];
            if (!validPlayers.includes(i.user.id)) {
                await i.reply({ content: 'You are not in this game!', flags: MessageFlags.Ephemeral });
                return;
            }
            const choice = i.customId.replace('rps_', '');
            if (picks.has(i.user.id)) {
                await i.reply({ content: `You already picked **${CHOICES[picks.get(i.user.id)].label}**!`, flags: MessageFlags.Ephemeral });
                return;
            }
            picks.set(i.user.id, choice);

            if (vsBot) {
                const keys = Object.keys(CHOICES);
                const botChoice = keys[Math.floor(Math.random() * keys.length)];
                collector.stop('DONE');
                let result;
                if (choice === botChoice) result = "It's a **draw**!";
                else if (CHOICES[choice].beats === botChoice) result = `${interaction.user} **wins**! 🎉`;
                else result = '**Firefly wins!** 😎';

                await i.update({
                    embeds: [
                        createEmbed({ title: '🪨 📄 ✂️ Rock-Paper-Scissors', color, description: result }).addFields(
                            { name: interaction.user.username, value: `${CHOICES[choice].emoji} ${CHOICES[choice].label}`, inline: true },
                            { name: 'Firefly', value: `${CHOICES[botChoice].emoji} ${CHOICES[botChoice].label}`, inline: true }
                        ),
                    ],
                    components: [makeButtons(true)],
                });
                return;
            }

            if (picks.size < 2) {
                await i.reply({ content: `Locked in **${CHOICES[choice].label}**! Waiting for opponent...`, flags: MessageFlags.Ephemeral });
                return;
            }

            collector.stop('DONE');
            const c1 = picks.get(interaction.user.id);
            const c2 = picks.get(opponent.id);
            let result;
            if (c1 === c2) result = "It's a **draw**!";
            else if (CHOICES[c1].beats === c2) result = `${interaction.user} **wins**! 🎉`;
            else result = `${opponent} **wins**! 🎉`;

            await msg.edit({
                embeds: [
                    createEmbed({ title: '🪨 📄 ✂️ Rock-Paper-Scissors', color, description: result }).addFields(
                        { name: interaction.user.username, value: `${CHOICES[c1].emoji} ${CHOICES[c1].label}`, inline: true },
                        { name: opponent.username, value: `${CHOICES[c2].emoji} ${CHOICES[c2].label}`, inline: true }
                    ),
                ],
                components: [makeButtons(true)],
            }).catch(() => null);
            await i.reply({ content: 'Move locked! Result posted above.', flags: MessageFlags.Ephemeral });
        });

        collector.on('end', async (_, reason) => {
            if (reason === 'time') {
                await msg.edit({ components: [makeButtons(true)] }).catch(() => null);
            }
        });
    },
};
