const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { VersionManager } = require('../services/versionManager');
const { optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();
const versionManager = new VersionManager();

// Validation rules
const sessionIdValidation = [
  query('sessionId')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Session ID is required')
];

const createVersionValidation = [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('changesSummary')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Changes summary must be less than 500 characters')
];

const versionIdValidation = [
  param('versionId')
    .trim()
    .notEmpty()
    .withMessage('Version ID is required')
];

const restoreVersionValidation = [
  param('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  param('versionId')
    .trim()
    .notEmpty()
    .withMessage('Version ID is required')
];

const diffValidation = [
  param('versionId')
    .trim()
    .notEmpty()
    .withMessage('First version ID is required'),
  param('compareId')
    .trim()
    .notEmpty()
    .withMessage('Second version ID is required')
];

const autoSaveValidation = [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('changesSummary')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Changes summary must be less than 500 characters')
];

const cleanupValidation = [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('keepCount')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Keep count must be between 1 and 100')
];

// Get all versions for a session
router.get('/', optionalAuth, sessionIdValidation, async (req, res) => {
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

    const sessionId = req.query.sessionId || req.headers['x-session-id'];
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Session ID is required'
      });
    }

    const result = await versionManager.getVersionList(sessionId);

    if (!result.success) {
      return res.status(404).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Get versions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve versions'
    });
  }
});

// Create new version
router.post('/', optionalAuth, createVersionValidation, async (req, res) => {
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

    const { sessionId, changesSummary } = req.body;

    const result = await versionManager.createVersion(sessionId, changesSummary);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.status(201).json(result);

  } catch (error) {
    logger.error('Create version error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create version'
    });
  }
});

// Get specific version
router.get('/:versionId', optionalAuth, versionIdValidation, async (req, res) => {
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

    const { versionId } = req.params;

    const result = await versionManager.getVersion(versionId);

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
    logger.error('Get version error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve version'
    });
  }
});

// Get diff between two versions
router.get('/:versionId/diff/:compareId', optionalAuth, diffValidation, async (req, res) => {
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

    const { versionId, compareId } = req.params;

    const result = await versionManager.getDiff(versionId, compareId);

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
    logger.error('Get diff error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate diff'
    });
  }
});

// Restore session to specific version
router.post('/:sessionId/restore/:versionId', optionalAuth, restoreVersionValidation, async (req, res) => {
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

    const { sessionId, versionId } = req.params;

    const result = await versionManager.restoreVersion(sessionId, versionId);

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
    logger.error('Restore version error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to restore version'
    });
  }
});

// Auto-save version
router.post('/auto-save', optionalAuth, autoSaveValidation, async (req, res) => {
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

    const { sessionId, changesSummary } = req.body;

    const result = await versionManager.autoSave(sessionId, changesSummary);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Auto-save error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to auto-save'
    });
  }
});

// Get version statistics
router.get('/stats/:sessionId', optionalAuth, [
  param('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required')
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

    const { sessionId } = req.params;

    const result = await versionManager.getVersionStats(sessionId);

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
    logger.error('Get version stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve version statistics'
    });
  }
});

// Cleanup old versions
router.post('/cleanup', optionalAuth, cleanupValidation, async (req, res) => {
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

    const { sessionId, keepCount = 10 } = req.body;

    const result = await versionManager.cleanupOldVersions(sessionId, keepCount);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Cleanup versions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup versions'
    });
  }
});

// Delete version (placeholder - not fully implemented)
router.delete('/:versionId', optionalAuth, versionIdValidation, async (req, res) => {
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

    const { versionId } = req.params;

    const result = await versionManager.deleteVersion(versionId);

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
    logger.error('Delete version error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete version'
    });
  }
});

// Start auto-save for a session
router.post('/auto-save/start', optionalAuth, [
  body('sessionId')
    .trim()
    .notEmpty()
    .withMessage('Session ID is required'),
  body('intervalMinutes')
    .optional()
    .isInt({ min: 1, max: 60 })
    .withMessage('Interval must be between 1 and 60 minutes')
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

    const { sessionId, intervalMinutes = 5 } = req.body;

    versionManager.startAutoSave(sessionId, intervalMinutes);

    logger.info('Auto-save started via API', {
      sessionId,
      intervalMinutes
    });

    res.json({
      success: true,
      data: {
        message: 'Auto-save started',
        sessionId,
        intervalMinutes
      }
    });

  } catch (error) {
    logger.error('Start auto-save error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to start auto-save'
    });
  }
});

// Stop auto-save
router.post('/auto-save/stop', optionalAuth, async (req, res) => {
  try {
    versionManager.stopAutoSave();

    logger.info('Auto-save stopped via API');

    res.json({
      success: true,
      data: {
        message: 'Auto-save stopped'
      }
    });

  } catch (error) {
    logger.error('Stop auto-save error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to stop auto-save'
    });
  }
});

module.exports = router;