'use strict';

const { SlashCommandBuilder } = require('discord.js');
const { createEmbed } = require('../utils/discord');

const CATEGORIES = {
    Utility: '🛠️ Utility 🛠️',
    Moderation: '⚔️ Moderation ⚔️',
    Bot: '🤖 Bot 🤖',
    Fun: '😋 Fun 😋',
    Game: '🎲 Games 🎲',
    Premium: '💎 Premium 💎',
};

function buildHelpPayload(arg, ctx) {
    const { client, prefix } = ctx;
    const config = client.config;

    if (!arg) {
        const embed = createEmbed({
            title: 'Command list',
            color: 0x49fc03,
            timestamp: true,
            description: `Type \`${prefix}help <cmd>\` or \`/help command:<cmd>\` to see the exact usage and further details!\n\u200b`,
        });

        for (const [key, label] of Object.entries(CATEGORIES)) {
            const list = [...client.commands.values()]
                .filter((c) => c.help.category === key)
                .sort((a, b) => a.help.name.localeCompare(b.help.name))
                .map((c) => `${prefix}${c.help.name}`)
                .join(', ');
            if (list) embed.addFields({ name: label, value: list });
        }

        embed.addFields(
            { name: '\u200b', value: '\u200b' },
            {
                name: '🔗 Links 🔗',
                value: `[Invite me](${config.inviteURL}) - [Support](${config.supportServerURL}) - [Vote](${config.voteURL}) - [Buy Premium](${config.supportServerURL}) - [ToS](${config.tosURL}) - [Privacy Policy](${config.privacyPolicyURL})`,
            }
        );

        return { embeds: [embed] };
    }

    let query = arg.toLowerCase();
    if (query.startsWith(prefix.toLowerCase())) query = query.slice(prefix.length);

    if (client.commands.has(query)) {
        const cmd = client.commands.get(query).help;
        const embed = createEmbed({
            title: `${prefix}${cmd.name}`,
            color: 0xff9500,
            timestamp: true,
        }).addFields(
            { name: 'Description', value: cmd.description || 'No description' },
            { name: 'Permission', value: cmd.permission || 'None' },
            { name: 'Usage', value: `${prefix}${cmd.usage || cmd.name}` }
        );
        return { embeds: [embed] };
    }

    if (query === 'export') {
        let toSend = '```html\n<h1>Functions</h1>\n<ul><li>Embed-Creator</li><li>Reaction-Roles</li><li>Welcome & Autorole</li><li>Fun & Games</li></ul>\n<center><h1>Command List</h1>\n';
        const parts = Object.entries(CATEGORIES).map(([cat, label]) => {
            const cmds = [...client.commands.values()]
                .filter((c) => c.help.category === cat)
                .map((c) => `$${c.help.name}`);
            return `<h2>${label}</h2>\n<h3>${cmds.join(', ')}</h3>`;
        });
        toSend += parts.join('\n\n') + '\n</center>```';
        return { content: toSend.slice(0, 1990) };
    }

    return { content: "This command doesn't exist" };
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setDescription('Lists all commands or shows details for one command')
        .addStringOption((opt) =>
            opt.setName('command').setDescription('Command name (or "export")')
        ),
    help: {
        name: 'help',
        description: 'Lists you all of the commands',
        permission: 'None',
        category: 'Bot',
        usage: 'help <command>',
    },
    async execute(interaction, ctx) {
        const arg = interaction.options.getString('command');
        await interaction.reply(buildHelpPayload(arg, ctx));
    },
    async run(message, args, ctx) {
        await message.reply(buildHelpPayload(args[0] || null, ctx));
    },
};
