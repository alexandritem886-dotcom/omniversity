import type { AppData, Assessment, CalendarEvent, Course, Lesson, SchedulerPrefs } from '../types';
import { addDays, formatDate, nowISO, parseISODate, todayISO } from './utils';

/**
 * The personal AI scheduler runs entirely on this device: a constraint-based
 * planner plus a small natural-language reader for scheduling wishes. No
 * network, no account, no API key.
 */

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const DEFAULT_SCHEDULER_PREFS: SchedulerPrefs = {
  days: [1, 2, 3, 4, 5],
  dayStart: '17:00',
  dayEnd: '21:00',
  sessionMinutes: 50,
  sessionsPerDay: 2,
  breakMinutes: 10,
  weeks: 3,
  startDate: '',
  courseIds: [],
};

export function parseTimeToMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((value || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function minutesToTime(total: number): string {
  const t = Math.max(0, Math.min(24 * 60 - 1, Math.round(total)));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function roundUpTo(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}

export function normalizeSchedulerPrefs(raw: unknown): SchedulerPrefs {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<SchedulerPrefs>;
  const d = DEFAULT_SCHEDULER_PREFS;
  const days = Array.isArray(src.days)
    ? Array.from(new Set(src.days.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 6))).sort((a, b) => a - b)
    : [...d.days];
  const time = (v: unknown, fb: string) => (typeof v === 'string' && parseTimeToMinutes(v) !== null ? v.trim() : fb);
  const num = (v: unknown, fb: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fb);
  return {
    days,
    dayStart: time(src.dayStart, d.dayStart),
    dayEnd: time(src.dayEnd, d.dayEnd),
    sessionMinutes: num(src.sessionMinutes, d.sessionMinutes, 15, 240),
    sessionsPerDay: num(src.sessionsPerDay, d.sessionsPerDay, 1, 12),
    breakMinutes: num(src.breakMinutes, d.breakMinutes, 0, 60),
    weeks: num(src.weeks, d.weeks, 1, 26),
    startDate: typeof src.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.startDate) ? src.startDate : '',
    courseIds: Array.isArray(src.courseIds) ? Array.from(new Set(src.courseIds.filter((s): s is string => typeof s === 'string'))) : [],
  };
}

export function daysLabel(days: number[]): string {
  const set = new Set(days);
  const ordered = [...set].sort((a, b) => a - b);
  if (ordered.length === 0) return 'No days';
  if (ordered.length === 7) return 'Every day';
  if ([1, 2, 3, 4, 5].every((d) => set.has(d)) && ordered.length === 5) return 'Mon–Fri';
  if (ordered.length === 2 && set.has(0) && set.has(6)) return 'Sat & Sun';
  const weekOrder = [1, 2, 3, 4, 5, 6, 0];
  return weekOrder.filter((d) => set.has(d)).map((d) => WEEKDAY_SHORT[d]).join(', ');
}

export interface LectureSession {
  key: string;
  lessonId: string;
  courseId: string;
  unitId: string | null;
  /** Title shown on the calendar event, including a "(part X/Y)" suffix when split. */
  title: string;
  lessonTitle: string;
  courseTitle: string;
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
  part: number;
  parts: number;
}

export interface UnscheduledPart {
  lessonId: string;
  courseId: string;
  courseTitle: string;
  lessonTitle: string;
  minutes: number;
  part: number;
  parts: number;
}

export interface ScheduleSummary {
  sessions: number;
  totalMinutes: number;
  lessons: number;
  courses: number;
  days: number;
  firstDate: string | null;
  finishDate: string | null;
}

export interface SchedulePlan {
  sessions: LectureSession[];
  unscheduled: UnscheduledPart[];
  summary: ScheduleSummary;
  warnings: string[];
}

type PlannedPart = Omit<LectureSession, 'date' | 'startTime' | 'endTime'>;

interface BusyInterval {
  start: number;
  end: number;
}

function courseDeadline(assessments: Assessment[], course: Course): string {
  const dates = assessments.filter((a) => a.courseId === course.id && a.status !== 'graded' && a.dueDate).map((a) => a.dueDate);
  return dates.length ? dates.sort()[0] : '9999-12-31';
}

function busyIntervals(events: CalendarEvent[], date: string): BusyInterval[] {
  const out: BusyInterval[] = [];
  for (const e of events) {
    if (e.date !== date || e.source === 'ai') continue;
    const start = parseTimeToMinutes(e.startTime);
    if (start === null) continue;
    const end = parseTimeToMinutes(e.endTime);
    out.push({ start, end: end !== null && end > start ? end : Math.min(24 * 60, start + 60) });
  }
  return out.sort((a, b) => a.start - b.start);
}

function freeSegments(start: number, end: number, busy: BusyInterval[]): BusyInterval[] {
  const out: BusyInterval[] = [];
  let cursor = start;
  for (const b of busy) {
    if (b.end <= cursor) continue;
    if (b.start >= end) break;
    if (b.start > cursor) out.push({ start: cursor, end: Math.min(b.start, end) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= end) break;
  }
  if (cursor < end) out.push({ start: cursor, end });
  return out;
}

function lessonParts(lesson: Lesson, course: Course, sessionMinutes: number): PlannedPart[] {
  const total = Math.max(5, Math.round(lesson.minutes > 0 ? lesson.minutes : 30));
  const parts = Math.max(1, Math.ceil(total / sessionMinutes));
  const per = Math.max(5, Math.ceil(total / parts / 5) * 5);
  const out: PlannedPart[] = [];
  for (let i = 0; i < parts; i++) {
    const minutes = i === parts - 1 ? Math.max(5, total - per * (parts - 1)) : per;
    const part = i + 1;
    out.push({
      key: `${lesson.id}:${part}`,
      lessonId: lesson.id,
      courseId: course.id,
      unitId: course.unitId ?? null,
      title: parts > 1 ? `${lesson.title} (part ${part}/${parts})` : lesson.title,
      lessonTitle: lesson.title,
      courseTitle: course.title,
      minutes,
      part,
      parts,
    });
  }
  return out;
}

function summarize(sessions: LectureSession[]): ScheduleSummary {
  const lessons = new Set(sessions.map((s) => s.lessonId));
  const courses = new Set(sessions.map((s) => s.courseId));
  const days = new Set(sessions.map((s) => s.date));
  const dates = [...days].sort();
  return {
    sessions: sessions.length,
    totalMinutes: sessions.reduce((sum, s) => sum + s.minutes, 0),
    lessons: lessons.size,
    courses: courses.size,
    days: days.size,
    firstDate: dates[0] ?? null,
    finishDate: dates[dates.length - 1] ?? null,
  };
}

export interface PlanOptions {
  /** Override "today" for deterministic tests. */
  today?: string;
  /** Minutes since midnight; used to skip slots that already passed today. */
  nowMinutes?: number;
}

export function buildLecturePlan(data: AppData, rawPrefs: SchedulerPrefs, opts: PlanOptions = {}): SchedulePlan {
  const prefs = normalizeSchedulerPrefs(rawPrefs);
  const today = opts.today ?? todayISO();
  const now = new Date();
  const nowMinutes = opts.nowMinutes ?? now.getHours() * 60 + now.getMinutes();
  const startDate = prefs.startDate && prefs.startDate >= today ? prefs.startDate : today;
  const dayStartPref = parseTimeToMinutes(prefs.dayStart) ?? 17 * 60;
  const dayEndPref = parseTimeToMinutes(prefs.dayEnd) ?? 21 * 60;
  const warnings: string[] = [];

  if (prefs.days.length === 0) warnings.push('Choose at least one day of the week to study.');
  if (dayEndPref <= dayStartPref) warnings.push('Your study window ends before it starts — check the start and end times.');

  // Courses with the nearest open assessment go first; lessons always keep their order.
  const eligible = data.courses
    .filter((c) => c.status === 'active')
    .filter((c) => prefs.courseIds.length === 0 || prefs.courseIds.includes(c.id))
    .map((course) => ({
      course,
      lessons: data.lessons.filter((l) => l.courseId === course.id && !l.completed).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)),
    }))
    .filter((x) => x.lessons.length > 0)
    .sort((a, b) => courseDeadline(data.assessments, a.course).localeCompare(courseDeadline(data.assessments, b.course)) || a.course.title.localeCompare(b.course.title));

  // Round-robin across courses so every subject gets steady attention.
  const queues = eligible.map((x) => x.lessons.flatMap((l) => lessonParts(l, x.course, prefs.sessionMinutes)));
  const queue: PlannedPart[] = [];
  let added = true;
  for (let round = 0; added; round++) {
    added = false;
    for (const q of queues) {
      if (round < q.length) {
        queue.push(q[round]);
        added = true;
      }
    }
  }

  const sessions: LectureSession[] = [];
  let qi = 0;
  const horizonDays = prefs.weeks * 7;
  if (prefs.days.length > 0 && dayEndPref > dayStartPref) {
    for (let offset = 0; offset < horizonDays && qi < queue.length; offset++) {
      const date = addDays(startDate, offset);
      if (date < today) continue;
      if (!prefs.days.includes(parseISODate(date).getDay())) continue;
      let windowStart = dayStartPref;
      const windowEnd = dayEndPref;
      if (date === today) windowStart = Math.max(windowStart, roundUpTo(nowMinutes + 10, 5));
      if (windowStart >= windowEnd) continue;

      const segments = freeSegments(windowStart, windowEnd, busyIntervals(data.events, date));
      let placed = 0;
      for (const seg of segments) {
        let cursor = seg.start;
        while (placed < prefs.sessionsPerDay && qi < queue.length) {
          const part = queue[qi];
          if (cursor + part.minutes > seg.end) break;
          sessions.push({ ...part, date, startTime: minutesToTime(cursor), endTime: minutesToTime(cursor + part.minutes) });
          cursor += part.minutes + prefs.breakMinutes;
          placed += 1;
          qi += 1;
        }
        if (placed >= prefs.sessionsPerDay || qi >= queue.length) break;
      }
    }
  }

  const unscheduled: UnscheduledPart[] = queue.slice(qi).map((p) => ({
    lessonId: p.lessonId,
    courseId: p.courseId,
    courseTitle: p.courseTitle,
    lessonTitle: p.lessonTitle,
    minutes: p.minutes,
    part: p.part,
    parts: p.parts,
  }));

  return { sessions, unscheduled, summary: summarize(sessions), warnings };
}

export function planToCalendarEvents(sessions: LectureSession[]): CalendarEvent[] {
  const ts = nowISO();
  return sessions.map((s) => ({
    id: `ai-${s.lessonId}-${s.part}-${s.date}-${s.startTime.replace(':', '')}`,
    title: s.title,
    description: `Planned by your personal AI · ${s.courseTitle} · ${s.minutes} min. Mark “${s.lessonTitle}” complete in the course when you finish.`,
    date: s.date,
    startTime: s.startTime,
    endTime: s.endTime,
    kind: 'study',
    unitId: s.unitId,
    source: 'ai',
    lessonId: s.lessonId,
    courseId: s.courseId,
    createdAt: ts,
    updatedAt: ts,
  }));
}

export function diffAiEvents(existing: CalendarEvent[], generated: CalendarEvent[]): { upsert: CalendarEvent[]; removeIds: string[] } {
  const nextIds = new Set(generated.map((e) => e.id));
  const removeIds = existing.filter((e) => e.source === 'ai' && !nextIds.has(e.id)).map((e) => e.id);
  return { upsert: generated, removeIds };
}

export function plansMatch(existing: CalendarEvent[], generated: CalendarEvent[]): boolean {
  const ai = existing.filter((e) => e.source === 'ai');
  if (ai.length !== generated.length) return false;
  const map = new Map(ai.map((e) => [e.id, e]));
  return generated.every((g) => {
    const e = map.get(g.id);
    if (!e) return false;
    return (
      e.title === g.title &&
      e.description === g.description &&
      e.date === g.date &&
      e.startTime === g.startTime &&
      e.endTime === g.endTime &&
      e.kind === g.kind &&
      (e.unitId ?? null) === (g.unitId ?? null) &&
      (e.lessonId ?? null) === (g.lessonId ?? null) &&
      (e.courseId ?? null) === (g.courseId ?? null)
    );
  });
}

export const WISH_PRESETS: Array<{ label: string; wish: string }> = [
  { label: 'Weekday evenings', wish: 'Weekday evenings after 6pm, 50 minute sessions, 2 sessions per day, next 3 weeks.' },
  { label: 'Weekend mornings', wish: 'Weekends 9am to 1pm, 1 hour sessions, 2 sessions per day, next 4 weeks.' },
  { label: 'Light evenings', wish: 'Weekdays 6pm to 9pm, 45 minute sessions, 1 session per day, 15 minute break, next 4 weeks.' },
  { label: 'Daily sprint', wish: 'Every day 45 minute sessions, 2 sessions per day, next 2 weeks.' },
];

// ---------- Natural-language scheduling wishes (on-device, rule-based) ----------

const DAY_WORD_PATTERN = '(?:sun(?:days?)?|mon(?:days?)?|tue(?:sdays?|s)?|wed(?:nesdays?)?|thu(?:rsdays?|rs?)?|fri(?:days?)?|sat(?:urdays?)?)';
const DAY_INDEX_BY_PREFIX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function dayIndexOf(token: string): number | null {
  const key = token.slice(0, 3).toLowerCase();
  return key in DAY_INDEX_BY_PREFIX ? DAY_INDEX_BY_PREFIX[key] : null;
}

function parseDays(work: string, baseDays: number[]): { days: number[]; touched: boolean } {
  let text = work;
  const removed = new Set<number>();
  const negRe = new RegExp(`\\b(?:no|not|skip|except|without|off)\\s+(?:on\\s+)?(?:the\\s+)?(weekends?|weekdays?|${DAY_WORD_PATTERN})\\b`, 'gi');
  text = text.replace(negRe, (_m, token: string) => {
    const t = token.toLowerCase();
    if (t.startsWith('weekend')) {
      removed.add(0);
      removed.add(6);
    } else if (t.startsWith('weekday')) {
      for (let d = 1; d <= 5; d++) removed.add(d);
    } else {
      const idx = dayIndexOf(t);
      if (idx !== null) removed.add(idx);
    }
    return ' ';
  });

  const positive = new Set<number>();
  let touched = false;
  if (/\b(?:every\s*day|everyday|daily|all\s+days|each\s+day)\b/.test(text)) {
    for (let d = 0; d < 7; d++) positive.add(d);
    touched = true;
  }
  const rangeRe = new RegExp(`\\b(${DAY_WORD_PATTERN})\\s*(?:to|through|thru|until|till|-|–)\\s*(${DAY_WORD_PATTERN})\\b`, 'g');
  let rm: RegExpExecArray | null;
  while ((rm = rangeRe.exec(text)) !== null) {
    const a = dayIndexOf(rm[1]);
    const b = dayIndexOf(rm[2]);
    if (a !== null && b !== null) {
      touched = true;
      let d = a;
      for (let guard = 0; guard < 7; guard++) {
        positive.add(d);
        if (d === b) break;
        d = (d + 1) % 7;
      }
    }
  }
  if (/\bweekends?\b/.test(text)) {
    positive.add(0);
    positive.add(6);
    touched = true;
  }
  if (/\bweekdays?\b/.test(text)) {
    for (let d = 1; d <= 5; d++) positive.add(d);
    touched = true;
  }
  const dayRe = new RegExp(`\\b(${DAY_WORD_PATTERN})\\b`, 'g');
  let dm: RegExpExecArray | null;
  while ((dm = dayRe.exec(text)) !== null) {
    const idx = dayIndexOf(dm[1]);
    if (idx !== null) {
      positive.add(idx);
      touched = true;
    }
  }

  let days: number[];
  if (touched && positive.size > 0) {
    days = [...positive].filter((d) => !removed.has(d)).sort((a, b) => a - b);
    if (days.length === 0) days = [...positive].sort((a, b) => a - b);
  } else if (removed.size > 0) {
    days = [...baseDays].filter((d) => !removed.has(d));
    touched = true;
  } else {
    days = [...baseDays];
  }
  return { days, touched };
}

interface ClockSpec {
  h: number;
  m: number;
  ampm?: 'am' | 'pm';
}

function parseClockToken(numStr: string, minStr: string | undefined, ampm: string | undefined): ClockSpec | null {
  const h = Number(numStr);
  const m = minStr ? Number(minStr) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || h > 23 || m > 59) return null;
  return { h, m, ampm: ampm === 'am' || ampm === 'pm' ? ampm : undefined };
}

function clockToMinutes(c: ClockSpec): number | null {
  if (c.ampm === 'am') {
    if (c.h > 12) return null;
    return (c.h % 12) * 60 + c.m;
  }
  if (c.ampm === 'pm') {
    if (c.h > 12) return null;
    return ((c.h % 12) + 12) * 60 + c.m;
  }
  return c.h > 23 ? null : c.h * 60 + c.m;
}

const UNIT_WORDS = /^\s*(?:sessions?|weeks?|days?|hours?|hrs?|minutes?|mins?|lectures?|courses?|modules?|classes|blocks?|periods?|times?)\b/i;

function interpretRange(m: RegExpExecArray): { start: number; end: number } | null {
  const sSpec = parseClockToken(m[1], m[2], m[3]);
  const eSpec = parseClockToken(m[4], m[5], m[6]);
  if (!sSpec || !eSpec) return null;
  let s = clockToMinutes(sSpec);
  let e = clockToMinutes(eSpec);
  if (s === null || e === null) return null;
  if (!sSpec.ampm && !eSpec.ampm) {
    if (s < 8 * 60) s += 12 * 60;
    if (e <= s) e += 12 * 60;
  } else if (!sSpec.ampm && eSpec.ampm) {
    if (s < 12 * 60 && e - s > 8 * 60) s += 12 * 60;
  } else if (sSpec.ampm && !eSpec.ampm) {
    if (e <= s) e += 12 * 60;
  }
  if (s < 0 || e > 24 * 60 || e - s < 20 || e - s > 18 * 60) return null;
  return { start: s, end: e };
}

export interface WishResult {
  prefs: SchedulerPrefs;
  understood: string[];
  matched: boolean;
}

export function parseWish(text: string, base: SchedulerPrefs, today = todayISO()): WishResult {
  const basePrefs = normalizeSchedulerPrefs(base);
  const original = ` ${text.toLowerCase().replace(/[’']/g, "'")} `;
  const understood: string[] = [];

  let days = [...basePrefs.days];
  let dayStart = basePrefs.dayStart;
  let dayEnd = basePrefs.dayEnd;
  let sessionMinutes = basePrefs.sessionMinutes;
  let sessionsPerDay = basePrefs.sessionsPerDay;
  let breakMinutes = basePrefs.breakMinutes;
  let weeks = basePrefs.weeks;
  let startDate = basePrefs.startDate;

  const parsedDays = parseDays(original, basePrefs.days);
  if (parsedDays.touched) {
    days = parsedDays.days;
    understood.push(`Days: ${daysLabel(days)}`);
  }

  // --- time window ---
  let rest = original;
  let timeTouched = false;

  const named = /\b(mornings?|afternoons?|evenings?|nights?)\b/.exec(rest);
  if (named) {
    const w = named[1];
    if (w.startsWith('morning')) {
      dayStart = '08:00';
      dayEnd = '12:00';
    } else if (w.startsWith('afternoon')) {
      dayStart = '13:00';
      dayEnd = '17:00';
    } else if (w.startsWith('evening')) {
      dayStart = '17:00';
      dayEnd = '21:00';
    } else {
      dayStart = '19:00';
      dayEnd = '22:00';
    }
    timeTouched = true;
  }

  const rangeRe = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|–|until|till|and)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/g;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRe.exec(rest)) !== null) {
    const before = rangeMatch.index > 0 ? rest[rangeMatch.index - 1] : ' ';
    const after = rest.slice(rangeMatch.index + rangeMatch[0].length);
    if (/[0-9]/.test(before) || /^[0-9]/.test(after) || UNIT_WORDS.test(after)) continue;
    const range = interpretRange(rangeMatch);
    if (!range) continue;
    dayStart = minutesToTime(range.start);
    dayEnd = minutesToTime(range.end);
    timeTouched = true;
    rest = `${rest.slice(0, rangeMatch.index)} ${rest.slice(rangeMatch.index + rangeMatch[0].length)}`;
    rangeRe.lastIndex = 0;
  }

  const afterRe = /\b(?:after|starting\s+(?:at|from|after)|from|no\s+earlier\s+than|not\s+before)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/;
  const afterMatch = afterRe.exec(rest);
  if (afterMatch) {
    const tail = rest.slice(afterMatch.index + afterMatch[0].length);
    const spec = parseClockToken(afterMatch[1], afterMatch[2], afterMatch[3]);
    if (spec && !UNIT_WORDS.test(tail)) {
      let mins = clockToMinutes(spec);
      if (mins !== null) {
        if (!spec.ampm && spec.h <= 7) mins += 12 * 60;
        if (mins >= 0 && mins < 24 * 60) {
          dayStart = minutesToTime(mins);
          timeTouched = true;
        }
      }
    }
  }

  const beforeRe = /\b(?:before|until|till|by|no\s+later\s+than|ending\s+(?:by|at|before))\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/;
  const beforeMatch = beforeRe.exec(rest);
  if (beforeMatch) {
    const tail = rest.slice(beforeMatch.index + beforeMatch[0].length);
    const spec = parseClockToken(beforeMatch[1], beforeMatch[2], beforeMatch[3]);
    if (spec && !UNIT_WORDS.test(tail)) {
      let mins = clockToMinutes(spec);
      if (mins !== null) {
        const startMin = parseTimeToMinutes(dayStart) ?? 0;
        if (!spec.ampm) {
          if (spec.h <= 7) mins += 12 * 60;
          else if (spec.h < 12 && mins <= startMin) mins += 12 * 60;
        }
        if (mins > 0 && mins <= 24 * 60) {
          dayEnd = minutesToTime(mins);
          timeTouched = true;
        }
      }
    }
  }

  if (timeTouched) {
    const s = parseTimeToMinutes(dayStart) ?? 0;
    const e = parseTimeToMinutes(dayEnd) ?? 0;
    if (e <= s) dayEnd = minutesToTime(Math.min(24 * 60 - 1, s + 60));
    understood.push(`Time window: ${dayStart}–${dayEnd}`);
  }

  // --- breaks first, so their minutes are not mistaken for a session length ---
  let restForLength = rest;
  const breakRe = /(\d{1,3})\s*(?:-|\s)?(?:min|mins|minute|minutes)\s*(?:break|pause|rest)\b|\b(?:break|pause|rest)\s*(?:of|for)?\s*(\d{1,3})\s*(?:min|mins|minute|minutes)\b/;
  const breakMatch = breakRe.exec(restForLength);
  if (breakMatch) {
    const value = Number(breakMatch[1] ?? breakMatch[2]);
    if (Number.isFinite(value) && value >= 0) {
      breakMinutes = Math.min(60, Math.round(value));
      understood.push(breakMinutes === 0 ? 'No breaks between sessions' : `Break: ${breakMinutes} min between sessions`);
      restForLength = `${restForLength.slice(0, breakMatch.index)} ${restForLength.slice(breakMatch.index + breakMatch[0].length)}`;
    }
  }

  // --- session length ---
  const minRe = /(\d{1,3})\s*(?:-|\s)?(?:min|mins|minute|minutes)\b/;
  const minMatch = minRe.exec(restForLength);
  if (minMatch) {
    const value = Number(minMatch[1]);
    if (value >= 15 && value <= 240) {
      sessionMinutes = value;
      understood.push(`Session length: ${sessionMinutes} min`);
      restForLength = `${restForLength.slice(0, minMatch.index)} ${restForLength.slice(minMatch.index + minMatch[0].length)}`;
    }
  } else {
    const hourRe = /(?:sessions?|blocks?|lectures?|study)\s*(?:of|for|length|are|is)?\s*(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:hours?|hrs?|h)\b|(\d+(?:\.\d+)?)\s*(?:-|\s)?(?:hours?|hrs?)\s*(?:sessions?|blocks?|lectures?|study|long)\b/;
    const hourMatch = hourRe.exec(restForLength);
    if (hourMatch) {
      const value = Math.round(Number(hourMatch[1] ?? hourMatch[2]) * 60);
      if (value >= 15 && value <= 240) {
        sessionMinutes = value;
        understood.push(`Session length: ${sessionMinutes} min`);
      }
    }
  }

  // --- sessions per day ---
  const perDayRe = /(?:max(?:imum)?\s+|up\s+to\s+|at\s+most\s+)?(\d{1,2})\s*(?:sessions?|lectures?|classes|blocks?|periods?)?\s*(?:a|per|each|\/)\s*day\b/;
  const perDayMatch = perDayRe.exec(rest);
  if (perDayMatch) {
    const value = Number(perDayMatch[1]);
    if (value >= 1 && value <= 12) {
      sessionsPerDay = value;
      understood.push(`${sessionsPerDay} session${sessionsPerDay === 1 ? '' : 's'} per day`);
    }
  }

  // --- horizon ---
  const weeksMatch = /(\d{1,2})\s*weeks?\b/.exec(rest);
  if (weeksMatch) {
    const value = Number(weeksMatch[1]);
    if (value >= 1 && value <= 26) {
      weeks = value;
      understood.push(`Plans ${weeks} week${weeks === 1 ? '' : 's'}`);
    }
  } else if (/\b(?:next|this|coming)\s+week\b|\bfor\s+a\s+week\b/.test(rest)) {
    weeks = 1;
    understood.push('Plans 1 week');
  } else if (/\b(?:next|this|coming)\s+month\b|\bfor\s+a\s+month\b/.test(rest)) {
    weeks = 4;
    understood.push('Plans 4 weeks');
  } else {
    const daysMatch = /(\d{1,2})\s*days?\b(?!\s*(?:a|per|each|\/)\s*week)/.exec(rest);
    if (daysMatch) {
      const value = Math.min(26, Math.max(1, Math.ceil(Number(daysMatch[1]) / 7)));
      weeks = value;
      understood.push(`Plans ${daysMatch[1]} day${Number(daysMatch[1]) === 1 ? '' : 's'}`);
    }
  }

  // --- start date ---
  if (/\btomorrow\b/.test(rest)) {
    startDate = addDays(today, 1);
    understood.push(`Starts ${formatDate(startDate, { weekday: 'short', day: 'numeric', month: 'short' })}`);
  } else if (/\b(?:start(?:ing)?\s+(?:on\s+|from\s+)?)?today\b/.test(rest)) {
    startDate = today;
    understood.push('Starts today');
  } else {
    const nextDayRe = new RegExp(`\\b(?:next|coming|starting|start(?:ing)?|from)\\s+(?:on\\s+|from\\s+)?(${DAY_WORD_PATTERN})\\b`, 'g');
    let nd: RegExpExecArray | null;
    while ((nd = nextDayRe.exec(rest)) !== null) {
      const tail = rest.slice(nd.index + nd[0].length);
      if (/^\s*(?:to|through|thru|until|till|-|–)\s*[a-z]/.test(tail)) continue;
      const target = dayIndexOf(nd[1]);
      if (target === null) continue;
      const todayDow = parseISODate(today).getDay();
      let ahead = (target - todayDow + 7) % 7;
      if (ahead === 0) ahead = 7;
      startDate = addDays(today, ahead);
      understood.push(`Starts ${formatDate(startDate, { weekday: 'short', day: 'numeric', month: 'short' })}`);
      break;
    }
  }

  const prefs = normalizeSchedulerPrefs({
    ...basePrefs,
    days,
    dayStart,
    dayEnd,
    sessionMinutes,
    sessionsPerDay,
    breakMinutes,
    weeks,
    startDate,
  });

  return { prefs, understood, matched: understood.length > 0 };
}
