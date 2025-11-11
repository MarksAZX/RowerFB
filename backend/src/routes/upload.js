const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { db } = require('../database/sqlite');
const { SQLParser } = require('../services/sqlParser');
const { optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const sqlParser = new SQLParser();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads');
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // Generate unique filename with original extension
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `sql-${uniqueSuffix}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  // Only allow .sql files
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.sql') {
    cb(null, true);
  } else {
    cb(new Error('Only .sql files are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB default
    files: 1
  }
});

// Upload and parse SQL file
router.post('/', optionalAuth, upload.single('sqlFile'), async (req, res) => {
  let uploadedFilePath = null;

  try {
    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No SQL file provided'
      });
    }

    uploadedFilePath = req.file.path;
    const originalFilename = req.file.originalname;
    const fileSize = req.file.size;

    logger.info('SQL file upload started', {
      originalFilename,
      fileSize,
      userId: req.user?.id || 'anonymous'
    });

    // Read file content
    const sqlContent = await fs.readFile(uploadedFilePath, 'utf-8');

    // Validate file content
    if (!sqlContent.trim()) {
      return res.status(400).json({
        success: false,
        error: 'SQL file is empty'
      });
    }

    // Parse SQL content
    const parseResult = sqlParser.parseSQL(sqlContent);

    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: parseResult.error,
        details: parseResult.details
      });
    }

    // Validate parsed structure
    const validation = sqlParser.validateSQLStructure(parseResult.data);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid SQL structure',
        details: validation.errors,
        warnings: validation.warnings
      });
    }

    // Generate unique session token
    const sessionId = uuidv4();
    const sessionToken = uuidv4();

    // Save session to database
    await db.createSession(
      sessionId,
      req.user?.id || null,
      sessionToken,
      JSON.stringify(parseResult.data),
      originalFilename
    );

    // Create initial version
    const versionId = uuidv4();
    await db.createVersion(
      versionId,
      sessionId,
      1,
      JSON.stringify(parseResult.data),
      'Initial upload'
    );

    // Clean up uploaded file
    await fs.unlink(uploadedFilePath);
    uploadedFilePath = null;

    logger.info('SQL file uploaded and parsed successfully', {
      sessionId,
      originalFilename,
      tablesCount: parseResult.data.tables?.length || 0,
      userId: req.user?.id || 'anonymous'
    });

    res.status(201).json({
      success: true,
      message: 'SQL file uploaded and parsed successfully',
      data: {
        sessionId,
        sessionToken,
        originalFilename,
        fileSize,
        tablesCount: parseResult.data.tables?.length || 0,
        structure: parseResult.data,
        validation: {
          valid: validation.valid,
          warnings: validation.warnings
        },
        uploadedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('SQL file upload error:', error);

    // Clean up uploaded file if error occurred
    if (uploadedFilePath) {
      try {
        await fs.unlink(uploadedFilePath);
      } catch (cleanupError) {
        logger.error('Error cleaning up uploaded file:', cleanupError);
      }
    }

    // Handle specific multer errors
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File too large. Maximum size is 10MB.'
      });
    }

    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: 'Too many files. Only one file allowed.'
      });
    }

    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: 'Unexpected file field. Use "sqlFile" field name.'
      });
    }

    // Handle file filter errors
    if (error.message.includes('Only .sql files are allowed')) {
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Upload failed. Please try again.',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }
});

// Upload SQL content directly (no file)
router.post('/content', optionalAuth, async (req, res) => {
  try {
    const { sqlContent, filename } = req.body;

    // Validate input
    if (!sqlContent || typeof sqlContent !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'SQL content is required'
      });
    }

    if (!sqlContent.trim()) {
      return res.status(400).json({
        success: false,
        error: 'SQL content cannot be empty'
      });
    }

    logger.info('SQL content upload started', {
      contentLength: sqlContent.length,
      filename: filename || 'untitled.sql',
      userId: req.user?.id || 'anonymous'
    });

    // Parse SQL content
    const parseResult = sqlParser.parseSQL(sqlContent);

    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: parseResult.error,
        details: parseResult.details
      });
    }

    // Validate parsed structure
    const validation = sqlParser.validateSQLStructure(parseResult.data);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid SQL structure',
        details: validation.errors,
        warnings: validation.warnings
      });
    }

    // Generate unique session token
    const sessionId = uuidv4();
    const sessionToken = uuidv4();

    // Save session to database
    await db.createSession(
      sessionId,
      req.user?.id || null,
      sessionToken,
      JSON.stringify(parseResult.data),
      filename || 'untitled.sql'
    );

    // Create initial version
    const versionId = uuidv4();
    await db.createVersion(
      versionId,
      sessionId,
      1,
      JSON.stringify(parseResult.data),
      'Initial content upload'
    );

    logger.info('SQL content uploaded and parsed successfully', {
      sessionId,
      filename: filename || 'untitled.sql',
      tablesCount: parseResult.data.tables?.length || 0,
      userId: req.user?.id || 'anonymous'
    });

    res.status(201).json({
      success: true,
      message: 'SQL content uploaded and parsed successfully',
      data: {
        sessionId,
        sessionToken,
        filename: filename || 'untitled.sql',
        contentLength: sqlContent.length,
        tablesCount: parseResult.data.tables?.length || 0,
        structure: parseResult.data,
        validation: {
          valid: validation.valid,
          warnings: validation.warnings
        },
        uploadedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    logger.error('SQL content upload error:', error);

    res.status(500).json({
      success: false,
      error: 'Upload failed. Please try again.',
      ...(process.env.NODE_ENV === 'development' && {
        details: error.message
      })
    });
  }
});

// Get upload status (for progress tracking)
router.get('/status/:sessionId', optionalAuth, async (req, res) => {
  try {
    const { sessionId } = req.params;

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

    res.json({
      success: true,
      data: {
        sessionId,
        originalFilename: session.original_filename,
        tablesCount: structure.tables?.length || 0,
        createdAt: session.created_at,
        updatedAt: session.updated_at,
        hasData: structure.tables?.some(table => table.data && table.data.length > 0) || false
      }
    });

  } catch (error) {
    logger.error('Get upload status error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get upload status'
    });
  }
});

// Delete uploaded session
router.delete('/:sessionId', optionalAuth, async (req, res) => {
  try {
    const { sessionId } = req.params;

    // Get session from database
    const session = await db.getSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }

    // Check if user owns the session or allow anonymous access
    if (session.user_id && (!req.user || session.user_id !== req.user.id)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied. You do not own this session.'
      });
    }

    // Delete session (this will cascade delete versions and collaborations)
    await db.deleteSession(sessionId);

    logger.info('Session deleted', {
      sessionId,
      userId: req.user?.id || 'anonymous'
    });

    res.json({
      success: true,
      message: 'Session deleted successfully'
    });

  } catch (error) {
    logger.error('Delete session error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete session'
    });
  }
});

module.exports = router;