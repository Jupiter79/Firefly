'use strict';

const path = require('node:path');
const { SlashCommandBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const EINSATZ_BG = path.join(__dirname, '..', 'assets', 'Einsatz_blank.png');
const LINE_SPACING = 60;

function getCurrentDateTime(withSeconds) {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${day}.${month}.${year} ${hours}:${minutes}${withSeconds ? `:${seconds}` : ''}`;
}

async function makeEinsatzImage(alarmTyp, stichwort, feuerwehrTyp, feuerwehr, strasse, ort, gemeinde) {
    const image = await loadImage(EINSATZ_BG);
    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d');

    ctx.drawImage(image, 0, 0);

    ctx.fillStyle = '#6A6B6B';
    ctx.font = '48px Arial';
    ctx.textBaseline = 'middle';
    ctx.fillText(getCurrentDateTime(false), 245, 197);

    ctx.fillStyle = 'black';
    ctx.font = '50px Arial';
    ctx.fillText(`${alarmTyp} für ${feuerwehrTyp} ${feuerwehr}`, 55, 315);
    ctx.fillText('LAWZ Einsatzmeldung:', 55, 315 + LINE_SPACING * 1);
    ctx.fillText(stichwort.toUpperCase(), 55, 315 + LINE_SPACING * 2);
    ctx.fillText(strasse, 55, 315 + LINE_SPACING * 3);
    ctx.fillText(`${ort} - ${gemeinde}`, 55, 315 + LINE_SPACING * 4);
    ctx.fillText(getCurrentDateTime(true), 55, 315 + LINE_SPACING * 5);

    return canvas.toBuffer('image/png');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('einsatz')
        .setDescription('Generiert einen Feuerwehr-Einsatz')
        .addStringOption((opt) =>
            opt
                .setName('alarmtyp')
                .setDescription('Wie alarmiert werden soll')
                .addChoices(
                    { name: 'Stiller Alarm', value: 'Stiller Alarm' },
                    { name: 'Sirenenalarm', value: 'Sirenenalarm' }
                )
                .setRequired(true)
        )
        .addStringOption((opt) =>
            opt
                .setName('stichwort')
                .setDescription('Mit welchem Stichwort alarmiert werden soll (startet mit B, F oder T)')
                .setMaxLength(20)
                .setRequired(true)
        )
        .addStringOption((opt) =>
            opt
                .setName('feuerwehr_typ')
                .setDescription('Welche Art von Feuerwehr alarmiert werden soll')
                .setRequired(true)
                .addChoices(
                    { name: 'Freiwillige Feuerwehr', value: 'FF' },
                    { name: 'Berufsfeuerwehr', value: 'BF' },
                    { name: 'Betriebsfeuerwehr', value: 'BTF' }
                )
        )
        .addStringOption((opt) =>
            opt
                .setName('feuerwehr')
                .setDescription('Welche Feuerwehr alarmiert werden soll (ohne FF, BF oder BTF!)')
                .setRequired(true)
        )
        .addStringOption((opt) =>
            opt.setName('straße').setDescription('Die Straße, wo der Einsatz ist').setRequired(true)
        )
        .addStringOption((opt) =>
            opt.setName('ort').setDescription('Der Ort, wo der Einsatz ist').setRequired(true)
        )
        .addStringOption((opt) =>
            opt.setName('gemeinde').setDescription('Die Gemeinde, wo der Einsatz ist').setRequired(true)
        ),
    help: {
        name: 'einsatz',
        description: 'Generiert eine Feuerwehr-Einsatzmeldung als Bild',
        permission: 'None',
        category: 'Fun',
        usage: 'einsatz',
    },
    async execute(interaction) {
        const alarmTyp = interaction.options.getString('alarmtyp', true);
        const stichwortRaw = interaction.options.getString('stichwort', true).trim();
        const fwTypRaw = interaction.options.getString('feuerwehr_typ', true);
        const feuerwehr = interaction.options.getString('feuerwehr', true);
        const strasse = interaction.options.getString('straße', true);
        const ort = interaction.options.getString('ort', true);
        const gemeinde = interaction.options.getString('gemeinde', true);

        const upper = stichwortRaw.toUpperCase();
        let stichwortLabel;
        if (upper.startsWith('B') || upper.startsWith('F')) stichwortLabel = 'Brandeinsatz';
        else if (upper.startsWith('T')) stichwortLabel = 'Technischer Einsatz';
        else {
            await interaction.reply({
                content: 'Ungültiges Stichwort! Muss mit **B**, **T**, oder **F** starten!',
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        const fwTypLabel =
            fwTypRaw === 'FF'
                ? 'Feuerwehr'
                : fwTypRaw === 'BTF'
                  ? 'Betriebsfeuerwehr'
                  : 'Berufsfeuerwehr';

        const buffer = await makeEinsatzImage(alarmTyp, stichwortRaw, fwTypRaw, feuerwehr, strasse, ort, gemeinde);
        const attachment = new AttachmentBuilder(buffer, { name: 'einsatz.png' });

        const sent = await interaction.reply({
            content: `**Hier LAWZ Einsatzmeldung für die ${fwTypLabel} ${feuerwehr} ${stichwortLabel} ENDE**`,
            files: [attachment],
            fetchReply: true,
        });

        await sent.react('✅').catch(() => null);
        await sent.react('❌').catch(() => null);
    },
};
