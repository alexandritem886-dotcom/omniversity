import { describe, expect, it } from 'vitest';
import type { AcademicUnit, AppData, Entry, Pathway } from '../types';
import { createDemoData } from '../test/demoData';
import {
  applyCourseDeletion,
  applyUnitDeletion,
  descendantUnitIds,
  mergeBackupData,
  planCourseDeletion,
  planUnitDeletion,
} from './mutations';
import { nowISO, todayISO } from './utils';

function customUnit(over: Partial<AcademicUnit> & Pick<AcademicUnit, 'id' | 'name' | 'type'>): AcademicUnit {
  const ts = nowISO();
  return {
    description: '',
    icon: 'Sparkles',
    color: '#5B3A8C',
    parentId: null,
    order: 100,
    template: 'general',
    collections: [],
    tags: [],
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
    ...over,
  };
}

function withCustomTree(): AppData {
  const data = createDemoData();
  const ts = nowISO();
  data.units.push(
    customUnit({ id: 'fac-future', name: 'Faculty of Future Studies', type: 'faculty', template: 'research' }),
    customUnit({ id: 'dept-synth', name: 'Synthetic Biology', type: 'department', parentId: 'fac-future', template: 'research' }),
    customUnit({ id: 'lab-protein', name: 'Protein Design Lab', type: 'laboratory', parentId: 'dept-synth', template: 'research' }),
    customUnit({ id: 'fac-keep', name: 'Faculty to Keep', type: 'faculty' }),
  );
  data.courses.push(
    { id: 'c-synth', unitId: 'dept-synth', title: 'Synth Bio 101', description: '', level: 'Foundations', status: 'active', tags: [], createdAt: ts, updatedAt: ts },
    { id: 'c-lab', unitId: 'lab-protein', title: 'Protein Folding Lab', description: '', level: 'Advanced', status: 'planned', tags: [], createdAt: ts, updatedAt: ts },
    { id: 'c-keep', unitId: 'fac-keep', title: 'Kept Course', description: '', level: 'Foundations', status: 'active', tags: [], createdAt: ts, updatedAt: ts },
  );
  data.lessons.push(
    { id: 'l-synth', courseId: 'c-synth', title: 'Lesson', notes: '', minutes: 10, completed: false, order: 0, createdAt: ts, updatedAt: ts },
    { id: 'l-lab', courseId: 'c-lab', title: 'Lesson', notes: '', minutes: 10, completed: false, order: 0, createdAt: ts, updatedAt: ts },
    { id: 'l-keep', courseId: 'c-keep', title: 'Lesson', notes: '', minutes: 10, completed: false, order: 0, createdAt: ts, updatedAt: ts },
  );
  data.assessments.push(
    { id: 'as-synth', unitId: 'dept-synth', courseId: 'c-synth', kind: 'exam', title: 'Exam', instructions: '', dueDate: todayISO(), status: 'todo', score: null, maxScore: 100, weight: 1, createdAt: ts, updatedAt: ts },
    { id: 'as-lab', unitId: 'fac-keep', courseId: 'c-lab', kind: 'assignment', title: 'Lab report', instructions: '', dueDate: todayISO(), status: 'todo', score: null, maxScore: 100, weight: 1, createdAt: ts, updatedAt: ts },
    { id: 'as-keep', unitId: 'fac-keep', courseId: 'c-keep', kind: 'quiz' as never, title: 'Kept', instructions: '', dueDate: todayISO(), status: 'todo', score: null, maxScore: 100, weight: 1, createdAt: ts, updatedAt: ts },
  );
  const entry = (id: string, unitId: string | null): Entry => ({
    id, unitId, collectionId: 'notes', type: 'note', title: id, summary: '', content: '', tags: [], status: '', rating: 0, progress: 0, url: '', data: {}, createdAt: ts, updatedAt: ts,
  });
  data.entries.push(entry('e-synth', 'dept-synth'), entry('e-lab', 'lab-protein'), entry('e-keep', 'fac-keep'), entry('e-global', null));
  data.tasks.push(
    { id: 't-synth', title: 'Task', notes: '', dueDate: '', priority: 'medium', status: 'todo', unitId: 'dept-synth', tags: [], createdAt: ts, updatedAt: ts },
    { id: 't-keep', title: 'Task', notes: '', dueDate: '', priority: 'medium', status: 'todo', unitId: 'fac-keep', tags: [], createdAt: ts, updatedAt: ts },
  );
  data.events.push({ id: 'ev-synth', title: 'Event', description: '', date: todayISO(), startTime: '', endTime: '', kind: 'study', unitId: 'lab-protein', createdAt: ts, updatedAt: ts });
  data.files.push({ id: 'f-synth', name: 'a.txt', mime: 'text/plain', size: 1, unitId: 'dept-synth', description: '', tags: [], blob: new Blob(['a']), createdAt: ts, updatedAt: ts });
  data.pathways.push(
    { id: 'pw-mixed', unitId: 'dept-synth', title: 'Mixed pathway', description: '', courseIds: ['c-synth', 'c-keep'], milestones: [], createdAt: ts, updatedAt: ts },
    { id: 'pw-keep', unitId: 'fac-keep', title: 'Kept pathway', description: '', courseIds: ['c-keep'], milestones: [], createdAt: ts, updatedAt: ts },
  );
  return data;
}

describe('unit deletion cascade', () => {
  it('finds every descendant at any depth', () => {
    const data = withCustomTree();
    expect([...descendantUnitIds(data.units, 'fac-future')].sort()).toEqual(['dept-synth', 'fac-future', 'lab-protein']);
    expect([...descendantUnitIds(data.units, 'lab-protein')]).toEqual(['lab-protein']);
  });

  it('removes the unit and all of its academic records', () => {
    const data = withCustomTree();
    const plan = planUnitDeletion(data, 'fac-future');
    const next = applyUnitDeletion(data, plan);
    expect(next.units.some((u) => ['fac-future', 'dept-synth', 'lab-protein'].includes(u.id))).toBe(false);
    expect(next.units.some((u) => u.id === 'fac-keep')).toBe(true);
    expect(new Set(next.courses.map((c) => c.id))).toEqual(new Set(['c-keep', ...data.courses.filter((c) => !['c-synth', 'c-lab'].includes(c.id)).map((c) => c.id)]));
    expect(next.lessons.some((l) => ['l-synth', 'l-lab'].includes(l.id))).toBe(false);
    expect(next.lessons.some((l) => l.id === 'l-keep')).toBe(true);
    // assessments removed by unit or by deleted course
    expect(next.assessments.some((a) => a.id === 'as-synth' || a.id === 'as-lab')).toBe(false);
    expect(next.entries.some((e) => ['e-synth', 'e-lab'].includes(e.id))).toBe(false);
    // global (unit-less) entries survive
    expect(next.entries.some((e) => e.id === 'e-global')).toBe(true);
    expect(next.entries.some((e) => e.id === 'e-keep')).toBe(true);
  });

  it('unassigns tasks, events and files but preserves them; prunes pathways', async () => {
    const data = withCustomTree();
    const plan = planUnitDeletion(data, 'fac-future');
    const next = applyUnitDeletion(data, plan);
    expect(next.tasks.find((t) => t.id === 't-synth')?.unitId).toBeNull();
    expect(next.tasks.find((t) => t.id === 't-keep')?.unitId).toBe('fac-keep');
    expect(next.events.find((e) => e.id === 'ev-synth')?.unitId).toBeNull();
    expect(next.files.find((f) => f.id === 'f-synth')?.unitId).toBeNull();
    const mixed = next.pathways.find((p) => p.id === 'pw-mixed') as Pathway;
    expect(mixed.unitId).toBeNull();
    expect(mixed.courseIds).toEqual(['c-keep']);
    expect(next.pathways.find((p) => p.id === 'pw-keep')?.unitId).toBe('fac-keep');
    // Files keep their binary content
    expect(await next.files.find((f) => f.id === 'f-synth')!.blob.text()).toBe('a');
  });

  it('does not mutate the original data object', () => {
    const data = withCustomTree();
    const before = data.units.length;
    applyUnitDeletion(data, planUnitDeletion(data, 'fac-future'));
    expect(data.units.length).toBe(before);
  });
});

describe('course deletion', () => {
  it('removes lessons and linked assessments and prunes pathways', () => {
    const data = withCustomTree();
    const plan = planCourseDeletion(data, 'c-synth');
    const next = applyCourseDeletion(data, 'c-synth', plan);
    expect(next.courses.some((c) => c.id === 'c-synth')).toBe(false);
    expect(next.lessons.some((l) => l.id === 'l-synth')).toBe(false);
    expect(next.lessons.some((l) => l.id === 'l-keep')).toBe(true);
    expect(next.assessments.some((a) => a.id === 'as-synth')).toBe(false);
    expect(next.assessments.some((a) => a.id === 'as-lab')).toBe(true);
    expect(next.pathways.find((p) => p.id === 'pw-mixed')?.courseIds).toEqual(['c-keep']);
  });
});

describe('backup merge', () => {
  it('keeps local-only items and takes the newest version of shared ids', () => {
    const current = withCustomTree();
    const ts = new Date(Date.now() + 60_000).toISOString();
    const incoming = createDemoData();
    incoming.units.push(customUnit({ id: 'fac-future', name: 'Faculty of Future Studies (renamed)', type: 'faculty', updatedAt: ts }));
    incoming.units.push(customUnit({ id: 'fac-from-backup', name: 'From Backup', type: 'faculty' }));
    incoming.tasks = [];

    const merged = mergeBackupData(current, incoming);
    const byId = new Map(merged.units.map((u) => [u.id, u]));
    expect(byId.get('fac-future')?.name).toBe('Faculty of Future Studies (renamed)');
    expect(byId.get('fac-from-backup')?.name).toBe('From Backup');
    expect(byId.has('fac-keep')).toBe(true);
    // local tasks untouched by empty incoming list
    expect(merged.tasks).toHaveLength(current.tasks.length);
  });

  it('does not let an older backup overwrite a newer local unit', () => {
    const current = withCustomTree();
    const incoming = createDemoData();
    const old = customUnit({ id: 'fac-future', name: 'Old name', type: 'faculty', updatedAt: '2020-01-01T00:00:00.000Z' });
    incoming.units.push(old);
    const merged = mergeBackupData(current, incoming);
    expect(merged.units.find((u) => u.id === 'fac-future')?.name).toBe('Faculty of Future Studies');
  });
});
