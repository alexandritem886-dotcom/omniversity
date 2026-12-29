import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { AcademicUnit, Entry, UnitType } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar, StatCard, StatusPill } from '../components/ui';
import { UnitEditor } from '../components/UnitEditor';
import { CourseForm } from '../components/AcademicForms';
import { EntryForm } from '../components/EntryForm';
import { EntryBoard } from '../components/EntryBoard';
import { UNIT_TYPE_LABELS } from '../modules/blueprints';
import { statusOptionsFor } from '../lib/schemas';
import {
  ancestorPath,
  childrenOf,
  courseProgress,
  entryRole,
  subtreeIds,
  unitName,
  unitStats,
} from '../lib/selectors';
import { dueLabel, formatDate, gradeLetter, truncate } from '../lib/utils';

const CHILD_TYPE: Record<UnitType, UnitType> = {
  faculty: 'department',
  department: 'discipline',
  discipline: 'subject',
  subject: 'module',
  course: 'module',
  pathway: 'module',
  'research-centre': 'module',
  laboratory: 'module',
  module: 'module',
};

type SortMode = 'updated' | 'title' | 'rating' | 'progress';

export function UnitPage() {
  const { id: unitId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, deleteEntry, toast } = useApp();

  const unit = data.units.find((u) => u.id === unitId);
  const [editor, setEditor] = useState<{ open: boolean; unit: AcademicUnit | null; parentId: string | null; type: UnitType }>({ open: false, unit: null, parentId: null, type: 'module' });
  const [courseFormOpen, setCourseFormOpen] = useState(false);
  const [entryFormOpen, setEntryFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null);
  const [entryQuery, setEntryQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('updated');

  const collectionId = params.get('collection');
  const activeCollection = unit?.collections.find((c) => c.id === collectionId) ?? null;

  const kids = useMemo(() => (unit ? childrenOf(data.units, unit.id) : []), [data.units, unit]);
  const courses = useMemo(
    () => (unit ? data.courses.filter((c) => c.unitId === unit.id).sort((a, b) => a.title.localeCompare(b.title)) : []),
    [data.courses, unit],
  );
  const unitEntries = useMemo(
    () => (unit ? data.entries.filter((e) => e.unitId === unit.id) : []),
    [data.entries, unit],
  );
  const stats = useMemo(() => (unit ? unitStats(data, unit.id) : null), [data, unit]);

  const collectionEntries = useMemo(
    () => (activeCollection ? unitEntries.filter((e) => e.collectionId === activeCollection.id) : []),
    [unitEntries, activeCollection],
  );

  const statuses = useMemo(() => {
    if (!activeCollection) return [];
    const set = new Set<string>(statusOptionsFor(activeCollection.role));
    for (const e of collectionEntries) set.add(e.status);
    return [...set];
  }, [activeCollection, collectionEntries]);

  const visibleEntries = useMemo(() => {
    const q = entryQuery.trim().toLowerCase();
    const list = collectionEntries.filter((e) => {
      if (statusFilter && e.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [e.title, e.summary, e.content, e.tags.join(' '), ...Object.values(e.data ?? {}).map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')))].join(' ').toLowerCase();
      return haystack.includes(q);
    });
    const sorted = [...list];
    if (sortMode === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortMode === 'rating') sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (sortMode === 'progress') sorted.sort((a, b) => (b.progress || 0) - (a.progress || 0));
    else sorted.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return sorted;
  }, [collectionEntries, entryQuery, statusFilter, sortMode]);

  const openAssessments = useMemo(() => {
    if (!unit) return [];
    const ids = new Set(subtreeIds(data.units, unit.id));
    return data.assessments
      .filter((a) => ids.has(a.unitId) && (a.status === 'todo' || a.status === 'in-progress' || a.status === 'submitted'))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 6);
  }, [data, unit]);

  if (!unit || !stats) {
    return (
      <div className="page">
        <div className="panel">
          <EmptyState
            icon="Layers"
            title="Unit not found"
            text="This unit may have been deleted or renamed into another structure. Your other data is untouched."
            action={<Link to="/architecture" className="btn btn-primary btn-sm">Open University Builder</Link>}
          />
        </div>
      </div>
    );
  }

  const parentTrail = ancestorPath(data.units, unit.parentId).reverse();
  const childType = CHILD_TYPE[unit.type];

  const selectTab = (id: string | null) => {
    setEntryQuery('');
    setStatusFilter('');
    setParams(id ? { collection: id } : {}, { replace: true });
  };

  const openNewEntry = () => {
    if (!activeCollection) {
      if (unit.collections.length) {
        selectTab(unit.collections[0].id);
        toast('Choose a collection, then add your first record.', 'info');
      } else {
        toast('Add a tool to this unit first — open Edit unit and add a collection.', 'info');
        setEditor({ open: true, unit, parentId: null, type: unit.type });
      }
      return;
    }
    setEditingEntry(null);
    setEntryFormOpen(true);
  };

  const openEditEntry = (entry: Entry) => {
    setEditingEntry(entry);
    setEntryFormOpen(true);
  };

  return (
    <div className="page unit-page" style={{ ['--unit-color' as string]: unit.color }}>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/architecture">University Builder</Link>
        {parentTrail.map((p) => (
          <span key={p.id} className="breadcrumb-seg">
            <Icon name="ChevronRight" size={13} />
            <Link to={`/unit/${p.id}`}>{p.name}</Link>
          </span>
        ))}
        <span className="breadcrumb-seg">
          <Icon name="ChevronRight" size={13} />
          <span>{unit.name}</span>
        </span>
      </nav>

      <section className="unit-hero">
        <div className="unit-hero-glow" aria-hidden="true" />
        <div className="unit-hero-icon">
          <Icon name={unit.icon} size={32} />
        </div>
        <div className="unit-hero-copy">
          <div className="unit-hero-tags">
            <span className="unit-type-tag">{UNIT_TYPE_LABELS[unit.type]}</span>
            {unit.status !== 'active' && <StatusPill status={unit.status === 'archived' ? 'Archived' : 'Planned'} tone="muted" />}
            {unit.parentId && <span className="unit-parent-tag">within {unitName(data.units, unit.parentId)}</span>}
          </div>
          <h1>{unit.name}</h1>
          <p>{unit.description || 'No description yet. Edit this unit to describe its purpose, or start adding courses, sub-units and records.'}</p>
          {unit.tags.length > 0 && <div className="tag-row">{unit.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
        </div>
        <div className="unit-hero-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ open: true, unit, parentId: null, type: unit.type })}><Icon name="Pencil" size={15} /> Edit unit</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ open: true, unit: null, parentId: unit.id, type: childType })}><Icon name="Plus" size={15} /> Add {UNIT_TYPE_LABELS[childType].toLowerCase()}</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setCourseFormOpen(true)}><Icon name="BookOpen" size={15} /> New course</button>
          <button className="btn btn-primary btn-sm" onClick={openNewEntry}><Icon name="FilePlus2" size={15} /> New record</button>
        </div>
      </section>

      <div className="stat-grid four">
        <StatCard icon="Layers" label="Sub-units" value={stats.childUnits} hint={`${kids.length} directly inside`} tone="primary" />
        <StatCard icon="BookOpen" label="Courses" value={stats.courses} hint={`${stats.activeCourses} active`} tone="cool" />
        <div className="stat-card card compact">
          <div className="stat-copy">
            <span className="stat-label">Lesson progress</span>
            <strong className="stat-value">{stats.lessonPercent}%</strong>
            <span className="stat-hint">{stats.lessonsDone} of {stats.lessonsTotal} lessons · incl. sub-units</span>
            <div className="stat-bar"><ProgressBar value={stats.lessonPercent} color={unit.color} /></div>
          </div>
        </div>
        <StatCard
          icon="Award"
          label="Weighted average"
          value={stats.average === null ? '—' : `${stats.average.toFixed(0)}%`}
          hint={stats.average === null ? `${stats.entries} records in this unit` : `Grade ${gradeLetter(stats.average)} · ${stats.graded} graded`}
          tone="accent"
        />
      </div>

      <div className="unit-tabs" role="tablist" aria-label={`${unit.name} workspace`}>
        <button role="tab" aria-selected={!activeCollection} className={`unit-tab ${!activeCollection ? 'active' : ''}`} onClick={() => selectTab(null)}>
          <Icon name="LayoutDashboard" size={16} /> Overview
        </button>
        {unit.collections.map((c) => {
          const count = unitEntries.filter((e) => e.collectionId === c.id).length;
          return (
            <button key={c.id} role="tab" aria-selected={activeCollection?.id === c.id} className={`unit-tab ${activeCollection?.id === c.id ? 'active' : ''}`} onClick={() => selectTab(c.id)}>
              <Icon name={c.icon || 'Sparkles'} size={16} /> {c.name} <span className="tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {activeCollection ? (
        <section className="collection-workspace">
          <div className="collection-head panel">
            <div className="collection-head-copy">
              <span className="collection-icon"><Icon name={activeCollection.icon || 'Sparkles'} size={22} /></span>
              <div>
                <h2>{activeCollection.name}</h2>
                <p>{activeCollection.description || `Records of type “${activeCollection.singular}”. Fields are defined by this collection and can be changed anytime.`}</p>
              </div>
            </div>
            <div className="row gap-sm wrap">
              <button className="btn btn-ghost btn-sm" onClick={() => setEditor({ open: true, unit, parentId: null, type: unit.type })}><Icon name="Wrench" size={15} /> Edit fields</button>
              <button className="btn btn-primary btn-sm" onClick={openNewEntry}><Icon name="Plus" size={15} /> New {activeCollection.singular.toLowerCase()}</button>
            </div>
          </div>

          {collectionEntries.length > 0 && (
            <div className="toolbar card">
              <div className="input-with-icon grow">
                <Icon name="Search" size={15} />
                <input className="input input-sm" placeholder={`Search ${activeCollection.name.toLowerCase()}…`} value={entryQuery} onChange={(e) => setEntryQuery(e.target.value)} aria-label={`Search ${activeCollection.name}`} />
              </div>
              <select className="select select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
                <option value="">All statuses</option>
                {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select className="select select-sm" value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)} aria-label="Sort records">
                <option value="updated">Recently updated</option>
                <option value="title">Title A–Z</option>
                <option value="rating">Highest rated</option>
                <option value="progress">Most progress</option>
              </select>
            </div>
          )}

          <EntryBoard
            entries={visibleEntries}
            allEntries={collectionEntries}
            unit={unit}
            collection={activeCollection}
            onNew={openNewEntry}
            onEdit={openEditEntry}
            onDelete={setDeleteTarget}
          />
        </section>
      ) : (
        <div className="unit-overview">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Structure</span>
                <h2>Sub-units</h2>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ open: true, unit: null, parentId: unit.id, type: childType })}>
                <Icon name="Plus" size={15} /> Add {UNIT_TYPE_LABELS[childType].toLowerCase()}
              </button>
            </div>
            {kids.length === 0 ? (
              <div className="inline-empty">
                <p>This unit has no sub-units. You can nest anything inside it — disciplines, subjects, a research centre, a laboratory, or an independent module of your own invention.</p>
                <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ open: true, unit: null, parentId: unit.id, type: childType })}><Icon name="Plus" size={15} /> Create the first one</button>
              </div>
            ) : (
              <div className="subunit-grid">
                {kids.map((kid) => {
                  const ks = unitStats(data, kid.id);
                  return (
                    <Link key={kid.id} to={`/unit/${kid.id}`} className="subunit-card" style={{ ['--unit-color' as string]: kid.color }}>
                      <div className="subunit-head">
                        <span className="subunit-icon"><Icon name={kid.icon} size={18} /></span>
                        <div>
                          <strong>{kid.name}</strong>
                          <span>{UNIT_TYPE_LABELS[kid.type]} · {ks.childUnits} sub-unit{ks.childUnits === 1 ? '' : 's'}</span>
                        </div>
                        <Icon name="ArrowRight" size={15} className="subunit-arrow" />
                      </div>
                      <ProgressBar value={ks.lessonPercent} color={kid.color} />
                      <div className="subunit-foot">
                        <span>{ks.courses} course{ks.courses === 1 ? '' : 's'}</span>
                        <span>{ks.entries} record{ks.entries === 1 ? '' : 's'}</span>
                        <span>{ks.lessonPercent}%</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <div className="unit-overview-cols">
            <section className="panel">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Teaching</span>
                  <h2>Courses in {unit.name}</h2>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => setCourseFormOpen(true)}><Icon name="Plus" size={15} /> New course</button>
              </div>
              {courses.length === 0 ? (
                <div className="inline-empty">
                  <p>No courses are attached directly to this unit yet. Courses can also live in any of its sub-units.</p>
                  <button className="btn btn-secondary btn-sm" onClick={() => setCourseFormOpen(true)}><Icon name="Plus" size={15} /> Create a course here</button>
                </div>
              ) : (
                <div className="unit-course-list">
                  {courses.map((c) => {
                    const p = courseProgress(data.lessons, c.id);
                    return (
                      <Link key={c.id} to={`/course/${c.id}`} className="unit-course-row">
                        <span className="unit-course-icon"><Icon name="BookOpen" size={17} /></span>
                        <span className="unit-course-copy">
                          <strong>{c.title}</strong>
                          <small>{c.level} · {p.done}/{p.total} lessons · {c.status}</small>
                        </span>
                        <span className="unit-course-progress"><ProgressBar value={p.percent} color={unit.color} /></span>
                        <strong className="unit-course-pct">{p.percent}%</strong>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Due soon</span>
                  <h2>Open assessments</h2>
                </div>
                <Link to="/academics?tab=assessments" className="text-link">All <Icon name="ArrowRight" size={13} /></Link>
              </div>
              {openAssessments.length === 0 ? (
                <p className="muted small">No open assignments or exams in this unit or its sub-units.</p>
              ) : (
                <div className="unit-assessment-list">
                  {openAssessments.map((a) => {
                    const dl = dueLabel(a.dueDate);
                    return (
                      <Link key={a.id} to="/academics?tab=assessments" className="unit-assessment-row">
                        <span className={`assessment-kind ${a.kind}`}><Icon name={a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList'} size={15} /></span>
                        <span>
                          <strong>{a.title}</strong>
                          <small>{formatDate(a.dueDate)} · {a.status === 'in-progress' ? 'In progress' : a.status === 'submitted' ? 'Submitted' : 'To do'}</small>
                        </span>
                        <span className={`pill pill-${dl.tone}`}>{dl.text}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Your tools</span>
                <h2>Collections in this unit</h2>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditor({ open: true, unit, parentId: null, type: unit.type })}><Icon name="Wrench" size={15} /> Manage tools</button>
            </div>
            {unit.collections.length === 0 ? (
              <div className="inline-empty">
                <p>No tools yet. Add collections such as notes, books, projects, vocabulary, finance or anything you design yourself — each with its own fields and specialist studio.</p>
                <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ open: true, unit, parentId: null, type: unit.type })}><Icon name="Plus" size={15} /> Add a tool</button>
              </div>
            ) : (
              <div className="tool-grid">
                {unit.collections.map((c) => {
                  const count = unitEntries.filter((e) => e.collectionId === c.id).length;
                  return (
                    <button key={c.id} className="tool-card" onClick={() => selectTab(c.id)}>
                      <span className="tool-icon"><Icon name={c.icon || 'Sparkles'} size={19} /></span>
                      <span className="tool-copy">
                        <strong>{c.name}</strong>
                        <small>{count} record{count === 1 ? '' : 's'} · {c.fields.length} field{c.fields.length === 1 ? '' : 's'}</small>
                      </span>
                      <Icon name="ArrowRight" size={15} className="tool-arrow" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {unitEntries.length > 0 && (
            <section className="panel">
              <div className="section-head">
                <div>
                  <span className="eyebrow">At a glance</span>
                  <h2>Recently updated records</h2>
                </div>
              </div>
              <div className="recent-records">
                {[...unitEntries]
                  .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
                  .slice(0, 6)
                  .map((e) => {
                    const col = unit.collections.find((c) => c.id === e.collectionId);
                    return (
                      <button
                        key={e.id}
                        className="recent-record-row"
                        onClick={() => {
                          if (col) {
                            selectTab(col.id);
                            setEditingEntry(e);
                            setEntryFormOpen(true);
                          }
                        }}
                      >
                        <span className="recent-record-icon"><Icon name={col?.icon || 'Sparkles'} size={15} /></span>
                        <span className="recent-record-copy">
                          <strong>{e.title}</strong>
                          <small>{col?.name ?? entryRole(e, data.units)} · {e.summary ? truncate(e.summary, 70) : 'No summary'}</small>
                        </span>
                        <span className="pill pill-muted">{e.status}</span>
                      </button>
                    );
                  })}
              </div>
            </section>
          )}
        </div>
      )}

      <UnitEditor
        open={editor.open}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
        unit={editor.unit}
        defaultParentId={editor.parentId}
        defaultType={editor.type}
      />
      <CourseForm open={courseFormOpen} onClose={() => setCourseFormOpen(false)} defaultUnitId={unit.id} onCreated={(c) => navigate(`/course/${c.id}`)} />
      <EntryForm
        open={entryFormOpen}
        onClose={() => setEntryFormOpen(false)}
        unit={unit}
        collection={activeCollection ?? unit.collections.find((c) => c.id === editingEntry?.collectionId) ?? null}
        entry={editingEntry}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete record?"
        message={`“${deleteTarget?.title ?? ''}” will be permanently removed from ${unit.name}. This cannot be undone.`}
        confirmLabel="Delete record"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteEntry(deleteTarget.id);
            toast('Record deleted.', 'info');
          }
        }}
      />
    </div>
  );
}
