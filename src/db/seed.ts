import type { AcademicUnit, AppData, AppSettings } from '../types';
import { BUILTIN_UNITS } from '../modules/blueprints';
import { nowISO } from '../lib/utils';
import { DEFAULT_SCHEDULER_PREFS } from '../lib/lectureAI';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'atelier',
  userName: 'Scholar',
  universityName: 'Omniversity',
  weeklyGoal: 5,
  cloud: {
    url: '',
    username: '',
    filename: 'omniversity-sync.enc.json',
    remember: false,
    password: '',
    passphrase: '',
    autoUpload: false,
  },
  scheduler: DEFAULT_SCHEDULER_PREFS,
  dismissedNotifs: [],
  lastSyncAt: '',
  lastBackupAt: '',
  updatedAt: nowISO(),
};

// A new university holds only the founding structure (faculties, departments and
// disciplines with their empty tools). Every course, record, task and note is
// written by the person who owns it.
export function createStarterData(): AppData {
  const ts = nowISO();
  const units: AcademicUnit[] = BUILTIN_UNITS.map((u) => ({
    ...u,
    tags: [],
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
  }));
  return {
    units,
    courses: [],
    lessons: [],
    assessments: [],
    pathways: [],
    entries: [],
    tasks: [],
    events: [],
    files: [],
    activity: [],
    settings: { ...DEFAULT_SETTINGS, updatedAt: ts },
  };
}
