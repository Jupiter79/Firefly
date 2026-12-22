'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { createEmbed } = require('../utils/discord');
const Lang = require('../lang');

function buildConfigEmbed(guild, guildData, prefix) {
    const welcome = guildData.welcome_channel
        ? guild.channels.cache.get(guildData.welcome_channel)?.toString() || '`<Channel deleted>`'
        : '`Disabled`';
    const counting = guildData.counting_channel
        ? guild.channels.cache.get(guildData.counting_channel)?.toString() || '`<Channel deleted>`'
        : '`Disabled`';
    const autorole = guildData.autorole
        ? guild.roles.cache.get(guildData.autorole)?.toString() || '`<Role deleted>`'
        : '`Disabled`';
    const modlog = guildData.modlog
        ? guild.channels.cache.get(guildData.modlog)?.toString() || '`<Channel deleted>`'
        : '`Disabled`';

    return createEmbed({
        title: `${guild.name} | Config`,
        color: 0x00a346,
        footer: { text: `Change with /config or ${prefix}config <language/welcome/counting/prefix/modlog/autorole>` },
    }).addFields(
        { name: 'Language', value: `\`${Lang.getLanguageDisplayName(guildData.language || 'en')}\``, inline: true },
        { name: 'Prefix', value: `\`${prefix}\``, inline: true },
        { name: 'Welcome Channel', value: welcome, inline: true },
        { name: 'Counting Channel', value: counting, inline: true },
        { name: 'Auto Role', value: autorole, inline: true },
        { name: 'Mod Log', value: modlog, inline: true }
    );
}

const name = 'config';

module.exports = {
    data: new SlashCommandBuilder()
        .setName(name)
        .setDescription('Change the config of the bot for this server')
        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'description'))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .setDMPermission(false)
        .addSubcommand((sub) => sub.setName('view').setDescription('Show the full server configuration'))
        .addSubcommandGroup((group) =>
            group
                .setName('language')
                .setDescription('View or change the language for this server')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'language.description'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Change the language for this server')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'language.set.description'))
                        .addStringOption((opt) =>
                            opt
                                .setName('language')
                                .setRequired(true)
                                .setAutocomplete(true)
                                .setDescription('The language you want the bot to speak in')
                                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'language.set.language.description'))
                        )
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('list')
                        .setDescription('View a list of all supported languages')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'language.list.description'))
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('view')
                        .setDescription('Shows the current language')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'language.view.description'))
                )
        )
        .addSubcommandGroup((group) =>
            group
                .setName('welcome')
                .setDescription('Define a welcome channel in which new users should be greeted')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'welcome.description'))
                .addSubcommand((sub) =>
                    sub
                        .setName('view')
                        .setDescription('Shows the current welcome channel')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'welcome.view.description'))
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Define a channel in which new users should be greeted')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'welcome.define.description'))
                        .addChannelOption((opt) =>
                            opt
                                .setName('channel')
                                .setDescription('The welcome channel')
                                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'welcome.channel.description'))
                                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                                .setRequired(true)
                        )
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('reset')
                        .setDescription('Reset the welcome channel')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'welcome.reset.description'))
                )
        )
        .addSubcommandGroup((group) =>
            group
                .setName('counting')
                .setDescription('Define a counting game channel in which users can count up')
                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'counting.description'))
                .addSubcommand((sub) =>
                    sub
                        .setName('view')
                        .setDescription('Shows the current counting channel')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'counting.view.description'))
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Define a counting channel')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'counting.define.description'))
                        .addChannelOption((opt) =>
                            opt
                                .setName('channel')
                                .setDescription('The counting channel')
                                .setDescriptionLocalizations(Lang.getCommandMeta(name, 'counting.channel.description'))
                                .addChannelTypes(ChannelType.GuildText)
                                .setRequired(true)
                        )
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('reset')
                        .setDescription('Reset the counting game channel')
                        .setDescriptionLocalizations(Lang.getCommandMeta(name, 'counting.reset.description'))
                )
        )
        .addSubcommandGroup((group) =>
            group
                .setName('prefix')
                .setDescription('View or change the legacy command prefix')
                .addSubcommand((sub) => sub.setName('view').setDescription('Shows the current prefix'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Set a new prefix (cannot be !)')
                        .addStringOption((opt) => opt.setName('value').setDescription('New prefix').setRequired(true))
                )
        )
        .addSubcommandGroup((group) =>
            group
                .setName('modlog')
                .setDescription('Configure the moderation log channel')
                .addSubcommand((sub) => sub.setName('view').setDescription('Shows the current modlog channel'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Set the modlog channel')
                        .addChannelOption((opt) =>
                            opt
                                .setName('channel')
                                .setDescription('Modlog channel')
                                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                                .setRequired(true)
                        )
                )
                .addSubcommand((sub) => sub.setName('reset').setDescription('Disable the modlog channel'))
        )
        .addSubcommandGroup((group) =>
            group
                .setName('autorole')
                .setDescription('Configure the autorole for new members')
                .addSubcommand((sub) => sub.setName('view').setDescription('Shows the current autorole'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Set the autorole')
                        .addRoleOption((opt) => opt.setName('role').setDescription('Role to assign').setRequired(true))
                )
                .addSubcommand((sub) => sub.setName('reset').setDescription('Disable autorole'))
        )
        .addSubcommandGroup((group) =>
            group
                .setName('color')
                .setDescription('Customize the bot embed accent color (Premium)')
                .addSubcommand((sub) => sub.setName('view').setDescription('Show current embed color'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Set hex color (e.g. #F59E0B)')
                        .addStringOption((opt) => opt.setName('hex').setDescription('Hex color like #F59E0B').setRequired(true))
                )
                .addSubcommand((sub) => sub.setName('reset').setDescription('Reset to default color'))
        )
        .addSubcommandGroup((group) =>
            group
                .setName('levelrole')
                .setDescription('Assign a role automatically when members reach a level (Premium)')
                .addSubcommand((sub) => sub.setName('list').setDescription('List configured level-up roles'))
                .addSubcommand((sub) =>
                    sub
                        .setName('set')
                        .setDescription('Link a level to a role')
                        .addIntegerOption((opt) => opt.setName('level').setDescription('Level required').setMinValue(1).setMaxValue(1000).setRequired(true))
                        .addRoleOption((opt) => opt.setName('role').setDescription('Role to grant').setRequired(true))
                )
                .addSubcommand((sub) =>
                    sub
                        .setName('remove')
                        .setDescription('Remove a level-up role reward')
                        .addIntegerOption((opt) => opt.setName('level').setDescription('Level to remove').setMinValue(1).setMaxValue(1000).setRequired(true))
                )
        ),
    help: {
        name,
        description: 'Edits the bot configuration (language, welcome, counting, prefix, modlog, autorole)',
        permission: 'MANAGE_GUILD',
        category: 'Utility',
        usage: 'config <language/welcome/counting/prefix/modlog/autorole>',
    },
    async execute(interaction, ctx) {
        if (!interaction.inGuild()) {
            await interaction.reply({ content: 'This command can only be used in a server.', flags: MessageFlags.Ephemeral });
            return;
        }
        const group = interaction.options.getSubcommandGroup(false);
        const sub = interaction.options.getSubcommand();
        const guildData = ctx.guildData;
        const t = ctx.translation || {};

        if (!group && sub === 'view') {
            await interaction.reply({ embeds: [buildConfigEmbed(interaction.guild, guildData, ctx.prefix)] });
            return;
        }

        if (group === 'language') {
            if (sub === 'set') {
                const input = interaction.options.getString('language', true);
                const match = Lang.getBestSearchResults(input, 1)[0];
                if (!match) {
                    await interaction.reply(t['language.invalid_lang'] || 'Invalid language!');
                    return;
                }
                const langName = Lang.getLanguageDisplayName(match.value);
                if (match.value === (guildData.language || 'en')) {
                    await interaction.reply({
                        content: t['language.already'] || 'This language is already set!',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
                await ctx.db.guilds.setConfig(interaction.guild.id, 'language', match.value);
                await interaction.reply(
                    (t['language.success_set'] || 'Language set to {{language}}!').replace('{{language}}', langName)
                );
            } else if (sub === 'list') {
                await interaction.reply(Lang.VALID_LANGUAGES.map((x) => `${x.name} => **${x.value}**`).join('\n'));
            } else if (sub === 'view') {
                const current = Lang.getLanguageDisplayName(guildData.language || 'en');
                await interaction.reply(
                    (t['language.current_lang'] || 'Current language: {{lang}}').replace('{{lang}}', current)
                );
            }
        } else if (group === 'welcome') {
            if (sub === 'view') {
                if (!guildData.welcome_channel) {
                    await interaction.reply(t['welcome.no_defined'] || 'No welcome channel is currently set.');
                    return;
                }
                const ch = await interaction.guild.channels.fetch(guildData.welcome_channel).catch(() => null);
                if (!ch) {
                    await ctx.db.guilds.setConfig(interaction.guild.id, 'welcomeChannel', null);
                    await interaction.reply(t['welcome.no_defined'] || 'No welcome channel is currently set.');
                    return;
                }
                await interaction.reply(
                    (t['welcome.current_channel'] || 'Current welcome channel: {{channel}}').replace(
                        '{{channel}}',
                        ch.toString()
                    )
                );
            } else if (sub === 'set') {
                const ch = interaction.options.getChannel('channel', true);
                if (ch.id === guildData.welcome_channel) {
                    await interaction.reply({
                        content: t['welcome.already_defined'] || 'That channel is already the welcome channel!',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
                await ctx.db.guilds.setConfig(interaction.guild.id, 'welcomeChannel', ch.id);
                await interaction.reply(
                    (t['welcome.success_set'] || 'Welcome channel set to {{channel}}!').replace('{{channel}}', ch.toString())
                );
            } else if (sub === 'reset') {
                if (!guildData.welcome_channel) {
                    await interaction.reply({
                        content: t['welcome.no_defined'] || 'No welcome channel is set.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
                await ctx.db.guilds.setConfig(interaction.guild.id, 'welcomeChannel', null);
                await interaction.reply(t['welcome.success_reset'] || 'Welcome channel has been reset!');
            }
        } else if (group === 'counting') {
            if (sub === 'view') {
                if (!guildData.counting_channel) {
                    await interaction.reply(t['counting.no_defined'] || 'No counting channel is currently set.');
                    return;
                }
                const ch = await interaction.guild.channels.fetch(guildData.counting_channel).catch(() => null);
                if (!ch) {
                    await ctx.db.guilds.resetCounting(interaction.guild.id, true);
                    await interaction.reply(t['counting.no_defined'] || 'No counting channel is currently set.');
                    return;
                }
                await interaction.reply(
                    (t['counting.current_channel'] || 'Current counting channel: {{channel}}').replace(
                        '{{channel}}',
                        ch.toString()
                    )
                );
            } else if (sub === 'set') {
                const ch = interaction.options.getChannel('channel', true);
                if (ch.id === guildData.counting_channel) {
                    await interaction.reply({
                        content: t['counting.already_defined'] || 'That channel is already the counting channel!',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
                await ctx.db.guilds.setConfig(interaction.guild.id, 'countingChannel', ch.id);
                await interaction.reply(
                    (t['counting.success_set'] || 'Counting channel set to {{channel}}!').replace('{{channel}}', ch.toString())
                );
            } else if (sub === 'reset') {
                if (!guildData.counting_channel) {
                    await interaction.reply({
                        content: t['counting.no_defined'] || 'No counting channel is set.',
                        flags: MessageFlags.Ephemeral,
                    });
                    return;
                }
                await ctx.db.guilds.resetCounting(interaction.guild.id, true);
                await interaction.reply(t['counting.success_reset'] || 'Counting channel has been reset!');
            }
        } else if (group === 'prefix') {
            if (sub === 'view') {
                await interaction.reply(`The current prefix is \`${ctx.prefix}\``);
            } else if (sub === 'set') {
                const val = interaction.options.getString('value', true);
                if (val === ctx.prefix) return interaction.reply("You can't set the same prefix!");
                if (val === '!') return interaction.reply("You can't use `!` as prefix! This is only for custom commands!");
                await ctx.db.guilds.setConfig(interaction.guild.id, 'prefix', val);
                await interaction.reply(`The prefix has been updated to \`${val}\``);
            }
        } else if (group === 'modlog') {
            if (sub === 'view') {
                const ch = guildData.modlog ? interaction.guild.channels.cache.get(guildData.modlog) : null;
                await interaction.reply(ch ? `Current modlog channel: ${ch}` : 'No modlog channel is set.');
            } else if (sub === 'set') {
                const ch = interaction.options.getChannel('channel', true);
                await ctx.db.guilds.setConfig(interaction.guild.id, 'modlog', ch.id);
                await interaction.reply(`The modlog channel has been successfully set to ${ch}!`);
            } else if (sub === 'reset') {
                await ctx.db.guilds.setConfig(interaction.guild.id, 'modlog', null);
                await interaction.reply('The modlog channel has been disabled!');
            }
        } else if (group === 'autorole') {
            const me = interaction.guild.members.me;
            if (sub === 'view') {
                const role = guildData.autorole ? interaction.guild.roles.cache.get(guildData.autorole) : null;
                await interaction.reply(role ? `Current autorole: ${role}` : 'No autorole is set.');
            } else if (sub === 'set') {
                const role = interaction.options.getRole('role', true);
                if (!me?.permissions.has(PermissionFlagsBits.ManageRoles) || me.roles.highest.position <= role.position) {
                    await interaction.reply(
                        `Please ensure I have \`MANAGE_ROLES\` and place my role above ${role}!`
                    );
                    return;
                }
                await ctx.db.guilds.setConfig(interaction.guild.id, 'autorole', role.id);
                await interaction.reply(`The autorole has been successfully set to ${role}!`);
            } else if (sub === 'reset') {
                await ctx.db.guilds.setConfig(interaction.guild.id, 'autorole', null);
                await interaction.reply('The autorole function has been successfully disabled!');
            }
        } else if (group === 'color') {
            if (!guildData.premium) {
                await interaction.reply({ content: 'Custom embed color is a **Firefly Premium** feature! Use `/premium`.', flags: MessageFlags.Ephemeral });
                return;
            }
            if (sub === 'view') {
                await interaction.reply(`Current embed accent color: \`${guildData.embed_color || '#5865F2 (default)'}\``);
            } else if (sub === 'set') {
                const hex = interaction.options.getString('hex', true).trim();
                if (!/^#?[0-9a-f]{6}$/i.test(hex)) {
                    await interaction.reply({ content: 'Invalid hex color! Example: `#F59E0B`.', flags: MessageFlags.Ephemeral });
                    return;
                }
                const normalized = hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`;
                await ctx.db.guilds.setConfig(interaction.guild.id, 'embedColor', normalized);
                await interaction.reply(`Embed accent color updated to \`${normalized}\`!`);
            } else if (sub === 'reset') {
                await ctx.db.guilds.setConfig(interaction.guild.id, 'embedColor', null);
                await interaction.reply('Embed accent color reset to default.');
            }
        } else if (group === 'levelrole') {
            if (!guildData.premium) {
                await interaction.reply({ content: 'Automatic level-up roles are a **Firefly Premium** feature! Use `/premium`.', flags: MessageFlags.Ephemeral });
                return;
            }
            const rolesMap = { ...(guildData.level_roles || {}) };
            if (sub === 'list') {
                const entries = Object.entries(rolesMap).sort((a, b) => Number(a[0]) - Number(b[0]));
                if (!entries.length) {
                    await interaction.reply('No level-up roles configured yet.');
                    return;
                }
                await interaction.reply(entries.map(([lvl, roleId]) => `Level **${lvl}** → <@&${roleId}>`).join('\n'));
            } else if (sub === 'set') {
                const lvl = String(interaction.options.getInteger('level', true));
                const role = interaction.options.getRole('role', true);
                rolesMap[lvl] = role.id;
                await ctx.db.guilds.setConfig(interaction.guild.id, 'levelRoles', JSON.stringify(rolesMap));
                await interaction.reply(`Members reaching Level **${lvl}** will now receive ${role}!`);
            } else if (sub === 'remove') {
                const lvl = String(interaction.options.getInteger('level', true));
                delete rolesMap[lvl];
                await ctx.db.guilds.setConfig(interaction.guild.id, 'levelRoles', JSON.stringify(rolesMap));
                await interaction.reply(`Removed level-up role reward for Level **${lvl}**.`);
            }
        }
    },
    async run(message, args, ctx) {
        if (!args[0]) {
            await message.reply({ embeds: [buildConfigEmbed(message.guild, ctx.guildData, ctx.prefix)] });
            return;
        }
        const sub = args[0].toLowerCase();
        const rest = args.slice(1);
        const disable = rest[0]?.toLowerCase() === 'disable' || rest[0]?.toLowerCase() === 'reset';

        if (sub === 'prefix') {
            if (!rest[0]) return message.reply(`The current prefix is \`${ctx.prefix}\``);
            if (rest[0] === '!') return message.reply("You can't use `!` as prefix!");
            await ctx.db.guilds.setConfig(message.guild.id, 'prefix', rest[0]);
            return message.reply(`The prefix has been updated to \`${rest[0]}\``);
        }
        if (sub === 'language') {
            if (!rest[0]) return message.reply(`Current language: ${Lang.getLanguageDisplayName(ctx.guildData.language || 'en')}`);
            const match = Lang.getBestSearchResults(rest.join(' '), 1)[0];
            if (!match) return message.reply('Invalid language!');
            await ctx.db.guilds.setConfig(message.guild.id, 'language', match.value);
            return message.reply(`Language set to ${Lang.getLanguageDisplayName(match.value)}!`);
        }
        if (sub === 'welcome') {
            if (disable) {
                await ctx.db.guilds.setConfig(message.guild.id, 'welcomeChannel', null);
                return message.reply('Welcome channel disabled!');
            }
            const ch = message.mentions.channels.first();
            if (!ch) return message.reply('Please mention a channel!');
            await ctx.db.guilds.setConfig(message.guild.id, 'welcomeChannel', ch.id);
            return message.reply(`Welcome channel set to ${ch}!`);
        }
        if (sub === 'counting') {
            if (disable) {
                await ctx.db.guilds.resetCounting(message.guild.id, true);
                return message.reply('Counting channel disabled!');
            }
            const ch = message.mentions.channels.first();
            if (!ch) return message.reply('Please mention a channel!');
            await ctx.db.guilds.setConfig(message.guild.id, 'countingChannel', ch.id);
            return message.reply(`Counting channel set to ${ch}!`);
        }
        if (sub === 'modlog') {
            if (disable) {
                await ctx.db.guilds.setConfig(message.guild.id, 'modlog', null);
                return message.reply('Modlog disabled!');
            }
            const ch = message.mentions.channels.first();
            if (!ch) return message.reply('Please mention a channel!');
            await ctx.db.guilds.setConfig(message.guild.id, 'modlog', ch.id);
            return message.reply(`Modlog channel set to ${ch}!`);
        }
        if (sub === 'autorole') {
            if (disable) {
                await ctx.db.guilds.setConfig(message.guild.id, 'autorole', null);
                return message.reply('Autorole disabled!');
            }
            const role = message.mentions.roles.first();
            if (!role) return message.reply('Please mention a role!');
            await ctx.db.guilds.setConfig(message.guild.id, 'autorole', role.id);
            return message.reply(`Autorole set to ${role}!`);
        }
        await message.reply('Valid options: **language/welcome/counting/prefix/modlog/autorole**');
    },
};
