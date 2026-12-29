import type { Entry } from '../types';

export type CitationStyle = 'apa' | 'mla' | 'chicago';

export const CITATION_STYLES: { id: CitationStyle; label: string }[] = [
  { id: 'apa', label: 'APA 7' },
  { id: 'mla', label: 'MLA 9' },
  { id: 'chicago', label: 'Chicago' },
];

interface AuthorName {
  last: string;
  first: string;
}

function parseAuthors(raw: string): AuthorName[] {
  return raw
    .split(/;|\band\b|&/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => {
      if (name.includes(',')) {
        const [last, ...rest] = name.split(',');
        return { last: last.trim(), first: rest.join(' ').trim() };
      }
      const parts = name.split(/\s+/);
      const last = parts.pop() ?? name;
      return { last, first: parts.join(' ') };
    });
}

function initialsOf(first: string): string {
  return first
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => `${p[0].toUpperCase()}.`)
    .join(' ');
}

function apaAuthors(authors: AuthorName[]): string {
  if (!authors.length) return '';
  const formatted = authors.map((a) => `${a.last}, ${initialsOf(a.first)}`.trim());
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  if (formatted.length <= 20) return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
  return `${formatted.slice(0, 19).join(', ')}, … ${formatted[formatted.length - 1]}`;
}

function mlaAuthors(authors: AuthorName[]): string {
  if (!authors.length) return '';
  const full = (a: AuthorName) => `${a.first} ${a.last}`.trim();
  if (authors.length === 1) return `${authors[0].last}, ${authors[0].first}`.trim().replace(/,$/, '');
  if (authors.length === 2) return `${authors[0].last}, ${authors[0].first}, and ${full(authors[1])}`.trim();
  return `${authors[0].last}, ${authors[0].first}, et al.`.trim();
}

function chicagoAuthors(authors: AuthorName[]): string {
  if (!authors.length) return '';
  const full = (a: AuthorName) => `${a.first} ${a.last}`.trim();
  if (authors.length === 1) return `${authors[0].last}, ${authors[0].first}`.trim().replace(/,$/, '');
  if (authors.length === 2) return `${authors[0].last}, ${authors[0].first}, and ${full(authors[1])}`.trim();
  return `${authors[0].last}, ${authors[0].first}, et al.`.trim();
}

function linkSuffix(entry: Entry): string {
  const link = String(entry.data?.doiOrUrl ?? entry.url ?? '').trim();
  return link ? ` ${link}` : '';
}

export function formatCitation(entry: Entry, style: CitationStyle): string {
  const authors = parseAuthors(String(entry.data?.authors ?? entry.data?.author ?? ''));
  const year = String(entry.data?.year ?? '').trim();
  const title = entry.title.trim();
  const source = String(entry.data?.source ?? entry.data?.journal ?? '').trim();
  const link = linkSuffix(entry);

  if (style === 'apa') {
    const a = apaAuthors(authors);
    return `${a ? `${a} ` : ''}(${year || 'n.d.'}). ${title}.${source ? ` ${source}.` : ''}${link}`.trim();
  }
  if (style === 'mla') {
    const a = mlaAuthors(authors);
    const y = year || 'n.d.';
    const end = link ? `.${link}` : y.endsWith('.') ? '' : '.';
    return `${a ? `${a}. ` : ''}${title}.${source ? ` ${source},` : ''} ${y}${end}`.trim();
  }
  const a = chicagoAuthors(authors);
  const y = year || 'n.d.';
  const end = link ? `.${link}` : y.endsWith('.') ? '' : '.';
  return `${a ? `${a}. ` : ''}${title}.${source ? ` ${source},` : ''} ${y}${end}`.trim();
}

export function inTextCitation(entry: Entry, style: CitationStyle): string {
  const authors = parseAuthors(String(entry.data?.authors ?? entry.data?.author ?? ''));
  const year = String(entry.data?.year ?? 'n.d.').trim() || 'n.d.';
  const first = authors[0];
  const last = first ? first.last : entry.title;
  if (style === 'apa') {
    if (authors.length >= 3) return `(${last} et al., ${year})`;
    if (authors.length === 2) return `(${last} & ${authors[1].last}, ${year})`;
    return `(${last}, ${year})`;
  }
  return authors.length >= 3 ? `(${last} et al.)` : `(${last})`;
}
