import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Activity, ArchiveFile, CalendarEvent, Course, Entry, Lesson, Pathway, Task } from '../types';
import { clearStores, getAll, putRecords } from './db';
import { createStarterData } from './seed';
import { BUILTIN_UNITS } from '../modules/blueprints';
import { CONTENT_VERSION, purgeLegacyDemo } from './legacyDemo';
import { createDemoData } from '../test/demoData';

const STORES = ['units', 'courses', 'lessons', 'assessments', 'pathways', 'entries', 'tasks', 'events', 'files', 'activity'] as const;

describe('blank starter university', () => {
  it('holds only the founding structure and no pre-filled content', () => {
    const starter = createStarterData();
    expect(starter.units).toHaveLength(BUILTIN_UNITS.length);
    expect(starter.units.filter((u) => u.type === 'faculty')).toHaveLength(6);
    expect(starter.units.filter((u) => u.type === 'department')).toHaveLength(17);
    expect(starter.units.filter((u) => u.type === 'discipline')).toHaveLength(4);
    for (const u of starter.units) {
      expect(Array.isArray(u.collections)).toBe(true);
    }
    expect(starter.courses).toEqual([]);
    expect(starter.lessons).toEqual([]);
    expect(starter.assessments).toEqual([]);
    expect(starter.pathways).toEqual([]);
    expect(starter.entries).toEqual([]);
    expect(starter.tasks).toEqual([]);
    expect(starter.events).toEqual([]);
    expect(starter.files).toEqual([]);
    expect(starter.activity).toEqual([]);
  });

  it('keeps the cleanup version above the original seeded version', () => {
    expect(CONTENT_VERSION).toBeGreaterThan(1);
  });
});

describe('legacy demo purge', () => {
  beforeEach(async () => {
    await clearStores([...STORES]);
  });

  it('removes every seeded demo record but keeps what the owner created', async () => {
    const demo = createDemoData();
    const userCourse: Course = { ...demo.courses[0], id: 'course-user1', title: 'My Own Course' };
    const userLesson: Lesson = { ...demo.lessons[0], id: 'les-user1', courseId: userCourse.id, title: 'My own lesson' };
    const userAssessment = { ...demo.assessments[0], id: 'as-user1', title: 'My own exam' };
    const userPathway: Pathway = { ...demo.pathways[0], id: 'path-user1', title: 'My own pathway' };
    const userEntry: Entry = { ...demo.entries[0], id: 'entry-user1', title: 'My own unique reflection' };
    const userTask: Task = { ...demo.tasks[0], id: 'task-user1', title: 'My own unique task' };
    const userEvent: CalendarEvent = { ...demo.events[0], id: 'evt-user1', title: 'My own unique event' };
    const userFile: ArchiveFile = { ...demo.files[0], id: 'file-user1', name: 'my-notes.txt' };
    const userActivity: Activity = { ...demo.activity[0], id: 'act-user1', label: 'Completed “My Own Course”' };

    await putRecords('units', demo.units);
    await putRecords('courses', [...demo.courses, userCourse]);
    await putRecords('lessons', [...demo.lessons, userLesson]);
    await putRecords('assessments', [...demo.assessments, userAssessment]);
    await putRecords('pathways', [...demo.pathways, userPathway]);
    await putRecords('entries', [...demo.entries, userEntry]);
    await putRecords('tasks', [...demo.tasks, userTask]);
    await putRecords('events', [...demo.events, userEvent]);
    await putRecords('files', [...demo.files, userFile]);
    await putRecords('activity', [...demo.activity, userActivity]);

    await purgeLegacyDemo();

    expect(await getAll('courses')).toEqual([userCourse]);
    expect(await getAll('lessons')).toEqual([userLesson]);
    expect(await getAll('assessments')).toEqual([userAssessment]);
    expect(await getAll('pathways')).toEqual([userPathway]);
    expect(await getAll('entries')).toEqual([userEntry]);
    expect(await getAll('tasks')).toEqual([userTask]);
    expect(await getAll('events')).toEqual([userEvent]);
    expect(await getAll('files')).toEqual([userFile]);
    expect(await getAll('activity')).toEqual([userActivity]);
    expect(await getAll('units')).toHaveLength(demo.units.length);
  });

  it('empties a database that only held the old demo university', async () => {
    const demo = createDemoData();
    await putRecords('units', demo.units);
    await putRecords('courses', demo.courses);
    await putRecords('lessons', demo.lessons);
    await putRecords('assessments', demo.assessments);
    await putRecords('pathways', demo.pathways);
    await putRecords('entries', demo.entries);
    await putRecords('tasks', demo.tasks);
    await putRecords('events', demo.events);
    await putRecords('files', demo.files);
    await putRecords('activity', demo.activity);

    await purgeLegacyDemo();

    expect(await getAll('courses')).toEqual([]);
    expect(await getAll('lessons')).toEqual([]);
    expect(await getAll('assessments')).toEqual([]);
    expect(await getAll('pathways')).toEqual([]);
    expect(await getAll('entries')).toEqual([]);
    expect(await getAll('tasks')).toEqual([]);
    expect(await getAll('events')).toEqual([]);
    expect(await getAll('files')).toEqual([]);
    expect(await getAll('activity')).toEqual([]);
    expect(await getAll('units')).toHaveLength(demo.units.length);
  });
});
