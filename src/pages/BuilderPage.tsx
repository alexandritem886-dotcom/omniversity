import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AcademicUnit, UnitType } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, PageHeader, StatCard, StatusPill } from '../components/ui';
import { UnitEditor } from '../components/UnitEditor';
import { UNIT_TYPE_LABELS, TEMPLATES } from '../modules/blueprints';
import { childrenOf, rootUnits, subtreeIds, unitStats } from '../lib/selectors';
import { truncate } from '../lib/utils';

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

export function BuilderPage() {
  const { data, moveUnit, deleteUnit, toast } = useApp();
  const navigate = useNavigate();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicUnit | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [defaultType, setDefaultType] = useState<UnitType>('faculty');
  const [deleteTarget, setDeleteTarget] = useState<AcademicUnit | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  const roots = useMemo(() => rootUnits(data.units), [data.units]);
  const counts = useMemo(() => {
    const byType = new Map<string, number>();
    for (const u of data.units) byType.set(u.type, (byType.get(u.type) ?? 0) + 1);
    return byType;
  }, [data.units]);

  const openCreate = (type: UnitType, parent: string | null) => {
    setEditing(null);
    setDefaultType(type);
    setParentId(parent);
    setEditorOpen(true);
  };
  const openEdit = (unit: AcademicUnit) => {
    setEditing(unit);
    setParentId(null);
    setEditorOpen(true);
  };

  const q = query.trim().toLowerCase();
  const matches = (u: AcademicUnit) => !q || `${u.name} ${u.description} ${u.tags.join(' ')}`.toLowerCase().includes(q);

  const cascade = useMemo(() => {
    if (!deleteTarget) return null;
    const ids = new Set(subtreeIds(data.units, deleteTarget.id));
    const courseIds = new Set(data.courses.filter((c) => ids.has(c.unitId)).map((c) => c.id));
    return {
      units: ids.size - 1,
      courses: courseIds.size,
      lessons: data.lessons.filter((l) => courseIds.has(l.courseId)).length,
      assessments: data.assessments.filter((a) => ids.has(a.unitId) || (a.courseId && courseIds.has(a.courseId))).length,
      entries: data.entries.filter((e) => e.unitId && ids.has(e.unitId)).length,
    };
  }, [deleteTarget, data]);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Architecture"
        title="University Builder"
        subtitle="You own the architecture. Create, rename, reorganise and retire faculties, departments, disciplines, centres, labs and independent modules at any time — no code changes, no structural limits."
        actions={
          <div className="page-actions">
            <button className="btn btn-secondary" onClick={() => openCreate('module', null)}><Icon name="Puzzle" size={16} /> Independent module</button>
            <button className="btn btn-primary" onClick={() => openCreate('faculty', null)}><Icon name="Plus" size={16} /> New faculty</button>
          </div>
        }
      />

      <div className="stat-grid four">
        <StatCard icon="Layers" label="Academic units" value={data.units.length} hint={`${roots.length} top-level · any depth`} tone="primary" />
        <StatCard icon="Landmark" label="Faculties & independents" value={`${counts.get('faculty') ?? 0} / ${roots.filter((r) => r.type !== 'faculty').length}`} hint="Roots shown in navigation" tone="cool" />
        <StatCard icon="BookOpen" label="Courses placed" value={data.courses.length} hint={`${data.pathways.length} learning pathways`} tone="accent" />
        <StatCard icon="Wrench" label="Custom collections" value={data.units.reduce((sum, u) => sum + u.collections.length, 0)} hint="Tools & record types across units" tone="warm" />
      </div>

      <div className="builder-layout">
        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Living map</span>
              <h2>Your university architecture</h2>
            </div>
            <span className="muted small">Every change flows to navigation, search and dashboards</span>
          </div>

          <div className="toolbar inset">
            <div className="input-with-icon grow">
              <Icon name="Search" size={15} />
              <input className="input input-sm" placeholder="Find a unit by name, tag or description…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search units" />
            </div>
            <select className="select select-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by unit type">
              <option value="">All unit types</option>
              {Object.entries(UNIT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          {roots.length === 0 ? (
            <div className="builder-empty">
              <Icon name="Landmark" size={26} />
              <h3>No units yet</h3>
              <p>Create your first faculty, or add an independent module. Nothing is fixed — you can reshape everything later.</p>
              <button className="btn btn-primary btn-sm" onClick={() => openCreate('faculty', null)}><Icon name="Plus" size={15} /> Create a faculty</button>
            </div>
          ) : (
            <div className="tree">
              {roots.map((unit) => (
                <TreeNode
                  key={unit.id}
                  unit={unit}
                  depth={0}
                  units={data.units}
                  query={q}
                  typeFilter={typeFilter}
                  matches={matches}
                  onAdd={(u) => openCreate(CHILD_TYPE[u.type], u.id)}
                  onEdit={openEdit}
                  onDelete={setDeleteTarget}
                  onMove={(id, dir) => void moveUnit(id, dir)}
                  onOpen={(u) => navigate(`/unit/${u.id}`)}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="builder-side">
          <section className="panel builder-guide">
            <span className="eyebrow">How it works</span>
            <h2>One flexible idea</h2>
            <p>
              Every school, department, discipline, centre, laboratory, subject and module is the same kind of object: an <strong>academic unit</strong>. Units nest inside other units to any depth, so your university can grow in any shape you choose.
            </p>
            <ul className="guide-list">
              <li><span className="guide-num">1</span><span><strong>Shape the structure.</strong> Add, rename, re-parent or reorder units.</span></li>
              <li><span className="guide-num">2</span><span><strong>Define its tools.</strong> Each unit carries collections — records, books, finances, vocabulary, deadlines, references — with fields you control.</span></li>
              <li><span className="guide-num">3</span><span><strong>Teach inside it.</strong> Attach courses, lessons, assignments, exams, pathways and projects to any unit.</span></li>
              <li><span className="guide-num">4</span><span><strong>It just integrates.</strong> New units appear in navigation, search, dashboards, notifications and analytics automatically.</span></li>
            </ul>
            <p className="muted small">Deleting a unit asks first and explains what will be removed. Tasks, events and archived files tied to a deleted unit are kept and simply become unassigned.</p>
          </section>

          <section className="panel">
            <span className="eyebrow">Studios</span>
            <h2>Starting templates</h2>
            <p className="muted small">When you create a unit you choose a studio template that seeds sensible tools. You can edit, add or remove every tool afterwards.</p>
            <div className="template-list">
              {Object.entries(TEMPLATES).map(([id, t]) => (
                <div key={id} className="template-row">
                  <span className="template-icon" style={{ background: `color-mix(in srgb, ${t.color} 14%, var(--surface))`, color: t.color }}><Icon name={t.icon} size={16} /></span>
                  <span>
                    <strong>{t.label}</strong>
                    <small>{t.description}</small>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <span className="eyebrow">Next steps</span>
            <h2>Put your structure to work</h2>
            <div className="stack gap-sm">
              <Link to="/academics" className="btn btn-secondary btn-block"><Icon name="BookOpen" size={16} /> Create a course</Link>
              <Link to="/projects" className="btn btn-secondary btn-block"><Icon name="FolderKanban" size={16} /> Open Project Manager</Link>
              <Link to="/search" className="btn btn-secondary btn-block"><Icon name="Search" size={16} /> Search everything</Link>
            </div>
          </section>
        </aside>
      </div>

      <UnitEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        unit={editing}
        defaultParentId={parentId}
        defaultType={defaultType}
        onCreated={(u) => {
          toast(`“${u.name}” is now part of your university.`);
          navigate(`/unit/${u.id}`);
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete “${deleteTarget.name}”?` : 'Delete unit?'}
        message={
          deleteTarget
            ? `This permanently removes this unit and its ${cascade?.units ?? 0} nested sub-unit(s), ${cascade?.courses ?? 0} course(s), ${cascade?.lessons ?? 0} lesson(s), ${cascade?.assessments ?? 0} assessment(s) and ${cascade?.entries ?? 0} record(s). Tasks, events and files stay but become unassigned. This cannot be undone unless you have a backup.`
            : ''
        }
        confirmLabel="Delete unit and contents"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteUnit(deleteTarget.id).then(() => toast(`“${deleteTarget.name}” removed from your university.`, 'info'));
          }
        }}
      />
    </div>
  );
}

function TreeNode({
  unit,
  depth,
  units,
  query,
  typeFilter,
  matches,
  onAdd,
  onEdit,
  onDelete,
  onMove,
  onOpen,
}: {
  unit: AcademicUnit;
  depth: number;
  units: AcademicUnit[];
  query: string;
  typeFilter: string;
  matches: (u: AcademicUnit) => boolean;
  onAdd: (u: AcademicUnit) => void;
  onEdit: (u: AcademicUnit) => void;
  onDelete: (u: AcademicUnit) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onOpen: (u: AcademicUnit) => void;
}) {
  const { data } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const kids = useMemo(() => childrenOf(units, unit.id), [units, unit.id]);
  const siblings = useMemo(() => (unit.parentId ? childrenOf(units, unit.parentId) : rootUnits(units)), [units, unit]);
  const pos = siblings.findIndex((s) => s.id === unit.id);
  const stats = useMemo(() => unitStats(data, unit.id), [data, unit.id]);

  const selfMatch = matches(unit);
  const descendantMatch = (u: AcademicUnit): boolean => matches(u) || childrenOf(units, u.id).some(descendantMatch);
  const visibleKids = kids.filter((k) => (query ? descendantMatch(k) : true));
  const typeOk = !typeFilter || unit.type === typeFilter;
  const childTypeOk = !typeFilter || visibleKids.some((k) => k.type === typeFilter || childrenOf(units, k.id).length > 0);
  if (query && !descendantMatch(unit) && !selfMatch) return null;
  if (typeFilter && !typeOk && !childTypeOk) return null;

  return (
    <div className={`tree-node ${depth === 0 ? 'root' : ''}`}>
      <div className={`tree-row ${unit.status === 'archived' ? 'archived' : ''}`} style={{ ['--unit-color' as string]: unit.color }}>
        {kids.length > 0 ? (
          <button className="tree-toggle" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? `Expand ${unit.name}` : `Collapse ${unit.name}`}>
            <Icon name={collapsed ? 'ChevronRight' : 'ChevronDown'} size={15} />
          </button>
        ) : (
          <span className="tree-toggle-spacer" />
        )}
        <span className="tree-icon" onClick={() => onOpen(unit)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(unit)}>
          <Icon name={unit.icon} size={depth === 0 ? 19 : 16} />
        </span>
        <div className="tree-copy" onClick={() => onOpen(unit)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(unit)}>
          <div className="tree-title-line">
            <strong>{unit.name}</strong>
            <span className={`type-chip type-${unit.type}`}>{UNIT_TYPE_LABELS[unit.type]}</span>
            {unit.status !== 'active' && <StatusPill status={unit.status === 'archived' ? 'Archived' : 'Planned'} tone="muted" />}
          </div>
          <span className="tree-desc">
            {unit.description ? truncate(unit.description, 96) : 'No description yet.'}
            {(stats.courses > 0 || stats.entries > 0) && (
              <em> · {stats.courses} course{stats.courses === 1 ? '' : 's'} · {stats.entries} record{stats.entries === 1 ? '' : 's'}{unit.collections.length ? ` · ${unit.collections.length} tools` : ''}</em>
            )}
          </span>
        </div>
        <div className="tree-actions">
          <button className="icon-btn subtle" onClick={() => onMove(unit.id, -1)} disabled={pos <= 0} aria-label={`Move ${unit.name} up`} title="Move up"><Icon name="ArrowUp" size={14} /></button>
          <button className="icon-btn subtle" onClick={() => onMove(unit.id, 1)} disabled={pos === siblings.length - 1} aria-label={`Move ${unit.name} down`} title="Move down"><Icon name="ArrowDown" size={14} /></button>
          <button className="icon-btn subtle" onClick={() => onAdd(unit)} aria-label={`Add a unit inside ${unit.name}`} title={`Add ${UNIT_TYPE_LABELS[CHILD_TYPE[unit.type]].toLowerCase()} inside ${unit.name}`}><Icon name="Plus" size={15} /></button>
          <button className="icon-btn subtle" onClick={() => onEdit(unit)} aria-label={`Edit ${unit.name}`} title="Edit unit"><Icon name="Pencil" size={15} /></button>
          <button className="icon-btn subtle danger" onClick={() => onDelete(unit)} aria-label={`Delete ${unit.name}`} title="Delete unit"><Icon name="Trash2" size={15} /></button>
        </div>
      </div>
      {!collapsed && visibleKids.length > 0 && (
        <div className="tree-children">
          {visibleKids.map((child) => (
            <TreeNode
              key={child.id}
              unit={child}
              depth={depth + 1}
              units={units}
              query={query}
              typeFilter={typeFilter}
              matches={matches}
              onAdd={onAdd}
              onEdit={onEdit}
              onDelete={onDelete}
              onMove={onMove}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </div>
  );
}
