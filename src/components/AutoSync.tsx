import { useEffect, useRef } from 'react';
import { useApp } from '../store/AppContext';
import { backupToText, buildBackup } from '../lib/backup';
import { encryptSnapshot, uploadToCloud } from '../lib/sync';
import { nowISO } from '../lib/utils';

const DEBOUNCE_MS = 8000;

export function AutoSync() {
  const { data, ready, updateSettings, toast } = useApp();
  const timer = useRef<number | null>(null);
  const busy = useRef(false);
  const lastFingerprint = useRef('');

  const cloud = data.settings.cloud;
  const eligible = Boolean(cloud.autoUpload && cloud.remember && cloud.passphrase && cloud.url.trim() && cloud.username.trim() && cloud.password);

  const snapshot = JSON.stringify([
    data.units,
    data.courses,
    data.lessons,
    data.assessments,
    data.pathways,
    data.entries,
    data.tasks,
    data.events,
    data.activity,
    data.files.map((f) => [f.id, f.updatedAt, f.size]),
  ]);

  useEffect(() => {
    if (!ready || !eligible) return;
    if (!lastFingerprint.current) {
      lastFingerprint.current = snapshot;
      return;
    }
    if (snapshot === lastFingerprint.current) return;

    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      if (busy.current) return;
      busy.current = true;
      const pending = snapshot;
      try {
        const backup = await buildBackup(data);
        const encrypted = await encryptSnapshot(backupToText(backup), cloud.passphrase);
        await uploadToCloud(
          { url: cloud.url, username: cloud.username, password: cloud.password, filename: cloud.filename },
          encrypted,
        );
        lastFingerprint.current = pending;
        await updateSettings({ lastSyncAt: nowISO() });
      } catch {
        toast('Automatic cloud sync failed. Your changes are safe on this device — try “Upload now” in Settings.', 'danger');
      } finally {
        busy.current = false;
      }
    }, DEBOUNCE_MS);

    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, eligible, ready]);

  return null;
}
