import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../db/seed';
import { createDemoData } from '../test/demoData';
import {
  backupToText,
  buildBackup,
  hydrateBackupFiles,
  mergeById,
  parseBackup,
  safeSettingsForBackup,
  sanitizeRestoredSettings,
} from './backup';
import { addDays, nowISO, todayISO } from './utils';

describe('backup export', () => {
  it('strips every cloud secret from exported settings', async () => {
    const data = createDemoData();
    data.settings = {
      ...data.settings,
      theme: 'grove',
      lastBackupAt: '2026-01-02T03:04:05.000Z',
      cloud: {
        url: 'https://dav.example.com/omni',
        username: 'scholar',
        filename: 'sync.enc.json',
        remember: true,
        password: 'super-secret-app-password',
        passphrase: 'super-secret-passphrase',
        autoUpload: true,
      },
    };
    data.files = [
      {
        id: 'file-1',
        name: 'notes.txt',
        mime: 'text/plain',
        size: 5,
        unitId: null,
        description: '',
        tags: ['note'],
        blob: new Blob(['hello'], { type: 'text/plain' }),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      },
    ];

    const backup = await buildBackup(data);
    const text = backupToText(backup);

    expect(text).not.toContain('super-secret-app-password');
    expect(text).not.toContain('super-secret-passphrase');
    expect(backup.settings.cloud.password).toBe('');
    expect(backup.settings.cloud.passphrase).toBe('');
    expect(backup.settings.cloud.remember).toBe(false);
    expect(backup.settings.cloud.autoUpload).toBe(false);
    // Non-secret connection details are still useful after restore
    expect(backup.settings.cloud.url).toBe('https://dav.example.com/omni');
    expect(backup.settings.cloud.username).toBe('scholar');
    expect(backup.settings.theme).toBe('grove');
    expect(backup.files[0].dataBase64).toBe('aGVsbG8=');
    expect('blob' in backup.files[0]).toBe(false);
  });

  it('round-trips through JSON text', async () => {
    const data = createDemoData();
    const backup = await buildBackup(data);
    const parsed = parseBackup(backupToText(backup));
    expect(parsed.app).toBe('omniversity');
    expect(parsed.version).toBe(1);
    expect(parsed.data.units).toHaveLength(data.units.length);
    expect(parsed.data.entries).toHaveLength(data.entries.length);
    expect(parsed.settings.theme).toBe(data.settings.theme);
  });

  it('rejects files that are not Omniversity backups', () => {
    expect(() => parseBackup('not json')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"app":"other","version":1,"data":{}}')).toThrow(/not an Omniversity backup/);
    expect(() => parseBackup('{"app":"omniversity","version":2,"data":{}}')).toThrow(/not an Omniversity backup/);
    expect(() => parseBackup('{"app":"omniversity","version":1,"data":{"units":[]}}')).toThrow(/missing/);
  });

  it('hydrates archived files back into blobs', async () => {
    const data = createDemoData();
    data.files = [
      {
        id: 'file-2',
        name: 'scan.pdf',
        mime: 'application/pdf',
        size: 0,
        unitId: null,
        description: 'Scan',
        tags: [],
        blob: new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'application/pdf' }),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      },
    ];
    const backup = await buildBackup(data);
    const files = hydrateBackupFiles(backup.files);
    expect(files).toHaveLength(1);
    expect(files[0].size).toBe(5);
    expect(files[0].blob.type).toBe('application/pdf');
    expect(new Uint8Array(await files[0].blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });
});

describe('restored settings', () => {
  it('keeps remembered credentials only when remember is on', () => {
    const withRemember = sanitizeRestoredSettings(
      { ...DEFAULT_SETTINGS, cloud: { ...DEFAULT_SETTINGS.cloud, remember: true, password: 'pw', passphrase: 'pass', username: 'me' } },
      DEFAULT_SETTINGS,
    );
    expect(withRemember.cloud.password).toBe('pw');
    expect(withRemember.cloud.passphrase).toBe('pass');

    const withoutRemember = sanitizeRestoredSettings(
      { ...DEFAULT_SETTINGS, cloud: { ...DEFAULT_SETTINGS.cloud, remember: false, password: 'stale-pw', passphrase: 'stale-pass' } },
      DEFAULT_SETTINGS,
    );
    expect(withoutRemember.cloud.password).toBe('');
    expect(withoutRemember.cloud.passphrase).toBe('');
  });

  it('fills missing fields from defaults and handles undefined input', () => {
    const restored = sanitizeRestoredSettings({ theme: 'plum' }, DEFAULT_SETTINGS);
    expect(restored.theme).toBe('plum');
    expect(restored.universityName).toBe(DEFAULT_SETTINGS.universityName);
    expect(restored.cloud.filename).toBe(DEFAULT_SETTINGS.cloud.filename);
    expect(restored.dismissedNotifs).toEqual([]);
    const empty = sanitizeRestoredSettings(undefined, DEFAULT_SETTINGS);
    expect(empty.cloud).toEqual(DEFAULT_SETTINGS.cloud);
  });

  it('does not mutate input settings', () => {
    const settings = { ...DEFAULT_SETTINGS, cloud: { ...DEFAULT_SETTINGS.cloud, password: 'x' } };
    const safe = safeSettingsForBackup(settings);
    expect(settings.cloud.password).toBe('x');
    expect(safe.cloud.password).toBe('');
  });
});

describe('mergeById', () => {
  it('keeps local-only items and lets the newest version win', () => {
    const local = [
      { id: 'a', title: 'local a', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'b', title: 'local b', updatedAt: '2026-03-01T00:00:00.000Z' },
      { id: 'c', title: 'local only', updatedAt: '2026-01-01T00:00:00.000Z' },
    ];
    const incoming = [
      { id: 'a', title: 'incoming a', updatedAt: '2026-02-01T00:00:00.000Z' },
      { id: 'b', title: 'incoming b', updatedAt: '2026-02-01T00:00:00.000Z' },
      { id: 'd', title: 'incoming only', updatedAt: '2026-01-01T00:00:00.000Z' },
    ];
    const merged = mergeById(local, incoming);
    const byId = Object.fromEntries(merged.map((m) => [m.id, m.title]));
    expect(byId).toEqual({
      a: 'incoming a',
      b: 'local b',
      c: 'local only',
      d: 'incoming only',
    });
  });
});

describe('backup health', () => {
  it('a fresh backup timestamp is today', async () => {
    const data = createDemoData();
    data.settings = { ...data.settings, lastBackupAt: nowISO() };
    const backup = await buildBackup(data);
    expect(backup.exportedAt.slice(0, 10)).toBe(todayISO());
    expect(addDays(backup.exportedAt.slice(0, 10), 1) >= todayISO()).toBe(true);
  });
});
