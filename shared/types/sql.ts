// SQL Data Types

export type SQLDialect = 'mysql' | 'postgresql' | 'sqlite';

export interface Column {
  name: string;
  type: string;
  nullable: boolean;
  default?: any;
  autoIncrement?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  length?: number;
  precision?: number;
  scale?: number;
}

export interface Table {
  name: string;
  columns: Column[];
  data?: Record<string, any>[];
  constraints?: Constraint[];
  rowCount?: number;
  columnCount?: number;
  hasData?: boolean;
  lastModified?: string;
}

export interface Constraint {
  type: 'primary key' | 'unique' | 'foreign key' | 'check';
  name?: string;
  columns: string[];
  referenceTable?: string;
  referenceColumns?: string[];
  onDelete?: 'cascade' | 'set null' | 'restrict';
  onUpdate?: 'cascade' | 'set null' | 'restrict';
}

export interface SQLStructure {
  tables: Table[];
  metadata?: {
    dialect: SQLDialect;
    version: string;
    created?: string;
    modified?: string;
  };
}

// Export Options
export interface ExportOptions {
  includeDrop: boolean;
  includeData: boolean;
  format: 'compact' | 'pretty';
  dialect: SQLDialect;
}

// Version Control Types
export interface Version {
  id: string;
  sessionId: string;
  versionNumber: number;
  changesSummary: string;
  createdAt: string;
  tablesCount: number;
  hasData: boolean;
}

export interface DiffChange {
  type: 'added' | 'modified' | 'deleted';
  itemType: 'table' | 'column' | 'row' | 'constraint';
  name: string;
  oldData?: any;
  newData?: any;
  path?: string[];
}

export interface DiffResult {
  added: DiffChange[];
  modified: DiffChange[];
  deleted: DiffChange[];
  summary: string;
}

// Data Types
export type DataType =
  | 'int' | 'integer' | 'bigint' | 'smallint' | 'tinyint'
  | 'decimal' | 'numeric' | 'float' | 'double' | 'real'
  | 'char' | 'varchar' | 'text' | 'longtext' | 'mediumtext' | 'tinytext'
  | 'date' | 'datetime' | 'timestamp' | 'time' | 'year'
  | 'boolean' | 'bool' | 'json' | 'enum' | 'set'
  | 'binary' | 'varbinary' | 'blob' | 'longblob';

// Cell Value Types
export type CellValue =
  | string
  | number
  | boolean
  | null
  | Date
  | object;

// Row Data
export interface RowData {
  [key: string]: CellValue;
}

// Pagination
export interface PaginationInfo {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

// Table Operations
export type TableOperationType =
  | 'create-table'
  | 'rename-table'
  | 'delete-table'
  | 'add-column'
  | 'modify-column'
  | 'drop-column'
  | 'insert-row'
  | 'update-row'
  | 'delete-row';

export interface TableOperation {
  type: TableOperationType;
  tableName: string;
  data?: any;
  timestamp: string;
  userId?: string;
}

// Database Connection Types
export interface DatabaseConfig {
  type: 'mysql' | 'postgresql';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl?: boolean;
}

export interface DatabaseConnection {
  id: string;
  type: DatabaseConfig['type'];
  host: string;
  port: number;
  database: string;
  connectedAt: string;
}

// SQL Query Types
export interface QueryResult {
  rows: Record<string, any>[];
  rowCount: number;
  executionTime: number;
  query: string;
}

// Validation Types
export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: string[];
}

// Import/Export Types
export interface ImportResult {
  success: boolean;
  tablesCount: number;
  errorsCount: number;
  warningsCount: number;
  errors: string[];
  warnings: string[];
}

export interface ExportResult {
  filename: string;
  size: number;
  dialect: SQLDialect;
  options: ExportOptions;
  downloadedAt: string;
}

// Schema Information
export interface SchemaInfo {
  tableName: string;
  columns: ColumnInfo[];
  indexes: IndexInfo[];
  foreignKeys: ForeignKeyInfo[];
  rowCount: number;
  dataSize: number;
}

export interface ColumnInfo extends Column {
  ordinalPosition: number;
  isNullable: boolean;
  characterMaximumLength?: number;
  numericPrecision?: number;
  numericScale?: number;
}

export interface IndexInfo {
  name: string;
  columns: string[];
  isUnique: boolean;
  isPrimary: boolean;
}

export interface ForeignKeyInfo {
  name: string;
  column: string;
  referencedTable: string;
  referencedColumn: string;
  onDelete: string;
  onUpdate: string;
}

// Search and Filter Types
export interface SearchOptions {
  query: string;
  columns?: string[];
  caseSensitive?: boolean;
  wholeWord?: boolean;
  regex?: boolean;
}

export interface FilterOptions {
  column: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'in' | 'not-in';
  value: any;
}

export interface SortOptions {
  column: string;
  direction: 'asc' | 'desc';
}

// Batch Operations
export interface BatchOperation {
  type: 'insert' | 'update' | 'delete';
  tableName: string;
  data?: Record<string, any>[];
  condition?: string;
  values?: Record<string, any>;
}

export interface BatchResult {
  success: boolean;
  affectedRows: number;
  errors: string[];
  duration: number;
}