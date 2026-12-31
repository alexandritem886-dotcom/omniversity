export type UnitType =
  | 'faculty'
  | 'department'
  | 'discipline'
  | 'subject'
  | 'course'
  | 'pathway'
  | 'research-centre'
  | 'laboratory'
  | 'module';

export type TemplateId =
  | 'general'
  | 'academics'
  | 'languages'
  | 'debate'
  | 'research'
  | 'venture'
  | 'personal'
  | 'opportunities'
  | 'library';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'select'
  | 'tags'
  | 'rating'
  | 'progress'
  | 'url'
  | 'checkbox'
  | 'milestones';

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  required?: boolean;
}

export type CollectionRole =
  | 'general'
  | 'projects'
  | 'books'
  | 'finance'
  | 'inventory'
  | 'deadlines'
  | 'vocabulary'
  | 'debates'
  | 'goals'
  | 'journal'
  | 'practice'
  | 'references';

export interface CollectionDef {
  id: string;
  name: string;
  singular: string;
  icon: string;
  description?: string;
  role: CollectionRole;
  fields: FieldDef[];
}

export interface AcademicUnit {
  id: string;
  type: UnitType;
  name: string;
  description: string;
  icon: string;
  color: string;
  parentId: string | null;
  order: number;
  template: TemplateId;
  collections: CollectionDef[];
  tags: string[];
  status: 'active' | 'planned' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type CourseStatus = 'planned' | 'active' | 'completed' | 'paused';
export type CourseLevel = 'Foundations' | 'Intermediate' | 'Advanced' | 'Expert';

export interface Course {
  id: string;
  unitId: string;
  title: string;
  description: string;
  level: CourseLevel;
  status: CourseStatus;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  notes: string;
  minutes: number;
  completed: boolean;
  completedAt?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type AssessmentKind = 'assignment' | 'exam';
export type AssessmentStatus = 'todo' | 'in-progress' | 'submitted' | 'graded';

export interface Assessment {
  id: string;
  unitId: string;
  courseId: string | null;
  kind: AssessmentKind;
  title: string;
  instructions: string;
  dueDate: string;
  status: AssessmentStatus;
  score: number | null;
  maxScore: number;
  weight: number;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
}

export interface Pathway {
  id: string;
  unitId: string | null;
  title: string;
  description: string;
  courseIds: string[];
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface Entry {
  id: string;
  unitId: string | null;
  collectionId: string;
  type: string;
  title: string;
  summary: string;
  content: string;
  tags: string[];
  status: string;
  rating: number;
  progress: number;
  url: string;
  data: Record<string, unknown>;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  notes: string;
  dueDate: string;
  priority: TaskPriority;
  status: 'todo' | 'done';
  unitId: string | null;
  tags: string[];
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type EventSource = 'ai' | 'manual';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  kind: 'event' | 'study' | 'deadline' | 'exam' | 'ritual';
  unitId: string | null;
  /** Present on events created by the personal AI scheduler so a re-plan can replace them cleanly. */
  source?: EventSource;
  lessonId?: string | null;
  courseId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchedulerPrefs {
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  dayStart: string;
  dayEnd: string;
  sessionMinutes: number;
  sessionsPerDay: number;
  breakMinutes: number;
  weeks: number;
  /** Empty string means start today. */
  startDate: string;
  /** Empty means every active course. */
  courseIds: string[];
}

export interface ArchiveFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  unitId: string | null;
  description: string;
  tags: string[];
  blob: Blob;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  date: string;
  type: 'lesson' | 'task' | 'entry' | 'assessment' | 'file' | 'course' | 'study';
  unitId: string | null;
  label: string;
  createdAt: string;
}

export interface CloudConfig {
  url: string;
  username: string;
  filename: string;
  remember: boolean;
  password: string;
  passphrase: string;
  autoUpload: boolean;
}

export interface AppSettings {
  theme: ThemeId;
  userName: string;
  universityName: string;
  weeklyGoal: number;
  cloud: CloudConfig;
  scheduler: SchedulerPrefs;
  dismissedNotifs: string[];
  lastSyncAt: string;
  lastBackupAt: string;
  updatedAt: string;
}

export type ThemeId = 'atelier' | 'plum' | 'grove' | 'electric';

export type StoreName =
  | 'units'
  | 'courses'
  | 'lessons'
  | 'assessments'
  | 'pathways'
  | 'entries'
  | 'tasks'
  | 'events'
  | 'files'
  | 'activity';

export interface AppData {
  units: AcademicUnit[];
  courses: Course[];
  lessons: Lesson[];
  assessments: Assessment[];
  pathways: Pathway[];
  entries: Entry[];
  tasks: Task[];
  events: CalendarEvent[];
  files: ArchiveFile[];
  activity: Activity[];
  settings: AppSettings;
}

export interface BackupFile {
  app: 'omniversity';
  version: 1;
  exportedAt: string;
  data: Omit<AppData, 'files' | 'settings'>;
  settings: AppSettings;
  files: Array<Omit<ArchiveFile, 'blob'> & { dataBase64: string }>;
}
