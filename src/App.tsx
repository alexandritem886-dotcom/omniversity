import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './store/AppContext';
import { Layout } from './components/Layout';
import { AutoSync } from './components/AutoSync';
import { Icon } from './components/Icon';
import { Dashboard } from './pages/Dashboard';
import { SettingsPage } from './pages/SettingsPage';
import { applyTheme } from './lib/themes';

const AcademicsPage = lazy(() => import('./pages/AcademicsPage').then((m) => ({ default: m.AcademicsPage })));
const CoursePage = lazy(() => import('./pages/CoursePage').then((m) => ({ default: m.CoursePage })));
const BuilderPage = lazy(() => import('./pages/BuilderPage').then((m) => ({ default: m.BuilderPage })));
const UnitPage = lazy(() => import('./pages/UnitPage').then((m) => ({ default: m.UnitPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const AIPlannerPage = lazy(() => import('./pages/AIPlannerPage').then((m) => ({ default: m.AIPlannerPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const IdeasPage = lazy(() => import('./pages/IdeasPage').then((m) => ({ default: m.IdeasPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const ArchivePage = lazy(() => import('./pages/ArchivePage').then((m) => ({ default: m.ArchivePage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((m) => ({ default: m.SearchPage })));

function PageLoader() {
  return (
    <div className="page-loader">
      <Icon name="Loader2" size={22} className="spin" />
      <span>Opening…</span>
    </div>
  );
}

function NotFound() {
  return (
    <div className="page">
      <div className="panel notfound">
        <span className="notfound-mark">404</span>
        <h2>This corridor doesn’t exist yet</h2>
        <p className="muted">The page may have moved, or the link is out of date. Everything you’ve created is still safe — use the navigation or search to continue.</p>
        <a className="btn btn-primary" href="#/">
          <Icon name="LayoutDashboard" size={16} /> Back to dashboard
        </a>
      </div>
    </div>
  );
}

function Shell() {
  const { ready, dbError, data, toast } = useApp();

  useEffect(() => {
    applyTheme(data.settings.theme);
  }, [data.settings.theme]);

  if (dbError) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <span className="boot-mark">O</span>
          <h1>Omniversity couldn’t open its local database</h1>
          <p>{dbError}</p>
          <p className="muted small">
            This can happen in private browsing windows or when storage is blocked. Try a regular browser window, or allow site data for this page. Nothing has been deleted.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (typeof caches !== 'undefined') void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => undefined);
              toast('Attempting to reload…', 'info');
              window.setTimeout(() => window.location.reload(), 300);
            }}
          >
            <Icon name="RefreshCw" size={16} /> Try again
          </button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="boot-screen">
        <div className="boot-card quiet">
          <span className="boot-mark">O</span>
          <h1>Omniversity</h1>
          <p className="muted">Opening your private university…</p>
          <div className="boot-bar"><i /></div>
        </div>
      </div>
    );
  }

  return (
    <>
      <AutoSync />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/academics" element={<AcademicsPage />} />
          <Route path="/course/:id" element={<CoursePage />} />
          <Route path="/architecture" element={<BuilderPage />} />
          <Route path="/unit/:id" element={<UnitPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/planner" element={<AIPlannerPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/ideas" element={<IdeasPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/archive" element={<ArchivePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route path="/*" element={<Layout />}>
            <Route path="*" element={<Shell />} />
          </Route>
        </Routes>
      </HashRouter>
    </AppProvider>
  );
}
