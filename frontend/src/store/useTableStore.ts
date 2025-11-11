import { create } from 'zustand';
import { useAppStore } from './useAppStore';

// Types
interface Column {
  name: string;
  type: string;
  nullable: boolean;
  default?: any;
  autoIncrement?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
}

interface Table {
  name: string;
  columns: Column[];
  data?: Record<string, any>[];
  constraints?: any[];
  rowCount?: number;
  columnCount?: number;
  hasData?: boolean;
  lastModified?: string;
}

interface PaginationInfo {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

interface TableState {
  // Tables data
  tables: Table[];
  activeTable: string | null;
  tableData: Record<string, any>[];
  tableSchema: Table | null;

  // Pagination and filtering
  pagination: PaginationInfo;
  searchQuery: string;
  sortBy: string | null;
  sortOrder: 'asc' | 'desc';

  // Loading states
  isLoading: boolean;
  isLoadingData: boolean;
  isSaving: boolean;

  // Error state
  error: string | null;

  // Actions
  setTables: (tables: Table[]) => void;
  setActiveTable: (tableName: string | null) => void;
  setTableData: (data: Record<string, any>[]) => void;
  setTableSchema: (schema: Table | null) => void;
  setPagination: (pagination: Partial<PaginationInfo>) => void;
  setSearchQuery: (query: string) => void;
  setSorting: (sortBy: string | null, sortOrder: 'asc' | 'desc') => void;

  // Data operations
  loadTables: () => Promise<void>;
  loadTableData: (tableName: string, options?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) => Promise<void>;
  loadTableSchema: (tableName: string) => Promise<void>;

  // Table modifications
  createTable: (tableData: {
    name: string;
    columns: Column[];
    data?: Record<string, any>[];
  }) => Promise<void>;
  updateTable: (tableName: string, updates: {
    renameTo?: string;
    columns?: Column[];
    data?: Record<string, any>[];
    addRow?: Record<string, any>;
    updateRow?: { rowIndex: number; rowData: Record<string, any> };
    deleteRow?: number;
  }) => Promise<void>;
  deleteTable: (tableName: string) => Promise<void>;

  // Column operations
  addColumn: (tableName: string, column: Column) => Promise<void>;
  removeColumn: (tableName: string, columnName: string) => Promise<void>;

  // Row operations
  addRow: (tableName: string, rowData: Record<string, any>) => Promise<void>;
  updateRow: (tableName: string, rowIndex: number, rowData: Record<string, any>) => Promise<void>;
  deleteRow: (tableName: string, rowIndex: number) => Promise<void>;

  // Utility actions
  clearError: () => void;
  reset: () => void;
}

export const useTableStore = create<TableState>((set, get) => ({
  // Initial state
  tables: [],
  activeTable: null,
  tableData: [],
  tableSchema: null,

  pagination: {
    page: 1,
    limit: 100,
    totalCount: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false
  },

  searchQuery: '',
  sortBy: null,
  sortOrder: 'asc',

  isLoading: false,
  isLoadingData: false,
  isSaving: false,
  error: null,

  // Setter actions
  setTables: (tables) => set({ tables }),
  setActiveTable: (tableName) => set({ activeTable: tableName }),
  setTableData: (data) => set({ tableData: data }),
  setTableSchema: (schema) => set({ tableSchema: schema }),
  setPagination: (pagination) => set((state) => ({
    pagination: { ...state.pagination, ...pagination }
  })),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSorting: (sortBy, sortOrder) => set({ sortBy, sortOrder }),

  // Load tables from API
  loadTables: async () => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isLoading: true, error: null });

    try {
      const response = await fetch(`/api/tables?sessionId=${sessionId}`, {
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load tables: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        set({ tables: result.data.tables });
      } else {
        throw new Error(result.error || 'Failed to load tables');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to load tables',
        message: errorMessage
      });
    } finally {
      set({ isLoading: false });
    }
  },

  // Load table data
  loadTableData: async (tableName, options = {}) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isLoadingData: true, error: null });

    try {
      const params = new URLSearchParams({
        sessionId,
        ...options
      });

      const response = await fetch(`/api/tables/${tableName}?${params}`, {
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load table data: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        set({
          tableData: result.data.data,
          pagination: result.data.pagination,
          activeTable: tableName
        });
      } else {
        throw new Error(result.error || 'Failed to load table data');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to load table data',
        message: errorMessage
      });
    } finally {
      set({ isLoadingData: false });
    }
  },

  // Load table schema
  loadTableSchema: async (tableName) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    try {
      const response = await fetch(`/api/tables/${tableName}/schema?sessionId=${sessionId}`, {
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load table schema: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        set({ tableSchema: result.data.table });
      } else {
        throw new Error(result.error || 'Failed to load table schema');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to load table schema',
        message: errorMessage
      });
    }
  },

  // Create new table
  createTable: async (tableData) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isSaving: true, error: null });

    try {
      const response = await fetch('/api/tables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        },
        body: JSON.stringify({
          sessionId,
          ...tableData
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to create table: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        // Refresh tables list
        await get().loadTables();

        useAppStore.getState().addNotification({
          type: 'success',
          title: 'Table created',
          message: `Table "${tableData.name}" has been created successfully.`
        });
      } else {
        throw new Error(result.error || 'Failed to create table');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to create table',
        message: errorMessage
      });
    } finally {
      set({ isSaving: false });
    }
  },

  // Update table
  updateTable: async (tableName, updates) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isSaving: true, error: null });

    try {
      const response = await fetch(`/api/tables/${tableName}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        },
        body: JSON.stringify({
          sessionId,
          ...updates
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to update table: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        // Refresh data
        if (get().activeTable === tableName) {
          await get().loadTableData(tableName, {
            page: get().pagination.page,
            limit: get().pagination.limit,
            search: get().searchQuery,
            sortBy: get().sortBy,
            sortOrder: get().sortOrder
          });
        }
        await get().loadTables();

        useAppStore.getState().addNotification({
          type: 'success',
          title: 'Table updated',
          message: `Table "${tableName}" has been updated successfully.`
        });
      } else {
        throw new Error(result.error || 'Failed to update table');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to update table',
        message: errorMessage
      });
    } finally {
      set({ isSaving: false });
    }
  },

  // Delete table
  deleteTable: async (tableName) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isSaving: true, error: null });

    try {
      const response = await fetch(`/api/tables/${tableName}?sessionId=${sessionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to delete table: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        // Clear active table if it was deleted
        if (get().activeTable === tableName) {
          set({ activeTable: null, tableData: [], tableSchema: null });
        }

        // Refresh tables list
        await get().loadTables();

        useAppStore.getState().addNotification({
          type: 'success',
          title: 'Table deleted',
          message: `Table "${tableName}" has been deleted successfully.`
        });
      } else {
        throw new Error(result.error || 'Failed to delete table');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to delete table',
        message: errorMessage
      });
    } finally {
      set({ isSaving: false });
    }
  },

  // Add column
  addColumn: async (tableName, column) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isSaving: true, error: null });

    try {
      const response = await fetch(`/api/tables/${tableName}/columns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        },
        body: JSON.stringify({
          sessionId,
          ...column
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to add column: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        // Refresh data
        if (get().activeTable === tableName) {
          await get().loadTableSchema(tableName);
          await get().loadTableData(tableName, {
            page: get().pagination.page,
            limit: get().pagination.limit
          });
        }

        useAppStore.getState().addNotification({
          type: 'success',
          title: 'Column added',
          message: `Column "${column.name}" has been added to table "${tableName}".`
        });
      } else {
        throw new Error(result.error || 'Failed to add column');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to add column',
        message: errorMessage
      });
    } finally {
      set({ isSaving: false });
    }
  },

  // Remove column
  removeColumn: async (tableName, columnName) => {
    const { sessionId } = useAppStore.getState();
    if (!sessionId) {
      set({ error: 'No active session' });
      return;
    }

    set({ isSaving: true, error: null });

    try {
      const response = await fetch(`/api/tables/${tableName}/columns/${columnName}?sessionId=${sessionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to remove column: ${response.statusText}`);
      }

      const result = await response.json();
      if (result.success) {
        // Refresh data
        if (get().activeTable === tableName) {
          await get().loadTableSchema(tableName);
          await get().loadTableData(tableName, {
            page: get().pagination.page,
            limit: get().pagination.limit
          });
        }

        useAppStore.getState().addNotification({
          type: 'success',
          title: 'Column removed',
          message: `Column "${columnName}" has been removed from table "${tableName}".`
        });
      } else {
        throw new Error(result.error || 'Failed to remove column');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      set({ error: errorMessage });
      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Failed to remove column',
        message: errorMessage
      });
    } finally {
      set({ isSaving: false });
    }
  },

  // Add row
  addRow: async (tableName, rowData) => {
    await get().updateTable(tableName, { addRow: rowData });
  },

  // Update row
  updateRow: async (tableName, rowIndex, rowData) => {
    await get().updateTable(tableName, { updateRow: { rowIndex, rowData } });
  },

  // Delete row
  deleteRow: async (tableName, rowIndex) => {
    await get().updateTable(tableName, { deleteRow: rowIndex });
  },

  // Utility actions
  clearError: () => set({ error: null }),

  reset: () => set({
    tables: [],
    activeTable: null,
    tableData: [],
    tableSchema: null,
    pagination: {
      page: 1,
      limit: 100,
      totalCount: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false
    },
    searchQuery: '',
    sortBy: null,
    sortOrder: 'asc',
    isLoading: false,
    isLoadingData: false,
    isSaving: false,
    error: null
  })
}));

// Selectors
export const useTables = () => {
  const store = useTableStore();
  return {
    tables: store.tables,
    isLoading: store.isLoading,
    error: store.error,
    loadTables: store.loadTables,
    createTable: store.createTable,
    deleteTable: store.deleteTable,
    clearError: store.clearError
  };
};

export const useActiveTable = () => {
  const store = useTableStore();
  return {
    activeTable: store.activeTable,
    tableData: store.tableData,
    tableSchema: store.tableSchema,
    pagination: store.pagination,
    searchQuery: store.searchQuery,
    sortBy: store.sortBy,
    sortOrder: store.sortOrder,
    isLoadingData: store.isLoadingData,
    isSaving: store.isSaving,
    error: store.error,
    setActiveTable: store.setActiveTable,
    loadTableData: store.loadTableData,
    loadTableSchema: store.loadTableSchema,
    setPagination: store.setPagination,
    setSearchQuery: store.setSearchQuery,
    setSorting: store.setSorting,
    updateTable: store.updateTable,
    addColumn: store.addColumn,
    removeColumn: store.removeColumn,
    addRow: store.addRow,
    updateRow: store.updateRow,
    deleteRow: store.deleteRow,
    clearError: store.clearError
  };
};