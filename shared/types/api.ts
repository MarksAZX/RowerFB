// API Response Types

export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  details?: any;
  timestamp?: string;
}

export interface APIError {
  success: false;
  error: string;
  details?: any;
  stack?: string;
  timestamp?: string;
}

// Authentication Types
export interface User {
  id: string;
  email: string;
  created_at: string;
  updated_at?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

// Session Types
export interface Session {
  id: string;
  user_id?: string;
  token: string;
  original_filename: string;
  created_at: string;
  updated_at: string;
}

export interface UploadResponse {
  sessionId: string;
  sessionToken: string;
  originalFilename: string;
  fileSize: number;
  tablesCount: number;
  structure: any;
  validation: ValidationResult;
  uploadedAt: string;
}

// File Upload Types
export interface UploadRequest {
  sqlFile: File;
}

export interface ContentUploadRequest {
  sqlContent: string;
  filename?: string;
}

export interface UploadStatus {
  sessionId: string;
  originalFilename: string;
  tablesCount: number;
  createdAt: string;
  updatedAt: string;
  hasData: boolean;
}

// Table Management Types
export interface CreateTableRequest {
  name: string;
  columns: Column[];
  data?: Record<string, any>[];
}

export interface UpdateTableRequest {
  renameTo?: string;
  columns?: Column[];
  data?: Record<string, any>[];
  addRow?: Record<string, any>;
  updateRow?: {
    rowIndex: number;
    rowData: Record<string, any>;
  };
  deleteRow?: number;
}

export interface TableListResponse {
  tables: Table[];
  sessionId: string;
  totalTables: number;
  updatedAt: string;
}

export interface TableResponse {
  table: Table;
  data: Record<string, any>[];
  pagination: PaginationInfo;
}

export interface TableSchemaResponse {
  table: Table;
  sessionId: string;
}

// Column Management Types
export interface AddColumnRequest {
  name: string;
  type: string;
  nullable?: boolean;
  default?: any;
  autoIncrement?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
}

// Version Control Types
export interface CreateVersionRequest {
  sessionId: string;
  changesSummary?: string;
}

export interface VersionListResponse {
  versions: Version[];
  sessionId: string;
  totalVersions: number;
}

export interface VersionResponse {
  version: Version & {
    structure: SQLStructure;
  };
}

export interface DiffResponse {
  version1: Pick<Version, 'id' | 'versionNumber' | 'changesSummary' | 'createdAt'>;
  version2: Pick<Version, 'id' | 'versionNumber' | 'changesSummary' | 'createdAt'>;
  diff: DiffResult;
}

export interface RestoreVersionRequest {
  sessionId: string;
  versionId: string;
}

export interface AutoSaveRequest {
  sessionId: string;
  changesSummary?: string;
}

export interface VersionStats {
  sessionId: string;
  totalVersions: number;
  latestVersionNumber: number;
  totalSizeBytes: number;
  totalSizeHuman: string;
  totalTables: number;
  totalRows: number;
  averageVersionSize: number;
  firstVersionAt: string | null;
  latestVersionAt: string | null;
}

// Export Types
export interface ExportRequest {
  sessionId: string;
  dialect?: SQLDialect;
  options?: Partial<ExportOptions>;
  filename?: string;
}

export interface ExportPreviewRequest {
  sessionId: string;
  dialect?: SQLDialect;
  options?: Partial<ExportOptions>;
}

export interface ExportPreviewResponse {
  sessionId: string;
  dialect: SQLDialect;
  sqlContent: string;
  isTruncated: boolean;
  fullSize: number;
  previewSize: number;
  tablesCount: number;
  options: ExportOptions;
  generatedAt: string;
}

export interface JSONExportRequest {
  sessionId: string;
  format?: 'compact' | 'pretty';
}

export interface ExportOptionsResponse {
  supportedDialects: Array<{
    value: SQLDialect;
    label: string;
    description: string;
  }>;
  exportOptions: Record<string, {
    type: string;
    default: any;
    description: string;
    options?: Array<{ value: string; label: string }>;
  }>;
  formats: Record<string, {
    label: string;
    description: string;
    mimeType: string;
  }>;
}

// Database Connection Types
export interface DatabaseConnectRequest {
  type: 'mysql' | 'postgresql';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl?: boolean;
}

export interface DatabaseConnectResponse {
  connectionId: string;
  type: 'mysql' | 'postgresql';
  host: string;
  port: number;
  database: string;
  connectedAt: string;
}

export interface ExternalTableResponse {
  name: string;
  description?: string;
  estimatedRows?: number;
  columnCount?: number;
}

export interface ExternalTablesResponse {
  tables: ExternalTableResponse[];
  connectionId: string;
  type: 'mysql' | 'postgresql';
  retrievedAt: string;
}

export interface ExternalTableResponse {
  table: {
    name: string;
    columns: Column[];
    rowCount: number;
    sampleData: Record<string, any>[];
  };
  connectionId: string;
  type: 'mysql' | 'postgresql';
  retrievedAt: string;
}

export interface CustomQueryRequest {
  connectionId: string;
  query: string;
  limit?: number;
}

export interface CustomQueryResponse {
  rows: Record<string, any>[];
  rowCount: number;
  executionTime: number;
  query: string;
  connectionId: string;
  type: 'mysql' | 'postgresql';
  executedAt: string;
}

export interface DatabaseConnectionsResponse {
  connections: Array<{
    id: string;
    type: 'mysql' | 'postgresql';
    host: string;
    port: number;
    database: string;
    createdAt: string;
    lastUsed: string;
  }>;
  totalConnections: number;
}

// WebSocket Events Types
export interface JoinSessionEvent {
  sessionId: string;
}

export interface LeaveSessionEvent {
  sessionId: string;
}

export interface UserJoinedEvent {
  userId: string;
  timestamp: string;
}

export interface UserLeftEvent {
  userId: string;
  timestamp: string;
}

export interface TableChangeEvent {
  sessionId: string;
  tableName: string;
  change: any;
  userId: string;
  timestamp: string;
}

export interface CellChangeEvent {
  sessionId: string;
  tableName: string;
  rowId: string;
  column: string;
  value: any;
  userId: string;
  timestamp: string;
}

export interface CursorPositionEvent {
  sessionId: string;
  tableName: string;
  position: {
    row: number;
    column: number;
  };
  userId: string;
  timestamp: string;
}

export interface UserTypingEvent {
  sessionId: string;
  tableName: string;
  isTyping: boolean;
  userId: string;
  timestamp: string;
}

// Health Check
export interface HealthResponse {
  status: 'OK' | 'ERROR';
  timestamp: string;
  uptime?: number;
  version?: string;
}

// Pagination Query Parameters
export interface PaginationQuery {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// Re-export from sql.ts for convenience
export {
  SQLDialect,
  Column,
  Table,
  Constraint,
  SQLStructure,
  ExportOptions,
  Version,
  DiffResult,
  PaginationInfo,
  DatabaseConfig,
  DatabaseConnection,
  ValidationResult,
  ImportResult,
  ExportResult,
  SchemaInfo,
  SearchOptions,
  FilterOptions,
  SortOptions,
  BatchOperation,
  BatchResult
} from './sql';