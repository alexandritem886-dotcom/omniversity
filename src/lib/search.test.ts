import { describe, expect, it } from 'vitest';
import { createDemoData } from '../test/demoData';
import { buildSearchIndex, searchItems } from './search';
import { nowISO } from './utils';

describe('search index', () => {
  it('indexes every kind of entity including custom units and entries', () => {
    const data = createDemoData();
    const ts = nowISO();
    data.units.push({
      id: 'fac-ocean',
      type: 'faculty',
      name: 'Faculty of Oceanic Diplomacy',
      description: 'Maritime law and blue-economy negotiation',
      icon: 'Waves',
      color: '#123B3B',
      parentId: null,
      order: 50,
      template: 'general',
      collections: [],
      tags: ['ocean', 'treaties'],
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
    });
    data.entries.push({
      id: 'ent-uniq',
      unitId: 'fac-ocean',
      collectionId: 'notes',
      type: 'note',
      title: 'UNCLOS reading notes',
      summary: 'Exclusive economic zones',
      content: 'Zonal management and arbitration',
      tags: ['law'],
      status: '',
      rating: 0,
      progress: 0,
      url: '',
      data: { ratifyingStates: 168 },
      createdAt: ts,
      updatedAt: ts,
    });

    const index = buildSearchIndex(data);
    const kinds = new Set(index.map((i) => i.kind));
    for (const k of ['Unit', 'Course', 'Lesson', 'Record', 'Task', 'Event', 'Archive']) {
      expect(kinds.has(k)).toBe(true);
    }

    const unitHit = searchItems(index, 'oceanic diplomacy');
    expect(unitHit[0]?.title).toBe('Faculty of Oceanic Diplomacy');
    expect(unitHit[0]?.route).toBe('/unit/fac-ocean');

    const entryHit = searchItems(index, 'unclos');
    expect(entryHit.some((i) => i.title === 'UNCLOS reading notes')).toBe(true);

    // deep field values are searchable
    const dataHit = searchItems(index, '168');
    expect(dataHit.some((i) => i.id === 'entry-ent-uniq')).toBe(true);
  });

  it('requires every token to match and returns nothing for blank queries', () => {
    const data = createDemoData();
    const index = buildSearchIndex(data);
    expect(searchItems(index, '')).toEqual([]);
    expect(searchItems(index, '   ')).toEqual([]);
    expect(searchItems(index, 'zzzz-not-found-token')).toEqual([]);
    const results = searchItems(index, 'french conversations');
    expect(results.some((r) => r.title.includes('French'))).toBe(true);
  });

  it('ranks title matches above incidental keyword matches', () => {
    const data = createDemoData();
    const ts = nowISO();
    data.units.push(
      { id: 'u-deep', type: 'module', name: 'Archive Methods', description: 'Learn the word diplomacy in passing', icon: 'BookOpen', color: '#000', parentId: null, order: 0, template: 'general', collections: [], tags: ['diplomacy'], status: 'active', createdAt: ts, updatedAt: ts },
      { id: 'u-title', type: 'module', name: 'Diplomacy Lab', description: '', icon: 'BookOpen', color: '#000', parentId: null, order: 1, template: 'general', collections: [], tags: [], status: 'active', createdAt: ts, updatedAt: ts },
    );
    const results = searchItems(buildSearchIndex(data), 'diplomacy');
    const titleIdx = results.findIndex((r) => r.title === 'Diplomacy Lab');
    const deepIdx = results.findIndex((r) => r.title === 'Archive Methods');
    expect(titleIdx).toBeGreaterThanOrEqual(0);
    expect(deepIdx).toBeGreaterThanOrEqual(0);
    expect(titleIdx).toBeLessThan(deepIdx);
  });
});
