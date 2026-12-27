'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');

const API_BASE = 'https://top.gg/api/v1';

const HEADLINES = {
    en: 'All-in-one Discord bot with 40+ slash commands, giveaways, moderation, leveling, reaction roles, reminders, games & 29 languages!',
    de: 'All-in-One Discord-Bot mit 40+ Slash-Commands, Giveaways, Moderation, Leveling, Reaction Roles, Remindern, Spielen & 29 Sprachen!',
};

const PAGE_CONTENT = {
    en: `# Firefly — Rebuilt, Fast & Feature-Packed

**Firefly v2** is a modern, all-in-one Discord bot completely rebuilt from the ground up with **100% native Slash Commands (\`/\`)**, **29 supported languages**, and **PostgreSQL persistence** — so your giveaways, reminders, AFK statuses, reaction roles, and server settings survive every restart.

---

## Why Firefly?
- **100% Native Slash Commands** — Type \`/\` in Discord to browse every command with full autocomplete. No confusing legacy prefixes!
- **29 Languages Built-In** — Switch your server language anytime with \`/config language set\` (with instant autocomplete).
- **Persistent & Reliable** — Giveaways, reminders, AFK statuses, reaction roles, counting scores, levels, and settings are all stored safely in PostgreSQL.
- **Fast Canvas Graphics** — Sleek rendered \`/rank\` cards and \`/quote\` images out of the box.

---

## Feature Highlights

### Giveaways & Engagement
- \`/giveaway\` — Persistent button-based giveaways with automatic ending, winners, and rerolls
- \`/poll\` — Yes/no or multiple-choice polls
- \`/remind\` — Set, list, and delete personal reminders (delivered even after restarts)
- \`/afk\` — Server AFK status with automatic replies when mentioned
- \`/invites\` — Check invite statistics for yourself or any member
- **Counting Game** — Server counting channel with streak tracking & auto-reset

### Full Moderation Suite
- \`/ban\`, \`/unban\`, \`/kick\`, \`/softban\` — Complete member moderation
- \`/timeout\` — Temporarily mute members
- \`/slowmode\`, \`/lock\`, \`/unlock\` — Channel controls in seconds
- \`/clear\` — Bulk delete up to 100 messages
- **Modlog, Welcome Messages & Autorole** — Configurable via \`/config\`

### Utility & Customization
- \`/embed\` — Create and send custom embeds directly in Discord
- \`/reactionrole\` — Persistent reaction-role messages
- \`/commands\` & \`/custom\` — Create, edit, delete, and run custom server commands
- \`/role\`, \`/server\`, \`/info\`, \`/config\` — Complete server management toolkit

### Fun & Interactive Games
- \`/rps\` — Interactive button Rock-Paper-Scissors
- \`/tictactoe\` — Interactive button TicTacToe
- \`/coinflip\`, \`/8ball\`, \`/random\` — Quick fun utilities
- \`/quote\` — Canvas-rendered quote images
- \`/meme\`, \`/avatar\`, \`/banner\`, \`/countdown\`, \`/weather\`, \`/short\`, \`/watch2gether\`, \`/einsatz\`

### Bot & Community
- \`/ping\`, \`/stats\`, \`/vote\`, \`/contact\`, \`/premium\`

---

## Firefly Premium
Level up your community with **Firefly Premium** (\`/premium\`):
- **Canvas Rank Cards** (\`/rank\`)
- **XP Leveling & Server Leaderboards** (\`/level\`)
- **Level-Up Role Rewards** (\`/config levelrole\`)
- **Custom Embed Colors** (\`/config color\`)
- **Unlimited** giveaways, custom commands & reaction roles

Join our Support Server to learn more about Premium and community events!

---

## Useful Links
- **Invite Firefly:** ${config.inviteURL}
- **Support Server:** ${config.supportServerURL}
- **Vote on Top.gg:** ${config.voteURL}`,

    de: `# Firefly — Neu aufgebaut, schnell & voller Features

**Firefly v2** ist ein moderner All-in-One Discord-Bot, der von Grund auf neu entwickelt wurde: **100 % native Slash-Commands (\`/\`)**, **29 unterstützte Sprachen** und **PostgreSQL-Speicherung** — damit Giveaways, Reminder, AFK-Status, Reaction Roles und Server-Einstellungen jeden Neustart überleben.

---

## Warum Firefly?
- **100 % native Slash-Commands** — Einfach \`/\` in Discord eintippen und alle Befehle mit Autocomplete entdecken. Keine alten Prefixe mehr!
- **29 Sprachen inklusive** — Server-Sprache jederzeit über \`/config language set\` ändern (mit Autocomplete).
- **Persistent & zuverlässig** — Giveaways, Reminder, AFK, Reaction Roles, Counting-Stand, Level und Einstellungen werden dauerhaft in PostgreSQL gespeichert.
- **Schnelle Canvas-Grafiken** — Hochwertige \`/rank\`-Karten und \`/quote\`-Bilder direkt im Chat.

---

## Funktionsübersicht

### Giveaways & Community
- \`/giveaway\` — Persistente Button-Giveaways mit automatischer Auslosung & Reroll
- \`/poll\` — Ja/Nein- und Multiple-Choice-Umfragen
- \`/remind\` — Persönliche Erinnerungen erstellen, anzeigen & löschen (überleben Neustarts)
- \`/afk\` — Server-AFK-Status mit automatischer Antwort bei Erwähnung
- \`/invites\` — Invite-Statistiken für dich oder andere Mitglieder
- **Counting-Game** — Zähl-Kanal mit automatischer Prüfung & Reset

### Komplette Moderation
- \`/ban\`, \`/unban\`, \`/kick\`, \`/softban\` — Vollständige Mitglieder-Moderation
- \`/timeout\` — Mitglieder temporär stummschalten
- \`/slowmode\`, \`/lock\`, \`/unlock\` — Schnelle Kanal-Steuerung
- \`/clear\` — Bis zu 100 Nachrichten auf einmal löschen
- **Modlog, Willkommensnachrichten & Autorole** — Konfigurierbar über \`/config\`

### Utility & Anpassung
- \`/embed\` — Eigene Embeds direkt in Discord erstellen und senden
- \`/reactionrole\` — Persistente Reaction-Role-Nachrichten
- \`/commands\` & \`/custom\` — Eigene Server-Befehle verwalten und ausführen
- \`/role\`, \`/server\`, \`/info\`, \`/config\` — Alles rund um die Server-Verwaltung

### Spaß & Interaktive Spiele
- \`/rps\` — Schere-Stein-Papier mit interaktiven Buttons
- \`/tictactoe\` — TicTacToe mit interaktiven Buttons
- \`/coinflip\`, \`/8ball\`, \`/random\` — Schnelle Mini-Tools
- \`/quote\` — Zitat-Bilder per Canvas generieren
- \`/meme\`, \`/avatar\`, \`/banner\`, \`/countdown\`, \`/weather\`, \`/short\`, \`/watch2gether\`, \`/einsatz\`

### Bot & Info
- \`/ping\`, \`/stats\`, \`/vote\`, \`/contact\`, \`/premium\`

---

## Firefly Premium
Hol noch mehr aus deinem Server mit **Firefly Premium** (\`/premium\`):
- **Canvas-Rank-Karten** (\`/rank\`)
- **XP-Leveling & Server-Rangliste** (\`/level\`)
- **Level-Up-Rollenbelohnungen** (\`/config levelrole\`)
- **Eigene Embed-Farben** (\`/config color\`)
- **Unbegrenzte** Giveaways, Custom Commands & Reaction Roles

Schau auf unserem Support-Server vorbei für Infos zu Premium & Community-Events!

---

## Nützliche Links
- **Firefly einladen:** ${config.inviteURL}
- **Support-Server:** ${config.supportServerURL}
- **Auf Top.gg voten:** ${config.voteURL}`,
};

function loadPublicCommands() {
    const commandsDir = path.join(__dirname, '..', 'src', 'commands');
    const files = fs
        .readdirSync(commandsDir)
        .filter((f) => f.endsWith('.js'))
        .sort();

    const commands = [];
    for (const file of files) {
        const cmd = require(path.join(commandsDir, file));
        if (!cmd?.data || typeof cmd.data.toJSON !== 'function') continue;
        if (cmd.help?.category == null || cmd.help?.permission === 'OP') continue;
        commands.push(cmd.data.toJSON());
    }
    return commands;
}

async function main() {
    const token = config.apis?.topggApiToken;
    if (!token) {
        console.error('Error: TOPGG_API_TOKEN is missing in .env');
        process.exit(1);
    }

    for (const [locale, text] of Object.entries(HEADLINES)) {
        if (text.length < 3 || text.length > 140) {
            throw new Error(`Headline for "${locale}" must be 3-140 chars (got ${text.length})`);
        }
    }
    for (const [locale, text] of Object.entries(PAGE_CONTENT)) {
        if (text.length < 300 || text.length > 50000) {
            throw new Error(`page_content for "${locale}" must be 300-50000 chars (got ${text.length})`);
        }
    }

    const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
    };

    // 1. Update headline & page_content (EN + DE)
    const patchRes = await fetch(`${API_BASE}/projects/@me`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
            headline: HEADLINES,
            page_content: PAGE_CONTENT,
        }),
    });
    const patchText = await patchRes.text();
    console.log(`PATCH /projects/@me -> ${patchRes.status}: ${patchText.slice(0, 500)}`);
    if (!patchRes.ok) {
        throw new Error(`Failed to update Top.gg project page (${patchRes.status})`);
    }

    // 2. Sync public slash commands (excludes OP/hidden commands)
    const publicCommands = loadPublicCommands();
    const putRes = await fetch(`${API_BASE}/projects/@me/commands`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(publicCommands),
    });
    const putText = await putRes.text();
    console.log(`PUT /projects/@me/commands (${publicCommands.length} commands) -> ${putRes.status}: ${putText.slice(0, 500)}`);
    if (!putRes.ok) {
        throw new Error(`Failed to sync Top.gg slash commands (${putRes.status})`);
    }

    // 3. Verify updated project details
    const verifyRes = await fetch(`${API_BASE}/projects/@me`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    const verifyData = await verifyRes.json();
    console.log('Verified Top.gg project:', JSON.stringify({
        id: verifyData.id,
        name: verifyData.name,
        headline: verifyData.headline,
        tags: verifyData.tags,
    }, null, 2));
}

main().catch((err) => {
    console.error('[sync_topgg] Error:', err.message);
    process.exit(1);
});
