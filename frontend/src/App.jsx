import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute, { getHomeRouteForRole } from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

import StudentDashboard from './pages/student/StudentDashboard';
import ChatAssistantPage from './pages/student/ChatAssistantPage';
import StudyMaterialsPage from './pages/student/StudyMaterialsPage';
import StudentTestsPage from './pages/student/StudentTestsPage';
import TakeTestPage from './pages/student/TakeTestPage';
import TestResultPage from './pages/student/TestResultPage';
import StudentFeesPage from './pages/student/StudentFeesPage';
import NotificationsPage from './pages/student/NotificationsPage';

import FacultyDashboard from './pages/faculty/FacultyDashboard';
import FacultyDocumentsPage from './pages/faculty/FacultyDocumentsPage';
import FacultySubjectsPage from './pages/faculty/FacultySubjectsPage';
import FacultyTestsPage from './pages/faculty/FacultyTestsPage';
import CreateTestPage from './pages/faculty/CreateTestPage';
import FacultyAnalyticsPage from './pages/faculty/FacultyAnalyticsPage';

import StaffDashboard from './pages/staff/StaffDashboard';
import StaffDocumentsPage from './pages/staff/StaffDocumentsPage';
import StaffFeesPage from './pages/staff/StaffFeesPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomeRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Student Routes */}
            <Route
              path="/student/dashboard"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/chat"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <ChatAssistantPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/materials"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudyMaterialsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/tests"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentTestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/tests/:testId/take"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <TakeTestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/tests/:testId/result"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <TestResultPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/fees"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentFeesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/notifications"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />

            {/* Faculty Routes */}
            <Route
              path="/faculty/dashboard"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <FacultyDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/documents"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <FacultyDocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/subjects"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <FacultySubjectsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/tests"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <FacultyTestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/tests/new"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <CreateTestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/tests/:testId/edit"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <CreateTestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/analytics"
              element={
                <ProtectedRoute allowedRoles={['faculty']}>
                  <FacultyAnalyticsPage />
                </ProtectedRoute>
              }
            />

            {/* College Staff Routes */}
            <Route
              path="/staff/dashboard"
              element={
                <ProtectedRoute allowedRoles={['staff']}>
                  <StaffDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/documents"
              element={
                <ProtectedRoute allowedRoles={['staff']}>
                  <StaffDocumentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/fees"
              element={
                <ProtectedRoute allowedRoles={['staff']}>
                  <StaffFeesPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
