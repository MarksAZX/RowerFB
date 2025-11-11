const { db } = require('../database/sqlite');
const { SQLParser } = require('./sqlParser');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class VersionManager {
  constructor() {
    this.sqlParser = new SQLParser();
    this.autoSaveInterval = null;
    this.autoSaveSessions = new Map(); // sessionId -> lastSaveTime
  }

  /**
   * Create a new version checkpoint
   * @param {string} sessionId - Session ID
   * @param {string} changesSummary - Description of changes
   * @returns {Object} Created version info
   */
  async createVersion(sessionId, changesSummary = 'Manual checkpoint') {
    try {
      if (!sessionId) {
        throw new Error('Session ID is required');
      }

      // Get current session
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Get latest version number
      const latestVersion = await db.getLatestVersion(sessionId);
      const nextVersionNumber = latestVersion ? latestVersion.version_number + 1 : 1;

      // Create new version
      const versionId = uuidv4();
      await db.createVersion(
        versionId,
        sessionId,
        nextVersionNumber,
        session.sql_content,
        changesSummary
      );

      // Update auto-save tracking
      this.autoSaveSessions.set(sessionId, new Date());

      logger.info('Version created', {
        sessionId,
        versionId,
        versionNumber: nextVersionNumber,
        changesSummary
      });

      return {
        success: true,
        data: {
          version: {
            id: versionId,
            sessionId,
            versionNumber: nextVersionNumber,
            changesSummary,
            createdAt: new Date().toISOString()
          }
        }
      };

    } catch (error) {
      logger.error('Create version error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get all versions for a session
   * @param {string} sessionId - Session ID
   * @returns {Object} List of versions
   */
  async getVersionList(sessionId) {
    try {
      if (!sessionId) {
        throw new Error('Session ID is required');
      }

      const versions = await db.getSessionVersions(sessionId);

      // Add additional metadata
      const versionsWithMetadata = versions.map(version => {
        let structure;
        try {
          structure = JSON.parse(version.sql_content);
        } catch (parseError) {
          structure = { tables: [] };
        }

        return {
          id: version.id,
          sessionId: version.session_id,
          versionNumber: version.version_number,
          changesSummary: version.changes_summary,
          createdAt: version.created_at,
          tablesCount: structure.tables ? structure.tables.length : 0,
          hasData: structure.tables && structure.tables.some(table => table.data && table.data.length > 0)
        };
      });

      // Sort by version number (descending)
      versionsWithMetadata.sort((a, b) => b.versionNumber - a.versionNumber);

      logger.info('Retrieved version list', {
        sessionId,
        versionsCount: versionsWithMetadata.length
      });

      return {
        success: true,
        data: {
          versions: versionsWithMetadata,
          sessionId,
          totalVersions: versionsWithMetadata.length
        }
      };

    } catch (error) {
      logger.error('Get version list error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get specific version content
   * @param {string} versionId - Version ID
   * @returns {Object} Version content
   */
  async getVersion(versionId) {
    try {
      if (!versionId) {
        throw new Error('Version ID is required');
      }

      const version = await db.getVersion(versionId);
      if (!version) {
        throw new Error('Version not found');
      }

      // Parse SQL content
      let structure;
      try {
        structure = JSON.parse(version.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse version content');
      }

      logger.info('Retrieved version', {
        versionId,
        sessionId: version.session_id,
        versionNumber: version.version_number
      });

      return {
        success: true,
        data: {
          version: {
            id: version.id,
            sessionId: version.session_id,
            versionNumber: version.version_number,
            changesSummary: version.changes_summary,
            createdAt: version.created_at,
            structure
          }
        }
      };

    } catch (error) {
      logger.error('Get version error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Generate diff between two versions
   * @param {string} versionId1 - First version ID
   * @param {string} versionId2 - Second version ID
   * @returns {Object} Diff comparison
   */
  async getDiff(versionId1, versionId2) {
    try {
      if (!versionId1 || !versionId2) {
        throw new Error('Both version IDs are required');
      }

      // Get both versions
      const version1 = await db.getVersion(versionId1);
      const version2 = await db.getVersion(versionId2);

      if (!version1) {
        throw new Error(`Version ${versionId1} not found`);
      }

      if (!version2) {
        throw new Error(`Version ${versionId2} not found`);
      }

      // Parse version content
      let structure1, structure2;
      try {
        structure1 = JSON.parse(version1.sql_content);
        structure2 = JSON.parse(version2.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse version content');
      }

      // Generate diff
      const diff = this.sqlParser.diffVersions(structure1, structure2);

      logger.info('Generated diff', {
        versionId1,
        versionId2,
        changesCount: diff.added.length + diff.modified.length + diff.deleted.length
      });

      return {
        success: true,
        data: {
          version1: {
            id: version1.id,
            versionNumber: version1.version_number,
            changesSummary: version1.changes_summary,
            createdAt: version1.created_at
          },
          version2: {
            id: version2.id,
            versionNumber: version2.version_number,
            changesSummary: version2.changes_summary,
            createdAt: version2.created_at
          },
          diff
        }
      };

    } catch (error) {
      logger.error('Get diff error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Restore session to specific version
   * @param {string} sessionId - Session ID
   * @param {string} versionId - Version ID to restore
   * @returns {Object} Restore result
   */
  async restoreVersion(sessionId, versionId) {
    try {
      if (!sessionId || !versionId) {
        throw new Error('Session ID and Version ID are required');
      }

      // Get session and version
      const session = await db.getSession(sessionId);
      const version = await db.getVersion(versionId);

      if (!session) {
        throw new Error('Session not found');
      }

      if (!version) {
        throw new Error('Version not found');
      }

      if (version.session_id !== sessionId) {
        throw new Error('Version does not belong to this session');
      }

      // Create a backup version before restoring
      await this.createVersion(sessionId, `Backup before restoring to version ${version.version_number}`);

      // Restore session content
      await db.updateSession(sessionId, {
        sql_content: version.sql_content
      });

      // Update auto-save tracking
      this.autoSaveSessions.set(sessionId, new Date());

      logger.info('Session restored to version', {
        sessionId,
        versionId,
        versionNumber: version.version_number
      });

      return {
        success: true,
        data: {
          restoredVersion: {
            id: version.id,
            versionNumber: version.version_number,
            changesSummary: version.changes_summary,
            createdAt: version.created_at
          },
          sessionId,
          restoredAt: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error('Restore version error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Auto-save session periodically
   * @param {string} sessionId - Session ID
   * @param {string} changesSummary - Description of auto-save changes
   * @returns {Object} Auto-save result
   */
  async autoSave(sessionId, changesSummary = 'Auto-save') {
    try {
      if (!sessionId) {
        throw new Error('Session ID is required');
      }

      // Check if enough time has passed since last save
      const lastSaveTime = this.autoSaveSessions.get(sessionId);
      const now = new Date();
      const minInterval = 5 * 60 * 1000; // 5 minutes

      if (lastSaveTime && (now - lastSaveTime) < minInterval) {
        return {
          success: true,
          data: {
            message: 'Auto-save skipped - too soon since last save',
            nextAutoSave: new Date(lastSaveTime.getTime() + minInterval).toISOString()
          }
        };
      }

      // Get current session to check if there are changes
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Get latest version to compare
      const latestVersion = await db.getLatestVersion(sessionId);
      if (latestVersion && latestVersion.sql_content === session.sql_content) {
        // No changes detected
        this.autoSaveSessions.set(sessionId, now);
        return {
          success: true,
          data: {
            message: 'No changes detected - auto-save skipped',
            lastVersionNumber: latestVersion.version_number
          }
        };
      }

      // Create auto-save version
      const result = await this.createVersion(sessionId, changesSummary);

      logger.info('Auto-save completed', {
        sessionId,
        changesSummary,
        result: result.success
      });

      return result;

    } catch (error) {
      logger.error('Auto-save error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Start auto-save for a session
   * @param {string} sessionId - Session ID
   * @param {number} intervalMinutes - Auto-save interval in minutes
   */
  startAutoSave(sessionId, intervalMinutes = 5) {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval);
    }

    const intervalMs = intervalMinutes * 60 * 1000;

    this.autoSaveInterval = setInterval(async () => {
      try {
        await this.autoSave(sessionId, `Periodic auto-save (${intervalMinutes} minutes)`);
      } catch (error) {
        logger.error('Periodic auto-save error:', error);
      }
    }, intervalMs);

    logger.info('Auto-save started', {
      sessionId,
      intervalMinutes
    });
  }

  /**
   * Stop auto-save
   */
  stopAutoSave() {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval);
      this.autoSaveInterval = null;
      logger.info('Auto-save stopped');
    }
  }

  /**
   * Delete version (only if not the latest version)
   * @param {string} versionId - Version ID to delete
   * @returns {Object} Deletion result
   */
  async deleteVersion(versionId) {
    try {
      if (!versionId) {
        throw new Error('Version ID is required');
      }

      const version = await db.getVersion(versionId);
      if (!version) {
        throw new Error('Version not found');
      }

      // Check if it's the latest version
      const latestVersion = await db.getLatestVersion(version.session_id);
      if (latestVersion && latestVersion.id === versionId) {
        throw new Error('Cannot delete the latest version');
      }

      // Delete version (this would require a new method in the database class)
      // For now, we'll return an error as this functionality isn't implemented
      throw new Error('Version deletion is not yet implemented');

    } catch (error) {
      logger.error('Delete version error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get version statistics for a session
   * @param {string} sessionId - Session ID
   * @returns {Object} Version statistics
   */
  async getVersionStats(sessionId) {
    try {
      if (!sessionId) {
        throw new Error('Session ID is required');
      }

      const versions = await db.getSessionVersions(sessionId);
      const latestVersion = await db.getLatestVersion(sessionId);

      let totalSize = 0;
      let totalTables = 0;
      let totalRows = 0;

      for (const version of versions) {
        try {
          const structure = JSON.parse(version.sql_content);
          totalSize += version.sql_content.length;
          totalTables += structure.tables ? structure.tables.length : 0;

          if (structure.tables) {
            for (const table of structure.tables) {
              totalRows += table.data ? table.data.length : 0;
            }
          }
        } catch (parseError) {
          // Skip malformed versions
        }
      }

      const stats = {
        sessionId,
        totalVersions: versions.length,
        latestVersionNumber: latestVersion ? latestVersion.version_number : 0,
        totalSizeBytes: totalSize,
        totalSizeHuman: this.formatBytes(totalSize),
        totalTables,
        totalRows,
        averageVersionSize: versions.length > 0 ? Math.round(totalSize / versions.length) : 0,
        firstVersionAt: versions.length > 0 ? versions[versions.length - 1].created_at : null,
        latestVersionAt: latestVersion ? latestVersion.created_at : null
      };

      return {
        success: true,
        data: stats
      };

    } catch (error) {
      logger.error('Get version stats error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Format bytes to human readable format
   * @param {number} bytes - Bytes to format
   * @returns {string} Formatted string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Cleanup old versions (keep only last N versions)
   * @param {string} sessionId - Session ID
   * @param {number} keepCount - Number of versions to keep
   * @returns {Object} Cleanup result
   */
  async cleanupOldVersions(sessionId, keepCount = 10) {
    try {
      if (!sessionId) {
        throw new Error('Session ID is required');
      }

      const versions = await db.getSessionVersions(sessionId);
      if (versions.length <= keepCount) {
        return {
          success: true,
          data: {
            message: 'No cleanup needed - versions count is within limit',
            versionsCount: versions.length,
            keepCount
          }
        };
      }

      // Sort by version number (ascending to identify oldest)
      versions.sort((a, b) => a.version_number - b.version_number);

      // Identify versions to delete (all but the last 'keepCount')
      const versionsToDelete = versions.slice(0, -keepCount);
      const deletedCount = versionsToDelete.length;

      // This would require implementing delete functionality in the database
      // For now, return the planned cleanup info
      logger.info('Version cleanup planned', {
        sessionId,
        totalVersions: versions.length,
        keepCount,
        plannedDeletions: deletedCount
      });

      return {
        success: true,
        data: {
          message: 'Version cleanup planned',
          totalVersions: versions.length,
          keepCount,
          plannedDeletions: deletedCount,
          oldestVersionDeleted: versionsToDelete[0]?.version_number,
          newestVersionDeleted: versionsToDelete[versionsToDelete.length - 1]?.version_number
        }
      };

    } catch (error) {
      logger.error('Cleanup old versions error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = { VersionManager };