'use strict';

const util = require('node:util');
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { createEmbed, truncate } = require('../utils/discord');

async function runEval(codein, ctx, message = null) {
    try {
        // eslint-disable-next-line no-unused-vars
        const { client, db, config } = ctx;
        // eslint-disable-next-line no-eval
        let output = eval(codein);
        if (output && typeof output.then === 'function') output = await output;
        const formatted = util.inspect(output, { depth: 0 });
        return createEmbed({
            color: 0xa0faa9,
            footer: { text: 'Eval succeed.' },
            timestamp: true,
        }).addFields(
            { name: 'Input', value: `\`\`\`js\n${truncate(codein, 1000)}\`\`\`` },
            { name: 'Output', value: `\`\`\`js\n${truncate(formatted, 1000)}\`\`\`` }
        );
    } catch (err) {
        return createEmbed({
            color: 0xfa5a67,
            footer: { text: 'Eval failed.' },
            timestamp: true,
        }).addFields(
            { name: 'Input', value: `\`\`\`js\n${truncate(codein, 1000)}\`\`\`` },
            { name: 'Output', value: `\`\`\`js\n${truncate(String(err), 1000)}\`\`\`` }
        );
    }
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('eval')
        .setDescription('Evaluate JavaScript code (Owner only)')
        .addStringOption((opt) => opt.setName('code').setDescription('Code to execute').setRequired(true)),
    help: {
        name: 'eval',
        description: 'Eval (for the owner)',
        permission: 'OP',
        category: null,
        usage: 'eval <code>',
    },
    async execute(interaction, ctx) {
        if (interaction.user.id !== ctx.config.owner) {
            await interaction.reply({ content: 'Owner only!', flags: MessageFlags.Ephemeral });
            return;
        }
        const embed = await runEval(interaction.options.getString('code', true), ctx);
        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    },
    async run(message, args, ctx) {
        if (message.author.id !== ctx.config.owner) return;
        const embed = await runEval(args.join(' '), ctx, message);
        await message.reply({ embeds: [embed] });
    },
};
