import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  clearStores,
  DB_SCHEMA_META_KEY,
  deleteRecords,
  getMeta,
  loadDataStores,
  putRecords,
  saveSettingsRow,
  getSettingsRow,
  setMeta,
} from './db';
import { createDemoData } from '../test/demoData';

describe('IndexedDB persistence layer', () => {
  it('seeds, reads back, updates and clears stores', async () => {
    const seed = createDemoData();
    await putRecords('units', seed.units);
    await putRecords('courses', seed.courses);
    await putRecords('lessons', seed.lessons);
    await putRecords('entries', seed.entries);
    await putRecords('tasks', seed.tasks);
    await saveSettingsRow(seed.settings);
    await setMeta(DB_SCHEMA_META_KEY, 1);
    await setMeta('seeded:v1', true);

    const loaded = await loadDataStores();
    expect(loaded.units).toHaveLength(seed.units.length);
    expect(loaded.courses).toHaveLength(seed.courses.length);
    expect(loaded.entries).toHaveLength(seed.entries.length);

    const schema = await getMeta<number>(DB_SCHEMA_META_KEY);
    expect(schema).toBe(1);
    expect(await getMeta<boolean>('seeded:v1')).toBe(true);

    const settings = await getSettingsRow();
    expect(settings?.theme).toBe('atelier');

    // Update one unit in place
    const first = seed.units[0];
    await putRecords('units', [{ ...first, name: 'Renamed Faculty' }]);
    const afterRename = await loadDataStores();
    expect(afterRename.units.find((u) => u.id === first.id)?.name).toBe('Renamed Faculty');
    expect(afterRename.units).toHaveLength(seed.units.length);

    // Deleting by id (multi-store helper)
    await deleteRecords('units', [first.id, 'missing-id']);
    const afterDelete = await loadDataStores();
    expect(afterDelete.units.some((u) => u.id === first.id)).toBe(false);

    // Clearing multiple stores at once
    await clearStores(['units', 'courses', 'lessons', 'entries', 'tasks']);
    const cleared = await loadDataStores();
    expect(cleared.units).toEqual([]);
    expect(cleared.courses).toEqual([]);
    expect(cleared.lessons).toEqual([]);
    expect(cleared.entries).toEqual([]);
    expect(cleared.tasks).toEqual([]);
    // untouched stores remain
    expect(cleared.assessments).toHaveLength(0);
  });

  it('starts empty on a fresh store list and survives deleting nothing', async () => {
    await deleteRecords('units', []);
    const loaded = await loadDataStores();
    expect(loaded.pathways).toEqual([]);
    expect(loaded.files).toEqual([]);
    expect(loaded.activity).toEqual([]);
  });
});
