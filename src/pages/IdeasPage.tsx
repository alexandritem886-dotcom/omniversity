import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Entry } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader, StatCard, StatusPill } from '../components/ui';
import { EntryForm } from '../components/EntryForm';
import { IDEA_STATUS_OPTIONS } from '../lib/schemas';
import { formatDate, truncate } from '../lib/utils';

export function IdeasPage() {
  const { data, saveEntry, deleteEntry, promoteIdea, toast } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');

  const ideas = useMemo(
    () =>
      data.entries
        .filter((e) => e.type === 'idea' && e.unitId === null)
        .sort((a, b) => (Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [data.entries],
  );

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of ideas) map.set(i.status, (map.get(i.status) ?? 0) + 1);
    return map;
  }, [ideas]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ideas.filter((i) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (!q) return true;
      return [i.title, i.summary, i.content, i.tags.join(' '), String(i.data.effort ?? ''), String(i.data.impact ?? ''), String(i.data.nextStep ?? '')].join(' ').toLowerCase().includes(q);
    });
  }, [ideas, statusFilter, query]);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (entry: Entry) => {
    setEditing(entry);
    setFormOpen(true);
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Creative capital"
        title="Idea Vault"
        subtitle="Catch sparks before they fade. Explore them, park them without guilt, or promote the strongest into full projects in the Project Manager."
        actions={<button className="btn btn-primary" onClick={openNew}><Icon name="Plus" size={16} /> Capture an idea</button>}
      />

      <div className="stat-grid four">
        <StatCard icon="Lightbulb" label="Ideas held" value={ideas.length} hint="Safe in your private vault" tone="accent" />
        <StatCard icon="Sparkles" label="In motion" value={(counts.get('Spark') ?? 0) + (counts.get('Exploring') ?? 0) + (counts.get('Building') ?? 0)} hint={`${counts.get('Spark') ?? 0} sparks · ${counts.get('Exploring') ?? 0} exploring · ${counts.get('Building') ?? 0} building`} tone="primary" />
        <StatCard icon="Rocket" label="Promoted to projects" value={counts.get('Promoted') ?? 0} hint="Living in the Project Manager" tone="cool" />
        <StatCard icon="Bookmark" label="Parked" value={counts.get('Parked') ?? 0} hint="Kept for later, no pressure" tone="default" />
      </div>

      <div className="toolbar card">
        <div className="input-with-icon grow">
          <Icon name="Search" size={15} />
          <input className="input input-sm" placeholder="Search ideas, next steps, tags…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search ideas" />
        </div>
        <select className="select select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All ideas</option>
          {IDEA_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s} ({counts.get(s) ?? 0})</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="Lightbulb"
            title={ideas.length ? 'No ideas match these filters' : 'The vault is quiet — for now'}
            text={
              ideas.length
                ? 'Try clearing the search or status filter.'
                : 'Write down the half-formed thought, the business name, the book premise, the experiment. You can decide later whether it deserves to become a project.'
            }
            action={<button className="btn btn-primary btn-sm" onClick={openNew}><Icon name="Plus" size={15} /> Capture an idea</button>}
          />
        </div>
      ) : (
        <div className="idea-grid">
          {filtered.map((idea) => (
            <article key={idea.id} className={`idea-card card status-${idea.status.toLowerCase()}`}>
              <div className="idea-card-top">
                <span className="idea-bulb"><Icon name="Lightbulb" size={17} /></span>
                <select
                  className="select select-xs idea-status"
                  value={idea.status}
                  onChange={(e) => void saveEntry({ ...idea, status: e.target.value })}
                  aria-label={`Status of ${idea.title}`}
                >
                  {IDEA_STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <div className="row gap-xs">
                  <button className="icon-btn subtle" onClick={() => openEdit(idea)} aria-label={`Edit ${idea.title}`}><Icon name="Pencil" size={15} /></button>
                  <button className="icon-btn subtle danger" onClick={() => setDeleteTarget(idea)} aria-label={`Delete ${idea.title}`}><Icon name="Trash2" size={15} /></button>
                </div>
              </div>
              <h3>{idea.title}</h3>
              {idea.summary && <p className="idea-summary">{idea.summary}</p>}
              {Boolean(idea.data.nextStep) && (
                <div className="idea-next">
                  <span><Icon name="ArrowRight" size={13} /> Tiny next step</span>
                  <strong>{String(idea.data.nextStep)}</strong>
                </div>
              )}
              <div className="idea-quick-facts">
                {Boolean(idea.data.effort) && <span><em>Effort</em> {String(idea.data.effort)}</span>}
                {Boolean(idea.data.impact) && <span><em>Impact</em> {String(idea.data.impact)}</span>}
                <span><em>Captured</em> {formatDate(idea.createdAt.slice(0, 10), { day: 'numeric', month: 'short' })}</span>
              </div>
              {idea.content && <p className="idea-notes">{truncate(idea.content, 170)}</p>}
              {idea.tags.length > 0 && <div className="tag-row">{idea.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
              <div className="idea-foot">
                {idea.status === 'Promoted' ? (
                  <Link to="/projects" className="btn btn-secondary btn-sm"><Icon name="FolderKanban" size={14} /> View in Project Manager</Link>
                ) : (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      void promoteIdea(idea).then(() => toast(`“${idea.title}” promoted to a project.`));
                    }}
                  >
                    <Icon name="Rocket" size={14} /> Promote to project
                  </button>
                )}
                {idea.pinned && <span className="pill pill-muted"><Icon name="Bookmark" size={12} /> Pinned</span>}
              </div>
            </article>
          ))}
        </div>
      )}

      <EntryForm open={formOpen} onClose={() => setFormOpen(false)} mode="global-idea" entry={editing} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete idea?"
        message={`“${deleteTarget?.title ?? ''}” will be removed from the vault forever.`}
        confirmLabel="Delete idea"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteEntry(deleteTarget.id);
            toast('Idea deleted.', 'info');
          }
        }}
      />
    </div>
  );
}
