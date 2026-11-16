const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

function openDatabase(databasePath = path.join(__dirname, "data", "assessment.sqlite")) {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new Database(databasePath);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  const migration = fs.readFileSync(
    path.join(__dirname, "data", "migrations", "001_initial.sql"),
    "utf8"
  );
  db.exec(migration);
  return db;
}

function seedAdmin(db, email, password, bcrypt = require("bcryptjs")) {
  if (!email || !password) return false;
  const exists = db.prepare("SELECT 1 FROM admins LIMIT 1").get();
  if (exists) return false;
  db.prepare("INSERT INTO admins (id, email, password_hash) VALUES (?, ?, ?)")
    .run(require("node:crypto").randomUUID(), email.trim().toLowerCase(), bcrypt.hashSync(password, 12));
  return true;
}

module.exports = { openDatabase, seedAdmin };
