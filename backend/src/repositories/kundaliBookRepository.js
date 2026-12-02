const { pool } = require('../database/pool');
const logger = require('../utils/logger');

// Same DDL as migrations/018_create_kundali_books.sql. Created on first
// use as well, so deployments that have not run `npm run migrate` (the
// Hostinger database was imported by hand) still get the cache table.
const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS kundali_books (
    kundali_id INT UNSIGNED NOT NULL PRIMARY KEY,
    book_json LONGTEXT NOT NULL,
    generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_kundali_books_kundali FOREIGN KEY (kundali_id) REFERENCES kundalis(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

let tableReady = null;

function ensureTable() {
  if (!tableReady) {
    tableReady = pool.query(CREATE_TABLE_SQL).catch((err) => {
      tableReady = null;
      throw err;
    });
  }
  return tableReady;
}

/** Cached book, or null. A storage problem is logged and treated as a cache miss. */
async function find(kundaliId) {
  try {
    await ensureTable();
    const [[row]] = await pool.query('SELECT book_json FROM kundali_books WHERE kundali_id = ?', [kundaliId]);
    return row ? JSON.parse(row.book_json) : null;
  } catch (err) {
    logger.error(`Kundali book cache read failed: ${err.message}`);
    return null;
  }
}

async function save(kundaliId, book) {
  try {
    await ensureTable();
    await pool.query(
      `INSERT INTO kundali_books (kundali_id, book_json) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE book_json = VALUES(book_json), generated_at = CURRENT_TIMESTAMP`,
      [kundaliId, JSON.stringify(book)]
    );
  } catch (err) {
    logger.error(`Kundali book cache write failed (book still returned): ${err.message}`);
  }
}

module.exports = { find, save, CREATE_TABLE_SQL };
