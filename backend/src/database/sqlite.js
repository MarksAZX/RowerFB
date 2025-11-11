const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { logger } = require('../utils/logger');

class Database {
  constructor(dbPath = process.env.DB_PATH || './data/app.db') {
    this.dbPath = dbPath;
    this.db = null;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          logger.error('Error opening database:', err);
          reject(err);
        } else {
          logger.info('Connected to SQLite database');
          this.initializeTables().then(resolve).catch(reject);
        }
      });
    });
  }

  async initializeTables() {
    const queries = [
      // Users table
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      // Sessions table
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        token TEXT UNIQUE NOT NULL,
        sql_content TEXT NOT NULL,
        original_filename TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )`,

      // Versions table
      `CREATE TABLE IF NOT EXISTS versions (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        version_number INTEGER NOT NULL,
        sql_content TEXT NOT NULL,
        changes_summary TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      )`,

      // Collaborations table
      `CREATE TABLE IF NOT EXISTS collaborations (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        user_id TEXT,
        socket_id TEXT,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_activity DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )`,

      // Create indexes for better performance
      `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)`,
      `CREATE INDEX IF NOT EXISTS idx_versions_session_id ON versions(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_collaborations_session_id ON collaborations(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_collaborations_user_id ON collaborations(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`
    ];

    for (const query of queries) {
      await this.run(query);
    }

    logger.info('Database tables initialized');
  }

  run(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(query, params, function(err) {
        if (err) {
          logger.error('Database run error:', err);
          reject(err);
        } else {
          resolve({ id: this.lastID, changes: this.changes });
        }
      });
    });
  }

  get(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(query, params, (err, row) => {
        if (err) {
          logger.error('Database get error:', err);
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  all(query, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(query, params, (err, rows) => {
        if (err) {
          logger.error('Database all error:', err);
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async close() {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) {
            logger.error('Error closing database:', err);
            reject(err);
          } else {
            logger.info('Database connection closed');
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  }

  // User operations
  async createUser(id, email, passwordHash) {
    const query = `INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)`;
    return this.run(query, [id, email, passwordHash]);
  }

  async getUserByEmail(email) {
    const query = `SELECT * FROM users WHERE email = ?`;
    return this.get(query, [email]);
  }

  async getUserById(id) {
    const query = `SELECT * FROM users WHERE id = ?`;
    return this.get(query, [id]);
  }

  async updateUser(id, updates) {
    const fields = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    const query = `UPDATE users SET ${fields}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    return this.run(query, [...values, id]);
  }

  // Session operations
  async createSession(id, userId, token, sqlContent, originalFilename = null) {
    const query = `INSERT INTO sessions (id, user_id, token, sql_content, original_filename) VALUES (?, ?, ?, ?, ?)`;
    return this.run(query, [id, userId, token, sqlContent, originalFilename]);
  }

  async getSession(id) {
    const query = `SELECT * FROM sessions WHERE id = ?`;
    return this.get(query, [id]);
  }

  async getSessionByToken(token) {
    const query = `SELECT * FROM sessions WHERE token = ?`;
    return this.get(query, [token]);
  }

  async updateSession(id, updates) {
    const fields = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    const query = `UPDATE sessions SET ${fields}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
    return this.run(query, [...values, id]);
  }

  async deleteSession(id) {
    const query = `DELETE FROM sessions WHERE id = ?`;
    return this.run(query, [id]);
  }

  async getUserSessions(userId) {
    const query = `SELECT * FROM sessions WHERE user_id = ? ORDER BY updated_at DESC`;
    return this.all(query, [userId]);
  }

  // Version operations
  async createVersion(id, sessionId, versionNumber, sqlContent, changesSummary = null) {
    const query = `INSERT INTO versions (id, session_id, version_number, sql_content, changes_summary) VALUES (?, ?, ?, ?, ?)`;
    return this.run(query, [id, sessionId, versionNumber, sqlContent, changesSummary]);
  }

  async getVersion(id) {
    const query = `SELECT * FROM versions WHERE id = ?`;
    return this.get(query, [id]);
  }

  async getSessionVersions(sessionId) {
    const query = `SELECT * FROM versions WHERE session_id = ? ORDER BY version_number DESC`;
    return this.all(query, [sessionId]);
  }

  async getLatestVersion(sessionId) {
    const query = `SELECT * FROM versions WHERE session_id = ? ORDER BY version_number DESC LIMIT 1`;
    return this.get(query, [sessionId]);
  }

  async deleteVersions(sessionId) {
    const query = `DELETE FROM versions WHERE session_id = ?`;
    return this.run(query, [sessionId]);
  }

  // Collaboration operations
  async addCollaboration(id, sessionId, userId, socketId) {
    const query = `INSERT OR REPLACE INTO collaborations (id, session_id, user_id, socket_id) VALUES (?, ?, ?, ?)`;
    return this.run(query, [id, sessionId, userId, socketId]);
  }

  async removeCollaboration(socketId) {
    const query = `DELETE FROM collaborations WHERE socket_id = ?`;
    return this.run(query, [socketId]);
  }

  async getSessionCollaborators(sessionId) {
    const query = `
      SELECT c.*, u.email
      FROM collaborations c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE c.session_id = ? AND c.last_activity > datetime('now', '-5 minutes')
    `;
    return this.all(query, [sessionId]);
  }

  async updateCollaboratorActivity(socketId) {
    const query = `UPDATE collaborations SET last_activity = CURRENT_TIMESTAMP WHERE socket_id = ?`;
    return this.run(query, [socketId]);
  }

  async cleanupInactiveCollaborators() {
    const query = `DELETE FROM collaborations WHERE last_activity < datetime('now', '-1 hour')`;
    return this.run(query);
  }

  // Utility methods
  async beginTransaction() {
    return this.run('BEGIN TRANSACTION');
  }

  async commit() {
    return this.run('COMMIT');
  }

  async rollback() {
    return this.run('ROLLBACK');
  }
}

// Create and export database instance
const db = new Database();

module.exports = { Database, db };