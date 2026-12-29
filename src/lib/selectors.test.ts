import { describe, expect, it } from 'vitest';
import type { AppData, Assessment, Entry, Task } from '../types';
import { createDemoData } from '../test/demoData';
import {
  academicOverview,
  activityByDate,
  activityStreak,
  ancestorPath,
  buildNotifications,
  calendarItems,
  childrenOf,
  courseProgress,
  deadlineEntries,
  entryRole,
  financeTotals,
  inventoryStats,
  pathwayProgress,
  projectProgress,
  rootUnits,
  subtreeIds,
  unitStats,
  upcomingItems,
  weightedAverage,
} from './selectors';
import { addDays, nowISO, todayISO } from './utils';

function baseData(): AppData {
  return createDemoData();
}

describe('unit tree helpers', () => {
  it('seeds a dynamic architecture with faculties at the root', () => {
    const data = baseData();
    const roots = rootUnits(data.units);
    expect(roots.length).toBeGreaterThanOrEqual(5);
    expect(roots.every((u) => u.parentId === null)).toBe(true);
    // every seeded unit is reachable from a root (no orphans)
    const reachable = new Set<string>();
    for (const r of roots) for (const id of subtreeIds(data.units, r.id)) reachable.add(id);
    expect(reachable.size).toBe(data.units.length);
  });

  it('collects descendants at arbitrary depth', () => {
    const data = baseData();
    const units = [
      ...data.units,
      { ...data.units[1], id: 'fac-custom', parentId: null, name: 'Faculty of Future Studies', type: 'faculty' as const, collections: [] },
      { ...data.units[1], id: 'dept-custom', parentId: 'fac-custom', name: 'Dept of Synthetic Biology', type: 'department' as const },
      { ...data.units[1], id: 'sub-custom', parentId: 'dept-custom', name: 'Lab of Protein Design', type: 'laboratory' as const },
    ];
    const ids = subtreeIds(units, 'fac-custom');
    expect(ids.sort()).toEqual(['dept-custom', 'fac-custom', 'sub-custom']);
    expect(childrenOf(units, 'fac-custom').map((u) => u.id)).toEqual(['dept-custom']);
    expect(ancestorPath(units, 'sub-custom').map((u) => u.name)).toEqual([
      'Faculty of Future Studies',
      'Dept of Synthetic Biology',
      'Lab of Protein Design',
    ]);
  });

  it('includes a newly created unit in stats and progress tracking', () => {
    const data = baseData();
    const ts = nowISO();
    data.units.push({
      id: 'fac-new',
      type: 'faculty',
      name: 'Faculty of Astrobiology',
      description: '',
      icon: 'Sparkles',
      color: '#5B3A8C',
      parentId: null,
      order: 99,
      template: 'research',
      collections: [],
      tags: [],
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    });
    data.courses.push({
      id: 'c-new',
      unitId: 'fac-new',
      title: 'Life in Extreme Environments',
      description: '',
      level: 'Foundations',
      status: 'active',
      tags: [],
      createdAt: ts,
      updatedAt: ts,
    });
    data.lessons.push(
      { id: 'l-new-1', courseId: 'c-new', title: 'Hydrothermal vents', notes: '', minutes: 20, completed: true, order: 0, createdAt: ts, updatedAt: ts },
      { id: 'l-new-2', courseId: 'c-new', title: 'Europa', notes: '', minutes: 25, completed: false, order: 1, createdAt: ts, updatedAt: ts },
    );
    data.assessments.push({
      id: 'as-new',
      unitId: 'fac-new',
      courseId: 'c-new',
      kind: 'exam',
      title: 'Midterm',
      instructions: '',
      dueDate: addDays(todayISO(), 5),
      status: 'graded',
      score: 18,
      maxScore: 20,
      weight: 1,
      createdAt: ts,
      updatedAt: ts,
    });
    const stats = unitStats(data, 'fac-new');
    expect(stats.courses).toBe(1);
    expect(stats.lessonsTotal).toBe(2);
    expect(stats.lessonsDone).toBe(1);
    expect(stats.lessonPercent).toBe(50);
    expect(stats.average).toBeCloseTo(90);
    expect(courseProgress(data.lessons, 'c-new').nextLesson?.id).toBe('l-new-2');
    const overview = academicOverview(data);
    expect(overview.coursesTotal).toBe(data.courses.length);
    expect(overview.average).toBe(weightedAverage(data.assessments).average);
  });
});

describe('entry roles & progress', () => {
  it('resolves roles from collection definitions', () => {
    const data = baseData();
    const withRole = data.entries.filter((e) => entryRole(e, data.units) !== 'general');
    expect(withRole.length).toBeGreaterThan(0);
  });

  it('computes project progress from milestones', () => {
    const data = baseData();
    const entry: Entry = {
      id: 'e',
      unitId: null,
      collectionId: 'projects',
      type: 'project',
      title: 'Test',
      summary: '',
      content: '',
      tags: [],
      status: 'Active',
      rating: 0,
      progress: 10,
      url: '',
      data: { milestones: [{ id: '1', title: 'a', done: true }, { id: '2', title: 'b', done: false }] },
      createdAt: '',
      updatedAt: '',
    };
    expect(projectProgress(entry, data.units)).toBe(50);
    // project entries derive progress from milestones only
    entry.data = {};
    expect(projectProgress(entry, data.units)).toBe(0);
    // other collection entries use their stored progress
    entry.collectionId = 'notes';
    entry.type = 'note';
    entry.unitId = data.units[0].id;
    entry.progress = 10;
    expect(projectProgress(entry, data.units)).toBe(10);
  });

  it('summarises finance and inventory collections', () => {
    const data = baseData();
    const finance = data.entries.filter((e) => entryRole(e, data.units) === 'finance');
    const totals = financeTotals(finance);
    expect(totals.net).toBe(totals.income - totals.expense);
    const inventory = data.entries.filter((e) => entryRole(e, data.units) === 'inventory');
    const stats = inventoryStats(inventory);
    expect(stats.items).toBe(inventory.length);
    expect(stats.lowStock.every((e) => Number(e.data.quantity) <= Number(e.data.reorderLevel))).toBe(true);
  });
});

describe('pathways', () => {
  it('averages course completion and milestones', () => {
    const data = baseData();
    const pathway = data.pathways[0];
    expect(pathway).toBeDefined();
    const value = pathwayProgress(pathway, data);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(100);
    expect(pathwayProgress({ courseIds: ['missing'], milestones: [] }, data)).toBe(0);
  });
});

describe('notifications & calendar', () => {
  it('raises overdue, due-today and upcoming items from tasks, assessments, deadlines and events', () => {
    const data = baseData();
    const ts = nowISO();
    const task = (id: string, dueDate: string, status: Task['status'] = 'todo'): Task => ({
      id, title: `Task ${id}`, notes: '', dueDate, priority: 'high', status, unitId: null, tags: [], createdAt: ts, updatedAt: ts,
    });
    data.tasks = [task('overdue', addDays(todayISO(), -4)), task('today', todayISO()), task('soon', addDays(todayISO(), 2)), task('done', addDays(todayISO(), -4), 'done')];
    const exam: Assessment = {
      id: 'exam-1', unitId: data.units[0].id, courseId: null, kind: 'exam', title: 'Final', instructions: '',
      dueDate: addDays(todayISO(), 1), status: 'todo', score: null, maxScore: 100, weight: 1, createdAt: ts, updatedAt: ts,
    };
    data.assessments = [exam];
    data.events = [{ id: 'ev-1', title: 'Study ritual', description: '', date: todayISO(), startTime: '18:00', endTime: '', kind: 'ritual', unitId: null, createdAt: ts, updatedAt: ts }];

    const notifs = buildNotifications(data);
    const tones = Object.fromEntries(notifs.map((n) => [n.id, n.tone]));
    expect(tones['task-overdue-overdue-' + addDays(todayISO(), -4)]).toBe('danger');
    expect(tones['task-today-today-' + todayISO()]).toBe('warn');
    expect(tones['as-soon-exam-1-' + addDays(todayISO(), 1)]).toBe('warn');
    expect(tones['event-today-ev-1-' + todayISO()]).toBe('info');
    expect(notifs.some((n) => n.title === 'Task done')).toBe(false);
    // danger sorts before warn/info
    const order = notifs.map((n) => n.tone);
    expect(order.indexOf('danger')).toBeLessThan(order.indexOf('warn'));

    // Dismissed notifications are filtered out
    data.settings.dismissedNotifs = ['task-today-today-' + todayISO()];
    expect(buildNotifications(data).some((n) => n.id.includes('task-today'))).toBe(false);
  });

  it('tracks opportunity deadlines and skips closed ones in the past', () => {
    const data = baseData();
    const dl = deadlineEntries(data);
    expect(dl.length).toBeGreaterThan(0);
    expect(dl.every((d, i) => i === 0 || dl[i - 1].days <= d.days)).toBe(true);
  });

  it('builds calendar items and upcoming items from every source', () => {
    const data = baseData();
    const items = calendarItems(data);
    expect(items.some((i) => i.derived)).toBe(true);
    expect(items.some((i) => !i.derived)).toBe(true);
    const soon = upcomingItems(data, 14);
    const today = todayISO();
    expect(soon.every((i) => i.date >= today && !i.done)).toBe(true);
  });

  it('builds activity series and streak', () => {
    const data = baseData();
    data.activity = [
      { id: 'a1', date: todayISO(), type: 'lesson', unitId: null, label: '', createdAt: '' },
      { id: 'a2', date: addDays(todayISO(), -1), type: 'task', unitId: null, label: '', createdAt: '' },
    ];
    const series = activityByDate(data, 7);
    expect(series).toHaveLength(7);
    expect(series[series.length - 1].count).toBe(1);
    expect(activityStreak(data)).toBeGreaterThanOrEqual(2);
  });
});
