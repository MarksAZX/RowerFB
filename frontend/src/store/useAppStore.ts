import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// Types
interface User {
  id: string;
  email: string;
  created_at: string;
  updated_at?: string;
}

interface Session {
  id: string;
  token: string;
  originalFilename: string;
  tablesCount: number;
  createdAt: string;
  updatedAt: string;
}

interface Notification {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number;
  timestamp: Date;
}

interface AppState {
  // Authentication
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  // Current Session
  currentSession: Session | null;
  sessionId: string | null;

  // UI State
  sidebarOpen: boolean;
  theme: 'light' | 'dark';
  language: string;

  // Notifications
  notifications: Notification[];

  // Actions
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  login: (user: User, token: string) => void;
  logout: () => void;
  setLoading: (loading: boolean) => void;

  // Session management
  setCurrentSession: (session: Session | null) => void;
  setSessionId: (sessionId: string | null) => void;

  // UI actions
  setSidebarOpen: (open: boolean) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setLanguage: (language: string) => void;

  // Notification actions
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  // Utility actions
  reset: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,

      currentSession: null,
      sessionId: null,

      sidebarOpen: true,
      theme: 'light',
      language: 'en',

      notifications: [],

      // Authentication actions
      setUser: (user) => {
        set({ user, isAuthenticated: !!user });
      },

      setToken: (token) => {
        set({ token });
        // Set token for axios default headers
        if (typeof window !== 'undefined') {
          if (token) {
            localStorage.setItem('auth_token', token);
          } else {
            localStorage.removeItem('auth_token');
          }
        }
      },

      login: (user, token) => {
        set({
          user,
          token,
          isAuthenticated: true,
          isLoading: false
        });

        // Store token
        if (typeof window !== 'undefined') {
          localStorage.setItem('auth_token', token);
        }

        // Add success notification
        get().addNotification({
          type: 'success',
          title: 'Login successful',
          message: `Welcome back, ${user.email}!`
        });
      },

      logout: () => {
        const { user } = get();
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          currentSession: null,
          sessionId: null
        });

        // Clear stored token
        if (typeof window !== 'undefined') {
          localStorage.removeItem('auth_token');
        }

        // Add notification
        get().addNotification({
          type: 'info',
          title: 'Logged out',
          message: user ? `Goodbye, ${user.email}!` : 'You have been logged out.'
        });
      },

      setLoading: (loading) => {
        set({ isLoading: loading });
      },

      // Session management actions
      setCurrentSession: (session) => {
        set({ currentSession: session });
      },

      setSessionId: (sessionId) => {
        set({ sessionId });
      },

      // UI actions
      setSidebarOpen: (open) => {
        set({ sidebarOpen: open });
      },

      setTheme: (theme) => {
        set({ theme });
        // Apply theme to document
        if (typeof window !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark');
        }
      },

      setLanguage: (language) => {
        set({ language });
      },

      // Notification actions
      addNotification: (notification) => {
        const id = Math.random().toString(36).substr(2, 9);
        const newNotification: Notification = {
          id,
          timestamp: new Date(),
          duration: 5000,
          ...notification
        };

        set((state) => ({
          notifications: [...state.notifications, newNotification]
        }));

        // Auto-remove notification after duration
        if (newNotification.duration && newNotification.duration > 0) {
          setTimeout(() => {
            get().removeNotification(id);
          }, newNotification.duration);
        }
      },

      removeNotification: (id) => {
        set((state) => ({
          notifications: state.notifications.filter(n => n.id !== id)
        }));
      },

      clearNotifications: () => {
        set({ notifications: [] });
      },

      // Utility actions
      reset: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
          currentSession: null,
          sessionId: null,
          notifications: []
        });

        // Clear stored data
        if (typeof window !== 'undefined') {
          localStorage.removeItem('auth_token');
        }
      }
    }),
    {
      name: 'sql-editor-app-store',
      storage: createJSONStorage(() => {
        if (typeof window !== 'undefined') {
          return localStorage;
        }
        // Return dummy storage for SSR
        return {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {}
        };
      }),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        theme: state.theme,
        language: state.language,
        sidebarOpen: state.sidebarOpen
      })
    }
  )
);

// Selectors
export const useAuth = () => {
  const store = useAppStore();
  return {
    user: store.user,
    token: store.token,
    isAuthenticated: store.isAuthenticated,
    isLoading: store.isLoading,
    login: store.login,
    logout: store.logout,
    setLoading: store.setLoading
  };
};

export const useSession = () => {
  const store = useAppStore();
  return {
    currentSession: store.currentSession,
    sessionId: store.sessionId,
    setCurrentSession: store.setCurrentSession,
    setSessionId: store.setSessionId
  };
};

export const useUI = () => {
  const store = useAppStore();
  return {
    sidebarOpen: store.sidebarOpen,
    theme: store.theme,
    language: store.language,
    setSidebarOpen: store.setSidebarOpen,
    setTheme: store.setTheme,
    setLanguage: store.setLanguage
  };
};

export const useNotifications = () => {
  const store = useAppStore();
  return {
    notifications: store.notifications,
    addNotification: store.addNotification,
    removeNotification: store.removeNotification,
    clearNotifications: store.clearNotifications
  };
};

// Initialize theme on app start
if (typeof window !== 'undefined') {
  const storedTheme = localStorage.getItem('sql-editor-app-store');
  if (storedTheme) {
    try {
      const parsed = JSON.parse(storedTheme);
      if (parsed.state?.theme === 'dark') {
        document.documentElement.classList.add('dark');
      }
    } catch (error) {
      console.error('Failed to parse stored theme:', error);
    }
  }
}