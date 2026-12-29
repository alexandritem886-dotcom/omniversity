import type { AcademicUnit, AppData, ArchiveFile, CalendarEvent, Pathway, Task } from '../types';
import { mergeById } from './backup';
import { nowISO } from './utils';

export function descendantUnitIds(units: AcademicUnit[], rootId: string): Set<string> {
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
  return ids;
}

export interface UnitDeletionPlan {
  unitIds: Set<string>;
  courseIds: Set<string>;
  lessonIds: string[];
  assessmentIds: string[];
  entryIds: string[];
  unassignedTasks: Task[];
  unassignedEvents: CalendarEvent[];
  unassignedFiles: ArchiveFile[];
  unassignedPathways: Pathway[];
}

export function planUnitDeletion(data: AppData, id: string): UnitDeletionPlan {
  const unitIds = descendantUnitIds(data.units, id);
  const courseIds = new Set(data.courses.filter((c) => unitIds.has(c.unitId)).map((c) => c.id));
  const lessonIds = data.lessons.filter((l) => courseIds.has(l.courseId)).map((l) => l.id);
  const assessmentIds = data.assessments
    .filter((a) => unitIds.has(a.unitId) || (a.courseId ? courseIds.has(a.courseId) : false))
    .map((a) => a.id);
  const entryIds = data.entries.filter((e) => e.unitId !== null && unitIds.has(e.unitId)).map((e) => e.id);
  const ts = nowISO();
  const unassignedTasks = data.tasks.filter((t) => t.unitId && unitIds.has(t.unitId)).map((t) => ({ ...t, unitId: null, updatedAt: ts }));
  const unassignedEvents = data.events.filter((e) => e.unitId && unitIds.has(e.unitId)).map((e) => ({ ...e, unitId: null, updatedAt: ts }));
  const unassignedFiles = data.files.filter((f) => f.unitId && unitIds.has(f.unitId)).map((f) => ({ ...f, unitId: null, updatedAt: ts }));
  const unassignedPathways = data.pathways
    .filter((p) => (p.unitId && unitIds.has(p.unitId)) || p.courseIds.some((cid) => courseIds.has(cid)))
    .map((p) => ({
      ...p,
      unitId: p.unitId && unitIds.has(p.unitId) ? null : p.unitId,
      courseIds: p.courseIds.filter((cid) => !courseIds.has(cid)),
      updatedAt: ts,
    }));
  return { unitIds, courseIds, lessonIds, assessmentIds, entryIds, unassignedTasks, unassignedEvents, unassignedFiles, unassignedPathways };
}

export function applyUnitDeletion(data: AppData, plan: UnitDeletionPlan): AppData {
  return {
    ...data,
    units: data.units.filter((u) => !plan.unitIds.has(u.id)),
    courses: data.courses.filter((c) => !plan.courseIds.has(c.id)),
    lessons: data.lessons.filter((l) => !plan.lessonIds.includes(l.id)),
    assessments: data.assessments.filter((a) => !plan.assessmentIds.includes(a.id)),
    entries: data.entries.filter((e) => !plan.entryIds.includes(e.id)),
    tasks: data.tasks.map((t) => plan.unassignedTasks.find((x) => x.id === t.id) ?? t),
    events: data.events.map((e) => plan.unassignedEvents.find((x) => x.id === e.id) ?? e),
    files: data.files.map((f) => plan.unassignedFiles.find((x) => x.id === f.id) ?? f),
    pathways: data.pathways.map((p) => plan.unassignedPathways.find((x) => x.id === p.id) ?? p),
  };
}

export interface CourseDeletionPlan {
  lessonIds: string[];
  assessmentIds: string[];
  affectedPathways: Pathway[];
}

export function planCourseDeletion(data: AppData, id: string): CourseDeletionPlan {
  const ts = nowISO();
  return {
    lessonIds: data.lessons.filter((l) => l.courseId === id).map((l) => l.id),
    assessmentIds: data.assessments.filter((a) => a.courseId === id).map((a) => a.id),
    affectedPathways: data.pathways
      .filter((p) => p.courseIds.includes(id))
      .map((p) => ({ ...p, courseIds: p.courseIds.filter((c) => c !== id), updatedAt: ts })),
  };
}

export function applyCourseDeletion(data: AppData, id: string, plan: CourseDeletionPlan): AppData {
  return {
    ...data,
    courses: data.courses.filter((c) => c.id !== id),
    lessons: data.lessons.filter((l) => !plan.lessonIds.includes(l.id)),
    assessments: data.assessments.filter((a) => !plan.assessmentIds.includes(a.id)),
    pathways: data.pathways.map((p) => plan.affectedPathways.find((x) => x.id === p.id) ?? p),
  };
}

type MergeableKey = 'units' | 'courses' | 'lessons' | 'assessments' | 'pathways' | 'entries' | 'tasks' | 'events' | 'activity';

export const MERGEABLE_STORES: MergeableKey[] = ['units', 'courses', 'lessons', 'assessments', 'pathways', 'entries', 'tasks', 'events', 'activity'];

export function mergeBackupData(current: AppData, incoming: Pick<AppData, MergeableKey>): Pick<AppData, MergeableKey> {
  const merged = {} as Pick<AppData, MergeableKey>;
  for (const store of MERGEABLE_STORES) {
    const combined = mergeById(
      current[store] as { id: string; updatedAt?: string; createdAt?: string }[],
      incoming[store] as { id: string; updatedAt?: string; createdAt?: string }[],
    );
    (merged as Record<string, unknown>)[store] = combined;
  }
  return merged;
}
