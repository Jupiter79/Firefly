'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const { table } = require('table');

const config = require('./config');
const createDatabase = require('./database');
const Lang = require('./lang');
const colors = require('./utils/colors');
const createReactionRolesService = require('./services/reactionRoles');
const createLevelingService = require('./services/leveling');
const createStatsService = require('./services/stats');
const createLoggerService = require('./services/logger');
const createSchedulerService = require('./services/scheduler');

async function detectIntents() {
    const intents = [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.DirectMessages,
    ];

    let enableMembers = config.discord.enableGuildMembersIntent;
    let enableMessageContent = config.discord.enableMessageContentIntent;

    if (enableMembers === undefined || enableMessageContent === undefined) {
        try {
            const res = await fetch('https://discord.com/api/v10/oauth2/applications/@me', {
                headers: {
                    Authorization: `Bot ${config.discord.token}`,
                    'User-Agent': `DiscordBot (FireflyBot, ${config.version})`,
                },
            });
            if (res.ok) {
                const app = await res.json();
                const flags = Number(app.flags || 0);
                // Bits: GATEWAY_GUILD_MEMBERS (14), GATEWAY_GUILD_MEMBERS_LIMITED (15)
                //       GATEWAY_MESSAGE_CONTENT (18), GATEWAY_MESSAGE_CONTENT_LIMITED (19)
                if (enableMembers === undefined) {
                    enableMembers = Boolean((flags & (1 << 14)) || (flags & (1 << 15)));
                }
                if (enableMessageContent === undefined) {
                    enableMessageContent = Boolean((flags & (1 << 18)) || (flags & (1 << 19)));
                }
            }
        } catch (err) {
            console.warn('[Intents] Could not auto-detect application flags:', err.message);
        }
    }

    if (enableMembers) {
        intents.push(GatewayIntentBits.GuildMembers);
    } else {
        console.warn(
            colors.yellow(
                '[Intents] GuildMembers intent is disabled in the Discord Developer Portal. Enable SERVER MEMBERS INTENT for guildMemberAdd welcome/autorole events.'
            )
        );
    }

    if (enableMessageContent) {
        intents.push(GatewayIntentBits.MessageContent);
    } else {
        console.warn(
            colors.yellow(
                '[Intents] MessageContent intent is disabled in the Discord Developer Portal. Slash commands (/) and @mention commands work immediately; enable MESSAGE CONTENT INTENT for $prefix and !custom commands.'
            )
        );
    }

    return { intents, enableMembers: Boolean(enableMembers), enableMessageContent: Boolean(enableMessageContent) };
}

function loadCommands(client) {
    Lang.init();
    client.commands = new Collection();
    const commandsPath = path.join(__dirname, 'commands');
    const files = fs
        .readdirSync(commandsPath)
        .filter((f) => f.endsWith('.js'))
        .sort();

    const rows = [['Nr.', 'Command', 'Category', 'Status', 'Size']];
    files.forEach((file, idx) => {
        const fullPath = path.join(commandsPath, file);
        delete require.cache[require.resolve(fullPath)];
        const sizeKb = (fs.statSync(fullPath).size / 1024).toFixed(2);
        try {
            const cmd = require(fullPath);
            if (!cmd.data || !cmd.execute || !cmd.help?.name) {
                throw new Error('Missing data, execute, or help.name');
            }
            client.commands.set(cmd.help.name, cmd);
            rows.push([idx + 1, cmd.help.name, cmd.help.category ?? 'OP/Hidden', colors.bgGreenWhite('OK'), `${sizeKb}kb`]);
        } catch (err) {
            rows.push([idx + 1, file, '-', colors.bgRedWhite(err.message.split('\n')[0]), `${sizeKb}kb`]);
        }
    });

    console.log(table(rows));
    return client.commands.size;
}

function loadEvents(client) {
    const eventsPath = path.join(__dirname, 'events');
    const files = fs.readdirSync(eventsPath).filter((f) => f.endsWith('.js'));
    for (const file of files) {
        const event = require(path.join(eventsPath, file));
        if (event.once) {
            client.once(event.name, (...args) => event.execute(...args, client));
        } else {
            client.on(event.name, (...args) => event.execute(...args, client));
        }
    }
}

async function createBot() {
    if (!config.discord.token) {
        throw new Error('BOT_TOKEN is missing! Set it in .env.');
    }

    const db = createDatabase();
    await db.loadTables();

    const { intents, enableMembers, enableMessageContent } = await detectIntents();

    const client = new Client({
        intents,
        partials: [
            Partials.Message,
            Partials.Channel,
            Partials.Reaction,
            Partials.User,
            Partials.GuildMember,
        ],
    });

    client.config = config;
    client.db = db;
    client.intentFlags = { enableMembers, enableMessageContent };
    client.reactionRolesService = createReactionRolesService(client);
    client.levelingService = createLevelingService(client);
    client.statsService = createStatsService(client);
    client.loggerService = createLoggerService(client);
    client.schedulerService = createSchedulerService(client);
    client.reloadCommands = () => loadCommands(client);

    client.shutdown = async () => {
        client.schedulerService.stop();
        client.statsService.stop();
        client.db.stopTimers();
        if (client.socket && typeof client.socket.close === 'function') {
            client.socket.close();
        }
        if (client.webServer && typeof client.webServer.close === 'function') {
            await client.webServer.close();
        }
        client.destroy();
        await client.db.close();
    };

    client.on('error', (err) => console.error('[Discord Client Error]', err));

    loadCommands(client);
    loadEvents(client);

    await client.login(config.discord.token);
    return client;
}

if (require.main === module) {
    process.on('unhandledRejection', (err) => {
        console.error('[UnhandledRejection]', err);
    });
    process.on('uncaughtException', (err) => {
        console.error('[UncaughtException]', err);
    });

    let activeClient = null;
    const handleSignal = async (sig) => {
        console.log(`\nReceived ${sig}, shutting down cleanly...`);
        if (activeClient) {
            await activeClient.shutdown().catch(() => null);
        }
        process.exit(0);
    };
    process.on('SIGINT', () => handleSignal('SIGINT'));
    process.on('SIGTERM', () => handleSignal('SIGTERM'));

    createBot()
        .then((c) => {
            activeClient = c;
        })
        .catch((err) => {
            console.error('[Fatal Startup Error]', err);
            process.exit(1);
        });
}

module.exports = { createBot, loadCommands, detectIntents };
