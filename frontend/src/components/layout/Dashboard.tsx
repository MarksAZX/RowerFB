import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth, useNotifications } from '@/store/useAppStore';
import { useCollaboration } from '@/store/useCollaborationStore';
import Header from './Header';
import Sidebar from './Sidebar';
import NotificationCenter from '../common/NotificationCenter';
import LoadingSpinner from '../common/LoadingSpinner';

interface DashboardProps {
  children: React.ReactNode;
}

const Dashboard: React.FC<DashboardProps> = ({ children }) => {
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAuth();
  const { notifications, removeNotification } = useNotifications();
  const { isConnected, activeCollaborators } = useCollaboration();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    // Redirect to login if not authenticated
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  // Initialize collaboration when session is available
  useEffect(() => {
    if (isAuthenticated && typeof window !== 'undefined') {
      const sessionId = sessionStorage.getItem('currentSessionId');
      if (sessionId) {
        // Connect to collaboration session if available
        // This will be implemented when we have session management
      }
    }
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null; // Will redirect to login
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <Header
        user={user}
        sidebarOpen={sidebarOpen}
        onSidebarToggle={() => setSidebarOpen(!sidebarOpen)}
        isConnected={isConnected}
        activeCollaborators={activeCollaborators.length}
      />

      <div className="flex h-screen pt-16">
        {/* Sidebar */}
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Main Content */}
        <main className={`flex-1 overflow-hidden transition-all duration-300 ${
          sidebarOpen ? 'ml-64' : 'ml-0'
        }`}>
          <div className="h-full overflow-y-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Notification Container */}
      <NotificationCenter
        notifications={notifications}
        onClose={removeNotification}
      />
    </div>
  );
};

export default Dashboard;