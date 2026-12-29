import { useMemo } from 'react';
import type { AcademicUnit, CollectionDef, Entry, Milestone } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from './Icon';
import { EmptyState, ProgressBar, StatusPill } from './ui';
import { DeadlinesStudio, DebateStudio, FinanceStudio, InventoryStudio, ReadingStudio, ReferencesStudio, VocabularyStudio } from './studios';
import {
  bookProgress,
  entryRole,
  milestonesOf,
  opportunitiesForUnit,
  projectProgress,
} from '../lib/selectors';
import { dueLabel, fieldHasValue, formatDate, formatFieldValue, formatMoney, truncate } from '../lib/utils';

interface EntryBoardProps {
  entries: Entry[];
  allEntries: Entry[];
  unit: AcademicUnit;
  collection: CollectionDef;
  onNew: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

function safeHref(url: string): string | null {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export function EntryBoard({ entries, allEntries, unit, collection, onNew, onEdit, onDelete }: EntryBoardProps) {
  const { data } = useApp();
  const role = collection.role;
  const deadlines = useMemo(
    () => (role === 'deadlines' ? opportunitiesForUnit(data, unit.id).filter((d) => d.entry.collectionId === collection.id) : []),
    [role, data, unit.id, collection.id],
  );

  return (
    <div className="entry-board">
      {role === 'vocabulary' && <VocabularyStudio entries={allEntries} onEdit={onEdit} onAdd={onNew} />}
      {role === 'debates' && <DebateStudio entries={allEntries} onEdit={onEdit} />}
      {role === 'finance' && <FinanceStudio entries={allEntries} onAdd={onNew} />}
      {role === 'inventory' && <InventoryStudio entries={allEntries} onAdd={onNew} />}
      {role === 'deadlines' && <DeadlinesStudio deadlines={deadlines} onEdit={onEdit} />}
      {role === 'books' && <ReadingStudio entries={allEntries} onEdit={onEdit} />}
      {role === 'references' && <ReferencesStudio entries={allEntries} onEdit={onEdit} />}

      {entries.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={collection.icon || 'Sparkles'}
            title={allEntries.length ? 'No records match these filters' : `No ${collection.name.toLowerCase()} yet`}
            text={
              allEntries.length
                ? 'Try clearing the search or status filter.'
                : collection.description || `Add your first ${collection.singular.toLowerCase()}. Every field of this collection was designed by you and can be changed in the unit editor.`
            }
            action={<button className="btn btn-primary btn-sm" onClick={onNew}><Icon name="Plus" size={15} /> New {collection.singular.toLowerCase()}</button>}
          />
        </div>
      ) : (
        <div className={`entry-grid role-${role}`}>
          {entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} unit={unit} collection={collection} onEdit={() => onEdit(entry)} onDelete={() => onDelete(entry)} />
          ))}
        </div>
      )}
    </div>
  );
}

function EntryCard({ entry, unit, collection, onEdit, onDelete }: { entry: Entry; unit: AcademicUnit; collection: CollectionDef; onEdit: () => void; onDelete: () => void }) {
  const { data, saveEntry, toast } = useApp();
  const role = entryRole(entry, data.units);

  const toggleMilestone = async (m: Milestone) => {
    const ms = milestonesOf(entry.data.milestones).map((x) => (x.id === m.id ? { ...x, done: !x.done } : x));
    await saveEntry({ ...entry, data: { ...entry.data, milestones: ms } });
  };

  const handledKeys = new Set<string>();
  if (role === 'projects') ['objective', 'dueDate', 'milestones', 'outcome'].forEach((k) => handledKeys.add(k));
  if (role === 'books') ['author', 'pagesRead', 'totalPages', 'review'].forEach((k) => handledKeys.add(k));
  if (role === 'finance') ['kind', 'amount', 'category', 'date'].forEach((k) => handledKeys.add(k));
  if (role === 'inventory') ['quantity', 'unitCost', 'price', 'reorderLevel'].forEach((k) => handledKeys.add(k));
  if (role === 'deadlines') ['deadline', 'organisation', 'category', 'link'].forEach((k) => handledKeys.add(k));
  if (role === 'vocabulary') ['language', 'translation', 'pronunciation', 'example'].forEach((k) => handledKeys.add(k));
  if (role === 'debates') ['motion', 'position', 'claim', 'evidence', 'warrant', 'rebuttal', 'impact'].forEach((k) => handledKeys.add(k));
  if (role === 'references') ['authors', 'year', 'source', 'doiOrUrl', 'abstract'].forEach((k) => handledKeys.add(k));
  if (role === 'goals') ['targetDate', 'category', 'why'].forEach((k) => handledKeys.add(k));
  if (role === 'journal') ['date', 'mood'].forEach((k) => handledKeys.add(k));

  const extraFields = collection.fields.filter((f) => !handledKeys.has(f.id) && fieldHasValue(f, entry.data[f.id])).slice(0, 5);

  const linkUrl = safeHref(entry.url) ?? safeHref(String(entry.data.doiOrUrl ?? '')) ?? safeHref(String(entry.data.link ?? ''));

  const cardActions = (
    <div className="entry-actions">
      <button className="icon-btn subtle" onClick={onEdit} aria-label={`Edit ${entry.title}`} title="Edit"><Icon name="Pencil" size={15} /></button>
      <button className="icon-btn subtle danger" onClick={onDelete} aria-label={`Delete ${entry.title}`} title="Delete"><Icon name="Trash2" size={15} /></button>
    </div>
  );

  // ----- Projects -----
  if (role === 'projects') {
    const ms = milestonesOf(entry.data.milestones);
    const percent = projectProgress(entry, data.units);
    const target = String(entry.data.dueDate ?? '');
    const dl = dueLabel(target);
    return (
      <article className={`entry-card project-card card ${entry.status === 'Completed' ? 'complete' : ''}`}>
        <div className="entry-card-head">
          <StatusPill status={entry.status} tone={entry.status === 'Completed' ? 'ok' : entry.status === 'Active' ? 'info' : 'muted'} />
          {target && <span className={`pill pill-${dl.tone}`}><Icon name="Target" size={12} /> {dl.text}</span>}
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        {entry.summary && <p className="entry-summary">{entry.summary}</p>}
        <div className="project-progress-row">
          <ProgressBar value={percent} color={unit.color} />
          <strong>{percent}%</strong>
        </div>
        {ms.length > 0 && (
          <div className="project-milestones">
            {ms.map((m) => (
              <label key={m.id} className={`milestone-check ${m.done ? 'done' : ''}`}>
                <input type="checkbox" checked={m.done} onChange={() => void toggleMilestone(m)} />
                <span>{m.title}</span>
              </label>
            ))}
          </div>
        )}
        {extraFields.map((f) => (
          <div key={f.id} className="entry-field-line"><span>{f.label}</span><strong>{formatFieldValue(f, entry.data[f.id])}</strong></div>
        ))}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
        {linkUrl && <a href={linkUrl} target="_blank" rel="noreferrer" className="entry-link"><Icon name="ExternalLink" size={13} /> Open link</a>}
      </article>
    );
  }

  // ----- Books -----
  if (role === 'books') {
    const percent = bookProgress(entry);
    const pagesRead = Number(entry.data.pagesRead) || 0;
    const totalPages = Number(entry.data.totalPages) || 0;
    return (
      <article className={`entry-card book-card card status-${entry.status.toLowerCase().replace(/\s+/g, '-')}`}>
        <div className="book-spine" />
        <div className="entry-card-head">
          <StatusPill status={entry.status} />
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        <span className="book-author">{String(entry.data.author || 'Unknown author')}</span>
        {entry.rating > 0 && <span className="rating-stars" aria-label={`${entry.rating} of 5 stars`}>{'★'.repeat(entry.rating)}{'☆'.repeat(5 - entry.rating)}</span>}
        {entry.summary && <p className="entry-summary">{truncate(entry.summary, 130)}</p>}
        <div className="book-progress">
          <div className="row-between"><span>{pagesRead} / {totalPages || '—'} pages</span><strong>{percent}%</strong></div>
          <ProgressBar value={percent} color={unit.color} />
        </div>
        <div className="book-quick">
          {[10, 25, 50].map((n) => (
            <button
              key={n}
              className="btn btn-ghost btn-xs"
              disabled={entry.status === 'Finished' || (totalPages > 0 && pagesRead >= totalPages)}
              onClick={async () => {
                const nextRead = totalPages > 0 ? Math.min(totalPages, pagesRead + n) : pagesRead + n;
                const finished = totalPages > 0 && nextRead >= totalPages;
                await saveEntry({ ...entry, data: { ...entry.data, pagesRead: nextRead }, status: finished ? 'Finished' : 'Reading' });
                if (finished) toast(`Finished “${entry.title}” — well done.`);
              }}
            >
              +{n} pages
            </button>
          ))}
          {entry.status !== 'Reading' && entry.status !== 'Finished' && (
            <button className="btn btn-ghost btn-xs" onClick={() => void saveEntry({ ...entry, status: 'Reading' })}><Icon name="BookOpen" size={12} /> Start reading</button>
          )}
        </div>
        {extraFields.map((f) => (
          <div key={f.id} className="entry-field-line"><span>{f.label}</span><strong>{formatFieldValue(f, entry.data[f.id])}</strong></div>
        ))}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      </article>
    );
  }

  // ----- Finance -----
  if (role === 'finance') {
    const kind = String(entry.data.kind || 'Expense');
    const amount = Number(entry.data.amount) || 0;
    const sign = kind === 'Income' ? '+' : kind === 'Expense' ? '-' : '';
    const tone = kind === 'Income' ? 'ok' : kind === 'Expense' ? 'danger' : 'muted';
    return (
      <article className={`entry-card finance-card card kind-${kind.toLowerCase()}`}>
        <div className="entry-card-head">
          <span className={`pill pill-${tone}`}>{kind}</span>
          {cardActions}
        </div>
        <div className="finance-main">
          <div>
            <h3>{entry.title}</h3>
            <span className="muted small">{[entry.data.category, formatDate(String(entry.data.date ?? ''))].filter(Boolean).join(' · ')}</span>
          </div>
          <strong className={`finance-amount text-${tone}`}>{sign}{formatMoney(amount)}</strong>
        </div>
        {entry.summary && <p className="entry-summary">{truncate(entry.summary, 120)}</p>}
        {extraFields.map((f) => (
          <div key={f.id} className="entry-field-line"><span>{f.label}</span><strong>{formatFieldValue(f, entry.data[f.id])}</strong></div>
        ))}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      </article>
    );
  }

  // ----- Inventory -----
  if (role === 'inventory') {
    const qty = Number(entry.data.quantity) || 0;
    const reorder = Number(entry.data.reorderLevel) || 0;
    const low = reorder > 0 && qty <= reorder;
    const price = Number(entry.data.price) || 0;
    const cost = Number(entry.data.unitCost) || 0;
    return (
      <article className={`entry-card inventory-card card ${low ? 'low' : ''}`}>
        <div className="entry-card-head">
          <StatusPill status={entry.status} tone={low ? 'warn' : undefined} />
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        <div className="inventory-numbers">
          <div><span>In stock</span><strong className={low ? 'text-danger' : ''}>{qty}</strong></div>
          {cost > 0 && <div><span>Unit cost</span><strong>{formatMoney(cost)}</strong></div>}
          {price > 0 && <div><span>Price</span><strong>{formatMoney(price)}</strong></div>}
          {reorder > 0 && <div><span>Reorder at</span><strong>{reorder}</strong></div>}
        </div>
        {low && <span className="low-stock-note"><Icon name="TriangleAlert" size={13} /> At or below reorder level</span>}
        {entry.summary && <p className="entry-summary">{truncate(entry.summary, 120)}</p>}
        {extraFields.map((f) => (
          <div key={f.id} className="entry-field-line"><span>{f.label}</span><strong>{formatFieldValue(f, entry.data[f.id])}</strong></div>
        ))}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      </article>
    );
  }

  // ----- Deadlines / opportunities -----
  if (role === 'deadlines') {
    const deadline = String(entry.data.deadline ?? '');
    const dl = dueLabel(deadline);
    return (
      <article className="entry-card deadline-card card">
        <div className="entry-card-head">
          <StatusPill status={entry.status} />
          {deadline && <span className={`pill pill-${dl.tone}`}>{dl.text}</span>}
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        <div className="deadline-meta">
          {Boolean(entry.data.organisation) && <span><Icon name="Building2" size={13} /> {String(entry.data.organisation)}</span>}
          {Boolean(entry.data.category) && <span><Icon name="Ticket" size={13} /> {String(entry.data.category)}</span>}
          {deadline && <span><Icon name="CalendarDays" size={13} /> {formatDate(deadline)}</span>}
        </div>
        {entry.summary && <p className="entry-summary">{entry.summary}</p>}
        {entry.content && <p className="entry-content-preview">{truncate(entry.content, 160)}</p>}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
        {linkUrl && <a href={linkUrl} target="_blank" rel="noreferrer" className="entry-link"><Icon name="ExternalLink" size={13} /> Visit opportunity</a>}
      </article>
    );
  }

  // ----- Vocabulary (card list below flashcard deck) -----
  if (role === 'vocabulary') {
    return (
      <article className="entry-card vocab-card card">
        <div className="entry-card-head">
          <span className="pill pill-muted">{String(entry.data.language || 'Language')}</span>
          <StatusPill status={entry.status} tone={entry.status === 'Mastered' ? 'ok' : undefined} />
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        {Boolean(entry.data.pronunciation) && <span className="vocab-pron">/{String(entry.data.pronunciation)}/</span>}
        <p className="vocab-translation">{String(entry.data.translation || 'No translation yet.')}</p>
        {Boolean(entry.data.example) && <p className="vocab-example">“{String(entry.data.example)}”</p>}
        <div className="row-between small muted"><span>Mastery</span><strong>{Math.round(entry.progress)}%</strong></div>
        <ProgressBar value={entry.progress} color={unit.color} />
      </article>
    );
  }

  // ----- References (compact list below citation generator) -----
  if (role === 'references') {
    return (
      <article className="entry-card reference-card card">
        <div className="entry-card-head">
          <StatusPill status={entry.status} />
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        <span className="muted small">{[entry.data.authors, entry.data.year, entry.data.source].filter(Boolean).map(String).join(' · ') || 'No bibliographic details yet'}</span>
        {Boolean(entry.data.abstract) && <p className="entry-summary">{truncate(String(entry.data.abstract), 200)}</p>}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
        {linkUrl && <a href={linkUrl} target="_blank" rel="noreferrer" className="entry-link"><Icon name="ExternalLink" size={13} /> Open source</a>}
      </article>
    );
  }

  // ----- Debates (compact list below argument maps) -----
  if (role === 'debates') {
    return (
      <article className="entry-card debate-card card">
        <div className="entry-card-head">
          <StatusPill status={entry.status} />
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        {Boolean(entry.data.motion) && <span className="muted small">Motion: “{String(entry.data.motion)}”</span>}
        {entry.summary && <p className="entry-summary">{truncate(entry.summary, 140)}</p>}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      </article>
    );
  }

  // ----- Goals / mastery cards -----
  if (role === 'goals' || role === 'practice') {
    return (
      <article className="entry-card goal-card card">
        <div className="entry-card-head">
          <StatusPill status={entry.status} tone={entry.status === 'Achieved' ? 'ok' : undefined} />
          {entry.rating > 0 && <span className="rating-stars">{'★'.repeat(entry.rating)}{'☆'.repeat(5 - entry.rating)}</span>}
          {cardActions}
        </div>
        <h3>{entry.title}</h3>
        {entry.summary && <p className="entry-summary">{truncate(entry.summary, 130)}</p>}
        {extraFields.map((f) => (
          <div key={f.id} className="entry-field-line"><span>{f.label}</span><strong>{formatFieldValue(f, entry.data[f.id])}</strong></div>
        ))}
        {role === 'goals' && (
          <div className="goal-progress">
            <div className="row-between"><span>Progress</span><strong>{Math.round(entry.progress)}%</strong></div>
            <ProgressBar value={entry.progress} color={unit.color} />
            <div className="goal-quick">
              {[10, 25, 50].map((n) => (
                <button
                  key={n}
                  className="btn btn-ghost btn-xs"
                  onClick={async () => {
                    const next = Math.min(100, Math.round(entry.progress) + n);
                    await saveEntry({ ...entry, progress: next, status: next >= 100 ? 'Achieved' : entry.status === 'Achieved' ? 'Active' : entry.status });
                  }}
                >
                  +{n}%
                </button>
              ))}
            </div>
          </div>
        )}
        {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
        {linkUrl && <a href={linkUrl} target="_blank" rel="noreferrer" className="entry-link"><Icon name="ExternalLink" size={13} /> Open link</a>}
      </article>
    );
  }

  // ----- Generic (journal, general, custom) -----
  return (
    <article className="entry-card generic-card card">
      <div className="entry-card-head">
        <StatusPill status={entry.status} />
        {entry.rating > 0 && <span className="rating-stars">{'★'.repeat(entry.rating)}{'☆'.repeat(5 - entry.rating)}</span>}
        {cardActions}
      </div>
      <h3>{entry.title}</h3>
      {entry.summary && <p className="entry-summary">{entry.summary}</p>}
      {extraFields.length > 0 && (
        <div className="entry-fields">
          {extraFields.map((f) => (
            <div key={f.id} className="entry-field-line">
              <span>{f.label}</span>
              {f.type === 'textarea' ? <p>{truncate(String(entry.data[f.id]), 180)}</p> : <strong>{formatFieldValue(f, entry.data[f.id])}</strong>}
            </div>
          ))}
        </div>
      )}
      {entry.content && <p className="entry-content-preview">{truncate(entry.content, 200)}</p>}
      {entry.tags.length > 0 && <div className="tag-row">{entry.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
      {linkUrl && <a href={linkUrl} target="_blank" rel="noreferrer" className="entry-link"><Icon name="ExternalLink" size={13} /> Open link</a>}
    </article>
  );
}
