import { describe, expect, it } from 'vitest';
import type { Assessment } from '../types';
import {
  addDays,
  base64ToBlob,
  bytesLabel,
  clamp,
  daysUntil,
  dueLabel,
  fileToBase64,
  formatMoney,
  gradeLetter,
  gradePercent,
  gradeTone,
  initials,
  monthMatrix,
  pct,
  slugify,
  todayISO,
  truncate,
  weightedAverage,
} from './utils';

describe('date helpers', () => {
  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('computes daysUntil relative to today', () => {
    const today = todayISO();
    expect(daysUntil(today)).toBe(0);
    expect(daysUntil(addDays(today, 10))).toBe(10);
    expect(daysUntil(addDays(today, -3))).toBe(-3);
    expect(daysUntil('')).toBe(99999);
  });

  it('labels due dates with tones', () => {
    const today = todayISO();
    expect(dueLabel('')).toEqual({ text: 'No date', tone: 'muted' });
    expect(dueLabel(addDays(today, -2))).toMatchObject({ text: '2d overdue', tone: 'danger' });
    expect(dueLabel(today)).toMatchObject({ text: 'Due today', tone: 'danger' });
    expect(dueLabel(addDays(today, 1))).toMatchObject({ text: 'Due tomorrow', tone: 'warn' });
    expect(dueLabel(addDays(today, 5))).toMatchObject({ text: 'In 5 days', tone: 'warn' });
    expect(dueLabel(addDays(today, 30)).tone).toBe('muted');
  });

  it('builds a 42-day calendar matrix that includes the first of the month', () => {
    const days = monthMatrix(2027, 1);
    expect(days).toHaveLength(42);
    expect(days).toContain('2027-02-01');
    expect(days).toContain('2027-02-28');
  });
});

describe('grade math', () => {
  const assessment = (over: Partial<Assessment>): Assessment => ({
    id: 'a',
    unitId: 'u',
    courseId: null,
    kind: 'assignment',
    title: 'Work',
    instructions: '',
    dueDate: '',
    status: 'graded',
    score: 80,
    maxScore: 100,
    weight: 1,
    createdAt: '',
    updatedAt: '',
    ...over,
  });

  it('returns null average when nothing is graded', () => {
    const res = weightedAverage([assessment({ status: 'todo', score: null }), assessment({ status: 'submitted' })]);
    expect(res).toEqual({ average: null, graded: 0, totalWeight: 0 });
  });

  it('weights graded assessments and ignores others', () => {
    const res = weightedAverage([
      assessment({ id: '1', score: 90, maxScore: 100, weight: 2 }),
      assessment({ id: '2', score: 5, maxScore: 10, weight: 1 }),
      assessment({ id: '3', score: 0, maxScore: 100, weight: 1, status: 'submitted' }),
    ]);
    expect(res.graded).toBe(2);
    expect(res.totalWeight).toBe(3);
    // (90*2 + 50*1) / 3 = 76.666…
    expect(res.average).toBeCloseTo(76.6667, 3);
  });

  it('treats zero weight as weight 1', () => {
    const res = weightedAverage([assessment({ score: 70, maxScore: 100, weight: 0 })]);
    expect(res.average).toBeCloseTo(70);
  });

  it('converts to letters and tones', () => {
    expect(gradePercent(45, 50)).toBe(90);
    expect(gradePercent(1, 0)).toBe(0);
    expect(gradeLetter(90)).toBe('A');
    expect(gradeLetter(85)).toBe('B');
    expect(gradeLetter(72)).toBe('C');
    expect(gradeLetter(61)).toBe('D');
    expect(gradeLetter(50)).toBe('E');
    expect(gradeLetter(49)).toBe('F');
    expect(gradeTone(70)).toBe('ok');
    expect(gradeTone(50)).toBe('warn');
    expect(gradeTone(49)).toBe('danger');
  });
});

describe('formatting helpers', () => {
  it('clamps and computes safe percentages', () => {
    expect(clamp(120)).toBe(100);
    expect(clamp(-5)).toBe(0);
    expect(pct(1, 4)).toBe(25);
    expect(pct(3, 0)).toBe(0);
  });

  it('formats money with a currency symbol', () => {
    expect(formatMoney(2500)).toContain('2,500');
    expect(formatMoney(1500000)).toBe('₦1.5m');
    expect(formatMoney(2000000)).toBe('₦2m');
    expect(formatMoney(-500)).toMatch(/^-₦500$/);
  });

  it('derives initials, slugs, truncation and byte labels', () => {
    expect(initials('Ada Lovelace Byron')).toBe('AL');
    expect(initials('  ')).toBe('');
    expect(slugify('My New Subject!')).toBe('my-new-subject');
    expect(slugify('!!!')).toBe('field');
    expect(truncate('abcdefghij', 5)).toBe('abcde…');
    expect(truncate('abc', 5)).toBe('abc');
    expect(bytesLabel(512)).toBe('512 B');
    expect(bytesLabel(2048)).toBe('2.0 KB');
    expect(bytesLabel(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});

describe('binary helpers', () => {
  it('round-trips a blob through base64', async () => {
    const original = new Blob(['omniversity notes ✓'], { type: 'text/plain' });
    const b64 = await fileToBase64(original);
    const restored = base64ToBlob(b64, 'text/plain');
    expect(restored.size).toBe(original.size);
    expect(restored.type).toBe('text/plain');
    expect(await restored.text()).toBe('omniversity notes ✓');
  });
});
