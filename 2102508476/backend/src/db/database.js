import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

let dbInstance = null;

export function hashApiKey(rawKey) {
  return crypto
    .createHmac('sha256', env.sessionSecret)
    .update(rawKey)
    .digest('hex');
}

export function getDb() {
  if (dbInstance) return dbInstance;

  const dbDir = path.dirname(env.databasePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new DatabaseSync(env.databasePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      domain TEXT NOT NULL,
      complexity TEXT NOT NULL,
      budget_inr REAL NOT NULL,
      requirements TEXT NOT NULL DEFAULT '',
      expected_features TEXT NOT NULL DEFAULT '',
      estimate_json TEXT NOT NULL,
      total_cost_inr REAL NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      events_json TEXT NOT NULL,
      secret TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_logs (
      id TEXT PRIMARY KEY,
      webhook_id TEXT,
      event TEXT NOT NULL,
      target_url TEXT NOT NULL,
      status TEXT NOT NULL,
      http_status INTEGER,
      attempts INTEGER NOT NULL DEFAULT 1,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_chats (
      id TEXT PRIMARY KEY,
      project_id TEXT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Seed static API keys from .env if configured
  for (const staticKey of env.staticApiKeys) {
    const keyHash = hashApiKey(staticKey);
    const existing = db
      .prepare('SELECT id FROM api_keys WHERE key_hash = ?')
      .get(keyHash);
    if (!existing) {
      db.prepare(
        `INSERT INTO api_keys (id, name, key_prefix, key_hash, revoked, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`
      ).run(
        `env_${crypto.randomUUID().slice(0, 8)}`,
        'Environment Configured Key',
        `${staticKey.slice(0, 10)}...`,
        keyHash,
        new Date().toISOString()
      );
    }
  }

  dbInstance = db;
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
