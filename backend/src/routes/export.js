const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { db } = require('../database/sqlite');
const { SQLParser } = require('../services/sqlParser');
const { optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();
const sqlParser = new SQLParser();

// Validation rules
const exportValidation = [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('dialect')
    .optional()
    .isIn(['mysql', 'postgresql', 'sqlite'])
    .withMessage('Dialect must be one of: mysql, postgresql, sqlite'),
  body('options')
    .optional()
    .isObject()
    .withMessage('Options must be an object'),
  body('options.includeDrop')
    .optional()
    .isBoolean()
    .withMessage('includeDrop must be a boolean'),
  body('options.includeData')
    .optional()
    .isBoolean()
    .withMessage('includeData must be a boolean'),
  body('options.format')
    .optional()
    .isIn(['compact', 'pretty'])
    .withMessage('Format must be either compact or pretty'),
  body('filename')
    .optional()
    .trim()
    .matches(/^[a-zA-Z0-9_-]+\.sql$/)
    .withMessage('Filename must end with .sql and contain only letters, numbers, underscores, and hyphens')
];

// Export SQL file
router.post('/', optionalAuth, exportValidation, async (req, res) => {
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
      sessionId,
      dialect = 'mysql',
      options = {},
      filename = null
    } = req.body;

    // Default export options
    const exportOptions = {
      includeDrop: false,
      includeData: true,
      format: 'pretty',
      ...options
    };

    // Get session from database
    const session = await db.getSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Parse session data
    let structure;
    try {
      structure = JSON.parse(session.sql_content);
    } catch (parseError) {
      return res.status(500).json({
        success: false,
        error: 'Failed to parse session data'
      });
    }

    // Validate structure
    const validation = sqlParser.validateSQLStructure(structure);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid SQL structure for export',
        details: validation.errors
      });
    }

    // Generate SQL based on options
    let sqlContent = sqlParser.generateSQL(structure, dialect);

    // Apply additional formatting options
    if (exportOptions.includeDrop) {
      // Add DROP statements at the beginning
      const dropStatements = structure.tables.map(table => {
        const dropSQL = dialect === 'postgresql'
          ? `DROP TABLE IF EXISTS "${table.name}" CASCADE;`
          : dialect === 'sqlite'
          ? `DROP TABLE IF EXISTS \`${table.name}\`;`
          : `DROP TABLE IF EXISTS \`${table.name}\`;`;
        return dropSQL;
      });

      sqlContent = dropStatements.join('\n') + '\n\n' + sqlContent;
    }

    if (exportOptions.format === 'compact') {
      // Remove extra whitespace and newlines
      sqlContent = sqlContent
        .replace(/\s+/g, ' ')
        .replace(/;\s*/g, ';\n')
        .trim();
    } else if (exportOptions.format === 'pretty') {
      // Ensure proper formatting
      sqlContent = sqlContent
        .replace(/\n{3,}/g, '\n\n') // Remove excessive newlines
        .replace(/^\s+|\s+$/gm, '') // Trim line whitespace
        .trim();
    }

    // Generate filename if not provided
    const exportFilename = filename || `export-${sessionId}-${Date.now()}.sql`;

    // Prepare response headers for file download
    res.setHeader('Content-Type', 'application/sql');
    res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
    res.setHeader('Content-Length', Buffer.byteLength(sqlContent, 'utf8'));

    logger.info('SQL exported', {
      sessionId,
      dialect,
      filename: exportFilename,
      sizeBytes: sqlContent.length,
      tablesCount: structure.tables?.length || 0,
      includeData: exportOptions.includeData,
      includeDrop: exportOptions.includeDrop
    });

    res.status(200).send(sqlContent);

  } catch (error) {
    logger.error('Export SQL error:', error);
    res.status(500).json({
      success: false,
      error: 'Export failed. Please try again.',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }
});

// Export preview (returns SQL content without file download)
router.post('/preview', optionalAuth, [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('dialect')
    .optional()
    .isIn(['mysql', 'postgresql', 'sqlite'])
    .withMessage('Dialect must be one of: mysql, postgresql, sqlite'),
  body('options')
    .optional()
    .isObject()
    .withMessage('Options must be an object')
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

    const {
      sessionId,
      dialect = 'mysql',
      options = {}
    } = req.body;

    // Default export options
    const exportOptions = {
      includeDrop: false,
      includeData: true,
      format: 'pretty',
      ...options
    };

    // Get session from database
    const session = await db.getSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Parse session data
    let structure;
    try {
      structure = JSON.parse(session.sql_content);
    } catch (parseError) {
      return res.status(500).json({
        success: false,
        error: 'Failed to parse session data'
      });
    }

    // Validate structure
    const validation = sqlParser.validateSQLStructure(structure);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid SQL structure for export',
        details: validation.errors
      });
    }

    // Generate SQL
    let sqlContent = sqlParser.generateSQL(structure, dialect);

    // Apply formatting options
    if (exportOptions.includeDrop) {
      const dropStatements = structure.tables.map(table => {
        const dropSQL = dialect === 'postgresql'
          ? `DROP TABLE IF EXISTS "${table.name}" CASCADE;`
          : `DROP TABLE IF EXISTS \`${table.name}\`;`;
        return dropSQL;
      });

      sqlContent = dropStatements.join('\n') + '\n\n' + sqlContent;
    }

    // For preview, limit content size
    const previewLength = 10000; // 10KB preview
    const isTruncated = sqlContent.length > previewLength;
    const previewContent = isTruncated
      ? sqlContent.substring(0, previewLength) + '\n\n-- Content truncated for preview...'
      : sqlContent;

    res.json({
      success: true,
      data: {
        sessionId,
        dialect,
        sqlContent: previewContent,
        isTruncated,
        fullSize: sqlContent.length,
        previewSize: previewContent.length,
        tablesCount: structure.tables?.length || 0,
        options: exportOptions,
        generatedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('Export preview error:', error);
    res.status(500).json({
      success: false,
      error: 'Preview generation failed. Please try again.'
    });
  }
});

// Export as JSON (structured data)
router.post('/json', optionalAuth, [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('format')
    .optional()
    .isIn(['compact', 'pretty'])
    .withMessage('Format must be either compact or pretty')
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

    const { sessionId, format = 'pretty' } = req.body;

    // Get session from database
    const session = await db.getSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Parse session data
    let structure;
    try {
      structure = JSON.parse(session.sql_content);
    } catch (parseError) {
      return res.status(500).json({
        success: false,
        error: 'Failed to parse session data'
      });
    }

    // Prepare JSON export data
    const exportData = {
      exportInfo: {
        sessionId,
        originalFilename: session.original_filename,
        exportedAt: new Date().toISOString(),
        format,
        tablesCount: structure.tables?.length || 0
      },
      structure
    };

    // Convert to JSON string
    const jsonContent = format === 'pretty'
      ? JSON.stringify(exportData, null, 2)
      : JSON.stringify(exportData);

    // Prepare response headers for file download
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="export-${sessionId}-${Date.now()}.json"`);
    res.setHeader('Content-Length', Buffer.byteLength(jsonContent, 'utf8'));

    logger.info('JSON exported', {
      sessionId,
      format,
      sizeBytes: jsonContent.length,
      tablesCount: structure.tables?.length || 0
    });

    res.status(200).send(jsonContent);

  } catch (error) {
    logger.error('Export JSON error:', error);
    res.status(500).json({
      success: false,
      error: 'JSON export failed. Please try again.'
    });
  }
});

// Get export options and supported dialects
router.get('/options', async (req, res) => {
  try {
    const options = {
      supportedDialects: [
        {
          value: 'mysql',
          label: 'MySQL',
          description: 'MySQL/MariaDB SQL dialect'
        },
        {
          value: 'postgresql',
          label: 'PostgreSQL',
          description: 'PostgreSQL SQL dialect'
        },
        {
          value: 'sqlite',
          label: 'SQLite',
          description: 'SQLite SQL dialect'
        }
      ],
      exportOptions: {
        includeDrop: {
          type: 'boolean',
          default: false,
          description: 'Include DROP TABLE statements'
        },
        includeData: {
          type: 'boolean',
          default: true,
          description: 'Include INSERT statements with data'
        },
        format: {
          type: 'select',
          default: 'pretty',
          options: [
            { value: 'pretty', label: 'Pretty Formatted' },
            { value: 'compact', label: 'Compact' }
          ],
          description: 'SQL formatting style'
        }
      },
      formats: {
        sql: {
          label: 'SQL File',
          description: 'Export as SQL file',
          mimeType: 'application/sql'
        },
        json: {
          label: 'JSON File',
          description: 'Export as structured JSON',
          mimeType: 'application/json'
        }
      }
    };

    res.json({
      success: true,
      data: options
    });

  } catch (error) {
    logger.error('Get export options error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get export options'
    });
  }
});

module.exports = router;