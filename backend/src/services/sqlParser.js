const { Parser } = require('node-sql-parser');
const { logger } = require('../utils/logger');

class SQLParser {
  constructor() {
    this.parser = new Parser();
    this.astCache = new Map();
  }

  /**
   * Parse SQL content into structured JSON format
   * @param {string} sqlContent - Raw SQL content
   * @returns {Object} Structured representation of SQL schema and data
   */
  parseSQL(sqlContent) {
    try {
      // Normalize SQL content
      const normalizedSQL = this.normalizeSQL(sqlContent);

      // Parse SQL to AST
      const ast = this.parser.astify(normalizedSQL);

      // Convert AST to structured format
      const structuredData = this.convertASTToStructured(ast);

      // Cache the result
      const cacheKey = this.generateCacheKey(sqlContent);
      this.astCache.set(cacheKey, structuredData);

      logger.info('SQL parsed successfully', {
        tablesCount: structuredData.tables?.length || 0,
        sqlLength: sqlContent.length
      });

      return {
        success: true,
        data: structuredData,
        originalSQL: sqlContent,
        normalizedSQL
      };

    } catch (error) {
      logger.error('SQL parsing error:', error);

      return {
        success: false,
        error: `SQL parsing failed: ${error.message}`,
        details: {
          line: error.location?.start?.line,
          column: error.location?.start?.column,
          token: error.expected
        }
      };
    }
  }

  /**
   * Convert structured JSON back to SQL
   * @param {Object} structuredData - Structured SQL data
   * @param {string} dialect - SQL dialect (mysql, postgresql, sqlite)
   * @returns {string} Generated SQL
   */
  generateSQL(structuredData, dialect = 'mysql') {
    try {
      if (!structuredData.tables || !Array.isArray(structuredData.tables)) {
        throw new Error('Invalid structured data: missing tables array');
      }

      const sqlStatements = [];

      // Generate CREATE TABLE statements
      for (const table of structuredData.tables) {
        const createSQL = this.generateCreateTable(table, dialect);
        if (createSQL) {
          sqlStatements.push(createSQL);
        }
      }

      // Generate INSERT statements (if data exists)
      for (const table of structuredData.tables) {
        if (table.data && table.data.length > 0) {
          const insertSQL = this.generateInsertStatements(table, dialect);
          if (insertSQL) {
            sqlStatements.push(insertSQL);
          }
        }
      }

      const finalSQL = sqlStatements.join('\n\n');

      logger.info('SQL generated successfully', {
        dialect,
        statementsCount: sqlStatements.length,
        sqlLength: finalSQL.length
      });

      return finalSQL;

    } catch (error) {
      logger.error('SQL generation error:', error);
      throw new Error(`SQL generation failed: ${error.message}`);
    }
  }

  /**
   * Validate SQL structure
   * @param {Object} structuredData - Structured SQL data to validate
   * @returns {Object} Validation result
   */
  validateSQLStructure(structuredData) {
    const errors = [];
    const warnings = [];

    try {
      // Basic structure validation
      if (!structuredData || typeof structuredData !== 'object') {
        errors.push('Invalid structure: data must be an object');
        return { valid: false, errors, warnings };
      }

      if (!structuredData.tables || !Array.isArray(structuredData.tables)) {
        errors.push('Invalid structure: tables must be an array');
        return { valid: false, errors, warnings };
      }

      // Validate each table
      const tableNames = new Set();

      for (let i = 0; i < structuredData.tables.length; i++) {
        const table = structuredData.tables[i];
        const tablePrefix = `Table ${i + 1}`;

        // Table name validation
        if (!table.name || typeof table.name !== 'string') {
          errors.push(`${tablePrefix}: table name is required and must be a string`);
          continue;
        }

        // Check for duplicate table names
        if (tableNames.has(table.name)) {
          errors.push(`${tablePrefix}: duplicate table name '${table.name}'`);
        } else {
          tableNames.add(table.name);
        }

        // Table name format validation
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table.name)) {
          errors.push(`${tablePrefix}: invalid table name format '${table.name}'`);
        }

        // Columns validation
        if (!table.columns || !Array.isArray(table.columns)) {
          errors.push(`${tablePrefix}: columns must be an array`);
          continue;
        }

        if (table.columns.length === 0) {
          warnings.push(`${tablePrefix}: table has no columns`);
          continue;
        }

        const columnNames = new Set();

        for (let j = 0; j < table.columns.length; j++) {
          const column = table.columns[j];
          const columnPrefix = `${tablePrefix}, Column ${j + 1}`;

          // Column name validation
          if (!column.name || typeof column.name !== 'string') {
            errors.push(`${columnPrefix}: column name is required and must be a string`);
            continue;
          }

          // Check for duplicate column names
          if (columnNames.has(column.name)) {
            errors.push(`${columnPrefix}: duplicate column name '${column.name}'`);
          } else {
            columnNames.add(column.name);
          }

          // Column name format validation
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column.name)) {
            errors.push(`${columnPrefix}: invalid column name format '${column.name}'`);
          }

          // Column type validation
          if (!column.type || typeof column.type !== 'string') {
            errors.push(`${columnPrefix}: column type is required and must be a string`);
          }

          // Validate data types
          const validTypes = [
            'int', 'integer', 'bigint', 'smallint', 'tinyint',
            'decimal', 'numeric', 'float', 'double', 'real',
            'char', 'varchar', 'text', 'longtext', 'mediumtext', 'tinytext',
            'date', 'datetime', 'timestamp', 'time', 'year',
            'boolean', 'bool', 'json', 'enum', 'set'
          ];

          if (column.type && !validTypes.some(type => column.type.toLowerCase().startsWith(type))) {
            warnings.push(`${columnPrefix}: unusual column type '${column.type}'`);
          }
        }

        // Data validation (if present)
        if (table.data && Array.isArray(table.data)) {
          for (let k = 0; k < table.data.length; k++) {
            const row = table.data[k];
            const rowPrefix = `${tablePrefix}, Row ${k + 1}`;

            if (!row || typeof row !== 'object') {
              errors.push(`${rowPrefix}: row must be an object`);
              continue;
            }

            // Check if all columns have values in each row
            for (const column of table.columns) {
              if (!(column.name in row)) {
                warnings.push(`${rowPrefix}: missing value for column '${column.name}'`);
              }
            }
          }
        }
      }

      const isValid = errors.length === 0;

      logger.info('SQL structure validation completed', {
        valid: isValid,
        errorsCount: errors.length,
        warningsCount: warnings.length,
        tablesCount: structuredData.tables.length
      });

      return {
        valid: isValid,
        errors,
        warnings,
        tablesCount: structuredData.tables.length
      };

    } catch (error) {
      logger.error('SQL structure validation error:', error);
      return {
        valid: false,
        errors: [`Validation failed: ${error.message}`],
        warnings
      };
    }
  }

  /**
   * Generate diff between two SQL structures
   * @param {Object} oldStructure - Original structure
   * @param {Object} newStructure - Modified structure
   * @returns {Object} Diff information
   */
  diffVersions(oldStructure, newStructure) {
    try {
      const diff = {
        added: [],
        modified: [],
        deleted: [],
        summary: ''
      };

      const oldTables = new Map();
      const newTables = new Map();

      // Index tables by name
      if (oldStructure.tables) {
        oldStructure.tables.forEach(table => {
          oldTables.set(table.name, table);
        });
      }

      if (newStructure.tables) {
        newStructure.tables.forEach(table => {
          newTables.set(table.name, table);
        });
      }

      // Find added tables
      for (const [name, table] of newTables) {
        if (!oldTables.has(name)) {
          diff.added.push({ type: 'table', name, table });
        }
      }

      // Find deleted tables
      for (const [name, table] of oldTables) {
        if (!newTables.has(name)) {
          diff.deleted.push({ type: 'table', name, table });
        }
      }

      // Find modified tables
      for (const [name, newTable] of newTables) {
        const oldTable = oldTables.get(name);
        if (oldTable && newTable) {
          const tableDiff = this.diffTables(oldTable, newTable);
          if (tableDiff.hasChanges) {
            diff.modified.push({
              type: 'table',
              name,
              changes: tableDiff
            });
          }
        }
      }

      // Generate summary
      const changesCount = diff.added.length + diff.modified.length + diff.deleted.length;
      diff.summary = `${changesCount} change${changesCount !== 1 ? 's' : ''}: ${diff.added.length} added, ${diff.modified.length} modified, ${diff.deleted.length} deleted`;

      logger.info('SQL diff generated', {
        changesCount,
        added: diff.added.length,
        modified: diff.modified.length,
        deleted: diff.deleted.length
      });

      return diff;

    } catch (error) {
      logger.error('SQL diff generation error:', error);
      throw new Error(`Diff generation failed: ${error.message}`);
    }
  }

  // Private helper methods

  normalizeSQL(sql) {
    return sql
      .replace(/\r\n/g, '\n')
      .replace(/\s+/g, ' ')
      .replace(/;\s*$/g, ';')
      .trim();
  }

  convertASTToStructured(ast) {
    const structured = {
      tables: [],
      metadata: {
        dialect: 'mysql',
        version: '1.0'
      }
    };

    if (!ast.ast) {
      return structured;
    }

    // Process CREATE TABLE statements
    for (const statement of ast.ast) {
      if (statement.type === 'create' && statement.keyword === 'table') {
        const table = this.parseCreateTable(statement);
        if (table) {
          structured.tables.push(table);
        }
      }
    }

    return structured;
  }

  parseCreateTable(statement) {
    try {
      const table = {
        name: statement.table[0].table,
        columns: [],
        data: [],
        constraints: []
      };

      // Parse columns and constraints
      if (statement.create_definitions) {
        for (const def of statement.create_definitions) {
          if (def.resource === 'column') {
            const column = {
              name: def.column.column,
              type: def.definition.dataType,
              nullable: !def.definition.nullable || def.definition.nullable.value !== 'not null',
              default: def.definition.default_val,
              autoIncrement: !!def.definition.auto_increment,
              primaryKey: false,
              unique: false
            };

            // Check for constraints
            if (def.definition.unique) {
              column.unique = true;
            }

            if (def.definition.primary_key) {
              column.primaryKey = true;
            }

            table.columns.push(column);
          } else if (def.resource === 'constraint') {
            table.constraints.push({
              type: def.constraint_type,
              columns: def.definition?.column || [],
              name: def.constraint_name
            });
          }
        }
      }

      return table;

    } catch (error) {
      logger.error('Error parsing CREATE TABLE statement:', error);
      return null;
    }
  }

  generateCreateTable(table, dialect) {
    try {
      const columns = [];
      const constraints = [];

      // Generate column definitions
      for (const column of table.columns) {
        let columnDef = `\`${column.name}\` ${column.type}`;

        if (!column.nullable) {
          columnDef += ' NOT NULL';
        }

        if (column.default !== null && column.default !== undefined) {
          columnDef += ` DEFAULT ${typeof column.default === 'string' ? `'${column.default}'` : column.default}`;
        }

        if (column.autoIncrement) {
          columnDef += dialect === 'postgresql' ? ' SERIAL' : ' AUTO_INCREMENT';
        }

        if (column.unique) {
          columnDef += ' UNIQUE';
        }

        if (column.primaryKey) {
          columnDef += ' PRIMARY KEY';
        }

        columns.push(columnDef);
      }

      // Add constraints
      for (const constraint of table.constraints || []) {
        if (constraint.type === 'primary key') {
          constraints.push(`PRIMARY KEY (\`${constraint.columns.join('`, `')}\`)`);
        } else if (constraint.type === 'unique') {
          constraints.push(`UNIQUE KEY \`${constraint.name || `uk_${constraint.columns.join('_')}`}\` (\`${constraint.columns.join('`, `')}\`)`);
        } else if (constraint.type === 'foreign key') {
          constraints.push(`FOREIGN KEY (\`${constraint.columns.join('`, `')}\`) REFERENCES \`${constraint.reference_table}\`(\`${constraint.reference_columns.join('`, `')}\`)`);
        }
      }

      const allDefinitions = [...columns, ...constraints];
      const createSQL = `CREATE TABLE \`${table.name}\` (\n  ${allDefinitions.join(',\n  ')}\n)`;

      return createSQL;

    } catch (error) {
      logger.error('Error generating CREATE TABLE:', error);
      return null;
    }
  }

  generateInsertStatements(table, dialect) {
    try {
      if (!table.data || table.data.length === 0) {
        return '';
      }

      const columnNames = table.columns.map(col => `\`${col.name}\``).join(', ');
      const insertStatements = [];

      for (const row of table.data) {
        const values = table.columns.map(col => {
          const value = row[col.name];
          if (value === null || value === undefined) {
            return 'NULL';
          } else if (typeof value === 'string') {
            return `'${value.replace(/'/g, "''")}'`;
          } else if (typeof value === 'boolean') {
            return dialect === 'postgresql' ? value ? 'TRUE' : 'FALSE' : value ? '1' : '0';
          } else {
            return String(value);
          }
        });

        insertStatements.push(`INSERT INTO \`${table.name}\` (${columnNames}) VALUES (${values.join(', ')});`);
      }

      return insertStatements.join('\n');

    } catch (error) {
      logger.error('Error generating INSERT statements:', error);
      return '';
    }
  }

  diffTables(oldTable, newTable) {
    const diff = {
      hasChanges: false,
      addedColumns: [],
      deletedColumns: [],
      modifiedColumns: [],
      addedData: 0,
      deletedData: 0,
      modifiedData: 0
    };

    // Compare columns
    const oldColumns = new Map();
    const newColumns = new Map();

    oldTable.columns.forEach(col => oldColumns.set(col.name, col));
    newTable.columns.forEach(col => newColumns.set(col.name, col));

    // Added columns
    for (const [name, column] of newColumns) {
      if (!oldColumns.has(name)) {
        diff.addedColumns.push(column);
        diff.hasChanges = true;
      }
    }

    // Deleted columns
    for (const [name, column] of oldColumns) {
      if (!newColumns.has(name)) {
        diff.deletedColumns.push(column);
        diff.hasChanges = true;
      }
    }

    // Modified columns
    for (const [name, newColumn] of newColumns) {
      const oldColumn = oldColumns.get(name);
      if (oldColumn && this.columnsDiffer(oldColumn, newColumn)) {
        diff.modifiedColumns.push({
          name,
          old: oldColumn,
          new: newColumn
        });
        diff.hasChanges = true;
      }
    }

    // Compare data (simplified - just counts for now)
    const oldDataCount = oldTable.data ? oldTable.data.length : 0;
    const newDataCount = newTable.data ? newTable.data.length : 0;

    if (newDataCount > oldDataCount) {
      diff.addedData = newDataCount - oldDataCount;
      diff.hasChanges = true;
    } else if (oldDataCount > newDataCount) {
      diff.deletedData = oldDataCount - newDataCount;
      diff.hasChanges = true;
    }

    return diff;
  }

  columnsDiffer(col1, col2) {
    return (
      col1.type !== col2.type ||
      col1.nullable !== col2.nullable ||
      col1.default !== col2.default ||
      col1.autoIncrement !== col2.autoIncrement ||
      col1.primaryKey !== col2.primaryKey ||
      col1.unique !== col2.unique
    );
  }

  generateCacheKey(sql) {
    // Simple hash for caching
    let hash = 0;
    for (let i = 0; i < sql.length; i++) {
      const char = sql.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }
}

module.exports = { SQLParser };