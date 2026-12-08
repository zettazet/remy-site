import { missionStatistics } from "../shared/missionRules.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
export function openStore(directory = process.env.DATA_DIR || ".data") {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, "remy.sqlite"));
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'member',disabled INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS milestones(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,earned_at TEXT NOT NULL,PRIMARY KEY(user_id,name));
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS missions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,category TEXT NOT NULL,notes TEXT NOT NULL,due TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,completed_at TEXT,created TEXT NOT NULL);
 `);
  if (
    !db
      .prepare("PRAGMA table_info(missions)")
      .all()
      .some((column) => column.name === "xp")
  ) {
    db.exec("ALTER TABLE missions ADD COLUMN xp INTEGER NOT NULL DEFAULT 25");
  }
  db.exec(
    "UPDATE missions SET due=due || 'T23:59:59.999Z' WHERE length(due)=10",
  );
  return db;
}
export function publicUser(user) {
  if (!user) return null;
  const { id, name, email, role, created } = user;
  return { id, name, email, role, created };
}
export function listMissions(db, userId) {
  return db
    .prepare(
      "SELECT id,title,category,notes,due,xp,done,completed_at,created FROM missions WHERE user_id=? ORDER BY created DESC",
    )
    .all(userId)
    .map((m) => ({ ...m, done: !!m.done }));
}
export function statistics(missions, now = Date.now()) {
  return missionStatistics(missions, now);
}
