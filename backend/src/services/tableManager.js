const { db } = require('../database/sqlite');
const { SQLParser } = require('./sqlParser');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class TableManager {
  constructor() {
    this.sqlParser = new SQLParser();
  }

  /**
   * Get all tables from a session
   * @param {string} sessionId - Session ID
   * @returns {Object} List of tables with metadata
   */
  async getTables(sessionId) {
    try {
      // Get session from database
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Parse session data
      let structure;
      try {
        structure = JSON.parse(session.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse session data');
      }

      if (!structure.tables || !Array.isArray(structure.tables)) {
        return {
          success: true,
          data: {
            tables: [],
            sessionId,
            totalTables: 0
          }
        };
      }

      // Add metadata to each table
      const tablesWithMetadata = structure.tables.map(table => ({
        ...table,
        rowCount: table.data ? table.data.length : 0,
        columnCount: table.columns ? table.columns.length : 0,
        hasData: table.data && table.data.length > 0,
        lastModified: session.updated_at
      }));

      logger.info('Retrieved tables', {
        sessionId,
        tablesCount: tablesWithMetadata.length
      });

      return {
        success: true,
        data: {
          tables: tablesWithMetadata,
          sessionId,
          totalTables: tablesWithMetadata.length,
          updatedAt: session.updated_at
        }
      };

    } catch (error) {
      logger.error('Get tables error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get specific table with data
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @param {Object} options - Query options (pagination, search, etc.)
   * @returns {Object} Table structure and data
   */
  async getTable(sessionId, tableName, options = {}) {
    try {
      const {
        page = 1,
        limit = 100,
        search = '',
        sortBy = null,
        sortOrder = 'asc'
      } = options;

      // Get session from database
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Parse session data
      let structure;
      try {
        structure = JSON.parse(session.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse session data');
      }

      // Find the table
      const table = structure.tables.find(t => t.name === tableName);
      if (!table) {
        throw new Error(`Table '${tableName}' not found`);
      }

      // Prepare data with pagination and filtering
      let data = table.data || [];

      // Apply search filter
      if (search) {
        const searchLower = search.toLowerCase();
        data = data.filter(row => {
          return Object.values(row).some(value =>
            value !== null &&
            value !== undefined &&
            String(value).toLowerCase().includes(searchLower)
          );
        });
      }

      // Apply sorting
      if (sortBy && table.columns.some(col => col.name === sortBy)) {
        data.sort((a, b) => {
          const aVal = a[sortBy];
          const bVal = b[sortBy];

          if (aVal === null || aVal === undefined) return 1;
          if (bVal === null || bVal === undefined) return -1;

          let comparison = 0;
          if (typeof aVal === 'number' && typeof bVal === 'number') {
            comparison = aVal - bVal;
          } else {
            comparison = String(aVal).localeCompare(String(bVal));
          }

          return sortOrder === 'desc' ? -comparison : comparison;
        });
      }

      // Apply pagination
      const totalCount = data.length;
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedData = data.slice(startIndex, endIndex);

      // Calculate pagination info
      const totalPages = Math.ceil(totalCount / limit);
      const hasNextPage = page < totalPages;
      const hasPrevPage = page > 1;

      logger.info('Retrieved table data', {
        sessionId,
        tableName,
        rowCount: totalCount,
        page,
        limit
      });

      return {
        success: true,
        data: {
          table: {
            ...table,
            rowCount: totalCount
          },
          data: paginatedData,
          pagination: {
            page,
            limit,
            totalCount,
            totalPages,
            hasNextPage,
            hasPrevPage
          }
        }
      };

    } catch (error) {
      logger.error('Get table error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Update table structure or data
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @param {Object} updates - Updates to apply
   * @returns {Object} Updated table
   */
  async updateTable(sessionId, tableName, updates) {
    try {
      // Validate inputs
      if (!tableName || typeof tableName !== 'string') {
        throw new Error('Table name is required');
      }

      if (!updates || typeof updates !== 'object') {
        throw new Error('Updates object is required');
      }

      // Get session
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Parse session data
      let structure;
      try {
        structure = JSON.parse(session.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse session data');
      }

      // Find table index
      const tableIndex = structure.tables.findIndex(t => t.name === tableName);
      if (tableIndex === -1) {
        throw new Error(`Table '${tableName}' not found`);
      }

      const table = structure.tables[tableIndex];

      // Apply updates based on type
      if (updates.renameTo && typeof updates.renameTo === 'string') {
        // Rename table
        const newName = updates.renameTo.trim();
        if (!newName) {
          throw new Error('New table name cannot be empty');
        }

        // Check for name conflicts
        if (structure.tables.some((t, i) => i !== tableIndex && t.name === newName)) {
          throw new Error(`Table '${newName}' already exists`);
        }

        table.name = newName;
        tableName = newName; // Update tableName for response
      }

      if (updates.columns && Array.isArray(updates.columns)) {
        // Update table columns
        const validation = this.sqlParser.validateSQLStructure({
          tables: [{ ...table, columns: updates.columns }]
        });

        if (!validation.valid) {
          throw new Error(`Invalid column structure: ${validation.errors.join(', ')}`);
        }

        table.columns = updates.columns;

        // Remove data for deleted columns
        const newColumnNames = new Set(updates.columns.map(col => col.name));
        if (table.data) {
          table.data = table.data.map(row => {
            const newRow = {};
            updates.columns.forEach(col => {
              newRow[col.name] = col.name in row ? row[col.name] : null;
            });
            return newRow;
          });
        }
      }

      if (updates.data && Array.isArray(updates.data)) {
        // Update table data
        table.data = updates.data;
      }

      if (updates.addRow && typeof updates.addRow === 'object') {
        // Add new row
        if (!table.data) {
          table.data = [];
        }

        const newRow = {};
        table.columns.forEach(col => {
          newRow[col.name] = updates.addRow[col.name] || null;
        });

        table.data.push(newRow);
      }

      if (updates.updateRow && typeof updates.updateRow === 'object') {
        // Update specific row
        const { rowIndex, rowData } = updates.updateRow;

        if (typeof rowIndex !== 'number' || rowIndex < 0) {
          throw new Error('Invalid row index');
        }

        if (!table.data || !table.data[rowIndex]) {
          throw new Error('Row not found');
        }

        // Validate row data
        for (const [columnName, value] of Object.entries(rowData)) {
          if (!table.columns.some(col => col.name === columnName)) {
            throw new Error(`Column '${columnName}' not found in table`);
          }
        }

        table.data[rowIndex] = { ...table.data[rowIndex], ...rowData };
      }

      if (updates.deleteRow && typeof updates.deleteRow === 'number') {
        // Delete specific row
        const rowIndex = updates.deleteRow;

        if (!table.data || !table.data[rowIndex]) {
          throw new Error('Row not found');
        }

        table.data.splice(rowIndex, 1);
      }

      // Update the session
      await db.updateSession(sessionId, {
        sql_content: JSON.stringify(structure)
      });

      logger.info('Table updated', {
        sessionId,
        tableName,
        updateType: Object.keys(updates).join(', ')
      });

      return {
        success: true,
        data: {
          table: {
            ...table,
            rowCount: table.data ? table.data.length : 0
          },
          sessionId,
          updatedAt: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error('Update table error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Create new table
   * @param {string} sessionId - Session ID
   * @param {Object} tableData - Table definition
   * @returns {Object} Created table
   */
  async createTable(sessionId, tableData) {
    try {
      const { name, columns, data = [] } = tableData;

      // Validate inputs
      if (!name || typeof name !== 'string') {
        throw new Error('Table name is required');
      }

      if (!columns || !Array.isArray(columns) || columns.length === 0) {
        throw new Error('At least one column is required');
      }

      // Get session
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Parse session data
      let structure;
      try {
        structure = JSON.parse(session.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse session data');
      }

      // Check for table name conflicts
      if (structure.tables.some(t => t.name === name)) {
        throw new Error(`Table '${name}' already exists`);
      }

      // Validate table structure
      const newTable = {
        name: name.trim(),
        columns,
        data: data || [],
        constraints: []
      };

      const validation = this.sqlParser.validateSQLStructure({
        tables: [newTable]
      });

      if (!validation.valid) {
        throw new Error(`Invalid table structure: ${validation.errors.join(', ')}`);
      }

      // Add table to structure
      structure.tables.push(newTable);

      // Update session
      await db.updateSession(sessionId, {
        sql_content: JSON.stringify(structure)
      });

      logger.info('Table created', {
        sessionId,
        tableName: name,
        columnsCount: columns.length,
        dataRowCount: data.length
      });

      return {
        success: true,
        data: {
          table: {
            ...newTable,
            rowCount: data.length
          },
          sessionId,
          createdAt: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error('Create table error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Delete table
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @returns {Object} Deletion result
   */
  async deleteTable(sessionId, tableName) {
    try {
      if (!tableName || typeof tableName !== 'string') {
        throw new Error('Table name is required');
      }

      // Get session
      const session = await db.getSession(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      // Parse session data
      let structure;
      try {
        structure = JSON.parse(session.sql_content);
      } catch (parseError) {
        throw new Error('Failed to parse session data');
      }

      // Find table index
      const tableIndex = structure.tables.findIndex(t => t.name === tableName);
      if (tableIndex === -1) {
        throw new Error(`Table '${tableName}' not found`);
      }

      const deletedTable = structure.tables[tableIndex];

      // Remove table from structure
      structure.tables.splice(tableIndex, 1);

      // Update session
      await db.updateSession(sessionId, {
        sql_content: JSON.stringify(structure)
      });

      logger.info('Table deleted', {
        sessionId,
        tableName,
        deletedRowCount: deletedTable.data ? deletedTable.data.length : 0
      });

      return {
        success: true,
        data: {
          tableName,
          sessionId,
          deletedAt: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error('Delete table error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get table schema only (no data)
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @returns {Object} Table schema
   */
  async getTableSchema(sessionId, tableName) {
    try {
      const result = await this.getTable(sessionId, tableName, { limit: 0 });

      if (!result.success) {
        return result;
      }

      // Remove data from response
      const { data, ...tableSchema } = result.data.table;

      return {
        success: true,
        data: {
          table: tableSchema,
          sessionId
        }
      };

    } catch (error) {
      logger.error('Get table schema error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Add column to table
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @param {Object} column - Column definition
   * @returns {Object} Updated table
   */
  async addColumn(sessionId, tableName, column) {
    try {
      if (!column || !column.name || !column.type) {
        throw new Error('Column name and type are required');
      }

      // Get current table
      const currentTable = await this.getTable(sessionId, tableName);
      if (!currentTable.success) {
        throw new Error(currentTable.error);
      }

      const table = currentTable.data.table;

      // Check if column already exists
      if (table.columns.some(col => col.name === column.name)) {
        throw new Error(`Column '${column.name}' already exists`);
      }

      // Add new column
      const newColumns = [...table.columns, column];

      const updateResult = await this.updateTable(sessionId, tableName, {
        columns: newColumns
      });

      return updateResult;

    } catch (error) {
      logger.error('Add column error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Remove column from table
   * @param {string} sessionId - Session ID
   * @param {string} tableName - Table name
   * @param {string} columnName - Column name to remove
   * @returns {Object} Updated table
   */
  async removeColumn(sessionId, tableName, columnName) {
    try {
      if (!columnName || typeof columnName !== 'string') {
        throw new Error('Column name is required');
      }

      // Get current table
      const currentTable = await this.getTable(sessionId, tableName);
      if (!currentTable.success) {
        throw new Error(currentTable.error);
      }

      const table = currentTable.data.table;

      // Check if column exists
      const columnIndex = table.columns.findIndex(col => col.name === columnName);
      if (columnIndex === -1) {
        throw new Error(`Column '${columnName}' not found`);
      }

      // Remove column
      const newColumns = table.columns.filter(col => col.name !== columnName);

      const updateResult = await this.updateTable(sessionId, tableName, {
        columns: newColumns
      });

      return updateResult;

    } catch (error) {
      logger.error('Remove column error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = { TableManager };