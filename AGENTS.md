# AGENTS.md — Firefly Bot v2

This document describes the Firefly Bot v2 architecture, mandatory rules, and workflow conventions for all AI agents and contributors.

## Project Overview
Firefly v2 is a unified, modernized Discord bot built on top of `https://github.com/Jupiter79/Firefly` (`main` branch), combining:
- **All GitHub `main` features**: 29-language i18n (`src/lang/` + autocomplete), `/banner`, `/einsatz`, `/quote` (Canvas-rendered), `/coinflip` image (`heads_tails.png`), `/config language/welcome/counting`, and the Counting Game.
- **All legacy bot features**: 42 dual-mode commands (modern Discord v14 Slash Commands `/` + legacy `$prefix` / `@mention` / `!custom`), reaction roles (PostgreSQL-backed, event-driven), premium leveling XP, moderation & modlog, Embed Creator, Image Uploader, Admin Panel (v1 + Angular v2), and live Socket.IO dashboard/stats.

## Tech Stack & Layout
- **Runtime**: Node.js (Windows PowerShell: **always use `npm.cmd` / `npx.cmd`**, never `npm`).
- **Discord**: `discord.js` v14 (`src/main.js`, `src/events/`, `src/commands/`, `src/services/`).
- **Database**: **PostgreSQL 17** via `pg` (`db/schema.sql`, `src/database/pool.js`, `src/database/index.js`).
  - Parameterized queries only (`$1, $2, ...`).
  - No MySQL (`mysql2`), no Prisma (`@prisma/client`).
  - Keep `db/schema.sql` idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
- **Graphics**: `@napi-rs/canvas` (prebuilt N-API binaries — do NOT replace with `canvas`, which breaks on modern Node/Windows without Cairo).
- **Webinterface (100% Local, Dual-Port Express 5 + Socket.IO v4)**:
  - **Main site**: `http://localhost:8080` (`WEB_PORT`) — landing page (`public_main`), `/api/*`, `/createEmbed`, `/u` image uploader, short redirects, `/panel` → redirects to Panel.
  - **Admin Panel**: `http://localhost:8081` (`PANEL_PORT`) — serves `public_panel` at `/` (`/bans`, `/servers`, `/stats`, `/team`, `/tools`, `/live`, `/requests`, `/embeds`, `/v2`), `/api/*` restricted endpoints, and Socket.IO live logs/stats.
  - **Local Auto-Login** (`LOCAL_PANEL_AUTO_LOGIN=true`): Loopback requests (`127.0.0.1` / `::1`) auto-authenticate as the bot owner (`config.owner`, rank `superadmin`) using a real PostgreSQL `web_sessions` row. The `session_id` cookie is readable (`httpOnly: false`) so frontend Socket.IO clients can pass it.
- **i18n**: `src/lang/index.js` + `src/lang/translations/*.json` (always call `Lang.init()` before loading commands so `descriptionLocalizations` are populated).

## Mandatory Rules
1. **No old domains**: NEVER reintroduce `fireflybot.xyz`, `fireflybot.eu`, or hardcoded public IPs/SSL cert paths (`/etc/letsencrypt/...`, `88.198.210.250`). Everything must run 100% locally via relative paths or `.env`-configured `localhost` URLs.
2. **PostgreSQL only**: All persistence goes through `src/database/index.js` using parameterized PostgreSQL queries. Never introduce SQLite, JSON file DBs, MySQL, or Prisma.
3. **Always use `npm.cmd` / `npx.cmd`** in Windows PowerShell 5.1.
4. **Privileged Intents auto-detection**: Never unconditionally pass `GatewayIntentBits.MessageContent` or `GatewayIntentBits.GuildMembers` without `detectIntents()` in `src/main.js`, otherwise Discord closes with code `4014`. All commands must work as Slash Commands (`/`).
5. **Secrets hygiene**: NEVER commit `.env`, bot tokens, OAuth secrets, or database passwords. Keep `.env.example` up to date when adding new environment variables.
6. **Verify before pushing**: Always run `npm.cmd test` and `npm.cmd run test:live` (and redeploy slash commands via `npm.cmd run commands:deploy:guild` / `npm.cmd run commands:deploy` whenever command definitions change).
7. **Git workflow — commit & push directly to the current branch**:
   - Always commit and push changes directly to the **currently checked-out branch** (`git status`, `git add`, `git commit`, `git push`).
   - Do **not** leave uncommitted changes behind after completing a task.
   - Do **not** push to `main` unless explicitly requested by the user.

## Useful Commands
```powershell
npm.cmd install                 # Install dependencies
npm.cmd run db:init             # Apply db/schema.sql (idempotent migrations)
npm.cmd run db:import           # Optional: import an external MySQL dump into PostgreSQL
npm.cmd run commands:deploy:guild  # Instant slash-command deploy to TEST_GUILD_ID
npm.cmd run commands:deploy     # Global slash-command deploy
npm.cmd start                   # Start bot + local webinterface (:8080 & :8081)
npm.cmd test                    # PostgreSQL CRUD/transaction/migration tests
npm.cmd run test:live           # Live Discord + PostgreSQL + Web/Panel/Socket.IO E2E tests
```
