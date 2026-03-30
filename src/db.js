const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db;

function getDb() {
    if (db) return db;

    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    db = new Database(path.join(dataDir, 'bot.db'));
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    migrate();
    seedDefaults();

    return db;
}

function migrate() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS config (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id TEXT NOT NULL,
            chat_name TEXT,
            message TEXT NOT NULL,
            cron_expr TEXT NOT NULL,
            retry_interval_ms INTEGER NOT NULL DEFAULT 300000,
            confirmation_keywords TEXT NOT NULL DEFAULT 'ok,done,confirmado,si,listo',
            expected_reply TEXT,
            enabled INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS pending_confirmations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
            chat_id TEXT NOT NULL,
            message TEXT NOT NULL,
            first_sent_at TEXT NOT NULL DEFAULT (datetime('now')),
            last_sent_at TEXT NOT NULL DEFAULT (datetime('now')),
            retry_count INTEGER NOT NULL DEFAULT 0,
            confirmed INTEGER NOT NULL DEFAULT 0,
            confirmed_at TEXT,
            confirmed_by TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_pending_unconfirmed
            ON pending_confirmations(confirmed, last_sent_at)
            WHERE confirmed = 0;

        CREATE TABLE IF NOT EXISTS contacts (
            nickname TEXT PRIMARY KEY,
            phone TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    `);
}

function seedDefaults() {
    const defaults = {
        command_prefix: process.env.COMMAND_PREFIX || '!',
        default_retry_interval_ms: process.env.DEFAULT_RETRY_INTERVAL_MS || '300000',
        max_retries: process.env.MAX_RETRIES || '50',
        timezone: process.env.TIMEZONE || 'America/Santiago',
        admin_numbers: process.env.ADMIN_NUMBERS || ''
    };

    const insert = db.prepare(
        'INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)'
    );

    for (const [key, value] of Object.entries(defaults)) {
        insert.run(key, value);
    }
}

function getConfig(key) {
    const row = getDb().prepare('SELECT value FROM config WHERE key = ?').get(key);
    return row ? row.value : null;
}

function setConfig(key, value) {
    getDb().prepare(
        'INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?'
    ).run(key, value, value);
}

function getAllConfig() {
    return getDb().prepare('SELECT key, value FROM config ORDER BY key').all();
}

module.exports = { getDb, getConfig, setConfig, getAllConfig };
