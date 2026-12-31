import type { AppData, AppSettings, ArchiveFile, BackupFile, StoreName } from '../types';
import { base64ToBlob, fileToBase64, nowISO } from './utils';
import { normalizeSchedulerPrefs } from './lectureAI';

const DATA_STORES: StoreName[] = ['units', 'courses', 'lessons', 'assessments', 'pathways', 'entries', 'tasks', 'events', 'activity'];

export function safeSettingsForBackup(settings: AppSettings): AppSettings {
  return {
    ...settings,
    dismissedNotifs: [],
    cloud: {
      ...settings.cloud,
      password: '',
      passphrase: '',
      remember: false,
      autoUpload: false,
    },
  };
}

export function sanitizeRestoredSettings(incoming: Partial<AppSettings> | undefined, defaults: AppSettings): AppSettings {
  const cloud = { ...defaults.cloud, ...(incoming?.cloud ?? {}) };
  return {
    ...defaults,
    ...(incoming ?? {}),
    dismissedNotifs: Array.isArray(incoming?.dismissedNotifs) ? incoming!.dismissedNotifs : [],
    scheduler: normalizeSchedulerPrefs(incoming?.scheduler ?? defaults.scheduler),
    cloud: {
      ...cloud,
      password: cloud.remember ? cloud.password : '',
      passphrase: cloud.remember ? cloud.passphrase : '',
    },
  };
}

export async function buildBackup(data: AppData): Promise<BackupFile> {
  const files = await Promise.all(
    data.files.map(async (f) => {
      const { blob, ...meta } = f;
      return { ...meta, dataBase64: await fileToBase64(blob) };
    }),
  );
  const base: Omit<BackupFile, 'files' | 'settings'>['data'] = {
    units: data.units,
    courses: data.courses,
    lessons: data.lessons,
    assessments: data.assessments,
    pathways: data.pathways,
    entries: data.entries,
    tasks: data.tasks,
    events: data.events,
    activity: data.activity,
  };
  return {
    app: 'omniversity',
    version: 1,
    exportedAt: nowISO(),
    data: base,
    settings: safeSettingsForBackup(data.settings),
    files,
  };
}

export function backupToText(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

export function parseBackup(text: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const b = parsed as Partial<BackupFile>;
  if (!b || b.app !== 'omniversity' || b.version !== 1 || !b.data || typeof b.data !== 'object') {
    throw new Error('That file is not an Omniversity backup.');
  }
  for (const key of DATA_STORES) {
    if (!Array.isArray((b.data as unknown as Record<string, unknown>)[key])) {
      throw new Error(`Backup is missing the “${key}” collection.`);
    }
  }
  return {
    app: 'omniversity',
    version: 1,
    exportedAt: b.exportedAt ?? nowISO(),
    data: b.data,
    settings: b.settings as AppSettings,
    files: Array.isArray(b.files) ? b.files : [],
  };
}

export function hydrateBackupFiles(files: BackupFile['files']): ArchiveFile[] {
  return files.map((f) => {
    const { dataBase64, ...meta } = f;
    const blob = base64ToBlob(dataBase64, f.mime);
    return { ...meta, blob, size: blob.size };
  });
}

export function mergeById<T extends { id: string; updatedAt?: string; createdAt?: string }>(current: T[], incoming: T[]): T[] {
  const map = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
      continue;
    }
    const a = new Date(existing.updatedAt ?? existing.createdAt ?? 0).getTime();
    const b = new Date(item.updatedAt ?? item.createdAt ?? 0).getTime();
    if (b >= a) map.set(item.id, item);
  }
  return [...map.values()];
}
