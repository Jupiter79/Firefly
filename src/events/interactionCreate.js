'use strict';

const { Events, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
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

        // Persistent Giveaway Entry button
        if (interaction.isButton() && interaction.customId === 'gw_enter') {
            const res = await client.db.giveaways.toggleEntry(interaction.message.id, interaction.user.id);
            if (!res.found) {
                await interaction.reply({ content: 'This giveaway no longer exists.', flags: MessageFlags.Ephemeral });
                return;
            }
            if (res.ended) {
                await interaction.reply({ content: 'This giveaway has already ended!', flags: MessageFlags.Ephemeral });
                return;
            }
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('gw_enter')
                    .setLabel(`Enter (${res.count})`)
                    .setEmoji('🎉')
                    .setStyle(ButtonStyle.Primary)
            );
            const origEmbed = interaction.message.embeds[0]?.toJSON();
            if (origEmbed?.description) {
                origEmbed.description = origEmbed.description.replace(/\*\*Entries:\*\* \d+/, `**Entries:** ${res.count}`);
                await interaction.message.edit({ embeds: [origEmbed], components: [row] }).catch(() => null);
            } else {
                await interaction.message.edit({ components: [row] }).catch(() => null);
            }
            await interaction.reply({
                content: res.joined ? '🎉 You entered the giveaway! Good luck!' : 'You left the giveaway.',
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        if (!interaction.isChatInputCommand()) return;

        const command = client.commands.get(interaction.commandName);
        if (!command) {
            console.error(`[Interaction] Unknown command: ${interaction.commandName}`);
            return;
        }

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
            if (guildData?.premium && guildData.premium_expires_at && new Date(guildData.premium_expires_at).getTime() <= Date.now()) {
                guildData = await client.db.guilds.setPremium(interaction.guild.id, { premium: false });
            }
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
            client.db.commandUsage.record(interaction.commandName, interaction.guildId, interaction.user.id, true).catch(() => null);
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
