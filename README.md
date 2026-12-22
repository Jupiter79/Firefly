# Firefly Bot v2

Modern, production-grade Discord bot with **46 slash commands**, **PostgreSQL 17**, **29-language i18n**, `@napi-rs/canvas` graphics, **Premium perks**, and an **Admin-Only Analytics & Broadcast Dashboard**.

## Quick Start
```powershell
npm.cmd install
npm.cmd run db:init
npm.cmd run commands:deploy
npm.cmd start
```
- **Admin Dashboard**: `http://localhost:8081` (auto-login on `localhost`; password login via `PANEL_ADMIN_PASSWORD` on LAN/remote).
- **Tests**: `npm.cmd test` (PostgreSQL) & `npm.cmd run test:live` (live Discord + Admin Panel E2E).

## Production (`sergio@server:/home/Firefly`)
- Managed by `systemd` (`firefly.service`) + PostgreSQL 17 (`docker compose`).
- Automatic updates from `main` via `firefly-updater.timer` running `scripts/auto_update.sh`.

See [AGENTS.md](AGENTS.md) for architecture and mandatory rules.
