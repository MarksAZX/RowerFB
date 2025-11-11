import React from 'react';
import { useAuth } from '@/store/useAppStore';
import { useCollaboration } from '@/store/useCollaborationStore';
import { useCollaborationPanel } from '@/store/useCollaborationStore';
import {
  MenuIcon,
  XIcon,
  UserCircleIcon,
  CogIcon,
  ArrowRightOnRectangleIcon,
  WifiIcon,
  UserGroupIcon
} from '@heroicons/react/24/outline';

interface HeaderProps {
  user: any;
  sidebarOpen: boolean;
  onSidebarToggle: () => void;
  isConnected: boolean;
  activeCollaborators: number;
}

const Header: React.FC<HeaderProps> = ({
  user,
  sidebarOpen,
  onSidebarToggle,
  isConnected,
  activeCollaborators
}) => {
  const { logout } = useAuth();
  const { setShowCollaborationPanel } = useCollaborationPanel();
  const [showUserMenu, setShowUserMenu] = React.useState(false);

  const handleLogout = () => {
    logout();
    setShowUserMenu(false);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-gray-200">
      <div className="flex items-center justify-between h-16 px-4 sm:px-6">
        {/* Left side - Logo and sidebar toggle */}
        <div className="flex items-center">
          <button
            onClick={onSidebarToggle}
            className="p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500"
          >
            {sidebarOpen ? (
              <XIcon className="h-6 w-6" />
            ) : (
              <MenuIcon className="h-6 w-6" />
            )}
          </button>

          <div className="ml-4 flex items-center">
            <div className="text-xl font-bold text-gradient">
              SQL Editor
            </div>
          </div>
        </div>

        {/* Center - Collaboration status */}
        <div className="flex items-center space-x-4">
          {activeCollaborators > 0 && (
            <button
              onClick={() => setShowCollaborationPanel(true)}
              className="flex items-center space-x-2 px-3 py-1.5 bg-primary-50 text-primary-700 rounded-md hover:bg-primary-100 transition-colors"
            >
              <UserGroupIcon className="h-4 w-4" />
              <span className="text-sm font-medium">
                {activeCollaborators} {activeCollaborators === 1 ? 'collaborator' : 'collaborators'}
              </span>
            </button>
          )}

          <div className="flex items-center space-x-2">
            <div className={`h-2 w-2 rounded-full ${
              isConnected ? 'bg-green-500' : 'bg-gray-400'
            }`} />
            <span className="text-sm text-gray-600">
              {isConnected ? 'Connected' : 'Offline'}
            </span>
            <WifiIcon className={`h-4 w-4 ${
              isConnected ? 'text-primary-600' : 'text-gray-400'
            }`} />
          </div>
        </div>

        {/* Right side - User menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center space-x-3 p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500"
          >
            <UserCircleIcon className="h-8 w-8" />
            <span className="hidden sm:block text-sm font-medium">
              {user?.email}
            </span>
          </button>

          {/* User dropdown menu */}
          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none">
              <div className="py-1">
                <div className="px-4 py-2 text-sm text-gray-700 border-b border-gray-200">
                  <div className="font-medium">{user?.email}</div>
                  <div className="text-gray-500">Free Plan</div>
                </div>

                <button
                  className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  <CogIcon className="h-4 w-4 mr-3" />
                  Settings
                </button>

                <button
                  onClick={handleLogout}
                  className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  <ArrowRightOnRectangleIcon className="h-4 w-4 mr-3" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Close dropdown when clicking outside */}
      {showUserMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowUserMenu(false)}
        />
      )}
    </header>
  );
};

export default Header;