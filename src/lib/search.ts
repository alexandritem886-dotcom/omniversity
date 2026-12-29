import type { AppData } from '../types';
import { bookProgress, entryRole, unitPathLabel } from './selectors';

export interface SearchItem {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  route: string;
  icon: string;
  keywords: string;
  updatedAt: string;
}

export function buildSearchIndex(data: AppData): SearchItem[] {
  const items: SearchItem[] = [];

  for (const u of data.units) {
    items.push({
      id: `unit-${u.id}`,
      kind: 'Unit',
      title: u.name,
      subtitle: unitPathLabel(data.units, u.id),
      route: `/unit/${u.id}`,
      icon: u.icon,
      keywords: `${u.type} ${u.description} ${u.tags.join(' ')}`.toLowerCase(),
      updatedAt: u.updatedAt,
    });
  }

  for (const c of data.courses) {
    items.push({
      id: `course-${c.id}`,
      kind: 'Course',
      title: c.title,
      subtitle: unitPathLabel(data.units, c.unitId),
      route: `/course/${c.id}`,
      icon: 'BookOpen',
      keywords: `${c.description} ${c.tags.join(' ')} ${c.level} ${c.status}`.toLowerCase(),
      updatedAt: c.updatedAt,
    });
  }

  for (const l of data.lessons) {
    const course = data.courses.find((c) => c.id === l.courseId);
    items.push({
      id: `lesson-${l.id}`,
      kind: 'Lesson',
      title: l.title,
      subtitle: course?.title ?? 'Lesson',
      route: `/course/${l.courseId}`,
      icon: l.completed ? 'CheckCircle2' : 'Circle',
      keywords: `${course?.title ?? ''} ${l.notes}`.toLowerCase(),
      updatedAt: l.updatedAt,
    });
  }

  for (const e of data.entries) {
    let route = '/ideas';
    if (e.type === 'idea') route = '/ideas';
    else if (e.unitId) route = `/unit/${e.unitId}?collection=${e.collectionId}`;
    else if (e.type === 'project') route = '/projects';
    const role = entryRole(e, data.units);
    const valueText = Object.values(e.data ?? {})
      .map((v) => (Array.isArray(v) ? JSON.stringify(v) : typeof v === 'object' ? '' : String(v)))
      .join(' ');
    items.push({
      id: `entry-${e.id}`,
      kind: role === 'books' ? 'Book' : role === 'projects' || e.type === 'project' ? 'Project' : role === 'deadlines' ? 'Opportunity' : 'Record',
      title: e.title,
      subtitle: e.unitId ? unitPathLabel(data.units, e.unitId) : e.type === 'idea' ? 'Idea Vault' : 'Project Manager',
      route,
      icon: e.type === 'idea' ? 'Lightbulb' : role === 'books' ? 'BookOpen' : role === 'deadlines' ? 'Trophy' : 'FileText',
      keywords: `${e.summary} ${e.content} ${e.tags.join(' ')} ${e.status} ${valueText}`.toLowerCase(),
      updatedAt: e.updatedAt,
    });
  }

  for (const a of data.assessments) {
    items.push({
      id: `assessment-${a.id}`,
      kind: a.kind === 'exam' ? 'Exam' : 'Assignment',
      title: a.title,
      subtitle: `${a.dueDate} · ${a.status}`,
      route: '/academics?tab=assessments',
      icon: a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList',
      keywords: `${a.instructions} ${a.status}`.toLowerCase(),
      updatedAt: a.updatedAt,
    });
  }

  for (const p of data.pathways) {
    items.push({
      id: `pathway-${p.id}`,
      kind: 'Pathway',
      title: p.title,
      subtitle: p.description,
      route: '/academics?tab=pathways',
      icon: 'Route',
      keywords: p.description.toLowerCase(),
      updatedAt: p.updatedAt,
    });
  }

  for (const t of data.tasks) {
    items.push({
      id: `task-${t.id}`,
      kind: 'Task',
      title: t.title,
      subtitle: t.dueDate ? `${t.status === 'done' ? 'Completed' : 'Due'} ${t.dueDate}` : 'No date',
      route: '/tasks',
      icon: t.status === 'done' ? 'CheckCircle2' : 'ListTodo',
      keywords: `${t.notes} ${t.tags.join(' ')} ${t.priority}`.toLowerCase(),
      updatedAt: t.updatedAt,
    });
  }

  for (const ev of data.events) {
    items.push({
      id: `event-${ev.id}`,
      kind: 'Event',
      title: ev.title,
      subtitle: `${ev.date}${ev.startTime ? ` · ${ev.startTime}` : ''}`,
      route: `/calendar?date=${ev.date}`,
      icon: 'CalendarDays',
      keywords: `${ev.description} ${ev.kind}`.toLowerCase(),
      updatedAt: ev.updatedAt,
    });
  }

  for (const f of data.files) {
    items.push({
      id: `file-${f.id}`,
      kind: 'Archive',
      title: f.name,
      subtitle: f.description || 'Personal Digital Archive',
      route: '/archive',
      icon: 'Archive',
      keywords: `${f.description} ${f.tags.join(' ')}`.toLowerCase(),
      updatedAt: f.updatedAt,
    });
  }

  return items;
}

export function searchItems(items: SearchItem[], query: string, limit = 50): SearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { item: SearchItem; score: number }[] = [];
  for (const item of items) {
    const title = item.title.toLowerCase();
    const haystack = `${title} ${item.subtitle.toLowerCase()} ${item.keywords} ${item.kind.toLowerCase()}`;
    if (!tokens.every((t) => haystack.includes(t))) continue;
    let score = 0;
    if (title === q) score += 20;
    else if (title.startsWith(q)) score += 12;
    else if (title.includes(q)) score += 8;
    for (const t of tokens) {
      if (title.includes(t)) score += 4;
      if (item.keywords.includes(t)) score += 1;
    }
    if (item.kind === 'Unit' || item.kind === 'Course') score += 2;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt))
    .slice(0, limit)
    .map((s) => s.item);
}

export function quickStatsForIndex(data: AppData): { books: number } {
  return { books: data.entries.filter((e) => entryRole(e, data.units) === 'books' && bookProgress(e) >= 0).length };
}
