import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  AcademicUnit,
  Activity,
  AppData,
  AppSettings,
  ArchiveFile,
  Assessment,
  BackupFile,
  CalendarEvent,
  CollectionDef,
  Course,
  Entry,
  Lesson,
  Pathway,
  StoreName,
  Task,
  ThemeId,
} from '../types';
import {
  clearStores,
  DB_SCHEMA_META_KEY,
  DB_VERSION,
  deleteRecord,
  deleteRecords,
  getAll,
  getMeta,
  loadDataStores,
  putRecord,
  putRecords,
  saveSettingsRow,
  setMeta,
} from '../db/db';
import { createStarterData, DEFAULT_SETTINGS } from '../db/seed';
import { CONTENT_VERSION, CONTENT_VERSION_META_KEY, purgeLegacyDemo } from '../db/legacyDemo';
import { TEMPLATES } from '../modules/blueprints';
import {
  addDays,
  nowISO,
  pct,
  todayISO,
  uid,
} from '../lib/utils';
import { mergeById, sanitizeRestoredSettings } from '../lib/backup';
import { applyCourseDeletion, applyUnitDeletion, MERGEABLE_STORES, mergeBackupData, planCourseDeletion, planUnitDeletion } from '../lib/mutations';
import { applyTheme, nextTheme, themeMeta } from '../lib/themes';
import { normalizeSchedulerPrefs } from '../lib/lectureAI';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'danger';
}

interface AppContextValue {
  data: AppData;
  ready: boolean;
  dbError: string | null;
  toasts: ToastMessage[];
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  saveUnit: (unit: AcademicUnit) => Promise<void>;
  createUnit: (input: Partial<AcademicUnit> & { name: string; type: AcademicUnit['type'] }) => Promise<AcademicUnit>;
  deleteUnit: (id: string) => Promise<void>;
  moveUnit: (id: string, direction: -1 | 1) => Promise<void>;
  saveCourse: (course: Course) => Promise<void>;
  deleteCourse: (id: string) => Promise<void>;
  saveLesson: (lesson: Lesson) => Promise<void>;
  toggleLesson: (id: string) => Promise<void>;
  deleteLesson: (id: string) => Promise<void>;
  moveLesson: (id: string, direction: -1 | 1) => Promise<void>;
  saveAssessment: (assessment: Assessment) => Promise<void>;
  deleteAssessment: (id: string) => Promise<void>;
  savePathway: (pathway: Pathway) => Promise<void>;
  deletePathway: (id: string) => Promise<void>;
  saveEntry: (entry: Entry) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  promoteIdea: (idea: Entry) => Promise<void>;
  saveTask: (task: Task) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  saveEvent: (event: CalendarEvent) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  applyLecturePlan: (events: CalendarEvent[], removeIds: string[]) => Promise<void>;
  addArchiveFile: (input: { name: string; mime: string; blob: Blob; unitId: string | null; description: string; tags: string[] }) => Promise<ArchiveFile>;
  updateArchiveFile: (file: ArchiveFile) => Promise<void>;
  deleteArchiveFile: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setTheme: (theme: ThemeId) => Promise<void>;
  shuffleTheme: () => Promise<void>;
  dismissNotifs: (ids: string[]) => Promise<void>;
  restoreNotifs: () => Promise<void>;
  importBackup: (backup: BackupFile, mode: 'merge' | 'replace') => Promise<void>;
  resetToBlank: () => Promise<void>;
  reloadSettings: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const ALL_STORES: StoreName[] = ['units', 'courses', 'lessons', 'assessments', 'pathways', 'entries', 'tasks', 'events', 'files', 'activity'];

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = [...list];
  next[idx] = item;
  return next;
}

export function cloneCollections(template: AcademicUnit['template']): CollectionDef[] {
  return JSON.parse(JSON.stringify(TEMPLATES[template].collections)) as CollectionDef[];
}

let initPromise: Promise<AppData> | null = null;

async function initialize(): Promise<AppData> {
  const seeded = await getMeta<boolean>('seeded:v1');
  if (!seeded) {
    const starter = createStarterData();
    await putRecords('units', starter.units);
    await saveSettingsRow(starter.settings);
    await setMeta('seeded:v1', true);
    await setMeta(CONTENT_VERSION_META_KEY, CONTENT_VERSION);
  } else {
    const version = (await getMeta<number>(CONTENT_VERSION_META_KEY)) ?? 1;
    if (version < CONTENT_VERSION) {
      await purgeLegacyDemo();
      await setMeta(CONTENT_VERSION_META_KEY, CONTENT_VERSION);
    }
  }
  const [stores, storedSettings] = await Promise.all([loadDataStores(), getMeta<AppSettings>('settings')]);
  await setMeta(DB_SCHEMA_META_KEY, DB_VERSION);
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(storedSettings ?? {}),
    cloud: { ...DEFAULT_SETTINGS.cloud, ...(storedSettings?.cloud ?? {}) },
    scheduler: normalizeSchedulerPrefs(storedSettings?.scheduler ?? DEFAULT_SETTINGS.scheduler),
  };
  return { ...stores, settings };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => createStarterData());
  const [ready, setReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const dataRef = useRef(data);

  const apply = useCallback((updater: AppData | ((prev: AppData) => AppData)) => {
    const next = typeof updater === 'function' ? updater(dataRef.current) : updater;
    dataRef.current = next;
    setData(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!initPromise) initPromise = initialize();
    initPromise
      .then((loaded) => {
        if (cancelled) return;
        dataRef.current = loaded;
        setData(loaded);
        applyTheme(loaded.settings.theme);
        setReady(true);
      })
      .catch((err) => {
        console.error('Omniversity could not open its local database', err);
        if (!cancelled) {
          setDbError(err instanceof Error ? err.message : 'Local storage is unavailable in this browser.');
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const logActivity = useCallback(
    (type: Activity['type'], label: string, unitId: string | null) => {
      const act: Activity = { id: uid('act'), date: todayISO(), type, unitId, label, createdAt: nowISO() };
      void putRecord('activity', act).catch(() => undefined);
      apply((prev) => ({ ...prev, activity: [...prev.activity, act] }));
    },
    [apply],
  );

  const persist = useCallback(
    async <K extends StoreName>(store: K, item: AppData[K][number]) => {
      await putRecord(store, item as never);
      apply((prev) => ({ ...prev, [store]: upsert(prev[store] as { id: string }[], item as { id: string }) }) as AppData);
    },
    [apply],
  );

  // ---------- Units ----------
  const createUnit = useCallback<AppContextValue['createUnit']>(
    async (input) => {
      const current = dataRef.current;
      const parentId = input.parentId ?? null;
      const siblings = current.units.filter((u) => (u.parentId ?? null) === parentId);
      const template = input.template ?? 'general';
      const ts = nowISO();
      const unit: AcademicUnit = {
        id: input.id ?? uid('unit'),
        type: input.type,
        name: input.name.trim(),
        description: input.description ?? '',
        icon: input.icon ?? (input.type === 'faculty' ? 'Landmark' : TEMPLATES[template].icon),
        color: input.color ?? TEMPLATES[template].color,
        parentId,
        order: input.order ?? siblings.length,
        template,
        collections:
          input.collections ?? (input.type === 'faculty' ? [] : cloneCollections(template)),
        tags: input.tags ?? [],
        status: input.status ?? 'active',
        createdAt: ts,
        updatedAt: ts,
      };
      await persist('units', unit);
      return unit;
    },
    [persist],
  );

  const saveUnit = useCallback(
    async (unit: AcademicUnit) => {
      await persist('units', { ...unit, updatedAt: nowISO() });
    },
    [persist],
  );

  const moveUnit = useCallback(
    async (id: string, direction: -1 | 1) => {
      const current = dataRef.current;
      const unit = current.units.find((u) => u.id === id);
      if (!unit) return;
      const siblings = current.units
        .filter((u) => (u.parentId ?? null) === (unit.parentId ?? null))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      const idx = siblings.findIndex((u) => u.id === id);
      const swapIdx = idx + direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
      const a = siblings[idx];
      const b = siblings[swapIdx];
      const ts = nowISO();
      const updatedA = { ...a, order: b.order, updatedAt: ts };
      const updatedB = { ...b, order: a.order, updatedAt: ts };
      await putRecords('units', [updatedA, updatedB]);
      apply((prev) => ({
        ...prev,
        units: prev.units
          .map((u) => (u.id === updatedA.id ? updatedA : u.id === updatedB.id ? updatedB : u))
          .sort((x, y) => x.order - y.order),
      }));
    },
    [apply],
  );

  const deleteUnit = useCallback(
    async (id: string) => {
      const plan = planUnitDeletion(dataRef.current, id);
      const { unitIds, courseIds, lessonIds, assessmentIds, entryIds, unassignedTasks, unassignedEvents, unassignedFiles, unassignedPathways } = plan;

      await Promise.all([
        deleteRecords('units', [...unitIds]),
        deleteRecords('courses', [...courseIds]),
        deleteRecords('lessons', lessonIds),
        deleteRecords('assessments', assessmentIds),
        deleteRecords('entries', entryIds),
      ]);
      if (unassignedTasks.length) await putRecords('tasks', unassignedTasks);
      if (unassignedEvents.length) await putRecords('events', unassignedEvents);
      if (unassignedFiles.length) await putRecords('files', unassignedFiles);
      if (unassignedPathways.length) await putRecords('pathways', unassignedPathways);

      apply((prev) => applyUnitDeletion(prev, plan));
    },
    [apply],
  );

  // ---------- Courses & lessons ----------
  const saveCourse = useCallback(
    async (course: Course) => {
      const isNew = !dataRef.current.courses.some((c) => c.id === course.id);
      await persist('courses', { ...course, updatedAt: nowISO() });
      if (isNew) logActivity('course', `Created course “${course.title}”`, course.unitId);
    },
    [persist, logActivity],
  );

  const deleteCourse = useCallback(
    async (id: string) => {
      const plan = planCourseDeletion(dataRef.current, id);
      await Promise.all([deleteRecord('courses', id), deleteRecords('lessons', plan.lessonIds), deleteRecords('assessments', plan.assessmentIds)]);
      if (plan.affectedPathways.length) await putRecords('pathways', plan.affectedPathways);
      apply((prev) => applyCourseDeletion(prev, id, plan));
    },
    [apply],
  );

  const saveLesson = useCallback(
    async (lesson: Lesson) => {
      await persist('lessons', { ...lesson, updatedAt: nowISO() });
    },
    [persist],
  );

  const toggleLesson = useCallback(
    async (id: string) => {
      const current = dataRef.current;
      const lesson = current.lessons.find((l) => l.id === id);
      if (!lesson) return;
      const completed = !lesson.completed;
      const updated: Lesson = {
        ...lesson,
        completed,
        completedAt: completed ? nowISO() : undefined,
        updatedAt: nowISO(),
      };
      await persist('lessons', updated);
      if (completed) {
        const course = current.courses.find((c) => c.id === lesson.courseId);
        logActivity('lesson', `Completed “${lesson.title}”`, course?.unitId ?? null);
        const after = dataRef.current.lessons.filter((l) => l.courseId === lesson.courseId);
        const allDone = after.length > 0 && after.every((l) => l.completed);
        if (allDone && course) {
          const finished = { ...course, status: 'completed' as const, updatedAt: nowISO() };
          await persist('courses', finished);
        }
      }
    },
    [persist, logActivity],
  );

  const deleteLesson = useCallback(
    async (id: string) => {
      await deleteRecord('lessons', id);
      apply((prev) => ({ ...prev, lessons: prev.lessons.filter((l) => l.id !== id) }));
    },
    [apply],
  );

  const moveLesson = useCallback(
    async (id: string, direction: -1 | 1) => {
      const current = dataRef.current;
      const lesson = current.lessons.find((l) => l.id === id);
      if (!lesson) return;
      const siblings = current.lessons.filter((l) => l.courseId === lesson.courseId).sort((a, b) => a.order - b.order);
      const idx = siblings.findIndex((l) => l.id === id);
      const swapIdx = idx + direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
      const a = siblings[idx];
      const b = siblings[swapIdx];
      const updatedA = { ...a, order: b.order, updatedAt: nowISO() };
      const updatedB = { ...b, order: a.order, updatedAt: nowISO() };
      await putRecords('lessons', [updatedA, updatedB]);
      apply((prev) => ({ ...prev, lessons: prev.lessons.map((l) => (l.id === a.id ? updatedA : l.id === b.id ? updatedB : l)) }));
    },
    [apply],
  );

  // ---------- Assessments ----------
  const saveAssessment = useCallback(
    async (assessment: Assessment) => {
      const isNew = !dataRef.current.assessments.some((a) => a.id === assessment.id);
      await persist('assessments', { ...assessment, updatedAt: nowISO() });
      if (isNew) logActivity('assessment', `Added ${assessment.kind} “${assessment.title}”`, assessment.unitId);
      else if (assessment.status === 'graded') logActivity('assessment', `Graded “${assessment.title}”`, assessment.unitId);
    },
    [persist, logActivity],
  );

  const deleteAssessment = useCallback(
    async (id: string) => {
      await deleteRecord('assessments', id);
      apply((prev) => ({ ...prev, assessments: prev.assessments.filter((a) => a.id !== id) }));
    },
    [apply],
  );

  // ---------- Pathways ----------
  const savePathway = useCallback(
    async (pathway: Pathway) => {
      await persist('pathways', { ...pathway, updatedAt: nowISO() });
    },
    [persist],
  );

  const deletePathway = useCallback(
    async (id: string) => {
      await deleteRecord('pathways', id);
      apply((prev) => ({ ...prev, pathways: prev.pathways.filter((p) => p.id !== id) }));
    },
    [apply],
  );

  // ---------- Entries ----------
  const saveEntry = useCallback(
    async (entry: Entry) => {
      const isNew = !dataRef.current.entries.some((e) => e.id === entry.id);
      const stamped = { ...entry, updatedAt: nowISO() };
      await persist('entries', stamped);
      if (isNew) logActivity('entry', `Added “${entry.title}”`, entry.unitId);
    },
    [persist, logActivity],
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      await deleteRecord('entries', id);
      apply((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }));
    },
    [apply],
  );

  const promoteIdea = useCallback(
    async (idea: Entry) => {
      const ts = nowISO();
      const project: Entry = {
        id: uid('ent'),
        unitId: null,
        collectionId: 'projects',
        type: 'project',
        title: idea.title,
        summary: idea.summary,
        content: idea.content,
        tags: [...idea.tags, 'from-idea'],
        status: 'Planning',
        rating: 0,
        progress: 0,
        url: '',
        data: {
          objective: idea.summary,
          dueDate: addDays(todayISO(), 30),
          milestones: [{ id: uid('m'), title: 'Define the first concrete step', done: false }],
          outcome: '',
        },
        createdAt: ts,
        updatedAt: ts,
      };
      const ideaUpdate: Entry = { ...idea, status: 'Promoted', updatedAt: ts };
      await putRecords('entries', [project, ideaUpdate]);
      apply((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.id === idea.id ? ideaUpdate : e)).concat(project),
      }));
      logActivity('entry', `Promoted idea to project “${idea.title}”`, null);
    },
    [apply, logActivity],
  );

  // ---------- Tasks ----------
  const saveTask = useCallback(
    async (task: Task) => {
      await persist('tasks', { ...task, updatedAt: nowISO() });
    },
    [persist],
  );

  const toggleTask = useCallback(
    async (id: string) => {
      const task = dataRef.current.tasks.find((t) => t.id === id);
      if (!task) return;
      const done = task.status !== 'done';
      const updated: Task = { ...task, status: done ? 'done' : 'todo', completedAt: done ? nowISO() : undefined, updatedAt: nowISO() };
      await persist('tasks', updated);
      if (done) logActivity('task', `Completed task “${task.title}”`, task.unitId);
    },
    [persist, logActivity],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      await deleteRecord('tasks', id);
      apply((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
    },
    [apply],
  );

  // ---------- Events ----------
  const saveEvent = useCallback(
    async (event: CalendarEvent) => {
      await persist('events', { ...event, updatedAt: nowISO() });
    },
    [persist],
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      await deleteRecord('events', id);
      apply((prev) => ({ ...prev, events: prev.events.filter((e) => e.id !== id) }));
    },
    [apply],
  );

  const applyLecturePlan = useCallback(
    async (events: CalendarEvent[], removeIds: string[]) => {
      const ts = nowISO();
      const stamped = events.map((e) => ({ ...e, createdAt: e.createdAt || ts, updatedAt: ts }));
      if (removeIds.length) await deleteRecords('events', removeIds);
      if (stamped.length) await putRecords('events', stamped);
      apply((prev) => {
        const removed = new Set(removeIds);
        const next = prev.events.filter((e) => !removed.has(e.id));
        for (const e of stamped) {
          const idx = next.findIndex((x) => x.id === e.id);
          if (idx === -1) next.push(e);
          else next[idx] = e;
        }
        return { ...prev, events: next };
      });
      if (stamped.length) logActivity('study', `Personal AI scheduled ${stamped.length} lecture${stamped.length === 1 ? '' : 's'}`, null);
    },
    [apply, logActivity],
  );

  // ---------- Archive files ----------
  const addArchiveFile = useCallback<AppContextValue['addArchiveFile']>(
    async (input) => {
      const ts = nowISO();
      const file: ArchiveFile = {
        id: uid('file'),
        name: input.name,
        mime: input.mime || 'application/octet-stream',
        size: input.blob.size,
        unitId: input.unitId,
        description: input.description,
        tags: input.tags,
        blob: input.blob,
        createdAt: ts,
        updatedAt: ts,
      };
      await persist('files', file);
      logActivity('file', `Archived “${file.name}”`, file.unitId);
      return file;
    },
    [persist, logActivity],
  );

  const updateArchiveFile = useCallback(
    async (file: ArchiveFile) => {
      await persist('files', { ...file, updatedAt: nowISO() });
    },
    [persist],
  );

  const deleteArchiveFile = useCallback(
    async (id: string) => {
      await deleteRecord('files', id);
      apply((prev) => ({ ...prev, files: prev.files.filter((f) => f.id !== id) }));
    },
    [apply],
  );

  // ---------- Settings ----------
  const updateSettings = useCallback<AppContextValue['updateSettings']>(
    async (patch) => {
      const current = dataRef.current.settings;
      const next: AppSettings = { ...current, ...patch, cloud: patch.cloud ? { ...current.cloud, ...patch.cloud } : current.cloud, updatedAt: nowISO() };
      apply((prev) => ({ ...prev, settings: next }));
      try {
        await saveSettingsRow(next);
      } catch (err) {
        console.error('Could not save settings', err);
      }
    },
    [apply],
  );

  const setTheme = useCallback(
    async (theme: ThemeId) => {
      applyTheme(theme);
      await updateSettings({ theme });
    },
    [updateSettings],
  );

  const shuffleTheme = useCallback(async () => {
    const next = nextTheme(dataRef.current.settings.theme);
    applyTheme(next);
    await updateSettings({ theme: next });
    toast(`Theme: ${themeMeta(next).label}`, 'info');
  }, [updateSettings, toast]);

  const dismissNotifs = useCallback(
    async (ids: string[]) => {
      const existing = dataRef.current.settings.dismissedNotifs ?? [];
      await updateSettings({ dismissedNotifs: Array.from(new Set([...existing, ...ids])) });
    },
    [updateSettings],
  );

  const restoreNotifs = useCallback(async () => {
    await updateSettings({ dismissedNotifs: [] });
  }, [updateSettings]);

  const importBackup = useCallback<AppContextValue['importBackup']>(
    async (backup, mode) => {
      const current = dataRef.current;
      const fillDefaults = (store: Exclude<StoreName, 'files'>) => backup.data[store] as never[];
      if (mode === 'replace') {
        await clearStores(ALL_STORES);
        const hydratedFiles = backup.files.map((f) => {
          const { dataBase64, ...meta } = f;
          const binary = atob(dataBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const blob = new Blob([bytes], { type: f.mime || 'application/octet-stream' });
          return { ...meta, blob, size: blob.size } as ArchiveFile;
        });
        for (const store of ALL_STORES) {
          const records = store === 'files' ? hydratedFiles : fillDefaults(store);
          if (records.length) await putRecords(store, records as never);
        }
        const nextSettings = {
          ...sanitizeRestoredSettings(backup.settings, DEFAULT_SETTINGS),
          lastBackupAt: current.settings.lastBackupAt,
          lastSyncAt: current.settings.lastSyncAt,
          updatedAt: nowISO(),
        };
        await saveSettingsRow(nextSettings);
        await setMeta('seeded:v1', true);
        await setMeta(CONTENT_VERSION_META_KEY, CONTENT_VERSION);
        const loaded = await loadDataStores();
        apply({ ...loaded, settings: nextSettings });
        applyTheme(nextSettings.theme);
        return;
      }

      // Merge: newest version of each record wins; local-only records stay.
      const merged = mergeBackupData(current, backup.data);
      for (const store of MERGEABLE_STORES) {
        if (merged[store].length) await putRecords(store, merged[store] as never);
      }
      const incomingFiles: ArchiveFile[] = backup.files.map((f) => {
        const { dataBase64, ...meta } = f;
        const binary = atob(dataBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: f.mime || 'application/octet-stream' });
        return { ...meta, blob, size: blob.size };
      });
      const combinedFiles = mergeById(current.files, incomingFiles);
      if (incomingFiles.length) await putRecords('files', incomingFiles);
      await setMeta('seeded:v1', true);
      await setMeta(CONTENT_VERSION_META_KEY, CONTENT_VERSION);
      apply({ ...current, ...merged, files: combinedFiles });
    },
    [apply],
  );

  const resetToBlank = useCallback(async () => {
    await clearStores(ALL_STORES);
    const starter = createStarterData();
    await Promise.all([
      putRecords('units', starter.units),
      saveSettingsRow(starter.settings),
      setMeta('seeded:v1', true),
      setMeta(CONTENT_VERSION_META_KEY, CONTENT_VERSION),
    ]);
    applyTheme(starter.settings.theme);
    apply(starter);
  }, [apply]);

  const reloadSettings = useCallback(async () => {
    const stored = await getMeta<AppSettings>('settings');
    if (!stored) return;
    const next = {
      ...DEFAULT_SETTINGS,
      ...stored,
      cloud: { ...DEFAULT_SETTINGS.cloud, ...(stored.cloud ?? {}) },
      scheduler: normalizeSchedulerPrefs(stored.scheduler ?? DEFAULT_SETTINGS.scheduler),
    };
    apply((prev) => ({ ...prev, settings: next }));
    applyTheme(next.theme);
  }, [apply]);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      ready,
      dbError,
      toasts,
      toast,
      dismissToast,
      saveUnit,
      createUnit,
      deleteUnit,
      moveUnit,
      saveCourse,
      deleteCourse,
      saveLesson,
      toggleLesson,
      deleteLesson,
      moveLesson,
      saveAssessment,
      deleteAssessment,
      savePathway,
      deletePathway,
      saveEntry,
      deleteEntry,
      promoteIdea,
      saveTask,
      toggleTask,
      deleteTask,
      saveEvent,
      deleteEvent,
      applyLecturePlan,
      addArchiveFile,
      updateArchiveFile,
      deleteArchiveFile,
      updateSettings,
      setTheme,
      shuffleTheme,
      dismissNotifs,
      restoreNotifs,
      importBackup,
      resetToBlank,
      reloadSettings,
    }),
    [
      data,
      ready,
      dbError,
      toasts,
      toast,
      dismissToast,
      saveUnit,
      createUnit,
      deleteUnit,
      moveUnit,
      saveCourse,
      deleteCourse,
      saveLesson,
      toggleLesson,
      deleteLesson,
      moveLesson,
      saveAssessment,
      deleteAssessment,
      savePathway,
      deletePathway,
      saveEntry,
      deleteEntry,
      promoteIdea,
      saveTask,
      toggleTask,
      deleteTask,
      saveEvent,
      deleteEvent,
      applyLecturePlan,
      addArchiveFile,
      updateArchiveFile,
      deleteArchiveFile,
      updateSettings,
      setTheme,
      shuffleTheme,
      dismissNotifs,
      restoreNotifs,
      importBackup,
      resetToBlank,
      reloadSettings,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function progressSummary(data: AppData): { lessonsDone: number; lessonsTotal: number; percent: number } {
  const done = data.lessons.filter((l) => l.completed).length;
  return { lessonsDone: done, lessonsTotal: data.lessons.length, percent: pct(done, data.lessons.length) };
}
