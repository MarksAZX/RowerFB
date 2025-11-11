const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { TableManager } = require('../services/tableManager');
const { optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();
const tableManager = new TableManager();

// Validation rules
const tableNameValidation = [
  param('tableName')
    .trim()
    .notEmpty()
    .withMessage('Table name is required')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Table name must contain only letters, numbers, and underscores, and cannot start with a number')
];

const createTableValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Table name is required')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Table name must contain only letters, numbers, and underscores, and cannot start with a number')
    .isLength({ max: 64 })
    .withMessage('Table name must be less than 64 characters'),
  body('columns')
    .isArray({ min: 1 })
    .withMessage('At least one column is required'),
  body('columns.*.name')
    .trim()
    .notEmpty()
    .withMessage('Column name is required')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Column name must contain only letters, numbers, and underscores, and cannot start with a number'),
  body('columns.*.type')
    .trim()
    .notEmpty()
    .withMessage('Column type is required'),
  body('data')
    .optional()
    .isArray()
    .withMessage('Data must be an array')
];

const updateTableValidation = [
  param('tableName')
    .trim()
    .notEmpty()
    .withMessage('Table name is required'),
  body('renameTo')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('New table name cannot be empty')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Table name must contain only letters, numbers, and underscores, and cannot start with a number'),
  body('columns')
    .optional()
    .isArray({ min: 1 })
    .withMessage('Columns must be an array with at least one column'),
  body('data')
    .optional()
    .isArray()
    .withMessage('Data must be an array'),
  body('addRow')
    .optional()
    .isObject()
    .withMessage('Row data must be an object'),
  body('updateRow.rowIndex')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Row index must be a non-negative integer'),
  body('updateRow.rowData')
    .optional()
    .isObject()
    .withMessage('Row data must be an object'),
  body('deleteRow')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Row index must be a non-negative integer')
];

const paginationValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Limit must be between 1 and 1000'),
  query('search')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Search term must be less than 100 characters'),
  query('sortBy')
    .optional()
    .trim()
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Sort field must contain only letters, numbers, and underscores'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be either asc or desc')
];

// Get all tables in session
router.get('/', optionalAuth, paginationValidation, async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const result = await tableManager.getTables(sessionId);

    if (!result.success) {
      return res.status(404).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Get tables error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve tables'
    });
  }
});

// Get specific table with data
router.get('/:tableName', optionalAuth, [...tableNameValidation, ...paginationValidation], async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName } = req.params;
    const options = {
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 100,
      search: req.query.search || '',
      sortBy: req.query.sortBy || null,
      sortOrder: req.query.sortOrder || 'asc'
    };

    const result = await tableManager.getTable(sessionId, tableName, options);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Get table error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve table'
    });
  }
});

// Get table schema only (no data)
router.get('/:tableName/schema', optionalAuth, tableNameValidation, async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName } = req.params;
    const result = await tableManager.getTableSchema(sessionId, tableName);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Get table schema error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve table schema'
    });
  }
});

// Create new table
router.post('/', optionalAuth, createTableValidation, async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const tableData = req.body;
    const result = await tableManager.createTable(sessionId, tableData);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.status(201).json(result);

  } catch (error) {
    logger.error('Create table error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create table'
    });
  }
});

// Update table (structure or data)
router.put('/:tableName', optionalAuth, updateTableValidation, async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName } = req.params;
    const updates = req.body;

    // Ensure at least one update operation is provided
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one update operation is required'
      });
    }

    const result = await tableManager.updateTable(sessionId, tableName, updates);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Update table error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update table'
    });
  }
});

// Delete table
router.delete('/:tableName', optionalAuth, tableNameValidation, async (req, res) => {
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName } = req.params;
    const result = await tableManager.deleteTable(sessionId, tableName);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Delete table error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete table'
    });
  }
});

// Add column to table
router.post('/:tableName/columns', optionalAuth, [
  ...tableNameValidation,
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Column name is required')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Column name must contain only letters, numbers, and underscores, and cannot start with a number'),
  body('type')
    .trim()
    .notEmpty()
    .withMessage('Column type is required')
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName } = req.params;
    const column = req.body;

    const result = await tableManager.addColumn(sessionId, tableName, column);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Add column error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add column'
    });
  }
});

// Remove column from table
router.delete('/:tableName/columns/:columnName', optionalAuth, [
  ...tableNameValidation,
  param('columnName')
    .trim()
    .notEmpty()
    .withMessage('Column name is required')
    .matches(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .withMessage('Column name must contain only letters, numbers, and underscores, and cannot start with a number')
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

    const sessionId = req.session?.id || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const { tableName, columnName } = req.params;

    const result = await tableManager.removeColumn(sessionId, tableName, columnName);

    if (!result.success) {
      if (result.error.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: result.error
        });
      }
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Remove column error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove column'
    });
  }
});

module.exports = router;