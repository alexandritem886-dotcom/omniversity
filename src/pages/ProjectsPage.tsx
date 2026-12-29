import { useMemo, useState } from 'react';
import type { Entry, Milestone } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar, StatCard, StatusPill } from '../components/ui';
import { EntryForm } from '../components/EntryForm';
import { isProjectEntry, milestonesOf, projectProgress } from '../lib/selectors';
import { dueLabel, formatDate, truncate } from '../lib/utils';

type Scope = 'all' | 'global' | 'unit';

export function ProjectsPage() {
  const { data, saveEntry, deleteEntry, toast } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [query, setQuery] = useState('');

  const projects = useMemo(
    () =>
      data.entries
        .filter((e) => isProjectEntry(e, data.units))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [data.entries, data.units],
  );

  const stats = useMemo(() => {
    const active = projects.filter((p) => p.status === 'Active').length;
    const done = projects.filter((p) => p.status === 'Completed').length;
    const progress = projects.length ? Math.round(projects.reduce((sum, p) => sum + projectProgress(p, data.units), 0) / projects.length) : 0;
    const dueSoon = projects.filter((p) => {
      const target = String(p.data.dueDate ?? '');
      if (!target || p.status === 'Completed') return false;
      const d = dueLabel(target);
      return d.tone === 'danger' || d.tone === 'warn';
    }).length;
    return { active, done, progress, dueSoon };
  }, [projects, data.units]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (scope === 'global' && p.unitId !== null) return false;
      if (scope === 'unit' && p.unitId === null) return false;
      if (q && !`${p.title} ${p.summary} ${p.content} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, statusFilter, scope, query]);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (entry: Entry) => {
    setEditing(entry);
    setFormOpen(true);
  };

  const toggleMilestone = async (entry: Entry, m: Milestone) => {
    const ms = milestonesOf(entry.data.milestones).map((x) => (x.id === m.id ? { ...x, done: !x.done } : x));
    await saveEntry({ ...entry, data: { ...entry.data, milestones: ms } });
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Execution"
        title="Project Manager"
        subtitle="Every project across Omniversity — personal ventures, research builds, creative works and anything attached to a unit — with milestones and target dates in one place."
        actions={<button className="btn btn-primary" onClick={openNew}><Icon name="Plus" size={16} /> New project</button>}
      />

      <div className="stat-grid four">
        <StatCard icon="FolderKanban" label="All projects" value={projects.length} hint={`${projects.filter((p) => p.unitId === null).length} personal · ${projects.filter((p) => p.unitId !== null).length} in units`} tone="primary" />
        <StatCard icon="Rocket" label="Active" value={stats.active} hint={`${projects.filter((p) => p.status === 'Planning').length} planning · ${projects.filter((p) => p.status === 'On Hold').length} on hold`} tone="cool" />
        <StatCard icon="Target" label="Average progress" value={`${stats.progress}%`} hint="Across all milestone plans" tone="accent" />
        <StatCard icon="CheckCircle2" label="Completed" value={stats.done} hint={stats.dueSoon ? `${stats.dueSoon} need attention on dates` : 'No upcoming deadline pressure'} tone={stats.dueSoon ? 'warm' : 'default'} />
      </div>

      <div className="toolbar card">
        <div className="input-with-icon grow">
          <Icon name="Search" size={15} />
          <input className="input input-sm" placeholder="Search projects, objectives, tags…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search projects" />
        </div>
        <div className="seg-tabs sm" role="tablist" aria-label="Project scope">
          {([['all', 'All'], ['global', 'My projects'], ['unit', 'In units']] as [Scope, string][]).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={scope === id} className={`seg-tab ${scope === id ? 'active' : ''}`} onClick={() => setScope(id)}>{label}</button>
          ))}
        </div>
        <select className="select select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">Any status</option>
          <option value="Planning">Planning</option>
          <option value="Active">Active</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="FolderKanban"
            title={projects.length ? 'No projects match these filters' : 'Turn an intention into a project'}
            text={
              projects.length
                ? 'Try another scope or clear the status filter.'
                : 'Projects can live here in the Project Manager or inside any unit — a lab, a venture studio, a creative department — with their own milestones, target dates and notes. Ideas from the Idea Vault can be promoted with one tap.'
            }
            action={
              <div className="row gap-sm wrap">
                <button className="btn btn-primary btn-sm" onClick={openNew}><Icon name="Plus" size={15} /> New project</button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="project-grid">
          {filtered.map((p) => {
            const percent = projectProgress(p, data.units);
            const ms = milestonesOf(p.data.milestones);
            const target = String(p.data.dueDate ?? '');
            const dl = dueLabel(target);
            const unit = data.units.find((u) => u.id === p.unitId);
            return (
              <article key={p.id} className={`project-card card ${p.status === 'Completed' ? 'complete' : ''}`} style={{ ['--unit-color' as string]: unit?.color ?? 'var(--primary)' }}>
                <div className="project-card-head">
                  <span className="unit-badge" style={{ background: unit ? 'color-mix(in srgb, var(--unit-color) 13%, var(--surface))' : 'var(--surface-2)', color: unit?.color ?? 'var(--muted)' }}>
                    <Icon name={unit?.icon ?? 'FolderKanban'} size={14} /> {unit?.name ?? 'Personal project'}
                  </span>
                  <div className="row gap-xs">
                    <button className="icon-btn subtle" onClick={() => openEdit(p)} aria-label={`Edit ${p.title}`}><Icon name="Pencil" size={15} /></button>
                    <button className="icon-btn subtle danger" onClick={() => setDeleteTarget(p)} aria-label={`Delete ${p.title}`}><Icon name="Trash2" size={15} /></button>
                  </div>
                </div>
                <button className="project-card-title" onClick={() => openEdit(p)}>
                  <h3>{p.title}</h3>
                  {p.summary && <p>{p.summary}</p>}
                </button>
                {Boolean(p.data.objective) && <p className="project-objective">{truncate(String(p.data.objective), 150)}</p>}
                <div className="project-card-status">
                  <StatusPill status={p.status} tone={p.status === 'Completed' ? 'ok' : p.status === 'Active' ? 'info' : p.status === 'On Hold' ? 'warn' : 'muted'} />
                  {target && p.status !== 'Completed' && <span className={`pill pill-${dl.tone}`}><Icon name="CalendarDays" size={12} /> {dl.text}</span>}
                  {target && p.status === 'Completed' && <span className="muted small">Target was {formatDate(target)}</span>}
                </div>
                <div className="project-progress-row">
                  <ProgressBar value={percent} color={unit?.color ?? 'var(--primary)'} />
                  <strong>{percent}%</strong>
                </div>
                {ms.length > 0 ? (
                  <div className="project-milestones">
                    {ms.map((m) => (
                      <label key={m.id} className={`milestone-check ${m.done ? 'done' : ''}`}>
                        <input type="checkbox" checked={m.done} onChange={() => void toggleMilestone(p, m)} />
                        <span>{m.title}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="muted small">No milestones yet — edit this project to break it into steps.</p>
                )}
                {p.tags.length > 0 && <div className="tag-row">{p.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
                {p.content && <p className="project-notes">{truncate(p.content, 160)}</p>}
              </article>
            );
          })}
        </div>
      )}

      <EntryForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        entry={editing}
        mode="global-project"
        unit={editing?.unitId ? data.units.find((u) => u.id === editing.unitId) ?? null : null}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project?"
        message={`“${deleteTarget?.title ?? ''}” and its milestones will be permanently deleted.`}
        confirmLabel="Delete project"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteEntry(deleteTarget.id);
            toast('Project deleted.', 'info');
          }
        }}
      />
    </div>
  );
}
