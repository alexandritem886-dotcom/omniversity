import { describe, expect, it } from 'vitest';
import type { AppData, CalendarEvent, Course, Lesson, SchedulerPrefs } from '../types';
import { createStarterData } from '../db/seed';
import {
  DEFAULT_SCHEDULER_PREFS,
  buildLecturePlan,
  diffAiEvents,
  normalizeSchedulerPrefs,
  parseWish,
  planToCalendarEvents,
  plansMatch,
} from './lectureAI';

const TS = '2026-01-01T00:00:00.000Z';
const MONDAY = '2026-01-05';

function course(id: string, title: string, status: Course['status'] = 'active'): Course {
  return { id, unitId: 'dept-university', title, description: '', level: 'Foundations', status, tags: [], createdAt: TS, updatedAt: TS };
}

function lesson(id: string, courseId: string, title: string, minutes: number, order: number, completed = false): Lesson {
  return { id, courseId, title, notes: '', minutes, completed, order, createdAt: TS, updatedAt: TS };
}

function event(id: string, date: string, startTime: string, endTime: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  return { id, title: 'Existing', description: '', date, startTime, endTime, kind: 'event', unitId: null, createdAt: TS, updatedAt: TS, ...extra };
}

function fixture(): AppData {
  const data = createStarterData();
  data.courses = [course('c1', 'Ocean Governance'), course('c2', 'Diplomacy Lab')];
  data.lessons = [
    lesson('l1', 'c1', 'Law of the sea', 50, 0),
    lesson('l2', 'c1', 'Maritime zones', 50, 1),
    lesson('l3', 'c2', 'Negotiation basics', 50, 0),
  ];
  return data;
}

const prefs = (patch: Partial<SchedulerPrefs> = {}): SchedulerPrefs => ({ ...DEFAULT_SCHEDULER_PREFS, ...patch });

describe('lecture planner', () => {
  it('schedules every unfinished lesson inside the requested window and skips completed ones', () => {
    const data = fixture();
    data.lessons.push(lesson('l4', 'c1', 'Already done', 50, 2, true));
    const plan = buildLecturePlan(data, prefs(), { today: MONDAY, nowMinutes: 8 * 60 });

    expect(plan.sessions).toHaveLength(3);
    expect(plan.unscheduled).toHaveLength(0);
    expect(plan.sessions.map((s) => s.lessonId)).not.toContain('l4');
    expect(plan.summary).toMatchObject({ sessions: 3, lessons: 3, courses: 2, totalMinutes: 150, firstDate: MONDAY, finishDate: '2026-01-06' });
    expect(plan.sessions[0]).toMatchObject({ date: MONDAY, startTime: '17:00', endTime: '17:50' });
    expect(plan.sessions[1]).toMatchObject({ date: MONDAY, startTime: '18:00', endTime: '18:50' });
    expect(plan.sessions[2]).toMatchObject({ date: '2026-01-06', startTime: '17:00', endTime: '17:50' });
    for (const s of plan.sessions) {
      expect(s.startTime >= '17:00').toBe(true);
      expect(s.endTime <= '21:00').toBe(true);
    }
  });

  it('interleaves courses so the first day covers more than one subject', () => {
    const plan = buildLecturePlan(fixture(), prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    const firstDay = plan.sessions.filter((s) => s.date === MONDAY);
    expect(new Set(firstDay.map((s) => s.courseId)).size).toBe(2);
  });

  it('prioritises the course whose open assessment is nearest', () => {
    const data = fixture();
    data.assessments = [
      {
        id: 'a1',
        unitId: 'dept-university',
        courseId: 'c1',
        kind: 'assignment',
        title: 'Essay',
        instructions: '',
        dueDate: '2026-01-09',
        status: 'todo',
        score: null,
        maxScore: 100,
        weight: 1,
        createdAt: TS,
        updatedAt: TS,
      },
    ];
    const plan = buildLecturePlan(data, prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions[0].courseId).toBe('c1');
  });

  it('places lectures around existing timed events and ignores previous AI lectures', () => {
    const data = fixture();
    data.events = [event('e1', MONDAY, '17:00', '19:00')];
    const plan = buildLecturePlan(data, prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions[0]).toMatchObject({ date: MONDAY, startTime: '19:00', endTime: '19:50' });
    expect(plan.sessions[1]).toMatchObject({ date: MONDAY, startTime: '20:00', endTime: '20:50' });

    const withAi = fixture();
    withAi.events = [event('ai-old', MONDAY, '17:00', '21:00', { source: 'ai' })];
    const replanned = buildLecturePlan(withAi, prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(replanned.sessions[0]).toMatchObject({ date: MONDAY, startTime: '17:00' });
  });

  it('respects chosen weekdays, the daily cap and the time window', () => {
    const plan = buildLecturePlan(fixture(), prefs({ days: [6], sessionsPerDay: 1, dayStart: '09:00', dayEnd: '11:00' }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions.map((s) => s.date)).toEqual(['2026-01-10', '2026-01-17', '2026-01-24']);
    expect(plan.sessions.every((s) => s.startTime === '09:00' && s.endTime === '09:50')).toBe(true);
  });

  it('splits long lessons into balanced parts that keep their order', () => {
    const data = createStarterData();
    data.courses = [course('c1', 'Long Course')];
    data.lessons = [lesson('l1', 'c1', 'Deep dive', 90, 0)];
    const plan = buildLecturePlan(data, prefs({ sessionMinutes: 45 }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions.map((s) => ({ title: s.title, minutes: s.minutes, start: s.startTime, end: s.endTime }))).toEqual([
      { title: 'Deep dive (part 1/2)', minutes: 45, start: '17:00', end: '17:45' },
      { title: 'Deep dive (part 2/2)', minutes: 45, start: '17:55', end: '18:40' },
    ]);
    expect(plan.summary.lessons).toBe(1);
    expect(plan.summary.sessions).toBe(2);
  });

  it('reports what did not fit in a short horizon', () => {
    const plan = buildLecturePlan(fixture(), prefs({ days: [1], sessionsPerDay: 1, weeks: 1 }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions).toHaveLength(1);
    expect(plan.unscheduled).toHaveLength(2);
    expect(plan.unscheduled[0]).toMatchObject({ courseTitle: expect.any(String), minutes: 50 });
  });

  it('skips slots that already passed today and honours a future start date', () => {
    const plan = buildLecturePlan(fixture(), prefs(), { today: MONDAY, nowMinutes: 18 * 60 + 30 });
    expect(plan.sessions[0]).toMatchObject({ date: MONDAY, startTime: '18:40', endTime: '19:30' });
    expect(plan.sessions[1]).toMatchObject({ date: MONDAY, startTime: '19:40', endTime: '20:30' });

    const later = buildLecturePlan(fixture(), prefs({ startDate: '2026-01-07' }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(later.sessions[0].date).toBe('2026-01-07');
  });

  it('warns instead of scheduling when no day is selected', () => {
    const plan = buildLecturePlan(fixture(), prefs({ days: [] }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(plan.sessions).toHaveLength(0);
    expect(plan.warnings.join(' ')).toMatch(/at least one day/i);
  });

  it('only plans active courses, and honours a course filter', () => {
    const data = fixture();
    data.courses.push(course('c3', 'Paused Course', 'paused'));
    data.lessons.push(lesson('l5', 'c3', 'Never scheduled', 30, 0));
    const all = buildLecturePlan(data, prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(all.sessions.map((s) => s.courseId)).not.toContain('c3');
    const only = buildLecturePlan(data, prefs({ courseIds: ['c2'] }), { today: MONDAY, nowMinutes: 8 * 60 });
    expect(only.sessions.every((s) => s.courseId === 'c2')).toBe(true);
    expect(only.sessions).toHaveLength(1);
  });
});

describe('calendar hand-off', () => {
  it('builds AI-marked study events, replaces only previous AI events, and detects drift', () => {
    const plan = buildLecturePlan(fixture(), prefs(), { today: MONDAY, nowMinutes: 8 * 60 });
    const generated = planToCalendarEvents(plan.sessions);
    expect(generated).toHaveLength(3);
    expect(generated[0]).toMatchObject({ kind: 'study', source: 'ai', lessonId: 'l3', courseId: 'c2', date: MONDAY, startTime: '17:00', endTime: '17:50' });
    expect(generated[0].id.startsWith('ai-')).toBe(true);

    const manual = event('manual-1', MONDAY, '08:00', '09:00');
    const staleAi = event('ai-stale', '2026-01-02', '10:00', '11:00', { source: 'ai' });
    const diff = diffAiEvents([manual, staleAi, generated[0]], generated);
    expect(diff.upsert).toEqual(generated);
    expect(diff.removeIds).toEqual(['ai-stale']);
    expect(diff.removeIds).not.toContain('manual-1');

    const synced = [manual, ...generated];
    expect(plansMatch(synced, generated)).toBe(true);
    expect(plansMatch([manual, ...generated.slice(0, 2)], generated)).toBe(false);
    const edited = generated.map((e, i) => (i === 0 ? { ...e, startTime: '19:00' } : e));
    expect(plansMatch([manual, ...edited], generated)).toBe(false);
  });
});

describe('scheduling wishes', () => {
  it('reads weekdays, evenings, session length, daily cap and horizon', () => {
    const result = parseWish('Weekday evenings after 6pm, 45 minute sessions, 2 sessions per day, next 2 weeks.', prefs(), MONDAY);
    expect(result.matched).toBe(true);
    expect(result.prefs).toMatchObject({
      days: [1, 2, 3, 4, 5],
      dayStart: '18:00',
      dayEnd: '21:00',
      sessionMinutes: 45,
      sessionsPerDay: 2,
      weeks: 2,
    });
    expect(result.understood).toEqual(
      expect.arrayContaining(['Days: Mon–Fri', 'Time window: 18:00–21:00', 'Session length: 45 min', '2 sessions per day', 'Plans 2 weeks']),
    );
  });

  it('reads weekend ranges and hour-long sessions', () => {
    const result = parseWish('Weekends 9am to 1pm, 1 hour sessions, 2 sessions per day, next 4 weeks.', prefs(), MONDAY);
    expect(result.prefs).toMatchObject({ days: [0, 6], dayStart: '09:00', dayEnd: '13:00', sessionMinutes: 60, sessionsPerDay: 2, weeks: 4 });
  });

  it('reads daily plans, negative day mentions, ranges, breaks and start dates', () => {
    const daily = parseWish('Every day 45-minute sessions, 1 session per day, next week', prefs(), MONDAY);
    expect(daily.prefs).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 45, sessionsPerDay: 1, weeks: 1 });

    const evenings = parseWish('No weekends, weekdays 5 to 8, 30 minute sessions, 10 minute break, starting tomorrow', prefs(), MONDAY);
    expect(evenings.prefs).toMatchObject({
      days: [1, 2, 3, 4, 5],
      dayStart: '17:00',
      dayEnd: '20:00',
      sessionMinutes: 30,
      breakMinutes: 10,
      startDate: '2026-01-06',
    });
  });

  it('reads named times of day, single days and long sessions', () => {
    const weekends = parseWish('mornings on saturday and sunday, 90 minutes, 1 session a day', prefs(), MONDAY);
    expect(weekends.prefs).toMatchObject({ days: [0, 6], dayStart: '08:00', dayEnd: '12:00', sessionMinutes: 90, sessionsPerDay: 1 });

    const later = parseWish('starting next monday for 2 weeks, 2 hours sessions', prefs(), MONDAY);
    expect(later.prefs).toMatchObject({ weeks: 2, sessionMinutes: 120, startDate: '2026-01-12' });
  });

  it('leaves preferences untouched when nothing schedule-related is said', () => {
    const base = prefs({ sessionMinutes: 40 });
    const result = parseWish('please make it nice', base, MONDAY);
    expect(result.matched).toBe(false);
    expect(result.prefs).toEqual(normalizeSchedulerPrefs(base));
    expect(result.understood).toEqual([]);
  });
});

describe('preference sanitising', () => {
  it('fills gaps, clamps numbers and drops invalid days', () => {
    const cleaned = normalizeSchedulerPrefs({ days: [5, 1, 9, 1, 'x'], dayStart: '25:99', sessionMinutes: 9999, sessionsPerDay: 0, breakMinutes: -4, weeks: 0, startDate: 'soon', courseIds: ['c1', 3, 'c1'] });
    expect(cleaned).toEqual({
      ...DEFAULT_SCHEDULER_PREFS,
      days: [1, 5],
      sessionMinutes: 240,
      sessionsPerDay: 1,
      breakMinutes: 0,
      weeks: 1,
      startDate: '',
      courseIds: ['c1'],
    });
    expect(normalizeSchedulerPrefs(null)).toEqual(DEFAULT_SCHEDULER_PREFS);
  });
});
