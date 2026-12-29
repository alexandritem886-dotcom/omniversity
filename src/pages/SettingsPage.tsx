import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BackupFile, CloudConfig, ThemeId } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, Modal, PageHeader } from '../components/ui';
import { THEMES, themeMeta } from '../lib/themes';
import { backupToText, buildBackup, parseBackup } from '../lib/backup';
import { decryptSnapshot, downloadFromCloud, encryptSnapshot, uploadToCloud } from '../lib/sync';
import { bytesLabel, downloadText, formatDate, initials, nowISO, todayISO } from '../lib/utils';

type SettingsTab = 'profile' | 'themes' | 'sync' | 'backup' | 'about';

const TABS: { id: SettingsTab; label: string; icon: string }[] = [
  { id: 'profile', label: 'Profile & goals', icon: 'NotebookPen' },
  { id: 'themes', label: 'Themes', icon: 'Palette' },
  { id: 'sync', label: 'Private cloud sync', icon: 'Cloud' },
  { id: 'backup', label: 'Backup & restore', icon: 'Archive' },
  { id: 'about', label: 'Durability & about', icon: 'Sparkles' },
];

export function SettingsPage() {
  const { data, updateSettings, setTheme, shuffleTheme, importBackup, resetToBlank, toast } = useApp();
  const [tab, setTab] = useState<SettingsTab>('profile');
  const settings = data.settings;

  // ---------- profile ----------
  const [userName, setUserName] = useState(settings.userName);
  const [universityName, setUniversityName] = useState(settings.universityName);
  const [weeklyGoal, setWeeklyGoal] = useState(String(settings.weeklyGoal));

  const saveProfile = async () => {
    if (!userName.trim()) {
      toast('Tell Omniversity what to call you.', 'danger');
      return;
    }
    await updateSettings({
      userName: userName.trim(),
      universityName: universityName.trim() || 'Omniversity',
      weeklyGoal: Math.max(1, Math.min(100, Number(weeklyGoal) || 5)),
    });
    toast('Profile saved.');
  };

  // ---------- cloud ----------
  const [cloud, setCloud] = useState<CloudConfig>(() => ({ ...settings.cloud }));
  const [syncing, setSyncing] = useState(false);
  const [restoringCloud, setRestoringCloud] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{ backup: BackupFile; source: 'file' | 'cloud' } | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);

  const patchCloud = (patch: Partial<CloudConfig>) => setCloud((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
          if (!cancelled) setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
        }
      } catch {
        // storage estimate is optional
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [tab, data.files.length]);

  const creds = useMemo(
    () => ({ url: cloud.url, username: cloud.username, password: cloud.password, filename: cloud.filename || 'omniversity-sync.enc.json' }),
    [cloud.url, cloud.username, cloud.password, cloud.filename],
  );

  const persistCloud = async (extra: { lastSyncAt?: string } = {}) => {
    const savedCloud: CloudConfig = {
      ...cloud,
      filename: cloud.filename.trim() || 'omniversity-sync.enc.json',
      password: cloud.remember ? cloud.password : '',
      passphrase: cloud.remember ? cloud.passphrase : '',
      autoUpload: cloud.remember ? cloud.autoUpload : false,
    };
    await updateSettings({ cloud: savedCloud, ...extra });
  };

  const saveConnection = async () => {
    await persistCloud();
    toast(cloud.remember ? 'Sync connection saved on this device.' : 'Connection settings saved. Password and passphrase are kept only for this session.', 'info');
  };

  const uploadNow = async () => {
    if (!creds.url.trim() || !creds.username.trim() || !creds.password) {
      toast('Enter your WebDAV URL, username and app password first.', 'danger');
      return;
    }
    if (!cloud.passphrase || cloud.passphrase.length < 6) {
      toast('Set a sync passphrase of at least 6 characters.', 'danger');
      return;
    }
    setSyncing(true);
    try {
      const backup = await buildBackup(data);
      const encrypted = await encryptSnapshot(backupToText(backup), cloud.passphrase);
      await uploadToCloud(creds, encrypted);
      const ts = nowISO();
      await persistCloud({ lastSyncAt: ts });
      toast('Encrypted snapshot uploaded. Your passphrase is never sent to the server.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Cloud upload failed.', 'danger');
    } finally {
      setSyncing(false);
    }
  };

  const restoreFromCloud = async () => {
    if (!creds.url.trim() || !creds.username.trim() || !creds.password) {
      toast('Enter your WebDAV URL, username and app password first.', 'danger');
      return;
    }
    if (!cloud.passphrase) {
      toast('Enter the passphrase used to encrypt the snapshot.', 'danger');
      return;
    }
    setRestoringCloud(true);
    try {
      const raw = await downloadFromCloud(creds);
      if (!raw) {
        toast('No snapshot file was found at that WebDAV location. Upload one first.', 'info');
        return;
      }
      const plain = await decryptSnapshot(raw, cloud.passphrase);
      const backup = parseBackup(plain);
      setPendingRestore({ backup, source: 'cloud' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not restore from cloud.', 'danger');
    } finally {
      setRestoringCloud(false);
    }
  };

  // ---------- backup ----------
  const exportBackup = async () => {
    try {
      const backup = await buildBackup(data);
      const text = backupToText(backup);
      downloadText(`omniversity-backup-${todayISO()}.json`, text);
      await updateSettings({ lastBackupAt: nowISO() });
      toast('Backup downloaded. Keep a copy somewhere safe — another drive or your private cloud.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create the backup.', 'danger');
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const backup = parseBackup(text);
      setPendingRestore({ backup, source: 'file' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not read that backup file.', 'danger');
    }
  };

  const finishRestore = async (mode: 'merge' | 'replace') => {
    if (!pendingRestore) return;
    await importBackup(pendingRestore.backup, mode);
    setPendingRestore(null);
    setRestoreConfirm(false);
    if (mode === 'replace') {
      setCloud({ url: '', username: '', filename: 'omniversity-sync.enc.json', remember: false, password: '', passphrase: '', autoUpload: false });
    }
    toast(mode === 'replace' ? 'Backup restored. Everything has been replaced with the backup.' : 'Backup merged. Newer versions of matching records were kept.');
  };

  const backupAgeDays = useMemo(() => {
    if (!settings.lastBackupAt) return null;
    const t = new Date(settings.lastBackupAt).getTime();
    if (Number.isNaN(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / 86400000));
  }, [settings.lastBackupAt]);

  const backupHealth = backupAgeDays === null ? 'never' : backupAgeDays <= 7 ? 'good' : backupAgeDays <= 21 ? 'due' : 'stale';

  const requestPersistence = async () => {
    try {
      if (navigator.storage?.persist) {
        const ok = await navigator.storage.persist();
        const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : ok;
        const est = navigator.storage.estimate ? await navigator.storage.estimate() : null;
        setStorage({ usage: est?.usage ?? 0, quota: est?.quota ?? 0, persisted });
        toast(ok || persisted ? 'Persistent storage granted — the browser will not clear your data automatically.' : 'The browser declined persistent storage. Regular backups and installing the app are your best protection.', ok || persisted ? 'success' : 'info');
      } else {
        toast('This browser does not offer persistent storage controls. Regular backups protect your data.', 'info');
      }
    } catch {
      toast('Could not request persistent storage in this browser.', 'info');
    }
  };

  const counts = {
    units: data.units.length,
    courses: data.courses.length,
    lessons: data.lessons.length,
    entries: data.entries.length,
    tasks: data.tasks.length,
    files: data.files.length,
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Settings"
        title="Your university, your rules"
        subtitle="Profile, colour themes, private encrypted cloud sync, backups and long-term durability controls — all stored locally on this device."
      />

      <div className="tab-bar" role="tablist" aria-label="Settings sections">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={16} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="settings-grid">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Identity</span>
                <h2>Profile &amp; weekly rhythm</h2>
              </div>
            </div>
            <div className="profile-preview">
              <span className="profile-avatar">{initials(userName || 'Scholar')}</span>
              <div>
                <strong>{userName || 'Scholar'}</strong>
                <span>{universityName || 'Omniversity'}</span>
              </div>
              <span className="pill pill-muted">{themeMeta(settings.theme).label}</span>
            </div>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Your name</span>
                <input className="input" value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="How should Omniversity greet you?" />
              </label>
              <label className="field">
                <span className="field-label">University name</span>
                <input className="input" value={universityName} onChange={(e) => setUniversityName(e.target.value)} placeholder="Omniversity" />
              </label>
              <label className="field">
                <span className="field-label">Weekly learning actions goal</span>
                <input className="input" type="number" min={1} max={100} value={weeklyGoal} onChange={(e) => setWeeklyGoal(e.target.value)} />
                <span className="field-hint">Completed lessons, tasks, new records and logged study count toward this goal.</span>
              </label>
              <div className="field field-end">
                <button className="btn btn-primary" onClick={() => void saveProfile()}><Icon name="Save" size={16} /> Save profile</button>
              </div>
            </div>
          </section>
          <aside className="panel">
            <span className="eyebrow">On this device</span>
            <h2>What Omniversity holds</h2>
            <div className="settings-fact-list">
              <div><span>Academic units</span><strong>{counts.units}</strong></div>
              <div><span>Courses &amp; lessons</span><strong>{counts.courses} · {counts.lessons}</strong></div>
              <div><span>Records &amp; projects</span><strong>{counts.entries}</strong></div>
              <div><span>Open &amp; completed tasks</span><strong>{counts.tasks}</strong></div>
              <div><span>Archived files</span><strong>{counts.files}</strong></div>
              <div><span>Last backup</span><strong>{settings.lastBackupAt ? formatDate(settings.lastBackupAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}</strong></div>
              <div><span>Last cloud sync</span><strong>{settings.lastSyncAt ? formatDate(settings.lastSyncAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}</strong></div>
            </div>
            <p className="muted small">Everything is stored in IndexedDB inside this browser profile. Clearing site data or browsing history can erase it — export backups regularly or enable encrypted cloud sync.</p>
            <Link to="/architecture" className="btn btn-secondary btn-block"><Icon name="Layers" size={16} /> Open University Builder</Link>
          </aside>
        </div>
      )}

      {tab === 'themes' && (
        <div className="themes-section">
          <div className="section-head">
            <div>
              <span className="eyebrow">Appearance</span>
              <h2>Choose your colour world</h2>
              <p className="muted">Switch freely anytime. Your choice is saved with your settings and restored from backups.</p>
            </div>
            <button className="btn btn-secondary" onClick={() => void shuffleTheme()}><Icon name="Shuffle" size={16} /> Shuffle theme</button>
          </div>
          <div className="theme-grid">
            {THEMES.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button key={t.id} className={`theme-card ${active ? 'active' : ''}`} onClick={() => void setTheme(t.id as ThemeId)} aria-pressed={active}>
                  <div className="theme-preview" data-preview-theme={t.id} style={{ background: t.swatches[0] }}>
                    <div className="theme-preview-bar" style={{ background: t.swatches[1] }}>
                      <span style={{ background: t.swatches[2] }} />
                      <span style={{ background: t.swatches[3] }} />
                    </div>
                    <div className="theme-preview-body">
                      <div className="theme-preview-side" style={{ background: t.swatches[4] ?? t.swatches[1] }}>
                        <i style={{ background: t.swatches[2] }} />
                        <i style={{ background: t.swatches[3] }} />
                        <i style={{ background: t.swatches[1] }} />
                      </div>
                      <div className="theme-preview-main">
                        <strong style={{ color: t.swatches[4] ?? t.swatches[1] }}>Aa</strong>
                        <span style={{ background: t.swatches[1] }} />
                        <span style={{ background: t.swatches[2], width: '62%' }} />
                        <div className="theme-preview-cards">
                          <i style={{ background: t.swatches[2] }} />
                          <i style={{ background: t.swatches[3] }} />
                          <i style={{ background: t.swatches[1] }} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="theme-card-copy">
                    <div className="row-between">
                      <h3>{t.label}</h3>
                      {active && <span className="pill pill-ok"><Icon name="Check" size={12} /> Active</span>}
                    </div>
                    <span className="theme-tagline">{t.tagline}</span>
                    <p>{t.description}</p>
                    <div className="theme-swatches">
                      {t.swatches.map((s) => <i key={s} style={{ background: s }} title={s} />)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="muted small themes-note"><Icon name="Info" size={14} /> Every palette is one tap away, including the shuffle button in the top bar: Scholar’s Atelier (parchment, brick, deep teal, antique gold), Imperial Plum (imperial blue, dusty plum, shade pink), Midnight Grove (dark green, moss, beige, rosy brown, midnight green, burgundy, royal purple) and Electric Burgundy (electric blue, burgundy, porcelain, brass).</p>
        </div>
      )}

      {tab === 'sync' && (
        <div className="settings-grid">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Optional · end-to-end encrypted</span>
                <h2>Private cloud sync over WebDAV</h2>
              </div>
              <span className={`pill pill-${settings.lastSyncAt ? 'ok' : 'muted'}`}>{settings.lastSyncAt ? `Last sync ${formatDate(settings.lastSyncAt.slice(0, 10), { day: 'numeric', month: 'short' })}` : 'Not synced yet'}</span>
            </div>
            <div className="privacy-note">
              <Icon name="Lock" size={18} />
              <div>
                <strong>Zero-knowledge by design</strong>
                <p>
                  Your entire university — including archived files — is packaged into a snapshot, encrypted <em>on this device</em> with AES-GCM-256 using a key derived from your passphrase (PBKDF2-SHA256), and only then uploaded to your own WebDAV folder. The server never sees your data or passphrase. Omniversity has no accounts, no analytics and no servers of its own.
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label className="field field-full">
                <span className="field-label">WebDAV folder URL</span>
                <input className="input" value={cloud.url} onChange={(e) => patchCloud({ url: e.target.value })} placeholder="https://your-webdav-host.example/remote.php/dav/files/you/omniversity" autoComplete="off" />
                <span className="field-hint">Any WebDAV-compatible storage you control — a self-hosted Nextcloud, a free WebDAV provider, or a private server. The folder must already exist and allow CORS requests from this site.</span>
              </label>
              <label className="field">
                <span className="field-label">WebDAV username</span>
                <input className="input" value={cloud.username} onChange={(e) => patchCloud({ username: e.target.value })} autoComplete="off" />
              </label>
              <label className="field">
                <span className="field-label">WebDAV app password</span>
                <input className="input" type="password" value={cloud.password} onChange={(e) => patchCloud({ password: e.target.value })} autoComplete="new-password" placeholder="App password, not your main account password" />
              </label>
              <label className="field">
                <span className="field-label">Snapshot filename</span>
                <input className="input" value={cloud.filename} onChange={(e) => patchCloud({ filename: e.target.value })} placeholder="omniversity-sync.enc.json" />
              </label>
              <label className="field">
                <span className="field-label">Encryption passphrase</span>
                <input className="input" type="password" value={cloud.passphrase} onChange={(e) => patchCloud({ passphrase: e.target.value })} autoComplete="new-password" placeholder="At least 6 characters — choose a strong one" />
                <span className="field-hint">You need this exact passphrase to restore on another device. It cannot be recovered if forgotten.</span>
              </label>
              <label className="field field-check field-full">
                <input type="checkbox" checked={cloud.remember} onChange={(e) => patchCloud({ remember: e.target.checked })} />
                <span><strong>Remember credentials on this device</strong> — keeps the WebDAV password and sync passphrase in this browser’s local database so you do not retype them. Credentials are never written into backups or uploaded snapshots.</span>
              </label>
              <label className="field field-check field-full">
                <input type="checkbox" checked={cloud.autoUpload} disabled={!cloud.remember} onChange={(e) => patchCloud({ autoUpload: e.target.checked })} />
                <span><strong>Auto-upload after changes</strong> — shortly after you make changes, upload a fresh encrypted snapshot automatically. Requires “Remember credentials on this device”.</span>
              </label>
            </div>
            <div className="sync-actions">
              <button className="btn btn-secondary" onClick={() => void saveConnection()}><Icon name="Save" size={16} /> Save connection</button>
              <button className="btn btn-primary" disabled={syncing} onClick={() => void uploadNow()}>
                <Icon name={syncing ? 'Loader2' : 'CloudUpload'} size={16} /> {syncing ? 'Encrypting & uploading…' : 'Upload encrypted snapshot'}
              </button>
            </div>
          </section>

          <aside className="settings-side">
            <section className="panel">
              <span className="eyebrow">Restore elsewhere</span>
              <h2>Pull from your cloud</h2>
              <p className="muted small">Downloads the encrypted snapshot from your WebDAV folder, decrypts it locally with your passphrase, and lets you merge or replace after reviewing what it contains.</p>
              <button className="btn btn-secondary btn-block" disabled={restoringCloud} onClick={() => void restoreFromCloud()}>
                <Icon name={restoringCloud ? 'Loader2' : 'CloudDownload'} size={16} /> {restoringCloud ? 'Downloading & decrypting…' : 'Download & restore snapshot'}
              </button>
            </section>
            <section className="panel">
              <span className="eyebrow">How sync behaves</span>
              <h2>Snapshot model</h2>
              <ul className="guide-list compact">
                <li><span className="guide-num">1</span><span><strong>Upload</strong> replaces the single encrypted snapshot file with the current state of this device.</span></li>
                <li><span className="guide-num">2</span><span><strong>Merge</strong> combines a snapshot with this device: newer versions of matching records win, and records only on one side are kept.</span></li>
                <li><span className="guide-num">3</span><span><strong>Replace</strong> wipes local data and restores the snapshot exactly. Export a local backup first.</span></li>
                <li><span className="guide-num">4</span><span><strong>Conflicts</strong> are resolved per record by update time, so working on two devices merges cleanly for most edits.</span></li>
              </ul>
            </section>
          </aside>
        </div>
      )}

      {tab === 'backup' && (
        <div className="settings-grid">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Longevity</span>
                <h2>Backup &amp; restore</h2>
              </div>
              <span className={`pill pill-${backupHealth === 'good' ? 'ok' : backupHealth === 'due' ? 'warn' : 'danger'}`}>
                {backupAgeDays === null ? 'No backup yet' : `Last backup ${backupAgeDays === 0 ? 'today' : `${backupAgeDays} day${backupAgeDays === 1 ? '' : 's'} ago`}`}
              </span>
            </div>
            <div className={`backup-health ${backupHealth}`}>
              <span className="backup-health-icon"><Icon name={backupHealth === 'good' ? 'CheckCircle2' : 'CircleAlert'} size={21} /></span>
              <div>
                <strong>
                  {backupHealth === 'good' ? 'Your data is protected' : backupHealth === 'never' ? 'You have not exported a backup yet' : backupHealth === 'due' ? 'Time for a fresh backup' : 'Your last backup is getting old'}
                </strong>
                <p>
                  A backup is one portable JSON file containing every unit, course, lesson, assessment, pathway, record, task, event, activity log, archive file and setting — except cloud passwords and passphrases, which are always stripped. Restoring it on any device with Omniversity brings your whole university back.
                </p>
              </div>
            </div>
            <div className="backup-actions-row">
              <button className="btn btn-primary" onClick={() => void exportBackup()}><Icon name="Download" size={16} /> Export full backup (.json)</button>
              <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}><Icon name="Upload" size={16} /> Import backup file</button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="backup-grid">
              <div className="backup-card">
                <span className="backup-card-icon"><Icon name="Archive" size={19} /></span>
                <strong>What is inside</strong>
                <p>{counts.units} units · {counts.courses} courses · {counts.lessons} lessons · {counts.entries} records · {counts.tasks} tasks · {counts.files} files · all settings &amp; activity history.</p>
              </div>
              <div className="backup-card">
                <span className="backup-card-icon"><Icon name="RefreshCw" size={19} /></span>
                <strong>Merge or replace</strong>
                <p>After choosing a backup file you decide: <em>Merge</em> keeps both sides and takes the newest copy of each record, while <em>Replace</em> restores the backup exactly.</p>
              </div>
              <div className="backup-card">
                <span className="backup-card-icon"><Icon name="Lock" size={19} /></span>
                <strong>Safe to store anywhere</strong>
                <p>Backups contain your private university data in plain JSON (so they work without this app), but never contain sync or WebDAV credentials. Keep them somewhere you trust.</p>
              </div>
            </div>
          </section>

          <aside className="settings-side">
            <section className="panel">
              <span className="eyebrow">This device</span>
              <h2>Storage protection</h2>
              {storage && storage.quota > 0 ? (
                <>
                  <div className="storage-meter"><i style={{ width: `${Math.min(100, Math.max(1, (storage.usage / storage.quota) * 100))}%` }} /></div>
                  <div className="row-between small"><span>{bytesLabel(storage.usage)} used</span><span>{bytesLabel(storage.quota)} available</span></div>
                </>
              ) : (
                <p className="muted small">Storage estimate is not available in this browser.</p>
              )}
              <div className="storage-status">
                <span className={`pill pill-${storage?.persisted ? 'ok' : 'muted'}`}>{storage?.persisted ? 'Persistent storage granted' : 'Best-effort storage'}</span>
              </div>
              <p className="muted small">Browsers may clear site data when a device runs low on space. Requesting persistent storage asks the browser to protect Omniversity’s database — and installing the app as a PWA makes it even more resilient.</p>
              <button className="btn btn-secondary btn-block" onClick={() => void requestPersistence()}><Icon name="Lock" size={16} /> Request persistent storage</button>
            </section>
            <section className="panel">
              <span className="eyebrow">Good practice</span>
              <h2>Built for years</h2>
              <ul className="guide-list compact">
                <li><span className="guide-num">1</span><span><strong>Export monthly.</strong> Keep one backup on a flash drive or external disk and one in a different location.</span></li>
                <li><span className="guide-num">2</span><span><strong>Enable encrypted sync</strong> if you use more than one device, and remember your passphrase.</span></li>
                <li><span className="guide-num">3</span><span><strong>Install as an app</strong> — in Chrome or Edge use the install icon in the address bar.</span></li>
                <li><span className="guide-num">4</span><span><strong>Your backups survive app updates.</strong> Storage is versioned and migrations preserve existing records.</span></li>
              </ul>
            </section>
          </aside>
        </div>
      )}

      {tab === 'about' && (
        <div className="about-grid">
          <section className="panel">
            <span className="eyebrow">Designed for the long term</span>
            <h2>Why Omniversity will still work in ten years</h2>
            <p className="about-lead">
              A university is a lifelong institution. Omniversity is built so that your data outlives any device, browser or version of the app.
            </p>
            <div className="durability-grid">
              <div className="durability-card">
                <span className="durability-icon"><Icon name="Archive" size={19} /></span>
                <strong>Open, portable data</strong>
                <p>Everything lives in IndexedDB in documented JSON shapes. One click exports a complete human-readable backup; encrypted cloud snapshots use standard WebCrypto AES-GCM and PBKDF2.</p>
              </div>
              <div className="durability-card">
                <span className="durability-icon"><Icon name="RefreshCw" size={19} /></span>
                <strong>Versioned storage &amp; safe upgrades</strong>
                <p>The local database carries a schema version and runs migrations when future versions add capabilities. Existing records are preserved, never rebuilt from scratch.</p>
              </div>
              <div className="durability-card">
                <span className="durability-icon"><Icon name="Layers" size={19} /></span>
                <strong>No hardcoded limits</strong>
                <p>Faculties, departments, courses, tools and fields are data, not code. New disciplines and activities are added from the University Builder without waiting for app updates.</p>
              </div>
              <div className="durability-card">
                <span className="durability-icon"><Icon name="Cloud" size={19} /></span>
                <strong>Offline-first, update-safe PWA</strong>
                <p>The app installs to your device and opens without internet. New versions are cached cleanly beside your data; updates never touch the database.</p>
              </div>
              <div className="durability-card">
                <span className="durability-icon"><Icon name="Lock" size={19} /></span>
                <strong>Private by architecture</strong>
                <p>No accounts, no tracking, no third-party AI keys in the browser. Your writing, grades, finances and files stay yours alone.</p>
              </div>
              <div className="durability-card">
                <span className="durability-icon"><Icon name="Clock" size={19} /></span>
                <strong>Year-agnostic by design</strong>
                <p>All deadlines, calendars and schedules work for any year — 2026, 2035 or beyond. Your university starts as an empty founding structure: only the faculties, departments and disciplines you can rename, reorganise or delete. Nothing is ever pre-filled behind your back.</p>
              </div>
            </div>
          </section>

          <aside className="settings-side">
            <section className="panel">
              <span className="eyebrow">About</span>
              <h2>Omniversity</h2>
              <div className="settings-fact-list">
                <div><span>App version</span><strong>1.1.0</strong></div>
                <div><span>Database schema</span><strong>v1 (with migrations)</strong></div>
                <div><span>Backup format</span><strong>v1 JSON</strong></div>
                <div><span>Sync envelope</span><strong>v1 · AES-GCM-256</strong></div>
                <div><span>Current theme</span><strong>{themeMeta(settings.theme).label}</strong></div>
              </div>
              <p className="muted small">A private, expandable digital university and personal life ecosystem: courses and grades, diplomacy, languages, research, sciences, humanities, creative arts, practical skills, debate, skill exchange, civic life, the Africa archive, enterprise, personal development, opportunities, curiosity and a library — plus anything you invent next.</p>
            </section>
            <section className="panel danger-zone">
              <span className="eyebrow">Danger zone</span>
              <h2>Reset to a blank university</h2>
              <p className="muted small">This erases every unit, course, record, task, event, file and setting on this device and restores only the empty founding structure — the six faculties, their departments and the shared disciplines, with every collection empty and ready for you to fill. Export a backup first — this cannot be undone.</p>
              <button className="btn btn-danger-outline btn-block" onClick={() => setResetOpen(true)}><Icon name="RotateCcw" size={16} /> Reset everything to a blank university</button>
            </section>
          </aside>
        </div>
      )}

      <Modal
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        title={pendingRestore?.source === 'cloud' ? 'Restore from encrypted cloud snapshot' : 'Import backup file'}
        subtitle={pendingRestore ? `Backup created ${formatDate(pendingRestore.backup.exportedAt.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}` : undefined}
        size="md"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPendingRestore(null)}>Cancel</button>
            <button className="btn btn-secondary" onClick={() => void finishRestore('merge')}><Icon name="RefreshCw" size={16} /> Merge with this device</button>
            <button className="btn btn-primary" onClick={() => setRestoreConfirm(true)}><Icon name="Archive" size={16} /> Replace everything</button>
          </>
        }
      >
        {pendingRestore && (
          <div className="restore-preview">
            <div className="restore-counts">
              <div><span>Units</span><strong>{pendingRestore.backup.data.units.length}</strong></div>
              <div><span>Courses</span><strong>{pendingRestore.backup.data.courses.length}</strong></div>
              <div><span>Lessons</span><strong>{pendingRestore.backup.data.lessons.length}</strong></div>
              <div><span>Records</span><strong>{pendingRestore.backup.data.entries.length}</strong></div>
              <div><span>Tasks</span><strong>{pendingRestore.backup.data.tasks.length}</strong></div>
              <div><span>Files</span><strong>{pendingRestore.backup.files.length}</strong></div>
            </div>
            <div className="restore-modes">
              <div>
                <strong><Icon name="RefreshCw" size={15} /> Merge</strong>
                <p>Keeps everything currently on this device and adds the backup. When the same record exists in both places, the version updated most recently wins. Your current settings and sync connection stay as they are.</p>
              </div>
              <div>
                <strong><Icon name="Archive" size={15} /> Replace</strong>
                <p>Deletes all current local data and restores the backup exactly — units, records, files, activity and settings from the backup. Cloud passwords and passphrases are never present in backups, so you will re-enter them if needed.</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={restoreConfirm}
        title="Replace everything on this device?"
        message="All current units, courses, records, tasks, events and archived files will be permanently deleted and replaced with the contents of this backup. Export a backup of your current state first if you are unsure."
        confirmLabel="Replace all data"
        onClose={() => setRestoreConfirm(false)}
        onConfirm={() => {
          setRestoreConfirm(false);
          void finishRestore('replace');
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset Omniversity to a blank university?"
        message="Every unit, course, lesson, assessment, pathway, record, task, event, archived file and setting on this device will be erased. Only the empty founding structure of faculties, departments and disciplines will remain. This cannot be undone. Export a backup first."
        confirmLabel="Erase and reset"
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          void resetToBlank().then(() => {
            toast('Omniversity reset to a blank university.', 'info');
            setTab('profile');
          });
        }}
      />
    </div>
  );
}
