import { useMemo, useRef, useState } from 'react';
import type { ArchiveFile } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, Modal, PageHeader, StatCard } from '../components/ui';
import { bytesLabel, formatDate, truncate } from '../lib/utils';

const MAX_FILE_BYTES = 50 * 1024 * 1024;

function iconForMime(mime: string, name: string): string {
  if (mime.startsWith('image/')) return 'Camera';
  if (mime.startsWith('audio/')) return 'Music';
  if (mime.includes('pdf') || name.toLowerCase().endsWith('.pdf')) return 'FileText';
  if (mime.startsWith('text/') || /\.(md|txt|csv|json|docx?)$/i.test(name)) return 'NotebookPen';
  return 'FileText';
}

export function ArchivePage() {
  const { data, addArchiveFile, updateArchiveFile, deleteArchiveFile, toast } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadUnit, setUploadUnit] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [editing, setEditing] = useState<ArchiveFile | null>(null);
  const [editName, setEditName] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ArchiveFile | null>(null);

  const files = useMemo(
    () => [...data.files].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [data.files],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (unitFilter === '__none__' && f.unitId !== null) return false;
      if (unitFilter && unitFilter !== '__none__' && f.unitId !== unitFilter) return false;
      if (!q) return true;
      return `${f.name} ${f.description} ${f.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [files, query, unitFilter]);

  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);

  const handleFiles = async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (!arr.length) return;
    setBusy(true);
    const tags = uploadTags.split(',').map((t) => t.trim()).filter(Boolean);
    let added = 0;
    for (const f of arr) {
      if (f.size > MAX_FILE_BYTES) {
        toast(`“${f.name}” is larger than 50 MB and was skipped.`, 'danger');
        continue;
      }
      await addArchiveFile({
        name: f.name,
        mime: f.type || 'application/octet-stream',
        blob: f,
        unitId: uploadUnit || null,
        description: uploadDesc.trim(),
        tags,
      });
      added += 1;
    }
    setBusy(false);
    if (added > 0) {
      toast(`${added} file${added === 1 ? '' : 's'} archived privately on this device.`);
      setUploadDesc('');
      setUploadTags('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const download = (file: ArchiveFile) => {
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const openEdit = (file: ArchiveFile) => {
    setEditing(file);
    setEditName(file.name);
    setEditUnit(file.unitId ?? '');
    setEditDesc(file.description);
    setEditTags(file.tags.join(', '));
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editName.trim()) {
      toast('A file needs a name.', 'danger');
      return;
    }
    await updateArchiveFile({
      ...editing,
      name: editName.trim(),
      unitId: editUnit || null,
      description: editDesc.trim(),
      tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
    });
    toast('Archive details saved.');
    setEditing(null);
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Personal Digital Archive"
        title="Archive"
        subtitle="Certificates, transcripts, photos, drafts, recordings and documents — kept privately in your own device’s database and included in your encrypted backups and sync snapshots."
      />

      <div className="stat-grid four">
        <StatCard icon="Archive" label="Archived files" value={files.length} hint={`${filtered.length} shown after filters`} tone="primary" />
        <StatCard icon="Layers" label="Storage used" value={bytesLabel(totalBytes)} hint="Inside this browser’s IndexedDB" tone="cool" />
        <StatCard icon="Link" label="Linked to units" value={files.filter((f) => f.unitId).length} hint="Appear inside their unit workspace" tone="accent" />
        <StatCard icon="Lock" label="Privacy" value="Local" hint="Nothing leaves this device unless you sync" tone="warm" />
      </div>

      <section
        className={`panel upload-panel ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
        }}
      >
        <div className="upload-drop">
          <span className="upload-icon"><Icon name="Upload" size={24} /></span>
          <div>
            <h3>{dragging ? 'Drop files to archive them' : 'Add files to your archive'}</h3>
            <p>Drag &amp; drop here, or choose files from your device. Up to 50 MB per file. Files are stored only in your local database.</p>
          </div>
          <button className="btn btn-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
            <Icon name={busy ? 'Loader2' : 'FilePlus2'} size={16} /> {busy ? 'Archiving…' : 'Choose files'}
          </button>
          <input ref={inputRef} type="file" multiple hidden onChange={(e) => { if (e.target.files?.length) void handleFiles(e.target.files); }} />
        </div>
        <div className="upload-meta">
          <label className="field">
            <span className="field-label">Link uploads to a unit (optional)</span>
            <select className="select select-sm" value={uploadUnit} onChange={(e) => setUploadUnit(e.target.value)}>
              <option value="">No unit — general archive</option>
              {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="field grow">
            <span className="field-label">Description for these uploads (optional)</span>
            <input className="input input-sm" value={uploadDesc} onChange={(e) => setUploadDesc(e.target.value)} placeholder="What are these files?" />
          </label>
          <label className="field">
            <span className="field-label">Tags (optional)</span>
            <input className="input input-sm" value={uploadTags} onChange={(e) => setUploadTags(e.target.value)} placeholder="certificate, 2026" />
          </label>
        </div>
      </section>

      <div className="toolbar card">
        <div className="input-with-icon grow">
          <Icon name="Search" size={15} />
          <input className="input input-sm" placeholder="Search file names, descriptions, tags…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search archive" />
        </div>
        <select className="select select-sm" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} aria-label="Filter by unit">
          <option value="">All units</option>
          <option value="__none__">General archive</option>
          {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="Archive"
            title={files.length ? 'No files match these filters' : 'Your archive is empty'}
            text={
              files.length
                ? 'Try another search or unit filter.'
                : 'Upload certificates, identity documents, project files, photos or anything worth preserving. Everything is included automatically in backups and encrypted sync.'
            }
            action={<button className="btn btn-primary btn-sm" onClick={() => inputRef.current?.click()}><Icon name="Upload" size={15} /> Upload files</button>}
          />
        </div>
      ) : (
        <div className="archive-grid">
          {filtered.map((file) => {
            const unit = data.units.find((u) => u.id === file.unitId);
            return (
              <article key={file.id} className="archive-card card">
                <div className="archive-card-top">
                  <span className="archive-icon" style={unit ? { color: unit.color, background: `color-mix(in srgb, ${unit.color} 13%, var(--surface))` } : undefined}>
                    <Icon name={iconForMime(file.mime, file.name)} size={22} />
                  </span>
                  <div className="row gap-xs">
                    <button className="icon-btn subtle" onClick={() => download(file)} title="Download" aria-label={`Download ${file.name}`}><Icon name="Download" size={15} /></button>
                    <button className="icon-btn subtle" onClick={() => openEdit(file)} title="Edit details" aria-label={`Edit ${file.name}`}><Icon name="Pencil" size={15} /></button>
                    <button className="icon-btn subtle danger" onClick={() => setDeleteTarget(file)} title="Delete" aria-label={`Delete ${file.name}`}><Icon name="Trash2" size={15} /></button>
                  </div>
                </div>
                <button className="archive-name" onClick={() => download(file)} title={`Download ${file.name}`}>{file.name}</button>
                {file.description && <p className="archive-desc">{truncate(file.description, 150)}</p>}
                <div className="archive-meta">
                  <span>{bytesLabel(file.size)}</span>
                  <span>{formatDate(file.createdAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
                <div className="archive-foot">
                  {unit ? (
                    <span className="unit-badge" style={{ background: `color-mix(in srgb, ${unit.color} 13%, var(--surface))`, color: unit.color }}>
                      <Icon name={unit.icon} size={13} /> {unit.name}
                    </span>
                  ) : (
                    <span className="pill pill-muted">General archive</span>
                  )}
                  {file.tags.length > 0 && <div className="tag-row">{file.tags.slice(0, 3).map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Archive file details"
        subtitle={editing ? `${bytesLabel(editing.size)} · ${editing.mime}` : undefined}
        size="md"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => void saveEdit()}><Icon name="Save" size={16} /> Save details</button>
          </>
        }
      >
        <div className="form-grid">
          <label className="field field-full">
            <span className="field-label">File name</span>
            <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} />
          </label>
          <label className="field field-full">
            <span className="field-label">Linked unit</span>
            <select className="select" value={editUnit} onChange={(e) => setEditUnit(e.target.value)}>
              <option value="">General archive — no unit</option>
              {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="field field-full">
            <span className="field-label">Description</span>
            <textarea className="textarea" rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </label>
          <label className="field field-full">
            <span className="field-label">Tags</span>
            <input className="input" value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="comma, separated" />
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete archived file?"
        message={`“${deleteTarget?.name ?? ''}” will be permanently deleted from this device. Export a backup first if you might need it later.`}
        confirmLabel="Delete file"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteArchiveFile(deleteTarget.id);
            toast('File deleted from archive.', 'info');
          }
        }}
      />
    </div>
  );
}
