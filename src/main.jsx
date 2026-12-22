import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppProvider, useApp, SLUG_TO_MODULE } from './store/AppContext';
import Layout from './components/Layout';
import LoginPage, { MfaSetupGate } from './pages/LoginPage';
import InvitePage from './pages/InvitePage';
import ModuleListPage from './pages/ModuleListPage';
import RecordDetailPage from './pages/RecordDetailPage';
import ActivitiesPage from './pages/ActivitiesPage';
import DashboardPage from './pages/DashboardPage';
import SearchPage from './pages/SearchPage';
import SettingsPage from './pages/settings/SettingsPage';
import { Spinner } from './components/common';
import './styles.css';

function Protected({ children }) {
  const { user, meta, loading } = useApp();
  if (loading) return <div className="center full"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mfaSetupRequired) return <MfaSetupGate />;
  if (!meta) return <div className="center full"><Spinner /></div>;
  return children;
}

function Shortcuts() {
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        document.getElementById('global-search')?.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  return null;
}

function ModuleRoute({ detail }) {
  const { slug } = useParams();
  const m = SLUG_TO_MODULE[slug];
  if (!m) return <Navigate to="/contacts" replace />;
  return detail ? <RecordDetailPage /> : <ModuleListPage key={m} module={m} />;
}

function App() {
  return (
    <BrowserRouter>
      <Shortcuts />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route index element={<Navigate to="/contacts" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/activities" element={<ActivitiesPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/settings/*" element={<SettingsPage />} />
          <Route path="/:slug" element={<ModuleRoute />} />
          <Route path="/:slug/:id" element={<ModuleRoute detail />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <AppProvider>
    <App />
  </AppProvider>
);

// Installable app (Add to Home screen) — production builds only
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
