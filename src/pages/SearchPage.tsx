import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader } from '../components/ui';
import { buildSearchIndex, searchItems } from '../lib/search';
import { rootUnits, childrenOf } from '../lib/selectors';

const SUGGESTIONS = ['scholarship', 'grammar', 'African', 'philosophy', 'project', 'finance', 'debate', 'book'];

export function SearchPage() {
  const { data } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const initialQ = params.get('q') ?? '';
  const [query, setQuery] = useState(initialQ);
  const [kind, setKind] = useState('All');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const next = params.get('q') ?? '';
    setQuery((prev) => (prev === next ? prev : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.get('q')]);

  const index = useMemo(() => buildSearchIndex(data), [data]);
  const kinds = useMemo(() => ['All', ...Array.from(new Set(index.map((i) => i.kind)))], [index]);

  const allMatches = useMemo(() => (query.trim() ? searchItems(index, query, 120) : []), [index, query]);
  const results = useMemo(() => (kind === 'All' ? allMatches : allMatches.filter((r) => r.kind === kind)), [allMatches, kind]);

  const kindCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of allMatches) map.set(r.kind, (map.get(r.kind) ?? 0) + 1);
    return map;
  }, [allMatches]);

  const roots = useMemo(() => rootUnits(data.units), [data.units]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setKind('All');
    if (value.trim()) setParams({ q: value }, { replace: true });
    else setParams({}, { replace: true });
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Search"
        title="Find anything in your university"
        subtitle="One index across every unit, course, lesson, record, book, project, opportunity, assignment, pathway, task, event and archive file — including everything you add in the future."
      />

      <div className="search-hero card">
        <div className="search-hero-input">
          <Icon name="Search" size={22} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            placeholder="Search courses, notes, vocabulary, books, deadlines, tags…"
            aria-label="Search everything"
          />
          {query && (
            <button className="icon-btn subtle" onClick={() => updateQuery('')} aria-label="Clear search">
              <Icon name="X" size={17} />
            </button>
          )}
        </div>
        <div className="search-kinds" role="tablist" aria-label="Filter results by type">
          {kinds.map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} className={`kind-chip ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>
              {k} {k !== 'All' && <span>{kindCounts.get(k) ?? 0}</span>}
              {k === 'All' && query.trim() && <span>{allMatches.length}</span>}
            </button>
          ))}
        </div>
      </div>

      {!query.trim() ? (
        <div className="search-discovery">
          <section className="panel">
            <span className="eyebrow">Try searching for</span>
            <h2>Jump back in</h2>
            <div className="search-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion-chip" onClick={() => updateQuery(s)}>
                  <Icon name="Search" size={14} /> {s}
                </button>
              ))}
            </div>
            <p className="muted small">Search matches titles, summaries, notes, tags, custom field values and unit names. Results are ranked by relevance and recency.</p>
          </section>

          <section className="panel">
            <span className="eyebrow">Browse</span>
            <h2>Faculties &amp; units</h2>
            <div className="search-unit-grid">
              {roots.map((u) => {
                const kids = childrenOf(data.units, u.id);
                return (
                  <Link key={u.id} to={`/unit/${u.id}`} className="search-unit-card" style={{ ['--unit-color' as string]: u.color }}>
                    <span className="search-unit-icon"><Icon name={u.icon} size={18} /></span>
                    <span>
                      <strong>{u.name}</strong>
                      <small>{kids.length ? `${kids.length} sub-unit${kids.length === 1 ? '' : 's'}` : u.type}</small>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      ) : results.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="Search"
            title={kind === 'All' ? `Nothing matches “${query}”` : `No ${kind} matches for “${query}”`}
            text={kind === 'All' ? 'Check the spelling, try a shorter phrase, or search for a unit, tag or custom field value instead.' : 'Try the All filter to see matches from other types.'}
            action={kind !== 'All' ? <button className="btn btn-secondary btn-sm" onClick={() => setKind('All')}>Show all results</button> : <button className="btn btn-secondary btn-sm" onClick={() => updateQuery('')}>Clear search</button>}
          />
        </div>
      ) : (
        <section className="search-results">
          <div className="search-results-head">
            <span>{results.length} result{results.length === 1 ? '' : 's'}{kind !== 'All' ? ` in ${kind}` : ''} for “{query}”</span>
            {kind !== 'All' && <button className="text-link" onClick={() => setKind('All')}>Clear type filter</button>}
          </div>
          <div className="search-result-list card">
            {results.map((r) => (
              <button key={r.id} className="search-result-row" onClick={() => navigate(r.route)}>
                <span className="search-result-icon"><Icon name={r.icon} size={18} /></span>
                <span className="search-result-copy">
                  <strong>{r.title}</strong>
                  <small>{r.subtitle}</small>
                </span>
                <span className="palette-kind">{r.kind}</span>
                <Icon name="ArrowRight" size={15} className="search-result-arrow" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
