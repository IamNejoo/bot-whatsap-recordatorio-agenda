# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

WhatsApp bot that sends scheduled messages to contacts and retries until the recipient replies with a specific expected phrase. Public bot: any saved contact can use it via private chat. Contacts are managed via a nickname system stored in SQLite. All configuration is done through WhatsApp commands (prefix `!`). Built for low-cost VPS/Docker deployment.

## Commands

- `npm install` — install dependencies (requires build tools for `better-sqlite3` native compilation; `whatsapp-web.js` is installed from GitHub main branch for latest patches)
- `npm start` — run the bot (shows QR code in terminal on first run)
- Production: `pm2 start src/index.js --name whatsapp-bot --max-memory-restart 500M`

## Architecture

The bot has no HTTP server. WhatsApp Web (via Puppeteer) is the only interface. Uses `message_create` event to capture both incoming and self-sent messages.

**Access control** (`commandHandler.js`): Groups (`@g.us`) are always ignored. Only private chats from saved contacts (`contact.isMyContact`) or self-sent messages (`message.fromMe`) are processed. No admin whitelist needed.

**Message flow:** `index.js` receives all WhatsApp messages → if prefixed with `!`, routes to `commandHandler.js` → dispatches to matching command module. Non-command messages go to `retryManager.js` for confirmation checking.

**Scheduling flow:** `scheduler.js` holds an in-memory `Map<scheduleId, cronTask>`. When a cron fires, it sends the message and inserts a `pending_confirmations` row. `retryManager.js` polls every 30s and resends if `last_sent_at + retry_interval_ms < now`.

**Confirmation flow:** Each schedule has an `expected_reply` field (required). When a message arrives from the target chat, `retryManager.checkForConfirmation()` normalizes both texts (lowercase, strip accents via NFD decomposition) and compares. If `expected_reply` is null, falls back to generic `confirmation_keywords`. Matching is FIFO: oldest unconfirmed pending for that chat is matched first.

**Confirmation states in `pending_confirmations.confirmed`:** `0` = waiting, `1` = confirmed, `-1` = max retries exceeded, `-2` = manually cancelled.

**Contact system:** Nicknames are stored in the `contacts` table (nickname -> phone). The `!add` command resolves the nickname to a phone number from the DB. Contacts are managed at runtime via `!contacto add/list/delete` — no restart required.

**Command registration pattern:** Each file in `src/commands/` exports a function that receives `registerCommand(name, handler)`. The handler signature is `(client, message, args) => Promise<void>`. New commands: create the file, define handlers, require and call it in `commandHandler.js:loadCommands()`.

## Database (4 tables)

- **config** — key/value global settings. Seeded from `.env` on first run (INSERT OR IGNORE), then DB is source of truth.
- **contacts** — nickname (PK) -> phone. Managed via `!contacto` command.
- **schedules** — scheduled messages with `cron_expr`, `expected_reply`, `retry_interval_ms` (configurable per message, default 10 min), `confirmation_keywords` (fallback).
- **pending_confirmations** — tracks sent messages awaiting confirmation, with retry count and timestamps.

Schema changes require deleting `data/bot.db` to recreate (no migration system beyond CREATE IF NOT EXISTS).

## Key Design Decisions

- **SQLite via `better-sqlite3`** (synchronous API) — DB file at `data/bot.db`.
- **WhatsApp session** persists in `data/.wwebjs_auth/` via `LocalAuth`. Losing this directory requires re-scanning QR.
- **Puppeteer hardening** for servers: `headless: 'new'`, `protocolTimeout: 300000`, `timeout: 60000`, `authTimeoutMs: 60000`, static Chrome `userAgent` to avoid Meta bot detection. Args: `--no-sandbox --disable-setuid-sandbox --disable-dev-shm-usage --disable-gpu --no-zygote`.
- **Public access model:** No admin whitelist. Bot ignores groups and only responds in private chats from saved contacts or self-sent messages.
- **Timezone:** Read from `process.env.TIMEZONE`, fallback `America/Santiago`. Applied to all cron jobs.
- **Text normalization** for reply matching: lowercase + NFD accent stripping. "Si ya lo tome" matches "Si, ya lo tome".
- **Retry interval** is configurable per message at schedule time (optional last parameter in `!add`, default 10 minutes). Polling loop runs every 30s (hardcoded in `retryManager.js`).

## Troubleshooting

- **'Navigating frame was detached'**: Delete `data/.wwebjs_auth/` and `data/.wwebjs_cache/`, reinstall `whatsapp-web.js` from GitHub main.
- **'ProtocolError: Runtime.callFunctionOn timed out'**: Increase `protocolTimeout` in `src/client.js` puppeteer config.
- **Event 'ready' never fires**: Usually a `whatsapp-web.js` version mismatch with current WhatsApp Web DOM. Install from GitHub main branch.
