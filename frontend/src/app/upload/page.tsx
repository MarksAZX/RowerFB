import React, { useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/store/useAppStore';
import Dashboard from '@/components/layout/Dashboard';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import {
  CloudArrowUpIcon,
  DocumentIcon,
  XMarkIcon,
  CheckCircleIcon
} from '@heroicons/react/24/outline';

export default function UploadPage() {
  const router = useRouter();
  const { user, addNotification } = useAppStore();
  const { setCurrentSession, setSessionId } = useSession();

  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState<{
    sessionId: string;
    sessionToken: string;
    originalFilename: string;
    tablesCount: number;
  } | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files);
    const sqlFile = droppedFiles.find(file =>
      file.name.toLowerCase().endsWith('.sql')
    );

    if (sqlFile) {
      handleFileSelect(sqlFile);
    } else {
      addNotification({
        type: 'error',
        title: 'Invalid file',
        message: 'Please upload a .sql file'
      });
    }
  }, [addNotification]);

  const handleFileSelect = (selectedFile: File) => {
    // Validate file
    if (!selectedFile.name.toLowerCase().endsWith('.sql')) {
      addNotification({
        type: 'error',
        title: 'Invalid file type',
        message: 'Please upload a .sql file'
      });
      return;
    }

    // Check file size (10MB limit)
    if (selectedFile.size > 10 * 1024 * 1024) {
      addNotification({
        type: 'error',
        title: 'File too large',
        message: 'File size must be less than 10MB'
      });
      return;
    }

    setFile(selectedFile);
    setUploadedFile(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      handleFileSelect(selectedFile);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('sqlFile', file);

      // Add auth token if available
      const token = localStorage.getItem('auth_token');
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const xhr = new XMLHttpRequest();

      // Track upload progress
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const progress = Math.round((e.loaded / e.total) * 100);
          setUploadProgress(progress);
        }
      });

      return new Promise((resolve, reject) => {
        xhr.onload = () => {
          setIsUploading(false);

          if (xhr.status === 201) {
            const result = JSON.parse(xhr.responseText);
            if (result.success) {
              setUploadedFile({
                sessionId: result.data.sessionId,
                sessionToken: result.data.sessionToken,
                originalFilename: result.data.originalFilename,
                tablesCount: result.data.tablesCount
              });

              // Update session state
              setCurrentSession({
                id: result.data.sessionId,
                token: result.data.sessionToken,
                originalFilename: result.data.originalFilename,
                tablesCount: result.data.tablesCount,
                createdAt: result.data.uploadedAt,
                updatedAt: result.data.uploadedAt
              });
              setSessionId(result.data.sessionId);

              // Store session for persistence
              sessionStorage.setItem('currentSessionId', result.data.sessionId);

              addNotification({
                type: 'success',
                title: 'Upload successful',
                message: `Successfully uploaded "${result.data.originalFilename}" with ${result.data.tablesCount} tables`
              });

              resolve(result);
            } else {
              addNotification({
                type: 'error',
                title: 'Upload failed',
                message: result.error || 'Failed to upload file'
              });
              reject(new Error(result.error));
            }
          } else {
            const error = JSON.parse(xhr.responseText);
            addNotification({
              type: 'error',
              title: 'Upload failed',
              message: error.error || 'Failed to upload file'
            });
            reject(new Error(error.error));
          }
        };

        xhr.onerror = () => {
          setIsUploading(false);
          addNotification({
            type: 'error',
            title: 'Upload failed',
            message: 'Network error occurred'
          });
          reject(new Error('Network error'));
        };

        xhr.open('POST', '/api/upload');

        // Set headers
        Object.entries(headers).forEach(([key, value]) => {
          xhr.setRequestHeader(key, value);
        });

        xhr.send(formData);
      });
    } catch (error) {
      setIsUploading(false);
      console.error('Upload error:', error);
    }
  };

  const handleReset = () => {
    setFile(null);
    setUploadedFile(null);
    setUploadProgress(0);
  };

  const handleViewTables = () => {
    if (uploadedFile) {
      router.push('/tables');
    }
  };

  return (
    <Dashboard>
      <div className="max-w-4xl mx-auto p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            Upload SQL File
          </h1>
          <p className="mt-2 text-gray-600">
            Upload a .sql file to start editing your database schema and data.
          </p>
        </div>

        {!uploadedFile ? (
          <div className="space-y-6">
            {/* Upload Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`
                relative border-2 border-dashed rounded-lg p-12 text-center transition-colors
                ${isDragging
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-300 hover:border-gray-400'
                }
                ${isUploading ? 'pointer-events-none opacity-50' : ''}
              `}
            >
              <input
                type="file"
                accept=".sql"
                onChange={handleFileInputChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                disabled={isUploading}
              />

              {!file ? (
                <div className="space-y-4">
                  <CloudArrowUpIcon className="mx-auto h-12 w-12 text-gray-400" />
                  <div>
                    <p className="text-lg font-medium text-gray-900">
                      Drop your SQL file here, or click to browse
                    </p>
                    <p className="text-sm text-gray-500 mt-1">
                      Supports .sql files up to 10MB
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <DocumentIcon className="mx-auto h-12 w-12 text-primary-500" />
                  <div>
                    <p className="text-lg font-medium text-gray-900">
                      {file.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      {(file.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleReset();
                    }}
                    className="text-red-600 hover:text-red-800 text-sm font-medium"
                  >
                    Remove file
                  </button>
                </div>
              )}
            </div>

            {/* Upload Progress */}
            {isUploading && (
              <div className="bg-white p-6 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">
                    Uploading file...
                  </span>
                  <span className="text-sm text-gray-500">
                    {uploadProgress}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-primary-600 h-2 rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Upload Button */}
            {file && !isUploading && (
              <div className="flex justify-center">
                <button
                  onClick={handleUpload}
                  className="btn-primary px-8 py-3"
                >
                  Upload and Parse SQL File
                </button>
              </div>
            )}

            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
              <h3 className="text-sm font-medium text-blue-900 mb-2">
                Supported SQL Features:
              </h3>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• CREATE TABLE statements</li>
                <li>• Column definitions with data types</li>
                <li>• INSERT statements with data</li>
                <li>• Primary and foreign key constraints</li>
                <li>• MySQL, PostgreSQL, and SQLite dialects</li>
              </ul>
            </div>
          </div>
        ) : (
          {/* Success State */}
          <div className="text-center space-y-6">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full">
              <CheckCircleIcon className="h-8 w-8 text-green-600" />
            </div>

            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                Upload Successful!
              </h2>
              <p className="mt-2 text-gray-600">
                Successfully uploaded "{uploadedFile.originalFilename}" with{' '}
                {uploadedFile.tablesCount} tables.
              </p>
            </div>

            <div className="flex justify-center space-x-4">
              <button
                onClick={handleViewTables}
                className="btn-primary"
              >
                View Tables
              </button>
              <button
                onClick={handleReset}
                className="btn-secondary"
              >
                Upload Another File
              </button>
            </div>
          </div>
        )}
      </div>
    </Dashboard>
  );
}