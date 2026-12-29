import { useEffect, useMemo, useState } from 'react';
import type { Entry } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from './Icon';
import { ProgressBar } from './ui';
import { bookProgress, financeTotals, inventoryStats, readingStats, type DeadlineInfo } from '../lib/selectors';
import { CITATION_STYLES, formatCitation, inTextCitation, type CitationStyle } from '../lib/citations';
import { clamp, dueLabel, formatDate, formatMoney, truncate } from '../lib/utils';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// ---------------- Languages ----------------

export function VocabularyStudio({ entries, onEdit, onAdd }: { entries: Entry[]; onEdit: (entry: Entry) => void; onAdd: () => void }) {
  const { saveEntry, toast } = useApp();
  const [seed, setSeed] = useState(0);
  const [pos, setPos] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const deck = useMemo(() => {
    const arr = [...entries];
    if (seed === 0) return arr.sort((a, b) => clamp(a.progress) - clamp(b.progress) || a.title.localeCompare(b.title));
    return arr
      .map((e, i) => ({ e, k: (seed * 2654435761 + (i + 1) * 40503) % 9973 }))
      .sort((a, b) => a.k - b.k)
      .map((x) => x.e);
  }, [entries, seed]);

  useEffect(() => {
    if (pos >= deck.length) setPos(0);
  }, [deck.length, pos]);

  const card = deck.length ? deck[pos % deck.length] : undefined;
  const mastered = entries.filter((e) => e.status === 'Mastered' || e.progress >= 100).length;

  const grade = async (entry: Entry, known: boolean) => {
    const prev = clamp(entry.progress);
    const nextProgress = known ? Math.min(100, prev + 25) : Math.max(0, prev - 10);
    const nextStatus = known && nextProgress >= 100 ? 'Mastered' : 'Learning';
    await saveEntry({ ...entry, progress: nextProgress, status: nextStatus });
    setRevealed(false);
    setPos((p) => (deck.length <= 1 ? 0 : (p + 1) % deck.length));
  };

  if (!card) return null;

  return (
    <section className="studio-panel vocab-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Languages" size={13} /> Language studio</span>
          <h3>Flashcard practice</h3>
        </div>
        <div className="studio-tools">
          <span className="muted small">{mastered}/{entries.length} mastered</span>
          <button className="btn btn-secondary btn-sm" onClick={() => { setSeed((s) => s + 1); setPos(0); setRevealed(false); }}>
            <Icon name="Shuffle" size={14} /> Shuffle
          </button>
        </div>
      </div>

      <div className="vocab-stage">
        <button className="icon-btn" onClick={() => { setPos((p) => (p - 1 + deck.length) % deck.length); setRevealed(false); }} aria-label="Previous card"><Icon name="ChevronLeft" size={18} /></button>
        <div
          className={`flashcard ${revealed ? 'revealed' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => setRevealed((v) => !v)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRevealed((v) => !v); } }}
          aria-label={revealed ? 'Hide answer' : 'Reveal answer'}
        >
          <div className="flashcard-top">
            <span className="pill pill-muted">{String(card.data.language || 'Vocabulary')}</span>
            <span className="muted small">Card {(pos % deck.length) + 1} of {deck.length}</span>
          </div>
          <strong className="flashcard-word">{card.title}</strong>
          {Boolean(card.data.pronunciation) && <span className="flashcard-pron">/{String(card.data.pronunciation)}/</span>}
          {!revealed ? (
            <span className="flashcard-hint"><Icon name="Eye" size={15} /> Tap to reveal meaning</span>
          ) : (
            <div className="flashcard-answer">
              <strong>{String(card.data.translation || 'No translation recorded yet — edit this card to add one.')}</strong>
              {Boolean(card.data.example) && <p><em>“{String(card.data.example)}”</em></p>}
              {card.summary && <p>{card.summary}</p>}
            </div>
          )}
          <div className="flashcard-mastery"><ProgressBar value={clamp(card.progress)} /><span>{clamp(card.progress)}% mastery</span></div>
        </div>
        <button className="icon-btn" onClick={() => { setPos((p) => (p + 1) % deck.length); setRevealed(false); }} aria-label="Next card"><Icon name="ChevronRight" size={18} /></button>
      </div>

      <div className="vocab-actions">
        <button className="btn btn-secondary" disabled={!revealed} onClick={() => void grade(card, false)}><Icon name="RotateCcw" size={15} /> Again</button>
        <button className="btn btn-primary" disabled={!revealed} onClick={() => void grade(card, true)}><Icon name="Check" size={15} /> Got it</button>
        <button className="btn btn-ghost" onClick={() => onEdit(card)}><Icon name="Pencil" size={14} /> Edit card</button>
        <button className="btn btn-ghost" onClick={onAdd}><Icon name="Plus" size={14} /> Add word</button>
      </div>
      <p className="muted small studio-tip">“Got it” raises mastery by 25% and marks a card Mastered at 100%. “Again” lowers it by 10% so difficult words return sooner.</p>
    </section>
  );
}

// ---------------- Debate ----------------

const ARGUMENT_COLUMNS: { id: string; label: string; hint: string }[] = [
  { id: 'claim', label: 'Claim', hint: 'What are you asserting?' },
  { id: 'evidence', label: 'Evidence', hint: 'Facts, data, examples' },
  { id: 'warrant', label: 'Warrant', hint: 'Why the evidence proves the claim' },
  { id: 'impact', label: 'Impact', hint: 'Why it matters' },
  { id: 'rebuttal', label: 'Rebuttal', hint: 'Strongest counter & your answer' },
];

export function DebateStudio({ entries, onEdit }: { entries: Entry[]; onEdit: (entry: Entry) => void }) {
  if (!entries.length) return null;
  return (
    <section className="studio-panel debate-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Scale" size={13} /> DebateRoom studio</span>
          <h3>Argument maps</h3>
        </div>
        <span className="muted small">Claim → Evidence → Warrant → Impact → Rebuttal</span>
      </div>
      <div className="argument-maps">
        {entries.map((entry) => {
          const cols = ARGUMENT_COLUMNS.filter((c) => String(entry.data?.[c.id] ?? '').trim());
          return (
            <article key={entry.id} className="argument-map">
              <div className="argument-head">
                <div>
                  <span className="argument-motion">{String(entry.data?.motion || entry.title)}</span>
                  <div className="argument-title-row">
                    <strong>{entry.title}</strong>
                    {Boolean(entry.data?.position) && <span className="pill pill-primary">{String(entry.data.position)}</span>}
                    {entry.rating > 0 && <span className="rating-stars" aria-label={`Strength ${entry.rating} of 5`}>{'★'.repeat(entry.rating)}{'☆'.repeat(5 - entry.rating)}</span>}
                  </div>
                </div>
                <div className="row gap-xs">
                  <span className={`pill pill-${entry.status === 'Active' ? 'ok' : entry.status === 'Contested' ? 'warn' : 'muted'}`}>{entry.status}</span>
                  <button className="icon-btn subtle" onClick={() => onEdit(entry)} aria-label={`Edit ${entry.title}`}><Icon name="Pencil" size={14} /></button>
                </div>
              </div>
              {cols.length === 0 ? (
                <p className="muted small">Open this argument to fill in its claim, evidence, warrant, impact and rebuttal.</p>
              ) : (
                <div className="argument-grid">
                  {cols.map((c, i) => (
                    <div key={c.id} className="argument-cell">
                      <span className="argument-label"><em>{i + 1}</em> {c.label}</span>
                      <p>{String(entry.data[c.id])}</p>
                    </div>
                  ))}
                </div>
              )}
              {entry.content && <p className="argument-notes">{truncate(entry.content, 240)}</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- Venture: finance + inventory ----------------

export function FinanceStudio({ entries, onAdd }: { entries: Entry[]; onAdd: () => void }) {
  const totals = useMemo(() => financeTotals(entries), [entries]);
  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (String(e.data.kind ?? '') !== 'Expense') continue;
      const cat = String(e.data.category || 'Uncategorised');
      map.set(cat, (map.get(cat) ?? 0) + (Number(e.data.amount) || 0));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [entries]);
  const maxCat = Math.max(1, ...categories.map(([, v]) => v));

  return (
    <section className="studio-panel finance-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Wallet" size={13} /> Venture studio</span>
          <h3>Money in motion</h3>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={onAdd}><Icon name="Plus" size={14} /> Record entry</button>
      </div>
      <div className="studio-metrics">
        <div className="studio-metric"><span>Income</span><strong className="text-ok">{formatMoney(totals.income)}</strong></div>
        <div className="studio-metric"><span>Expenses</span><strong className="text-danger">{formatMoney(totals.expense)}</strong></div>
        <div className="studio-metric"><span>Net</span><strong className={totals.net >= 0 ? 'text-ok' : 'text-danger'}>{formatMoney(totals.net)}</strong></div>
        <div className="studio-metric"><span>Saved / invested</span><strong>{formatMoney(totals.saving)}</strong></div>
      </div>
      {categories.length > 0 && (
        <div className="category-bars">
          {categories.map(([cat, val]) => (
            <div key={cat} className="category-bar-row">
              <span>{cat}</span>
              <div className="category-bar"><i style={{ width: `${Math.max(4, (val / maxCat) * 100)}%` }} /></div>
              <strong>{formatMoney(val)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function InventoryStudio({ entries, onAdd }: { entries: Entry[]; onAdd: () => void }) {
  const stats = useMemo(() => inventoryStats(entries), [entries]);
  return (
    <section className="studio-panel inventory-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Package" size={13} /> Venture studio</span>
          <h3>Inventory & stock</h3>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={onAdd}><Icon name="Plus" size={14} /> Add item</button>
      </div>
      <div className="studio-metrics">
        <div className="studio-metric"><span>Products</span><strong>{stats.items}</strong></div>
        <div className="studio-metric"><span>Units in stock</span><strong>{stats.units}</strong></div>
        <div className="studio-metric"><span>Cost value</span><strong>{formatMoney(stats.costValue)}</strong></div>
        <div className="studio-metric"><span>Retail value</span><strong>{formatMoney(stats.retailValue)}</strong></div>
      </div>
      {stats.lowStock.length > 0 ? (
        <div className="low-stock-strip">
          <Icon name="TriangleAlert" size={15} />
          <span><strong>Reorder soon:</strong> {stats.lowStock.map((e) => `${e.title} (${Number(e.data.quantity) || 0} left)`).join(', ')}</span>
        </div>
      ) : (
        <p className="muted small">No items at or below their reorder level. Set a reorder level on any item to get flagged here.</p>
      )}
    </section>
  );
}

// ---------------- Opportunities / deadlines ----------------

export function DeadlinesStudio({ deadlines, onEdit }: { deadlines: DeadlineInfo[]; onEdit: (entry: Entry) => void }) {
  const upcoming = deadlines.filter((d) => d.days >= 0).slice(0, 4);
  return (
    <section className="studio-panel deadline-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Trophy" size={13} /> Opportunity Centre</span>
          <h3>Deadline radar</h3>
        </div>
        <span className="muted small">{deadlines.filter((d) => d.days >= 0).length} upcoming · {deadlines.filter((d) => d.days < 0).length} past</span>
      </div>
      {upcoming.length === 0 ? (
        <p className="muted small">No dated opportunities yet. Add a deadline field when creating a scholarship, fellowship, internship or grant.</p>
      ) : (
        <div className="deadline-radar">
          {upcoming.map((d) => {
            const dl = dueLabel(d.deadline);
            return (
              <button key={d.entry.id} className="deadline-radar-row" onClick={() => onEdit(d.entry)}>
                <span className={`days-badge pill-${dl.tone}`}>
                  <strong>{d.days}</strong>
                  <small>{d.days === 1 ? 'day' : 'days'}</small>
                </span>
                <span className="deadline-radar-copy">
                  <strong>{d.entry.title}</strong>
                  <small>{[d.entry.data?.organisation, d.entry.data?.category, formatDate(d.deadline)].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="pill pill-muted">{d.entry.status}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------- Library / reading ----------------

export function ReadingStudio({ entries, onEdit }: { entries: Entry[]; onEdit: (entry: Entry) => void }) {
  const stats = useMemo(() => readingStats(entries), [entries]);
  const active = entries.filter((e) => e.status === 'Reading').slice(0, 4);
  return (
    <section className="studio-panel reading-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Library" size={13} /> Library studio</span>
          <h3>Reading room</h3>
        </div>
        <span className="muted small">{stats.pagesTotal > 0 ? `${stats.pagesRead}/${stats.pagesTotal} pages` : `${entries.length} volumes`}</span>
      </div>
      <div className="studio-metrics">
        <div className="studio-metric"><span>Reading now</span><strong>{stats.reading}</strong></div>
        <div className="studio-metric"><span>Finished</span><strong>{stats.finished}</strong></div>
        <div className="studio-metric"><span>Want to read</span><strong>{stats.want}</strong></div>
        <div className="studio-metric"><span>Pages read</span><strong>{stats.pagesRead}</strong></div>
      </div>
      {active.length > 0 && (
        <div className="reading-now">
          {active.map((b) => (
            <button key={b.id} className="reading-now-row" onClick={() => onEdit(b)}>
              <span className="reading-now-copy">
                <strong>{b.title}</strong>
                <small>{String(b.data.author || 'Unknown author')} · {Number(b.data.pagesRead) || 0} of {Number(b.data.totalPages) || '?'} pages</small>
              </span>
              <span className="reading-now-bar"><ProgressBar value={bookProgress(b)} /></span>
              <strong>{bookProgress(b)}%</strong>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------- Research references ----------------

export function ReferencesStudio({ entries, onEdit }: { entries: Entry[]; onEdit: (entry: Entry) => void }) {
  const { toast } = useApp();
  const [style, setStyle] = useState<CitationStyle>('apa');
  if (!entries.length) return null;
  return (
    <section className="studio-panel reference-studio">
      <div className="studio-head">
        <div>
          <span className="eyebrow"><Icon name="Quote" size={13} /> Research studio</span>
          <h3>Citation generator</h3>
        </div>
        <div className="seg-tabs sm" role="tablist" aria-label="Citation style">
          {CITATION_STYLES.map((s) => (
            <button key={s.id} role="tab" aria-selected={style === s.id} className={`seg-tab ${style === s.id ? 'active' : ''}`} onClick={() => setStyle(s.id)}>{s.label}</button>
          ))}
        </div>
      </div>
      <div className="citation-list">
        {entries.map((ref) => (
          <div key={ref.id} className="citation-row">
            <div className="citation-copy">
              <span>{formatCitation(ref, style)}</span>
              <small>In-text: {inTextCitation(ref, style)}</small>
            </div>
            <div className="row gap-xs">
              <button
                className="icon-btn subtle"
                title="Copy full citation"
                aria-label={`Copy citation for ${ref.title}`}
                onClick={async () => {
                  const ok = await copyText(`${formatCitation(ref, style)} ${inTextCitation(ref, style)}`);
                  toast(ok ? 'Citation copied to clipboard.' : 'Could not access the clipboard — select the text manually.', ok ? 'success' : 'info');
                }}
              >
                <Icon name="Copy" size={15} />
              </button>
              <button className="icon-btn subtle" title="Edit reference" aria-label={`Edit ${ref.title}`} onClick={() => onEdit(ref)}>
                <Icon name="Pencil" size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted small studio-tip">Citations are generated from the Author(s), Year, Source and DOI / URL fields of each reference. Switch styles anytime.</p>
    </section>
  );
}
