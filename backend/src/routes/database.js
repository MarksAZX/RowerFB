const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const mysql = require('mysql2/promise');
const { Client } = require('pg');
const { optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();

// Store active connections (in production, use connection pooling)
const activeConnections = new Map();

// Validation rules
const connectValidation = [
  body('type')
    .isIn(['mysql', 'postgresql'])
    .withMessage('Database type must be either mysql or postgresql'),
  body('host')
    .trim()
    .notEmpty()
    .withMessage('Host is required'),
  body('port')
    .isInt({ min: 1, max: 65535 })
    .withMessage('Port must be between 1 and 65535'),
  body('database')
    .trim()
    .notEmpty()
    .withMessage('Database name is required'),
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required'),
  body('password')
    .trim()
    .notEmpty()
    .withMessage('Password is required'),
  body('ssl')
    .optional()
    .isBoolean()
    .withMessage('SSL option must be a boolean')
];

// Connect to external database
router.post('/connect', optionalAuth, connectValidation, async (req, res) => {
  let connection = null;
  const connectionId = `conn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const {
      type,
      host,
      port,
      database,
      username,
      password,
      ssl = false
    } = req.body;

    let config;

    if (type === 'mysql') {
      config = {
        host,
        port,
        user: username,
        password,
        database,
        ssl: ssl ? { rejectUnauthorized: false } : false,
        acquireTimeout: 10000,
        timeout: 10000
      };

      connection = await mysql.createConnection(config);
    } else if (type === 'postgresql') {
      config = {
        host,
        port,
        user: username,
        password,
        database,
        ssl: ssl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 10000,
        query_timeout: 10000
      };

      connection = new Client(config);
      await connection.connect();
    }

    // Test the connection
    await connection.query('SELECT 1 as test');

    // Store connection
    activeConnections.set(connectionId, {
      type,
      connection,
      config: {
        ...config,
        password: '***' // Hide password in stored config
      },
      createdAt: new Date(),
      lastUsed: new Date()
    });

    logger.info('External database connected', {
      connectionId,
      type,
      host,
      port,
      database,
      userId: req.user?.id || 'anonymous'
    });

    res.status(201).json({
      success: true,
      data: {
        connectionId,
        type,
        host,
        port,
        database,
        connectedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Database connection error:', error);

    // Clean up connection if it exists
    if (connection) {
      try {
        if (connection.end) {
          await connection.end();
        } else if (connection.close) {
          await connection.close();
        }
      } catch (cleanupError) {
        logger.error('Error cleaning up failed connection:', cleanupError);
      }
    }

    res.status(400).json({
      success: false,
      error: 'Database connection failed',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }
});

// Get list of tables from external database
router.get('/tables', optionalAuth, [
  query('connectionId')
    .trim()
    .notEmpty()
    .withMessage('Connection ID is required')
], async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { connectionId } = req.query;

    const connectionInfo = activeConnections.get(connectionId);
    if (!connectionInfo) {
      return res.status(404).json({
        success: false,
        error: 'Connection not found or expired'
      });
    }

    const { type, connection } = connectionInfo;

    let query;
    if (type === 'mysql') {
      query = `
        SELECT
          TABLE_NAME as name,
          TABLE_COMMENT as description,
          TABLE_ROWS as estimatedRows
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
        ORDER BY TABLE_NAME
      `;
    } else if (type === 'postgresql') {
      query = `
        SELECT
          t.table_name as name,
          obj_description(c.oid) as description,
          (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as columnCount
        FROM information_schema.tables t
        LEFT JOIN pg_class c ON c.relname = t.table_name
        WHERE t.table_schema = 'public'
        ORDER BY t.table_name
      `;
    }

    const [rows] = await connection.query(query);

    // Update last used time
    connectionInfo.lastUsed = new Date();

    logger.info('Retrieved external database tables', {
      connectionId,
      type,
      tablesCount: rows.length
    });

    res.json({
      success: true,
      data: {
        tables: rows,
        connectionId,
        type,
        retrievedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Get external tables error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve database tables'
    });
  }
});

// Get table structure from external database
router.get('/tables/:tableName', optionalAuth, [
  query('connectionId')
    .trim()
    .notEmpty()
    .withMessage('Connection ID is required'),
  param('tableName')
    .trim()
    .notEmpty()
    .withMessage('Table name is required')
], async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { connectionId } = req.query;
    const { tableName } = req.params;

    const connectionInfo = activeConnections.get(connectionId);
    if (!connectionInfo) {
      return res.status(404).json({
        success: false,
        error: 'Connection not found or expired'
      });
    }

    const { type, connection } = connectionInfo;

    let columnsQuery;
    if (type === 'mysql') {
      columnsQuery = `
        SELECT
          COLUMN_NAME as name,
          DATA_TYPE as type,
          IS_NULLABLE as nullable,
          COLUMN_DEFAULT as defaultValue,
          COLUMN_KEY as keyType,
          EXTRA as extra
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
        ORDER BY ORDINAL_POSITION
      `;
    } else if (type === 'postgresql') {
      columnsQuery = `
        SELECT
          column_name as name,
          data_type as type,
          is_nullable as nullable,
          column_default as defaultValue,
          (CASE WHEN column_default LIKE 'nextval%' THEN 'auto_increment' ELSE '' END) as extra
        FROM information_schema.columns
        WHERE table_name = ? AND table_schema = 'public'
        ORDER BY ordinal_position
      `;
    }

    const [columns] = await connection.query(columnsQuery, [tableName]);

    // Get sample data (first 10 rows)
    let dataQuery;
    if (type === 'mysql') {
      dataQuery = `SELECT * FROM \`${tableName}\` LIMIT 10`;
    } else if (type === 'postgresql') {
      dataQuery = `SELECT * FROM "${tableName}" LIMIT 10`;
    }

    const [data] = await connection.query(dataQuery);

    // Get row count
    let countQuery;
    if (type === 'mysql') {
      countQuery = `SELECT COUNT(*) as totalRows FROM \`${tableName}\``;
    } else if (type === 'postgresql') {
      countQuery = `SELECT COUNT(*) as totalRows FROM "${tableName}"`;
    }

    const [countResult] = await connection.query(countQuery);
    const totalRows = countResult[0]?.totalRows || 0;

    // Update last used time
    connectionInfo.lastUsed = new Date();

    logger.info('Retrieved external table structure', {
      connectionId,
      type,
      tableName,
      columnsCount: columns.length,
      sampleRowsCount: data.length,
      totalRows
    });

    res.json({
      success: true,
      data: {
        table: {
          name: tableName,
          columns: columns.map(col => ({
            ...col,
            nullable: col.nullable === 'YES' || col.nullable === 'yes'
          })),
          rowCount: totalRows,
          sampleData: data
        },
        connectionId,
        type,
        retrievedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Get external table error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve table structure'
    });
  }
});

// Execute custom SQL query
router.post('/query', optionalAuth, [
  body('connectionId')
    .trim()
    .notEmpty()
    .withMessage('Connection ID is required'),
  body('query')
    .trim()
    .notEmpty()
    .withMessage('SQL query is required')
    .isLength({ max: 10000 })
    .withMessage('Query must be less than 10,000 characters'),
  body('limit')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Limit must be between 1 and 1000')
], async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { connectionId, query, limit = 100 } = req.body;

    const connectionInfo = activeConnections.get(connectionId);
    if (!connectionInfo) {
      return res.status(404).json({
        success: false,
        error: 'Connection not found or expired'
      });
    }

    const { type, connection } = connectionInfo;

    // Basic SQL injection prevention - only allow SELECT queries
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery.startsWith('select') && !normalizedQuery.startsWith('show')) {
      return res.status(400).json({
        success: false,
        error: 'Only SELECT and SHOW queries are allowed for security reasons'
      });
    }

    // Add LIMIT to query if not present (for safety)
    let finalQuery = query;
    if (!normalizedQuery.includes(' limit ')) {
      finalQuery = `${query} LIMIT ${limit}`;
    }

    const startTime = Date.now();
    const [rows] = await connection.query(finalQuery);
    const executionTime = Date.now() - startTime;

    // Update last used time
    connectionInfo.lastUsed = new Date();

    logger.info('Custom SQL query executed', {
      connectionId,
      type,
      queryLength: query.length,
      resultCount: rows.length,
      executionTime
    });

    res.json({
      success: true,
      data: {
        rows,
        rowCount: rows.length,
        executionTime,
        query: finalQuery,
        connectionId,
        type,
        executedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Execute custom query error:', error);
    res.status(500).json({
      success: false,
      error: 'Query execution failed',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }
});

// Disconnect from external database
router.delete('/connect/:connectionId', optionalAuth, [
  param('connectionId')
    .trim()
    .notEmpty()
    .withMessage('Connection ID is required')
], async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { connectionId } = req.params;

    const connectionInfo = activeConnections.get(connectionId);
    if (!connectionInfo) {
      return res.status(404).json({
        success: false,
        error: 'Connection not found'
      });
    }

    const { type, connection } = connectionInfo;

    // Close the connection
    try {
      if (connection.end) {
        await connection.end();
      } else if (connection.close) {
        await connection.close();
      }
    } catch (closeError) {
      logger.error('Error closing database connection:', closeError);
    }

    // Remove from active connections
    activeConnections.delete(connectionId);

    logger.info('External database disconnected', {
      connectionId,
      type,
      userId: req.user?.id || 'anonymous'
    });

    res.json({
      success: true,
      data: {
        connectionId,
        disconnectedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Disconnect database error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to disconnect from database'
    });
  }
});

// Get active connections
router.get('/connections', optionalAuth, async (req, res) => {
  try {
    const connections = Array.from(activeConnections.entries()).map(([id, info]) => ({
      id,
      type: info.type,
      host: info.config.host,
      port: info.config.port,
      database: info.config.database,
      createdAt: info.createdAt,
      lastUsed: info.lastUsed
    }));

    res.json({
      success: true,
      data: {
        connections,
        totalConnections: connections.length
      }
    });

  } catch (error) {
    logger.error('Get connections error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve connections'
    });
  }
});

// Cleanup expired connections (older than 30 minutes)
setInterval(async () => {
  const now = new Date();
  const expiredThreshold = 30 * 60 * 1000; // 30 minutes

  for (const [connectionId, connectionInfo] of activeConnections.entries()) {
    if (now - connectionInfo.lastUsed > expiredThreshold) {
      try {
        const { connection } = connectionInfo;
        if (connection.end) {
          await connection.end();
        } else if (connection.close) {
          await connection.close();
        }
        activeConnections.delete(connectionId);

        logger.info('Expired database connection cleaned up', {
          connectionId,
          type: connectionInfo.type
        });
      } catch (error) {
        logger.error('Error cleaning up expired connection:', error);
      }
    }
  }
}, 5 * 60 * 1000); // Run every 5 minutes

module.exports = router;