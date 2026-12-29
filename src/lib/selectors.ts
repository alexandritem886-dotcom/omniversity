import type {
  AcademicUnit,
  AppData,
  Assessment,
  CalendarEvent,
  CollectionDef,
  CollectionRole,
  Course,
  Entry,
  Lesson,
  Milestone,
  Task,
} from '../types';
import { addDays, clamp, daysUntil, pct, todayISO, weightedAverage } from './utils';

export { weightedAverage };

export function sortUnits(units: AcademicUnit[]): AcademicUnit[] {
  return [...units].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
}

export function rootUnits(units: AcademicUnit[]): AcademicUnit[] {
  return sortUnits(units.filter((u) => !u.parentId));
}

export function childrenOf(units: AcademicUnit[], parentId: string | null): AcademicUnit[] {
  return sortUnits(units.filter((u) => (u.parentId ?? null) === (parentId ?? null)));
}

export function subtreeIds(units: AcademicUnit[], rootId: string): string[] {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const u of units) {
      if (u.parentId && ids.has(u.parentId) && !ids.has(u.id)) {
        ids.add(u.id);
        changed = true;
      }
    }
  }
  return [...ids];
}

export function ancestorPath(units: AcademicUnit[], unitId: string | null | undefined): AcademicUnit[] {
  if (!unitId) return [];
  const map = new Map(units.map((u) => [u.id, u]));
  const path: AcademicUnit[] = [];
  let cur = map.get(unitId);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? map.get(cur.parentId) : undefined;
  }
  return path;
}

export function topLevelOf(units: AcademicUnit[], unitId: string | null | undefined): AcademicUnit | undefined {
  const path = ancestorPath(units, unitId);
  return path[0];
}

export function unitName(units: AcademicUnit[], unitId: string | null | undefined, fallback = 'Unassigned'): string {
  if (!unitId) return fallback;
  return units.find((u) => u.id === unitId)?.name ?? fallback;
}

export function findCollection(units: AcademicUnit[], unitId: string | null, collectionId: string): { unit?: AcademicUnit; collection?: CollectionDef } {
  if (!unitId) return {};
  const unit = units.find((u) => u.id === unitId);
  return { unit, collection: unit?.collections.find((c) => c.id === collectionId) };
}

export function entryRole(entry: Entry, units: AcademicUnit[]): CollectionRole {
  if (entry.type === 'project' && entry.collectionId === 'projects' && !entry.unitId) return 'projects';
  return findCollection(units, entry.unitId, entry.collectionId).collection?.role ?? 'general';
}

export function entryCollection(entry: Entry, units: AcademicUnit[]): CollectionDef | undefined {
  return findCollection(units, entry.unitId, entry.collectionId).collection;
}

export function isProjectEntry(entry: Entry, units: AcademicUnit[]): boolean {
  return entryRole(entry, units) === 'projects' || entry.type === 'project';
}

export function milestonesOf(value: unknown): Milestone[] {
  return Array.isArray(value) ? (value as Milestone[]) : [];
}

export function milestoneProgress(value: unknown): number {
  const ms = milestonesOf(value);
  if (!ms.length) return 0;
  return pct(ms.filter((m) => m.done).length, ms.length);
}

export function projectProgress(entry: Entry, units: AcademicUnit[]): number {
  const role = entryRole(entry, units);
  const ms = milestonesOf(entry.data?.milestones);
  if (role === 'projects' || entry.type === 'project' || ms.length) return milestoneProgress(entry.data?.milestones);
  return clamp(entry.progress);
}

export function bookProgress(entry: Entry): number {
  const read = Number(entry.data?.pagesRead) || 0;
  const total = Number(entry.data?.totalPages) || 0;
  if (total <= 0) return entry.status === 'Finished' ? 100 : 0;
  return clamp(Math.round((read / total) * 100));
}

export function courseProgress(lessons: Lesson[], courseId: string): { total: number; done: number; percent: number; nextLesson?: Lesson } {
  const own = lessons.filter((l) => l.courseId === courseId).sort((a, b) => a.order - b.order);
  const done = own.filter((l) => l.completed).length;
  return {
    total: own.length,
    done,
    percent: pct(done, own.length),
    nextLesson: own.find((l) => !l.completed),
  };
}

export interface UnitStats {
  courses: number;
  activeCourses: number;
  lessonsTotal: number;
  lessonsDone: number;
  lessonPercent: number;
  entries: number;
  average: number | null;
  graded: number;
  childUnits: number;
}

export function unitStats(data: AppData, unitId: string): UnitStats {
  const ids = new Set(subtreeIds(data.units, unitId));
  const courses = data.courses.filter((c) => ids.has(c.unitId));
  const courseIds = new Set(courses.map((c) => c.id));
  const lessons = data.lessons.filter((l) => courseIds.has(l.courseId));
  const done = lessons.filter((l) => l.completed).length;
  const assessments = data.assessments.filter((a) => ids.has(a.unitId));
  const avg = weightedAverage(assessments);
  return {
    courses: courses.length,
    activeCourses: courses.filter((c) => c.status === 'active').length,
    lessonsTotal: lessons.length,
    lessonsDone: done,
    lessonPercent: pct(done, lessons.length),
    entries: data.entries.filter((e) => e.unitId && ids.has(e.unitId)).length,
    average: avg.average,
    graded: avg.graded,
    childUnits: data.units.filter((u) => u.parentId === unitId).length,
  };
}

export function unitIdsForCourse(data: AppData, course: Course): string[] {
  return subtreeIds(data.units, course.unitId);
}

export interface AcademicOverview {
  coursesTotal: number;
  activeCourses: number;
  lessonsTotal: number;
  lessonsDone: number;
  percent: number;
  average: number | null;
  graded: number;
  openAssessments: number;
  overdueAssessments: number;
  pathways: number;
}

export function academicOverview(data: AppData): AcademicOverview {
  const total = data.lessons.length;
  const done = data.lessons.filter((l) => l.completed).length;
  const avg = weightedAverage(data.assessments);
  const today = todayISO();
  return {
    coursesTotal: data.courses.length,
    activeCourses: data.courses.filter((c) => c.status === 'active').length,
    lessonsTotal: total,
    lessonsDone: done,
    percent: pct(done, total),
    average: avg.average,
    graded: avg.graded,
    openAssessments: data.assessments.filter((a) => a.status !== 'graded').length,
    overdueAssessments: data.assessments.filter((a) => a.status !== 'graded' && a.status !== 'submitted' && a.dueDate < today).length,
    pathways: data.pathways.length,
  };
}

export function pathwayProgress(pathway: { courseIds: string[]; milestones: Milestone[] }, data: AppData): number {
  const coursePercents = pathway.courseIds
    .map((id) => data.courses.find((c) => c.id === id))
    .filter(Boolean)
    .map((c) => courseProgress(data.lessons, c!.id).percent);
  const ms = pathway.milestones;
  const parts: number[] = [...coursePercents, ...ms.map((m) => (m.done ? 100 : 0))];
  if (!parts.length) return 0;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}

export function nextLessonForCourse(data: AppData, courseId: string): Lesson | undefined {
  return courseProgress(data.lessons, courseId).nextLesson;
}

export function activeCoursesSorted(data: AppData): Course[] {
  return data.courses
    .filter((c) => c.status === 'active')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function tasksSorted(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'todo' ? -1 : 1;
    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || priorityRank(b.priority) - priorityRank(a.priority);
  });
}

export function priorityRank(p: Task['priority']): number {
  return p === 'high' ? 3 : p === 'medium' ? 2 : 1;
}

export function financeTotals(entries: Entry[]): { income: number; expense: number; saving: number; net: number } {
  let income = 0;
  let expense = 0;
  let saving = 0;
  for (const e of entries) {
    const amount = Number(e.data?.amount) || 0;
    const kind = String(e.data?.kind ?? '');
    if (kind === 'Income') income += amount;
    else if (kind === 'Expense') expense += amount;
    else if (kind === 'Saving' || kind === 'Investment') saving += amount;
  }
  return { income, expense, saving, net: income - expense };
}

export function inventoryStats(entries: Entry[]): { items: number; units: number; costValue: number; retailValue: number; lowStock: Entry[] } {
  let units = 0;
  let costValue = 0;
  let retailValue = 0;
  const lowStock: Entry[] = [];
  for (const e of entries) {
    const qty = Number(e.data?.quantity) || 0;
    const cost = Number(e.data?.unitCost) || 0;
    const price = Number(e.data?.price) || 0;
    const reorder = Number(e.data?.reorderLevel) || 0;
    units += qty;
    costValue += qty * cost;
    retailValue += qty * price;
    if (reorder > 0 && qty <= reorder) lowStock.push(e);
  }
  return { items: entries.length, units, costValue, retailValue, lowStock };
}

export interface DeadlineInfo {
  entry: Entry;
  deadline: string;
  days: number;
}

export function deadlineEntries(data: AppData): DeadlineInfo[] {
  const out: DeadlineInfo[] = [];
  for (const e of data.entries) {
    const role = entryRole(e, data.units);
    if (role !== 'deadlines') continue;
    const deadline = String(e.data?.deadline ?? '');
    if (!deadline) continue;
    if (['Closed', 'Offer', 'Applied', 'Interview'].includes(e.status) && daysUntil(deadline) < 0) continue;
    out.push({ entry: e, deadline, days: daysUntil(deadline) });
  }
  return out.sort((a, b) => a.days - b.days);
}

export function opportunitiesForUnit(data: AppData, unitId: string): DeadlineInfo[] {
  const ids = new Set(subtreeIds(data.units, unitId));
  return deadlineEntries(data).filter((d) => d.entry.unitId && ids.has(d.entry.unitId));
}

export function upcomingDeadlines(data: AppData, withinDays = 30): DeadlineInfo[] {
  return deadlineEntries(data).filter((d) => d.days <= withinDays);
}

export function readingStats(entries: Entry[]): { reading: number; finished: number; want: number; pagesRead: number; pagesTotal: number } {
  let reading = 0;
  let finished = 0;
  let want = 0;
  let pagesRead = 0;
  let pagesTotal = 0;
  for (const e of entries) {
    if (e.status === 'Reading') reading += 1;
    else if (e.status === 'Finished') finished += 1;
    else if (e.status === 'Want to Read') want += 1;
    pagesRead += Number(e.data?.pagesRead) || 0;
    pagesTotal += Number(e.data?.totalPages) || 0;
  }
  return { reading, finished, want, pagesRead, pagesTotal };
}

export type NotifTone = 'danger' | 'warn' | 'info' | 'success';

export interface NotificationItem {
  id: string;
  title: string;
  subtitle: string;
  tone: NotifTone;
  route: string;
  icon: string;
  date?: string;
}

export function buildNotifications(data: AppData): NotificationItem[] {
  const today = todayISO();
  const within = (iso: string, n: number) => {
    const d = daysUntil(iso);
    return d >= 0 && d <= n;
  };
  const out: NotificationItem[] = [];

  for (const t of data.tasks) {
    if (t.status !== 'todo') continue;
    const d = daysUntil(t.dueDate);
    if (d < 0) {
      out.push({ id: `task-overdue-${t.id}-${t.dueDate}`, title: t.title, subtitle: `Overdue by ${Math.abs(d)} ${Math.abs(d) === 1 ? 'day' : 'days'}`, tone: 'danger', route: '/tasks', icon: 'CircleAlert', date: t.dueDate });
    } else if (d === 0) {
      out.push({ id: `task-today-${t.id}-${t.dueDate}`, title: t.title, subtitle: 'Task due today', tone: 'warn', route: '/tasks', icon: 'ListTodo', date: t.dueDate });
    } else if (d <= 3) {
      out.push({ id: `task-soon-${t.id}-${t.dueDate}`, title: t.title, subtitle: `Task due in ${d} ${d === 1 ? 'day' : 'days'}`, tone: 'info', route: '/tasks', icon: 'ListTodo', date: t.dueDate });
    }
  }

  for (const a of data.assessments) {
    if (a.status === 'graded') continue;
    const d = daysUntil(a.dueDate);
    if (d < 0) {
      out.push({ id: `as-overdue-${a.id}-${a.dueDate}`, title: a.title, subtitle: `${a.kind === 'exam' ? 'Exam' : 'Assignment'} overdue by ${Math.abs(d)} ${Math.abs(d) === 1 ? 'day' : 'days'}`, tone: 'danger', route: '/academics?tab=assessments', icon: a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList', date: a.dueDate });
    } else if (d <= 7) {
      out.push({ id: `as-soon-${a.id}-${a.dueDate}`, title: a.title, subtitle: `${a.kind === 'exam' ? 'Exam' : 'Assignment'} ${d === 0 ? 'is today' : `in ${d} ${d === 1 ? 'day' : 'days'}`}`, tone: d <= 2 ? 'warn' : 'info', route: '/academics?tab=assessments', icon: a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList', date: a.dueDate });
    }
  }

  for (const dl of deadlineEntries(data)) {
    if (dl.days < 0 || dl.days > 30) continue;
    if (['Applied', 'Interview', 'Offer', 'Closed'].includes(dl.entry.status)) continue;
    out.push({
      id: `deadline-${dl.entry.id}-${dl.deadline}`,
      title: dl.entry.title,
      subtitle: dl.days === 0 ? 'Opportunity deadline is today' : `Opportunity deadline in ${dl.days} ${dl.days === 1 ? 'day' : 'days'}`,
      tone: dl.days <= 3 ? 'danger' : dl.days <= 10 ? 'warn' : 'info',
      route: dl.entry.unitId ? `/unit/${dl.entry.unitId}?collection=${dl.entry.collectionId}` : '/tasks',
      icon: 'Trophy',
      date: dl.deadline,
    });
  }

  for (const e of data.events) {
    const d = daysUntil(e.date);
    if (d === 0) {
      out.push({ id: `event-today-${e.id}-${e.date}`, title: e.title, subtitle: e.startTime ? `Today at ${e.startTime}` : 'Event today', tone: 'info', route: '/calendar', icon: 'CalendarDays', date: e.date });
    } else if (d > 0 && d <= 1) {
      out.push({ id: `event-soon-${e.id}-${e.date}`, title: e.title, subtitle: `Tomorrow${e.startTime ? ` at ${e.startTime}` : ''}`, tone: 'info', route: '/calendar', icon: 'CalendarDays', date: e.date });
    }
  }

  const order: Record<NotifTone, number> = { danger: 0, warn: 1, info: 2, success: 3 };
  return out
    .filter((n) => !(data.settings.dismissedNotifs ?? []).includes(n.id))
    .sort((a, b) => order[a.tone] - order[b.tone] || (a.date ?? '').localeCompare(b.date ?? ''));
}

export type CalendarItemKind = 'event' | 'study' | 'ritual' | 'task' | 'assignment' | 'exam' | 'deadline';

export interface CalendarItem {
  id: string;
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  kind: CalendarItemKind;
  route: string;
  unitId?: string | null;
  derived: boolean;
  done?: boolean;
  description?: string;
}

export function calendarItems(data: AppData): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const e of data.events) {
    items.push({
      id: e.id,
      date: e.date,
      title: e.title,
      startTime: e.startTime,
      endTime: e.endTime,
      kind: e.kind,
      route: '/calendar',
      unitId: e.unitId,
      derived: false,
      description: e.description,
    });
  }
  for (const t of data.tasks) {
    if (!t.dueDate) continue;
    items.push({ id: `task-${t.id}`, date: t.dueDate, title: t.title, startTime: '', endTime: '', kind: 'task', route: '/tasks', unitId: t.unitId, derived: true, done: t.status === 'done', description: t.notes });
  }
  for (const a of data.assessments) {
    if (!a.dueDate || a.status === 'graded') continue;
    items.push({
      id: `as-${a.id}`,
      date: a.dueDate,
      title: a.title,
      startTime: '',
      endTime: '',
      kind: a.kind === 'exam' ? 'exam' : 'assignment',
      route: '/academics?tab=assessments',
      unitId: a.unitId,
      derived: true,
      done: a.status === 'submitted',
      description: a.instructions,
    });
  }
  for (const dl of deadlineEntries(data)) {
    items.push({
      id: `dl-${dl.entry.id}`,
      date: dl.deadline,
      title: dl.entry.title,
      startTime: '',
      endTime: '',
      kind: 'deadline',
      route: dl.entry.unitId ? `/unit/${dl.entry.unitId}?collection=${dl.entry.collectionId}` : '/tasks',
      unitId: dl.entry.unitId,
      derived: true,
      description: String(dl.entry.data?.organisation ?? ''),
    });
  }
  return items;
}

export function upcomingItems(data: AppData, days = 14): CalendarItem[] {
  const today = todayISO();
  const limit = addDays(today, days);
  const order: Record<CalendarItemKind, number> = { exam: 0, deadline: 1, assignment: 2, task: 3, study: 4, event: 5, ritual: 6 };
  return calendarItems(data)
    .filter((i) => i.date >= today && i.date <= limit && !i.done)
    .sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || (a.startTime || '00:00').localeCompare(b.startTime || '00:00'));
}

export function activityByDate(data: AppData, days = 14): { date: string; count: number; label: string }[] {
  const today = todayISO();
  const map = new Map<string, number>();
  for (const a of data.activity) map.set(a.date, (map.get(a.date) ?? 0) + 1);
  const out: { date: string; count: number; label: string }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    out.push({ date, count: map.get(date) ?? 0, label: date });
  }
  return out;
}

export function activityStreak(data: AppData): number {
  const dates = new Set(data.activity.map((a) => a.date));
  let streak = 0;
  let cursor = todayISO();
  if (!dates.has(cursor)) cursor = addDays(cursor, -1);
  while (dates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function unitPathLabel(units: AcademicUnit[], unitId: string | null | undefined): string {
  return ancestorPath(units, unitId)
    .map((u) => u.name)
    .join(' › ');
}

export function eventSubtypeLabel(kind: CalendarEvent['kind'] | CalendarItemKind): string {
  const map: Record<string, string> = {
    event: 'Event',
    study: 'Study',
    ritual: 'Ritual',
    deadline: 'Deadline',
    exam: 'Exam',
    task: 'Task',
    assignment: 'Assignment',
  };
  return map[kind] ?? kind;
}

export function searchableText(parts: (string | undefined | null)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase();
}
