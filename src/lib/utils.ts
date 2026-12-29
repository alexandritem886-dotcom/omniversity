import type { Assessment, FieldDef, FieldType } from '../types';

export function uid(prefix = 'id'): string {
  const raw =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${raw}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = (iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysUntil(iso: string): number {
  if (!iso) return 99999;
  const target = parseISODate(iso);
  const today = parseISODate(todayISO());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return parseISODate(iso).toLocaleDateString('en-GB', opts);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', opts);
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return '';
  const diff = daysUntil(iso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < -1 && diff > -7) return `${Math.abs(diff)} days ago`;
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function dueLabel(iso: string): { text: string; tone: 'danger' | 'warn' | 'ok' | 'muted' } {
  if (!iso) return { text: 'No date', tone: 'muted' };
  const diff = daysUntil(iso);
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, tone: 'danger' };
  if (diff === 0) return { text: 'Due today', tone: 'danger' };
  if (diff === 1) return { text: 'Due tomorrow', tone: 'warn' };
  if (diff <= 7) return { text: `In ${diff} days`, tone: 'warn' };
  return { text: formatDate(iso, { day: 'numeric', month: 'short' }), tone: 'muted' };
}

export function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function longToday(): string {
  return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function monthMatrix(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push(toISODate(d));
  }
  return days;
}

export function monthLabel(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

export function clamp(n: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, n));
}

export function pct(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function formatMoney(value: number, currency = '₦'): string {
  const abs = Math.abs(value);
  const formatted = abs >= 1000000 ? `${(abs / 1000000).toFixed(abs % 1000000 === 0 ? 0 : 1)}m` : abs.toLocaleString('en-NG', { maximumFractionDigits: 2 });
  return `${value < 0 ? '-' : ''}${currency}${formatted}`;
}

export function gradePercent(score: number, max: number): number {
  if (!max) return 0;
  return (score / max) * 100;
}

export function gradeLetter(percent: number): string {
  if (percent >= 90) return 'A';
  if (percent >= 80) return 'B';
  if (percent >= 70) return 'C';
  if (percent >= 60) return 'D';
  if (percent >= 50) return 'E';
  return 'F';
}

export function gradeTone(percent: number): 'ok' | 'warn' | 'danger' {
  if (percent >= 70) return 'ok';
  if (percent >= 50) return 'warn';
  return 'danger';
}

export function weightedAverage(assessments: Assessment[]): { average: number | null; graded: number; totalWeight: number } {
  const graded = assessments.filter((a) => a.status === 'graded' && typeof a.score === 'number' && a.maxScore > 0);
  if (!graded.length) return { average: null, graded: 0, totalWeight: 0 };
  let weighted = 0;
  let weights = 0;
  for (const a of graded) {
    const w = a.weight > 0 ? a.weight : 1;
    weighted += (Number(a.score) / a.maxScore) * 100 * w;
    weights += w;
  }
  return { average: weights ? weighted / weights : null, graded: graded.length, totalWeight: weights };
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'field';
}

export function truncate(text: string, n = 140): string {
  if (!text) return '';
  return text.length > n ? `${text.slice(0, n).trimEnd()}…` : text;
}

export function downloadText(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'application/octet-stream' });
}

export function bytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fieldHasValue(field: FieldDef, value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (field.type === 'checkbox') return value === true;
  return true;
}

export function emptyFieldValue(type: FieldType): unknown {
  switch (type) {
    case 'checkbox':
      return false;
    case 'milestones':
    case 'tags':
      return [];
    case 'number':
    case 'currency':
    case 'rating':
    case 'progress':
      return type === 'progress' ? 0 : 0;
    default:
      return '';
  }
}

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: 'Short text',
  textarea: 'Long text',
  number: 'Number',
  currency: 'Money',
  date: 'Date',
  select: 'Single choice',
  tags: 'Tags',
  rating: 'Rating (1–5)',
  progress: 'Progress (%)',
  url: 'Link',
  checkbox: 'Checkbox',
  milestones: 'Milestones',
};

export function formatFieldValue(field: FieldDef, value: unknown): string {
  if (!fieldHasValue(field, value)) return '';
  switch (field.type) {
    case 'currency':
      return formatMoney(Number(value));
    case 'progress':
      return `${clamp(Number(value))}%`;
    case 'rating':
      return '★'.repeat(Number(value)) + '☆'.repeat(Math.max(0, 5 - Number(value)));
    case 'date':
      return formatDate(String(value));
    case 'tags':
      return (value as string[]).join(', ');
    case 'checkbox':
      return value ? 'Yes' : 'No';
    case 'milestones':
      return `${(value as { done: boolean }[]).filter((m) => m.done).length}/${(value as unknown[]).length}`;
    case 'url':
      return String(value);
    default:
      return String(value);
  }
}
