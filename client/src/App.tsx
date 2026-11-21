import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { SchoolYearProvider } from '@/lib/school-year-context';
import { ThemeProvider } from '@/lib/theme-context';
import { RemindersProvider } from '@/lib/reminders-context';
import { MenuPrefProvider } from '@/lib/menu-preferences';
import { NotesPrefProvider } from '@/lib/notes-preferences';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import HomePage from '@/pages/HomePage';
import DashboardPage from '@/pages/DashboardPage';
import ClassesPage from '@/pages/ClassesPage';
import StudentsPage from '@/pages/StudentsPage';
import PlansPage from '@/pages/PlansPage';
import SchedulePage from '@/pages/SchedulePage';
import JournalPage from '@/pages/JournalPage';
import ObservationsPage from '@/pages/ObservationsPage';
import AbsencesPage from '@/pages/AbsencesPage';
import HomeworkPage from '@/pages/HomeworkPage';
import TrackingPage from '@/pages/TrackingPage';
import ScheduleExceptionsPage from '@/pages/ScheduleExceptionsPage';
import NotesPage from '@/pages/NotesPage';
import CarnetPage from '@/pages/CarnetPage';
import InterviewPage from '@/pages/InterviewPage';
import SharesPage from '@/pages/SharesPage';
import SettingsPage from '@/pages/SettingsPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <img src="/Yxoria_Plan.png" alt="Yxoria Plan" className="h-24 w-auto object-contain animate-pulse sm:h-28" />
        <p className="text-slate-400">Chargement...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <img src="/Yxoria_Plan.png" alt="Yxoria Plan" className="h-24 w-auto object-contain animate-pulse sm:h-28" />
        <p className="text-slate-400">Chargement...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={
        <ProtectedRoute><DashboardPage /></ProtectedRoute>
      } />
      <Route path="/home" element={
        <ProtectedRoute><HomePage /></ProtectedRoute>
      } />
      <Route path="/classes" element={
        <ProtectedRoute><ClassesPage /></ProtectedRoute>
      } />
      <Route path="/students" element={
        <ProtectedRoute><StudentsPage /></ProtectedRoute>
      } />
      <Route path="/plans" element={
        <ProtectedRoute><PlansPage /></ProtectedRoute>
      } />
      <Route path="/schedules" element={
        <ProtectedRoute><SchedulePage /></ProtectedRoute>
      } />
      <Route path="/journal" element={
        <ProtectedRoute><JournalPage /></ProtectedRoute>
      } />
      <Route path="/observations" element={
        <ProtectedRoute><ObservationsPage /></ProtectedRoute>
      } />
      <Route path="/absences" element={
        <ProtectedRoute><AbsencesPage /></ProtectedRoute>
      } />
      <Route path="/devoirs" element={
        <ProtectedRoute><HomeworkPage /></ProtectedRoute>
      } />
      <Route path="/suivi" element={
        <ProtectedRoute><TrackingPage /></ProtectedRoute>
      } />
      <Route path="/exceptions" element={
        <ProtectedRoute><ScheduleExceptionsPage /></ProtectedRoute>
      } />
      <Route path="/notes" element={
        <ProtectedRoute><NotesPage /></ProtectedRoute>
      } />
      <Route path="/carnet" element={
        <ProtectedRoute><CarnetPage /></ProtectedRoute>
      } />
      <Route path="/entretien" element={
        <ProtectedRoute><InterviewPage /></ProtectedRoute>
      } />
      <Route path="/partages" element={
        <ProtectedRoute><SharesPage /></ProtectedRoute>
      } />
      <Route path="/parametres" element={
        <ProtectedRoute><SettingsPage /></ProtectedRoute>
      } />
      <Route path="/login" element={
        <PublicOnlyRoute><LoginPage /></PublicOnlyRoute>
      } />
      <Route path="/register" element={
        <PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>
      } />
      <Route path="/forgot-password" element={
        <PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute>
      } />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <BrowserRouter>
          <SchoolYearProvider>
            <MenuPrefProvider>
              <NotesPrefProvider>
                <RemindersProvider>
                  <AppRoutes />
                </RemindersProvider>
              </NotesPrefProvider>
            </MenuPrefProvider>
          </SchoolYearProvider>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
