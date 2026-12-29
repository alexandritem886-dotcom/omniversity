import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AcademicUnit,
  Activity,
  AppSettings,
  ArchiveFile,
  Assessment,
  CalendarEvent,
  Course,
  Entry,
  Lesson,
  Pathway,
  StoreName,
  Task,
} from '../types';

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface OmniversityDB extends DBSchema {
  units: { key: string; value: AcademicUnit; indexes: { 'by-parent': string } };
  courses: { key: string; value: Course; indexes: { 'by-unit': string } };
  lessons: { key: string; value: Lesson; indexes: { 'by-course': string } };
  assessments: { key: string; value: Assessment; indexes: { 'by-unit': string } };
  pathways: { key: string; value: Pathway };
  entries: { key: string; value: Entry; indexes: { 'by-unit': string; 'by-type': string } };
  tasks: { key: string; value: Task; indexes: { 'by-status': string } };
  events: { key: string; value: CalendarEvent; indexes: { 'by-date': string } };
  files: { key: string; value: ArchiveFile };
  activity: { key: string; value: Activity };
  meta: { key: string; value: MetaRow };
}

const DB_NAME = 'omniversity-db';
export const DB_VERSION = 1;
export const DB_SCHEMA_META_KEY = 'schemaVersion';

let dbPromise: Promise<IDBPDatabase<OmniversityDB>> | null = null;

export function openOmniDB(): Promise<IDBPDatabase<OmniversityDB>> {
  if (!dbPromise) {
    dbPromise = openDB<OmniversityDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const units = db.createObjectStore('units', { keyPath: 'id' });
        units.createIndex('by-parent', 'parentId');
        const courses = db.createObjectStore('courses', { keyPath: 'id' });
        courses.createIndex('by-unit', 'unitId');
        const lessons = db.createObjectStore('lessons', { keyPath: 'id' });
        lessons.createIndex('by-course', 'courseId');
        const assessments = db.createObjectStore('assessments', { keyPath: 'id' });
        assessments.createIndex('by-unit', 'unitId');
        db.createObjectStore('pathways', { keyPath: 'id' });
        const entries = db.createObjectStore('entries', { keyPath: 'id' });
        entries.createIndex('by-unit', 'unitId');
        entries.createIndex('by-type', 'type');
        const tasks = db.createObjectStore('tasks', { keyPath: 'id' });
        tasks.createIndex('by-status', 'status');
        const events = db.createObjectStore('events', { keyPath: 'id' });
        events.createIndex('by-date', 'date');
        db.createObjectStore('files', { keyPath: 'id' });
        db.createObjectStore('activity', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  const db = await openOmniDB();
  const row = await db.get('meta', key);
  return row?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await openOmniDB();
  await db.put('meta', { key, value });
}

export async function getAll<K extends StoreName>(store: K): Promise<OmniversityDB[K]['value'][]> {
  const db = await openOmniDB();
  return db.getAll(store) as Promise<OmniversityDB[K]['value'][]>;
}

export async function putRecord<K extends StoreName>(store: K, value: OmniversityDB[K]['value']): Promise<void> {
  const db = await openOmniDB();
  await db.put(store, value as never);
}

export async function putRecords<K extends StoreName>(store: K, values: OmniversityDB[K]['value'][]): Promise<void> {
  const db = await openOmniDB();
  const tx = db.transaction(store, 'readwrite');
  for (const value of values) tx.store.put(value as never);
  await tx.done;
}

export async function deleteRecord(store: StoreName, id: string): Promise<void> {
  const db = await openOmniDB();
  await db.delete(store, id);
}

export async function deleteRecords(store: StoreName, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openOmniDB();
  const tx = db.transaction(store, 'readwrite');
  for (const id of ids) tx.store!.delete(id);
  await tx.done;
}

export async function clearStores(stores: StoreName[]): Promise<void> {
  const db = await openOmniDB();
  const tx = db.transaction(stores, 'readwrite');
  for (const s of stores) tx.objectStore(s).clear();
  await tx.done;
}

export async function getSettingsRow(): Promise<AppSettings | undefined> {
  return getMeta<AppSettings>('settings');
}

export async function saveSettingsRow(settings: AppSettings): Promise<void> {
  await setMeta('settings', settings);
}

export async function loadDataStores() {
  const [units, courses, lessons, assessments, pathways, entries, tasks, events, files, activity] = await Promise.all([
    getAll('units'),
    getAll('courses'),
    getAll('lessons'),
    getAll('assessments'),
    getAll('pathways'),
    getAll('entries'),
    getAll('tasks'),
    getAll('events'),
    getAll('files'),
    getAll('activity'),
  ]);
  return { units, courses, lessons, assessments, pathways, entries, tasks, events, files, activity };
}
