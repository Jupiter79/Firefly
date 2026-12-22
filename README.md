# Firefly Bot v2

Unified, modernized reconstruction of **Firefly**, based on `https://github.com/Jupiter79/Firefly` (`main`) with full **PostgreSQL 17** persistence, **42 commands**, **29-language i18n**, `@napi-rs/canvas` image generation, and a **100% local dual-port webinterface**.

## Features
- **Discord.js v14**: 42 commands working as **Slash Commands (`/`)** + legacy **`$prefix`**, **`@mention`**, and **`!custom`** commands.
- **GitHub `main` features integrated**: 29-language i18n with autocomplete (`/config language set`), `/banner`, `/einsatz`, `/quote` (user/person/random), `/coinflip` coin image, Counting Game (`/config counting`).
- **PostgreSQL 17**: All 16 tables + `used_prefixes` view with parameterized `pg` queries, transactions, and idempotent schema migrations (`db/schema.sql`).
- **100% Local Webinterface (no external domain required)**:
  - **Main site** (`http://localhost:8080`): Landing page, Embed Creator (`/createEmbed`), Image Uploader (`/u`), Public API (`/api/*`), short redirects (`/invite`, `/support`, `/vote`, DB redirects).
  - **Admin Panel** (`http://localhost:8081`): Full Panel v1 & v2 (`/`, `/bans`, `/servers`, `/stats`, `/team`, `/tools`, `/live`, `/requests`, `/embeds`, `/v2`), live Socket.IO logs/stats, and automatic local owner login (`LOCAL_PANEL_AUTO_LOGIN=true`).

## Quick Start

1. **Install dependencies** (Windows PowerShell: use `npm.cmd`):
   ```powershell
   npm.cmd install
   ```
2. **Configure `.env`**:
   Copy `.env.example` to `.env` and fill in `BOT_TOKEN` and `DATABASE_URL`.
3. **Start PostgreSQL** (native PostgreSQL 17 or Docker):
   ```powershell
   docker compose up -d postgres
   ```
4. **Initialize PostgreSQL schema**:
   ```powershell
   npm.cmd run db:init
   ```
5. **Deploy Slash Commands**:
   ```powershell
   npm.cmd run commands:deploy:guild   # Instant deploy to TEST_GUILD_ID
   npm.cmd run commands:deploy         # Global deploy
   ```
6. **Start the Bot + Local Webinterface**:
   ```powershell
   npm.cmd start
   ```

## Tests
```powershell
npm.cmd test           # PostgreSQL CRUD, transactions, constraints & views
npm.cmd run test:live  # Live Discord + PostgreSQL + Web/Panel/Socket.IO E2E tests
```
See [AGENTS.md](AGENTS.md) for architecture details and mandatory workflow conventions.
