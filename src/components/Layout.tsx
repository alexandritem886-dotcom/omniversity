import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { Icon } from './Icon';
import { Modal } from './ui';
import { TaskForm, EventForm } from './CoreForms';
import { CourseForm } from './AcademicForms';
import { EntryForm } from './EntryForm';
import { UnitEditor } from './UnitEditor';
import { buildSearchIndex, searchItems, type SearchItem } from '../lib/search';
import { childrenOf, rootUnits, buildNotifications } from '../lib/selectors';
import { initials } from '../lib/utils';
import { themeMeta } from '../lib/themes';
import { useOnlineStatus } from '../lib/connectivity';
import { DragonLayer } from './DragonLayer';

const CORE_NAV = [
  { to: '/', label: 'Dashboard', icon: 'LayoutDashboard', end: true },
  { to: '/academics', label: 'Courses & Grades', icon: 'GraduationCap' },
  { to: '/calendar', label: 'Calendar', icon: 'CalendarDays' },
  { to: '/planner', label: 'AI Lecture Planner', icon: 'Bot' },
  { to: '/tasks', label: 'Tasks', icon: 'ListTodo', badge: 'tasks' },
  { to: '/projects', label: 'Project Manager', icon: 'FolderKanban' },
  { to: '/ideas', label: 'Idea Vault', icon: 'Lightbulb' },
  { to: '/analytics', label: 'Progress Analytics', icon: 'BarChart3' },
  { to: '/archive', label: 'Digital Archive', icon: 'Archive' },
];

const QUICK_LINKS: SearchItem[] = [
  { id: 'q-dashboard', kind: 'Go to', title: 'Dashboard', subtitle: 'Your daily command centre', route: '/', icon: 'LayoutDashboard', keywords: 'home today overview', updatedAt: '' },
  { id: 'q-academics', kind: 'Go to', title: 'Courses & Grades', subtitle: 'Courses, assignments, exams, grades, pathways', route: '/academics', icon: 'GraduationCap', keywords: 'university study transcript', updatedAt: '' },
  { id: 'q-calendar', kind: 'Go to', title: 'Calendar', subtitle: 'Events, study blocks and deadlines', route: '/calendar', icon: 'CalendarDays', keywords: 'schedule month agenda', updatedAt: '' },
  { id: 'q-planner', kind: 'Go to', title: 'AI Lecture Planner', subtitle: 'Let your personal AI build a lecture timetable', route: '/planner', icon: 'Bot', keywords: 'ai schedule lectures timetable timetable study planner assistant', updatedAt: '' },
  { id: 'q-tasks', kind: 'Go to', title: 'Tasks', subtitle: 'Everything to do, prioritised', route: '/tasks', icon: 'ListTodo', keywords: 'todo checklist', updatedAt: '' },
  { id: 'q-projects', kind: 'Go to', title: 'Project Manager', subtitle: 'Every project across Omniversity', route: '/projects', icon: 'FolderKanban', keywords: 'milestones builds', updatedAt: '' },
  { id: 'q-ideas', kind: 'Go to', title: 'Idea Vault', subtitle: 'Capture sparks before they vanish', route: '/ideas', icon: 'Lightbulb', keywords: 'ideas thoughts', updatedAt: '' },
  { id: 'q-analytics', kind: 'Go to', title: 'Progress Analytics', subtitle: 'Academic progress, grades and rhythm', route: '/analytics', icon: 'BarChart3', keywords: 'stats progress grades streak', updatedAt: '' },
  { id: 'q-archive', kind: 'Go to', title: 'Personal Digital Archive', subtitle: 'Files, documents and records', route: '/archive', icon: 'Archive', keywords: 'files documents upload', updatedAt: '' },
  { id: 'q-builder', kind: 'Go to', title: 'University Builder', subtitle: 'Create faculties, departments, tools and modules', route: '/architecture', icon: 'Layers', keywords: 'architecture faculties departments custom modules new', updatedAt: '' },
  { id: 'q-settings', kind: 'Go to', title: 'Settings & Sync', subtitle: 'Themes, private cloud sync, backups', route: '/settings', icon: 'Settings', keywords: 'theme cloud backup export import privacy', updatedAt: '' },
];

export function Layout() {
  const { data, toasts, dismissToast, shuffleTheme } = useApp();
  const online = useOnlineStatus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [courseOpen, setCourseOpen] = useState(false);
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    setPaletteOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openTasks = data.tasks.filter((t) => t.status === 'todo').length;
  const unread = buildNotifications(data).length;
  const roots = rootUnits(data.units);
  const faculties = roots.filter((u) => u.type === 'faculty');
  const independents = roots.filter((u) => u.type !== 'faculty');
  const theme = themeMeta(data.settings.theme);

  return (
    <div className="app-shell">
      <DragonLayer />
      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="brand">
          <Link to="/" className="brand-link" aria-label="Omniversity home">
            <span className="brand-mark">
              <span>O</span>
            </span>
            <span className="brand-copy">
              <strong>{data.settings.universityName || 'Omniversity'}</strong>
              <small>A private university for everything</small>
            </span>
          </Link>
          <button className="icon-btn sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
            <Icon name="X" size={18} />
          </button>
        </div>

        <nav className="side-scroll" aria-label="Main navigation">
          <div className="side-section">
            <span className="side-label">Workspace</span>
            {CORE_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
                {item.badge === 'tasks' && openTasks > 0 && <span className="side-badge">{openTasks}</span>}
              </NavLink>
            ))}
          </div>

          <div className="side-section">
            <div className="side-label-row">
              <span className="side-label">Faculties & departments</span>
              <Link to="/architecture" className="side-mini-btn" title="Create or reorganise units">
                <Icon name="Plus" size={14} />
              </Link>
            </div>
            {faculties.map((fac) => {
              const kids = childrenOf(data.units, fac.id);
              return (
                <div key={fac.id} className="side-faculty">
                  <NavLink to={`/unit/${fac.id}`} className={({ isActive }) => `side-faculty-head ${isActive ? 'active' : ''}`}>
                    <span className="side-faculty-icon" style={{ color: fac.color }}>
                      <Icon name={fac.icon} size={15} />
                    </span>
                    <span>{fac.name}</span>
                  </NavLink>
                  {kids.map((kid) => (
                    <SideUnitLink key={kid.id} unit={kid} depth={1} />
                  ))}
                </div>
              );
            })}
            {independents.length > 0 && (
              <div className="side-faculty">
                <span className="side-faculty-head static">
                  <span className="side-faculty-icon">
                    <Icon name="Sparkles" size={15} />
                  </span>
                  <span>Independent units</span>
                </span>
                {independents.map((u) => (
                  <SideUnitLink key={u.id} unit={u} depth={1} />
                ))}
              </div>
            )}
            <Link to="/architecture" className="side-link builder-link">
              <Icon name="Layers" size={18} />
              <span>University Builder</span>
              <span className="side-badge soft">{data.units.length}</span>
            </Link>
          </div>
        </nav>

        <div className="side-footer">
          <div className="side-quote">
            <span className="eyebrow">Tools</span>
            <Link to="/search" className="side-link slim">
              <Icon name="Search" size={17} /> <span>Search everything</span>
            </Link>
            <Link to="/notifications" className="side-link slim">
              <Icon name="Bell" size={17} /> <span>Notifications</span>
              {unread > 0 && <span className="side-badge">{unread}</span>}
            </Link>
            <Link to="/settings" className="side-link slim">
              <Icon name="Settings" size={17} /> <span>Settings & Sync</span>
            </Link>
          </div>
        </div>
      </aside>

      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button className="icon-btn mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Icon name="Menu" size={21} />
          </button>
          <button className="search-trigger" onClick={() => setPaletteOpen(true)}>
            <Icon name="Search" size={17} />
            <span className="search-trigger-text">Search everything…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-actions">
            <button className="btn btn-primary btn-sm quick-add-btn" onClick={() => setQuickOpen(true)}>
              <Icon name="Plus" size={16} /> <span>Quick add</span>
            </button>
            <button className="icon-btn theme-shuffle" onClick={() => void shuffleTheme()} title={`Shuffle theme — now: ${theme.label}`} aria-label="Shuffle colour theme">
              <Icon name="Shuffle" size={18} />
            </button>
            <Link to="/notifications" className="icon-btn bell-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
              <Icon name="Bell" size={18} />
              {unread > 0 && <span className="bell-dot">{unread > 9 ? '9+' : unread}</span>}
            </Link>
            <Link to="/settings" className="avatar" title="Open settings">
              {initials(data.settings.userName || 'Scholar')}
            </Link>
          </div>
        </header>

        {!online && (
          <div className="offline-banner" role="status">
            <Icon name="WifiOff" size={15} />
            <span>No internet connection. Omniversity keeps working and saves everything on this device — it will reconnect by itself when you are back online.</span>
          </div>
        )}

        <main className="main-content">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <QuickAddModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onPick={(kind) => {
          setQuickOpen(false);
          if (kind === 'task') setTaskOpen(true);
          if (kind === 'event') setEventOpen(true);
          if (kind === 'course') setCourseOpen(true);
          if (kind === 'idea') setIdeaOpen(true);
          if (kind === 'project') setProjectOpen(true);
          if (kind === 'unit') setUnitOpen(true);
          if (kind === 'builder') navigate('/architecture');
          if (kind === 'archive') navigate('/archive');
          if (kind === 'planner') navigate('/planner');
        }}
      />

      <TaskForm open={taskOpen} onClose={() => setTaskOpen(false)} />
      <EventForm open={eventOpen} onClose={() => setEventOpen(false)} />
      <CourseForm open={courseOpen} onClose={() => setCourseOpen(false)} onCreated={(c) => navigate(`/course/${c.id}`)} />
      <EntryForm open={ideaOpen} onClose={() => setIdeaOpen(false)} mode="global-idea" />
      <EntryForm open={projectOpen} onClose={() => setProjectOpen(false)} mode="global-project" />
      <UnitEditor open={unitOpen} onClose={() => setUnitOpen(false)} onCreated={(u) => navigate(`/unit/${u.id}`)} />

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <Icon name={t.tone === 'danger' ? 'CircleAlert' : t.tone === 'info' ? 'Info' : 'CheckCircle2'} size={17} />
            <span>{t.text}</span>
            <button className="icon-btn subtle" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
              <Icon name="X" size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function SideUnitLink({ unit, depth }: { unit: { id: string; name: string; icon: string; color: string; type: string }; depth: number }) {
  return (
    <NavLink to={`/unit/${unit.id}`} className={({ isActive }) => `side-unit-link ${isActive ? 'active' : ''}`} style={{ paddingLeft: 12 + depth * 10 }}>
      <span className="side-unit-dot" style={{ background: unit.color }} />
      <span className="side-unit-name">{unit.name}</span>
    </NavLink>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(() => buildSearchIndex(data), [data]);
  const quickUnits = useMemo<SearchItem[]>(
    () =>
      data.units
        .filter((u) => !u.parentId)
        .map((u) => ({
          id: `q-unit-${u.id}`,
          kind: u.type === 'faculty' ? 'Faculty' : 'Unit',
          title: u.name,
          subtitle: u.description,
          route: `/unit/${u.id}`,
          icon: u.icon,
          keywords: '',
          updatedAt: u.updatedAt,
        })),
    [data.units],
  );

  const results = useMemo(() => {
    if (!query.trim()) return [...QUICK_LINKS, ...quickUnits];
    return searchItems(index, query, 40);
  }, [query, index, quickUnits]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const go = (item: SearchItem) => {
    navigate(item.route);
    onClose();
  };

  return (
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search Omniversity">
        <div className="palette-input-row">
          <Icon name="Search" size={19} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, Math.max(0, results.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === 'Enter' && results[active]) {
                e.preventDefault();
                go(results[active]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search units, courses, lessons, notes, books, tasks, opportunities…"
            aria-label="Search query"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-results">
          {results.length === 0 && (
            <div className="palette-empty">
              <Icon name="Search" size={22} />
              <strong>No matches for “{query}”</strong>
              <span>Try a department, course, book, task or tag. New units and records are indexed automatically.</span>
            </div>
          )}
          {!query.trim() && <div className="palette-group-label">Quick links & your top-level schools</div>}
          {query.trim() && <div className="palette-group-label">{results.length} result{results.length === 1 ? '' : 's'} across Omniversity</div>}
          {results.map((item, i) => (
            <button
              key={item.id}
              className={`palette-item ${i === active ? 'active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(item)}
            >
              <span className="palette-icon">
                <Icon name={item.icon} size={17} />
              </span>
              <span className="palette-copy">
                <strong>{item.title}</strong>
                <small>{item.subtitle}</small>
              </span>
              <span className="palette-kind">{item.kind}</span>
            </button>
          ))}
        </div>
        <div className="palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

const QUICK_ACTIONS: { kind: string; label: string; hint: string; icon: string }[] = [
  { kind: 'task', label: 'Task', hint: 'Something to do, with a due date', icon: 'ListTodo' },
  { kind: 'event', label: 'Calendar event', hint: 'Study block, class, ritual or meeting', icon: 'CalendarDays' },
  { kind: 'planner', label: 'AI lecture plan', hint: 'Let your personal AI timetable your lessons', icon: 'Bot' },
  { kind: 'course', label: 'Course', hint: 'A structured sequence of lessons', icon: 'BookOpen' },
  { kind: 'project', label: 'Project', hint: 'Tracked with milestones and a target date', icon: 'FolderKanban' },
  { kind: 'idea', label: 'Idea', hint: 'Capture a spark in the Idea Vault', icon: 'Lightbulb' },
  { kind: 'unit', label: 'Academic unit', hint: 'Faculty, department, discipline, lab or module', icon: 'Layers' },
  { kind: 'archive', label: 'Archive file', hint: 'Upload a document to your private archive', icon: 'Upload' },
  { kind: 'builder', label: 'University Builder', hint: 'Reorganise your academic architecture', icon: 'Workflow' },
];

function QuickAddModal({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (kind: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Quick add" subtitle="Create anything, from anywhere. It will appear in search, calendar and dashboards automatically." size="md">
      <div className="quick-grid">
        {QUICK_ACTIONS.map((a) => (
          <button key={a.kind} className="quick-tile" onClick={() => onPick(a.kind)}>
            <span className="quick-icon">
              <Icon name={a.icon} size={20} />
            </span>
            <span>
              <strong>{a.label}</strong>
              <small>{a.hint}</small>
            </span>
            <Icon name="ArrowRight" size={15} className="quick-arrow" />
          </button>
        ))}
      </div>
    </Modal>
  );
}
