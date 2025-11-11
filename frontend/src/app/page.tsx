import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/store/useAppStore';
import Dashboard from '@/components/layout/Dashboard';
import LoginForm from '@/components/auth/LoginForm';

export default function HomePage() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // If authenticated but no session, redirect to upload
    if (isAuthenticated) {
      router.push('/upload');
    }
  }, [isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  return (
    <Dashboard>
      <div className="p-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">
            Welcome to SQL Editor
          </h1>
          <p className="text-gray-600 mb-8">
            Upload a SQL file to get started, or create a new database schema.
          </p>
          <div className="space-x-4">
            <button
              onClick={() => router.push('/upload')}
              className="btn-primary"
            >
              Upload SQL File
            </button>
            <button
              onClick={() => router.push('/tables/new')}
              className="btn-secondary"
            >
              Create New Table
            </button>
          </div>
        </div>
      </div>
    </Dashboard>
  );
}