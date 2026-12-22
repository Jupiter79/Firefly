# AGENTS.md — Firefly Bot v2

This document describes the Firefly Bot v2 architecture, mandatory rules, and workflow conventions for all AI agents and contributors.

## Project Overview
Firefly v2 is a modernized, production-grade Discord bot based on `https://github.com/Jupiter79/Firefly`, combining:
- **29-language i18n** (`src/lang/` + autocomplete) and **46 Slash Commands** (slash-only, no legacy `$prefix` or `/help`).
- **Popular & Premium features**: Giveaways (`/giveaway`), Reminders (`/remind`), AFK (`/afk`), RPS (`/rps`), Magic 8-Ball (`/8ball`), Moderation (`/ban`, `/unban`, `/kick`, `/softban`, `/timeout`, `/slowmode`, `/lock`, `/unlock`, `/clear`), Canvas Rank Cards (`/rank`), Canvas Quotes (`/quote`), Custom Embeds (`/embed`), Counting Game, Reaction Roles, Custom Commands, Level-Up Role Rewards (`/config levelrole`), Custom Embed Colors (`/config color`), and Server Premium management (`/premium`).
- **Admin-Only Dashboard** (`http://localhost:8081`, `PANEL_PORT`): NO public website! Single dark modern dashboard with comprehensive analytics (Chart.js), Guild & Premium Manager (one-click Lifetime/Timed Premium grant/revoke + token generator), **Mass Message (Broadcast)** tool with presets & dry-run mode, Live Socket.IO Logs, Bans & Team manager, and Bot Controls.

## Tech Stack & Layout
- **Runtime**: Node.js (Windows PowerShell: **always use `npm.cmd` / `npx.cmd`**, never `npm`).
- **Discord**: `discord.js` v14 (`src/main.js`, `src/events/`, `src/commands/`, `src/services/`).
- **Database**: **PostgreSQL 17** via `pg` (`db/schema.sql`, `src/database/pool.js`, `src/database/index.js`). Parameterized queries only (`$1, $2, ...`).
- **Graphics**: `@napi-rs/canvas` (prebuilt N-API binaries — do NOT replace with `canvas`).
- **Production Deployment**: `sergio@server:/home/Firefly` via systemd (`firefly.service`) + PostgreSQL 17 Docker container + automatic `main` branch updater (`firefly-updater.timer` running `scripts/auto_update.sh` every 60s).

## Mandatory Rules
1. **No public website & no old domains**: NEVER reintroduce `fireflybot.xyz`, `fireflybot.eu`, or hardcoded public IPs/SSL cert paths. There is **only** the Admin Panel (`PANEL_PORT`, default `8081`).
2. **Global slash commands only**: NEVER deploy duplicate guild-scoped commands in production — deploy globally once via `npm.cmd run commands:deploy`.
3. **PostgreSQL only**: All persistence goes through `src/database/index.js` using parameterized PostgreSQL queries. Keep `db/schema.sql` idempotent.
4. **Always use `npm.cmd` / `npx.cmd`** in Windows PowerShell 5.1.
5. **Privileged Intents auto-detection**: Keep `detectIntents()` in `src/main.js` so Discord never closes with code `4014`.
6. **Secrets hygiene**: NEVER commit `.env`, bot tokens, OAuth secrets, passwords, or API keys.
7. **Git workflow — commit & push directly to the current branch**:
   - Always commit and push changes directly to the **currently checked-out branch**.
   - Changes pushed to `main` are automatically pulled and deployed to `sergio@server:/home/Firefly` by `firefly-updater.timer`.
8. **Verify before pushing**: Always run `npm.cmd test` and `npm.cmd run test:live`.
