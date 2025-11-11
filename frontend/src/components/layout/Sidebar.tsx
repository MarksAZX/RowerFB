import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTables } from '@/store/useTableStore';
import { useSession } from '@/store/useAppStore';
import {
  FolderIcon,
  DocumentIcon,
  PlusIcon,
  UploadIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  ChartBarIcon,
  UserGroupIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ open, onClose }) => {
  const router = useRouter();
  const { tables, isLoading } = useTables();
  const { currentSession } = useSession();
  const [tableSearch, setTableSearch] = useState('');
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());

  // Filter tables based on search
  const filteredTables = tables.filter(table =>
    table.name.toLowerCase().includes(tableSearch.toLowerCase())
  );

  const toggleTableExpansion = (tableName: string) => {
    const newExpanded = new Set(expandedTables);
    if (newExpanded.has(tableName)) {
      newExpanded.delete(tableName);
    } else {
      newExpanded.add(tableName);
    }
    setExpandedTables(newExpanded);
  };

  const navigation = [
    {
      name: 'Upload',
      href: '/upload',
      icon: UploadIcon,
      current: router.pathname === '/upload'
    },
    {
      name: 'Tables',
      href: '/tables',
      icon: FolderIcon,
      current: router.pathname === '/tables'
    },
    {
      name: 'Versions',
      href: '/versions',
      icon: ClockIcon,
      current: router.pathname === '/versions'
    },
    {
      name: 'Export',
      href: '/export',
      icon: ArrowDownTrayIcon,
      current: router.pathname === '/export'
    },
    {
      name: 'Database',
      href: '/database',
      icon: ChartBarIcon,
      current: router.pathname === '/database'
    },
    {
      name: 'Collaboration',
      href: '/collaboration',
      icon: UserGroupIcon,
      current: router.pathname === '/collaboration'
    }
  ];

  return (
    <>
      {/* Mobile sidebar overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          onClick={onClose}
        >
          <div className="absolute inset-0 bg-gray-600 opacity-75" />
        </div>
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg transform transition-transform duration-300 ease-in-out
        lg:translate-x-0 lg:static lg:inset-0
        ${open ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              SQL Editor
            </h2>
            <button
              onClick={onClose}
              className="lg:hidden p-2 rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>

          {/* Current Session Info */}
          {currentSession && (
            <div className="p-4 bg-gray-50 border-b border-gray-200">
              <div className="text-sm font-medium text-gray-900 truncate">
                {currentSession.originalFilename}
              </div>
              <div className="text-xs text-gray-500">
                {currentSession.tablesCount} tables
              </div>
            </div>
          )}

          {/* Main Navigation */}
          <nav className="flex-1 px-2 py-4 space-y-1">
            {navigation.map((item) => {
              const isActive = item.current;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`
                    group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-colors
                    ${isActive
                      ? 'bg-primary-100 text-primary-700 border-r-2 border-primary-600'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }
                  `}
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      onClose();
                    }
                  }}
                >
                  <item.icon
                    className={`
                      mr-3 h-5 w-5 flex-shrink-0
                      ${isActive ? 'text-primary-500' : 'text-gray-400 group-hover:text-gray-500'}
                    `}
                  />
                  {item.name}
                </Link>
              );
            })}
          </nav>

          {/* Tables Section */}
          {currentSession && (
            <div className="border-t border-gray-200">
              <div className="px-3 py-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Tables
                  </h3>
                  <Link
                    href="/tables/new"
                    className="p-1 rounded text-gray-400 hover:text-gray-600"
                    title="Add new table"
                  >
                    <PlusIcon className="h-4 w-4" />
                  </Link>
                </div>

                {/* Table Search */}
                <div className="mt-2">
                  <input
                    type="text"
                    placeholder="Search tables..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              {/* Tables List */}
              <div className="px-2 pb-2 max-h-64 overflow-y-auto">
                {isLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"></div>
                  </div>
                ) : filteredTables.length === 0 ? (
                  <div className="text-xs text-gray-500 text-center py-4">
                    {tableSearch ? 'No tables found' : 'No tables uploaded yet'}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredTables.map((table) => (
                      <div key={table.name}>
                        <button
                          onClick={() => toggleTableExpansion(table.name)}
                          className="w-full flex items-center px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-100 rounded transition-colors"
                        >
                          <DocumentIcon className="h-3 w-3 mr-2 text-gray-400" />
                          <span className="truncate flex-1 text-left">
                            {table.name}
                          </span>
                          {table.rowCount !== undefined && (
                            <span className="text-gray-400 ml-2">
                              ({table.rowCount})
                            </span>
                          )}
                        </button>

                        {/* Table details when expanded */}
                        {expandedTables.has(table.name) && (
                          <div className="ml-6 mt-1 p-2 bg-gray-50 rounded text-xs text-gray-600">
                            <div>Columns: {table.columnCount || 0}</div>
                            <div>Rows: {table.rowCount || 0}</div>
                            {table.hasData && (
                              <div className="mt-1">
                                <Link
                                  href={`/tables/${table.name}`}
                                  className="text-primary-600 hover:text-primary-800"
                                >
                                  View Data →
                                </Link>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="border-t border-gray-200 p-4">
            <div className="text-xs text-gray-500 text-center">
              SQL Editor v1.0.0
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;