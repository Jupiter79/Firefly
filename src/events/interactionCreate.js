'use strict';

const { Events, MessageFlags } = require('discord.js');
const { hasCommandPermission, safeReply } = require('../utils/discord');
const Lang = require('../lang');

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction, client) {
        if (interaction.isAutocomplete()) {
            const group = interaction.options.getSubcommandGroup(false);
            const sub = interaction.options.getSubcommand(false);
            if (interaction.commandName === 'config' && group === 'language' && sub === 'set') {
                const input = interaction.options.getString('language');
                const matches = Lang.getBestSearchResults(input, 5);
                await interaction.respond(matches).catch(() => null);
            }
            return;
        }

        if (!interaction.isChatInputCommand()) return;

        const command = client.commands.get(interaction.commandName);
        if (!command) {
            console.error(`[Interaction] Unknown command: ${interaction.commandName}`);
            return;
        }

        // Check bot-level ban
        if (client.db.bans.isBanned(interaction.user.id)) {
            await safeReply(interaction, {
                content: 'You are banned from using Firefly!',
                flags: MessageFlags.Ephemeral,
            }).catch(() => null);
            return;
        }

        const teamRow = client.db.team.find('user_id', interaction.user.id);
        const rank = teamRow ? teamRow.rank : null;

        let guildData = null;
        if (interaction.inGuild()) {
            const ensured = await client.db.guilds.ensure(
                interaction.guild.id,
                client.config.defaultPrefix || '$'
            );
            guildData = ensured.guild;
        }

        const allowed = hasCommandPermission({
            permission: command.help?.permission,
            member: interaction.member,
            userId: interaction.user.id,
            rank,
            ownerId: client.config.owner,
        });

        const logMsg = interaction.inGuild()
            ? `${interaction.guild.name} / #${interaction.channel?.name || interaction.channelId} @ ${interaction.user.tag} > /${interaction.commandName}`
            : `${interaction.user.tag} > /${interaction.commandName}`;

        if (!allowed) {
            if (!rank || rank === 'guest') {
                await client.loggerService.logEvent(4, logMsg, interaction.createdTimestamp);
            }
            await safeReply(interaction, {
                content: `You need to have the \`${command.help?.permission}\` permission to execute this command!`,
                flags: MessageFlags.Ephemeral,
            }).catch(() => null);
            return;
        }

        const usedLang = Lang.getUsedLanguage(guildData, interaction.locale);
        const ctx = {
            client,
            db: client.db,
            config: client.config,
            guildData,
            prefix: guildData?.prefix || client.config.defaultPrefix || '$',
            rank,
            isSlash: true,
            lang: usedLang,
            translation: usedLang?.commands?.[interaction.commandName]?.content || {},
        };

        try {
            await command.execute(interaction, ctx);
            if (!rank || rank === 'guest') {
                await client.loggerService.logEvent(
                    interaction.inGuild() ? 1 : 3,
                    logMsg,
                    interaction.createdTimestamp
                );
            }
        } catch (err) {
            console.error(`[SlashCommand Error] /${interaction.commandName}:`, err);
            await safeReply(interaction, {
                content: 'There was an error while executing this command!',
                flags: MessageFlags.Ephemeral,
            }).catch(() => null);
        }
    },
};
