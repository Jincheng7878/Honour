import fs from "fs";
import path from "path";
import sqlite3 from "sqlite3";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, "data");
const dbPath = path.join(dataDir, "manageit.sqlite");

let db = null;

function ensureDir(p) {
  try {
    fs.mkdirSync(p, { recursive: true });
  } catch {}
}

export function initDb() {
  ensureDir(dataDir);

  db = new sqlite3.Database(dbPath);
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        runId TEXT NOT NULL,
        stepKey TEXT NOT NULL,
        stepTitle TEXT NOT NULL,
        inputText TEXT NOT NULL,
        stateJson TEXT NOT NULL,
        aiMode TEXT NOT NULL,
        aiJson TEXT,
        status TEXT NOT NULL,
        approvedDeltaJson TEXT,
        approvedFeedback TEXT,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS review_files (
        id TEXT PRIMARY KEY,
        reviewId TEXT NOT NULL,
        originalName TEXT NOT NULL,
        storedName TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        createdAt INTEGER NOT NULL,
        FOREIGN KEY(reviewId) REFERENCES reviews(id)
      )
    `);

    db.run(`CREATE INDEX IF NOT EXISTS idx_reviews_status_createdAt ON reviews(status, createdAt)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_review_files_reviewId ON review_files(reviewId)`);
  });

  db.on("error", (e) => {
    console.error("DB error:", e);
  });
}

export function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ changes: this.changes, lastID: this.lastID });
    });
  });
}

export function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

export function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}
