import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { useAppStore } from './useAppStore';

// Types
interface User {
  id: string;
  email?: string;
  isOnline: boolean;
  lastSeen: Date;
  cursor?: {
    tableName: string;
    position: { row: number; column: number };
  };
  isTyping?: {
    tableName: string;
    isTyping: boolean;
  };
}

interface ChangeEvent {
  tableName: string;
  type: 'cell-change' | 'row-change' | 'column-change' | 'table-change';
  data: any;
  userId: string;
  timestamp: Date;
}

interface CollaborationState {
  // Socket connection
  socket: Socket | null;
  isConnected: boolean;
  isConnecting: boolean;

  // Session collaboration
  sessionId: string | null;
  collaborators: User[];
  activeCollaborators: User[];

  // Real-time changes
  pendingChanges: ChangeEvent[];
  changeHistory: ChangeEvent[];

  // UI state
  showCollaborationPanel: boolean;

  // Actions
  connect: (sessionId: string) => Promise<void>;
  disconnect: () => void;
  joinSession: (sessionId: string) => void;
  leaveSession: (sessionId: string) => void;

  // Change broadcasting
  broadcastChange: (change: Omit<ChangeEvent, 'userId' | 'timestamp'>) => void;
  broadcastCellChange: (tableName: string, rowId: string, column: string, value: any) => void;
  broadcastTableChange: (tableName: string, change: any) => void;
  broadcastCursorPosition: (tableName: string, position: { row: number; column: number }) => void;
  broadcastTyping: (tableName: string, isTyping: boolean) => void;

  // Collaborator management
  addCollaborator: (user: User) => void;
  removeCollaborator: (userId: string) => void;
  updateCollaborator: (userId: string, updates: Partial<User>) => void;

  // UI actions
  setShowCollaborationPanel: (show: boolean) => void;

  // Utility actions
  clearChangeHistory: () => void;
  reset: () => void;
}

export const useCollaborationStore = create<CollaborationState>((set, get) => ({
  // Initial state
  socket: null,
  isConnected: false,
  isConnecting: false,

  sessionId: null,
  collaborators: [],
  activeCollaborators: [],

  pendingChanges: [],
  changeHistory: [],

  showCollaborationPanel: false,

  // Connect to WebSocket server
  connect: async (sessionId) => {
    const { token } = useAppStore.getState();
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

    set({ isConnecting: true });

    try {
      const socket = io(wsUrl, {
        auth: {
          token
        },
        transports: ['websocket', 'polling']
      });

      // Connection events
      socket.on('connect', () => {
        console.log('Connected to WebSocket server');
        set({
          isConnected: true,
          isConnecting: false,
          socket,
          sessionId
        });

        // Join the session room
        socket.emit('join-session', sessionId);
      });

      socket.on('disconnect', () => {
        console.log('Disconnected from WebSocket server');
        set({
          isConnected: false,
          isConnecting: false,
          socket: null
        });
      });

      socket.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        set({
          isConnecting: false,
          isConnected: false
        });

        useAppStore.getState().addNotification({
          type: 'error',
          title: 'Connection failed',
          message: 'Failed to connect to collaboration server'
        });
      });

      // Collaboration events
      socket.on('user-joined', (data) => {
        console.log('User joined session:', data);
        const { collaborators } = get();
        const existingUser = collaborators.find(u => u.id === data.userId);

        if (!existingUser) {
          const newUser: User = {
            id: data.userId,
            email: data.userEmail,
            isOnline: true,
            lastSeen: new Date(data.timestamp)
          };

          set((state) => ({
            collaborators: [...state.collaborators, newUser],
            activeCollaborators: [...state.activeCollaborators, newUser]
          }));

          useAppStore.getState().addNotification({
            type: 'info',
            title: 'User joined',
            message: `${newUser.email || 'A user'} joined the session`,
            duration: 3000
          });
        }
      });

      socket.on('user-left', (data) => {
        console.log('User left session:', data);
        get().removeCollaborator(data.userId);

        useAppStore.getState().addNotification({
          type: 'info',
          title: 'User left',
          message: 'A user left the session',
          duration: 3000
        });
      });

      // Change events
      socket.on('table-change', (data) => {
        console.log('Received table change:', data);
        const change: ChangeEvent = {
          tableName: data.tableName,
          type: 'table-change',
          data: data.change,
          userId: data.userId,
          timestamp: new Date(data.timestamp)
        };

        set((state) => ({
          changeHistory: [...state.changeHistory.slice(-99), change] // Keep last 100 changes
        }));

        // Trigger table refresh if it's the active table
        const { activeTable } = get();
        if (activeTable === data.tableName && data.userId !== get().socket?.id) {
          // Import here to avoid circular dependency
          const { useTableStore } = require('./useTableStore');
          useTableStore.getState().loadTableData(data.tableName);
        }
      });

      socket.on('cell-change', (data) => {
        console.log('Received cell change:', data);
        const change: ChangeEvent = {
          tableName: data.tableName,
          type: 'cell-change',
          data: { rowId: data.rowId, column: data.column, value: data.value },
          userId: data.userId,
          timestamp: new Date(data.timestamp)
        };

        set((state) => ({
          changeHistory: [...state.changeHistory.slice(-99), change]
        }));
      });

      socket.on('cursor-position', (data) => {
        console.log('Received cursor position:', data);
        get().updateCollaborator(data.userId, {
          cursor: {
            tableName: data.tableName,
            position: data.position
          }
        });
      });

      socket.on('user-typing', (data) => {
        console.log('Received typing indicator:', data);
        get().updateCollaborator(data.userId, {
          isTyping: {
            tableName: data.tableName,
            isTyping: data.isTyping
          }
        });
      });

    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
      set({ isConnecting: false });

      useAppStore.getState().addNotification({
        type: 'error',
        title: 'Connection failed',
        message: 'Failed to connect to collaboration server'
      });
    }
  },

  // Disconnect from WebSocket server
  disconnect: () => {
    const { socket, sessionId } = get();
    if (socket) {
      if (sessionId) {
        socket.emit('leave-session', sessionId);
      }
      socket.disconnect();
    }

    set({
      socket: null,
      isConnected: false,
      isConnecting: false,
      sessionId: null,
      collaborators: [],
      activeCollaborators: []
    });
  },

  // Join session
  joinSession: (sessionId) => {
    const { socket } = get();
    if (socket && isConnected) {
      socket.emit('join-session', sessionId);
      set({ sessionId });
    }
  },

  // Leave session
  leaveSession: (sessionId) => {
    const { socket } = get();
    if (socket) {
      socket.emit('leave-session', sessionId);
    }

    set({
      sessionId: null,
      collaborators: [],
      activeCollaborators: []
    });
  },

  // Broadcast change
  broadcastChange: (change) => {
    const { socket, sessionId } = get();
    if (socket && isConnected && sessionId) {
      const fullChange: ChangeEvent = {
        ...change,
        userId: socket.id!,
        timestamp: new Date()
      };

      socket.emit('table-change', {
        sessionId,
        tableName: change.tableName,
        change: change.data
      });

      set((state) => ({
        pendingChanges: state.pendingChanges.filter(c => c !== change),
        changeHistory: [...state.changeHistory.slice(-99), fullChange]
      }));
    }
  },

  // Broadcast cell change
  broadcastCellChange: (tableName, rowId, column, value) => {
    const { socket, sessionId } = get();
    if (socket && isConnected && sessionId) {
      socket.emit('cell-change', {
        sessionId,
        tableName,
        rowId,
        column,
        value
      });

      const change: ChangeEvent = {
        tableName,
        type: 'cell-change',
        data: { rowId, column, value },
        userId: socket.id!,
        timestamp: new Date()
      };

      set((state) => ({
        changeHistory: [...state.changeHistory.slice(-99), change]
      }));
    }
  },

  // Broadcast table change
  broadcastTableChange: (tableName, change) => {
    get().broadcastChange({
      tableName,
      type: 'table-change',
      data: change
    });
  },

  // Broadcast cursor position
  broadcastCursorPosition: (tableName, position) => {
    const { socket, sessionId } = get();
    if (socket && isConnected && sessionId) {
      socket.emit('cursor-position', {
        sessionId,
        tableName,
        position
      });
    }
  },

  // Broadcast typing indicator
  broadcastTyping: (tableName, isTyping) => {
    const { socket, sessionId } = get();
    if (socket && isConnected && sessionId) {
      socket.emit('user-typing', {
        sessionId,
        tableName,
        isTyping
      });
    }
  },

  // Add collaborator
  addCollaborator: (user) => {
    set((state) => {
      const existingIndex = state.collaborators.findIndex(u => u.id === user.id);
      const newCollaborators = [...state.collaborators];

      if (existingIndex >= 0) {
        newCollaborators[existingIndex] = { ...user, isOnline: true };
      } else {
        newCollaborators.push(user);
      }

      return {
        collaborators: newCollaborators,
        activeCollaborators: newCollaborators.filter(u => u.isOnline)
      };
    });
  },

  // Remove collaborator
  removeCollaborator: (userId) => {
    set((state) => ({
      collaborators: state.collaborators.map(u =>
        u.id === userId ? { ...u, isOnline: false, lastSeen: new Date() } : u
      ),
      activeCollaborators: state.activeCollaborators.filter(u => u.id !== userId)
    }));
  },

  // Update collaborator
  updateCollaborator: (userId, updates) => {
    set((state) => ({
      collaborators: state.collaborators.map(u =>
        u.id === userId ? { ...u, ...updates } : u
      ),
      activeCollaborators: state.activeCollaborators.map(u =>
        u.id === userId ? { ...u, ...updates } : u
      )
    }));
  },

  // UI actions
  setShowCollaborationPanel: (show) => {
    set({ showCollaborationPanel: show });
  },

  // Utility actions
  clearChangeHistory: () => {
    set({ changeHistory: [] });
  },

  reset: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
    }

    set({
      socket: null,
      isConnected: false,
      isConnecting: false,
      sessionId: null,
      collaborators: [],
      activeCollaborators: [],
      pendingChanges: [],
      changeHistory: [],
      showCollaborationPanel: false
    });
  }
}));

// Selectors
export const useCollaboration = () => {
  const store = useCollaborationStore();
  return {
    socket: store.socket,
    isConnected: store.isConnected,
    isConnecting: store.isConnecting,
    sessionId: store.sessionId,
    collaborators: store.collaborators,
    activeCollaborators: store.activeCollaborators,
    pendingChanges: store.pendingChanges,
    changeHistory: store.changeHistory,
    showCollaborationPanel: store.showCollaborationPanel,
    connect: store.connect,
    disconnect: store.disconnect,
    joinSession: store.joinSession,
    leaveSession: store.leaveSession,
    broadcastChange: store.broadcastChange,
    broadcastCellChange: store.broadcastCellChange,
    broadcastTableChange: store.broadcastTableChange,
    broadcastCursorPosition: store.broadcastCursorPosition,
    broadcastTyping: store.broadcastTyping,
    setShowCollaborationPanel: store.setShowCollaborationPanel,
    clearChangeHistory: store.clearChangeHistory
  };
};

export const useCollaborators = () => {
  const { collaborators, activeCollaborators } = useCollaborationStore();
  return {
    collaborators,
    activeCollaborators,
    onlineCount: activeCollaborators.length,
    totalCount: collaborators.length
  };
};