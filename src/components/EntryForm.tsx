import { useEffect, useMemo, useState } from 'react';
import type { AcademicUnit, CollectionDef, CollectionRole, Entry, FieldDef, Milestone } from '../types';
import { useApp } from '../store/AppContext';
import { Modal, StatusPill } from './ui';
import { Icon } from './Icon';
import { clamp, emptyFieldValue, formatFieldValue, nowISO, todayISO, uid } from '../lib/utils';
import {
  defaultStatusFor,
  IDEA_FIELDS,
  IDEA_STATUS_OPTIONS,
  masteryLabel,
  PROJECT_FIELDS,
  showMasterySlider,
  showRating,
  statusOptionsFor,
} from '../lib/schemas';
import { entryRole } from '../lib/selectors';

type FormMode = 'unit' | 'global-idea' | 'global-project';

interface EntryFormProps {
  open: boolean;
  onClose: () => void;
  unit?: AcademicUnit | null;
  collection?: CollectionDef | null;
  entry?: Entry | null;
  mode?: FormMode;
}

interface Draft {
  title: string;
  summary: string;
  content: string;
  tagsText: string;
  status: string;
  rating: number;
  progress: number;
  url: string;
  data: Record<string, unknown>;
}

function parseTags(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function initialData(fields: FieldDef[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.type === 'milestones' || f.type === 'tags') data[f.id] = [];
    else if (f.type === 'checkbox') data[f.id] = false;
    else if (f.type === 'date' && f.id === 'date') data[f.id] = todayISO();
    else if (f.type === 'number' || f.type === 'currency' || f.type === 'rating' || f.type === 'progress') data[f.id] = undefined;
    else data[f.id] = '';
  }
  return data;
}

function makeDraft(
  entry: Entry | null | undefined,
  fields: FieldDef[],
  status: string,
  title: string,
  defaultData: Record<string, unknown>,
): Draft {
  if (entry) {
    return {
      title: entry.title,
      summary: entry.summary,
      content: entry.content,
      tagsText: entry.tags.join(', '),
      status: entry.status,
      rating: entry.rating ?? 0,
      progress: entry.progress ?? 0,
      url: entry.url ?? '',
      data: { ...initialData(fields), ...(entry.data ?? {}) },
    };
  }
  return {
    title,
    summary: '',
    content: '',
    tagsText: '',
    status,
    rating: 0,
    progress: 0,
    url: '',
    data: { ...initialData(fields), ...defaultData },
  };
}

export function MilestonesEditor({ value, onChange }: { value: Milestone[]; onChange: (next: Milestone[]) => void }) {
  const list = Array.isArray(value) ? value : [];
  return (
    <div className="milestone-editor">
      {list.map((m) => (
        <div className="milestone-row" key={m.id}>
          <input
            type="checkbox"
            checked={m.done}
            onChange={(e) => onChange(list.map((x) => (x.id === m.id ? { ...x, done: e.target.checked } : x)))}
            aria-label={`Mark ${m.title} done`}
          />
          <input
            className="input"
            value={m.title}
            onChange={(e) => onChange(list.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))}
            placeholder="Milestone"
          />
          <button type="button" className="icon-btn subtle" onClick={() => onChange(list.filter((x) => x.id !== m.id))} aria-label="Remove milestone">
            <Icon name="X" size={15} />
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...list, { id: uid('m'), title: '', done: false }])}>
        <Icon name="Plus" size={15} /> Add milestone
      </button>
    </div>
  );
}

export function EntryForm({ open, onClose, unit, collection, entry, mode = 'unit' }: EntryFormProps) {
  const { data, saveEntry, toast } = useApp();
  const isEdit = Boolean(entry);

  const resolvedMode: FormMode = entry
    ? entry.type === 'idea' && !entry.unitId
      ? 'global-idea'
      : entry.type === 'project' && !entry.unitId
        ? 'global-project'
        : 'unit'
    : mode;

  const existingCollection = entry?.unitId ? data.units.find((u) => u.id === entry.unitId)?.collections.find((c) => c.id === entry.collectionId) : undefined;
  const activeCollection = collection ?? existingCollection ?? null;
  const activeUnit = unit ?? (entry?.unitId ? data.units.find((u) => u.id === entry.unitId) ?? null : null);

  const role: CollectionRole =
    resolvedMode === 'global-idea' ? 'general' : resolvedMode === 'global-project' ? 'projects' : activeCollection?.role ?? (entry ? entryRole(entry, data.units) : 'general');

  const fields: FieldDef[] = useMemo(() => {
    if (resolvedMode === 'global-idea') return IDEA_FIELDS;
    if (resolvedMode === 'global-project') return PROJECT_FIELDS;
    return activeCollection?.fields ?? [];
  }, [resolvedMode, activeCollection]);

  const statusOptions = useMemo(() => {
    if (resolvedMode === 'global-idea') return entry && !IDEA_STATUS_OPTIONS.includes(entry.status) ? [...IDEA_STATUS_OPTIONS, entry.status] : IDEA_STATUS_OPTIONS;
    return statusOptionsFor(role, entry?.status);
  }, [resolvedMode, role, entry]);

  const defaultStatus = resolvedMode === 'global-idea' ? 'Spark' : defaultStatusFor(role);

  // Sensible prefill for common roles.
  const defaultData = useMemo(() => {
    const d: Record<string, unknown> = {};
    if (role === 'finance') d.kind = 'Expense';
    if (role === 'inventory' && resolvedMode !== 'global-project') d.quantity = 1;
    return d;
  }, [role, resolvedMode]);

  const heading =
    resolvedMode === 'global-idea'
      ? isEdit ? 'Edit idea' : 'Capture an idea'
      : resolvedMode === 'global-project'
        ? isEdit ? 'Edit project' : 'New project'
        : isEdit
          ? `Edit ${activeCollection?.singular ?? 'record'}`
          : `New ${activeCollection?.singular ?? 'record'}`;

  const titlePlaceholder =
    resolvedMode === 'global-idea'
      ? 'A short, memorable idea name'
      : resolvedMode === 'global-project'
        ? 'Project name'
        : activeCollection?.role === 'debates'
          ? 'Argument title'
          : activeCollection?.role === 'books'
            ? 'Book title'
            : activeCollection?.role === 'vocabulary'
              ? 'Word or phrase'
              : activeCollection?.role === 'references'
                ? 'Reference title'
                : `${activeCollection?.singular ?? 'Record'} title`;

  const [draft, setDraft] = useState<Draft>(() => makeDraft(entry, fields, defaultStatus, '', defaultData));
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setDraft(makeDraft(entry, fields, defaultStatus, '', defaultData));
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry?.id, activeCollection?.id, resolvedMode]);

  const setDataField = (id: string, value: unknown) => setDraft((prev) => ({ ...prev, data: { ...prev.data, [id]: value } }));

  const handleSubmit = async () => {
    const errs: Record<string, string> = {};
    if (!draft.title.trim()) errs.title = 'A title is required.';
    for (const f of fields) {
      if (f.required) {
        const v = draft.data[f.id];
        if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) errs[f.id] = `${f.label} is required.`;
      }
    }
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    const ts = nowISO();
    const newCollectionId = resolvedMode === 'global-idea' ? 'ideas' : resolvedMode === 'global-project' ? 'projects' : activeCollection?.id ?? 'notes';
    const newType = resolvedMode === 'global-idea' ? 'idea' : resolvedMode === 'global-project' ? 'project' : activeCollection?.id ?? 'notes';
    const cleanedData: Record<string, unknown> = {};
    for (const f of fields) {
      const v = draft.data[f.id];
      if (f.type === 'milestones') cleanedData[f.id] = Array.isArray(v) ? (v as Milestone[]).filter((m) => m.title.trim()) : [];
      else if (f.type === 'tags') cleanedData[f.id] = Array.isArray(v) ? v : parseTags(String(v ?? ''));
      else if (v !== undefined) cleanedData[f.id] = v;
    }
    const saved: Entry = {
      id: entry?.id ?? uid('ent'),
      unitId: entry ? entry.unitId : resolvedMode === 'unit' ? activeUnit?.id ?? null : null,
      collectionId: entry?.collectionId ?? newCollectionId,
      type: entry?.type ?? newType,
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      content: draft.content.trim(),
      tags: parseTags(draft.tagsText),
      status: draft.status || defaultStatus,
      rating: draft.rating || 0,
      progress: clamp(Number(draft.progress) || 0),
      url: draft.url.trim(),
      data: cleanedData,
      pinned: entry?.pinned,
      createdAt: entry?.createdAt ?? ts,
      updatedAt: ts,
    };
    await saveEntry(saved);
    toast(isEdit ? 'Changes saved.' : `${activeCollection?.singular ?? (resolvedMode === 'global-idea' ? 'Idea' : 'Project')} added.`);
    onClose();
  };

  const statusLabel = draft.status;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={heading}
      subtitle={activeUnit ? activeUnit.name : resolvedMode === 'global-idea' ? 'Idea Vault' : resolvedMode === 'global-project' ? 'Project Manager' : undefined}
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSubmit}>
            <Icon name="Save" size={16} /> {isEdit ? 'Save changes' : 'Add to Omniversity'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Title</span>
          <input
            className={`input ${errors.title ? 'input-error' : ''}`}
            value={draft.title}
            onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
            placeholder={titlePlaceholder}
            autoFocus
          />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </label>

        <label className="field field-full">
          <span className="field-label">Short summary</span>
          <input
            className="input"
            value={draft.summary}
            onChange={(e) => setDraft((p) => ({ ...p, summary: e.target.value }))}
            placeholder="One line that tells you what this is"
          />
        </label>

        <label className="field">
          <span className="field-label">Status</span>
          <select className="select" value={statusLabel} onChange={(e) => setDraft((p) => ({ ...p, status: e.target.value }))}>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        {showRating(role) && (
          <div className="field">
            <span className="field-label">{role === 'debates' ? 'Strength' : 'Rating'}</span>
            <div className="star-row" role="group" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={`star-btn ${draft.rating >= n ? 'on' : ''}`}
                  onClick={() => setDraft((p) => ({ ...p, rating: p.rating === n ? 0 : n }))}
                  aria-label={`${n} star${n > 1 ? 's' : ''}`}
                >
                  <Icon name="Star" size={20} />
                </button>
              ))}
            </div>
          </div>
        )}

        {showMasterySlider(role) && (
          <div className="field field-full">
            <span className="field-label">
              {masteryLabel(role)} <em className="field-value">{draft.progress}%</em>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={draft.progress}
              onChange={(e) => setDraft((p) => ({ ...p, progress: Number(e.target.value) }))}
              className="range"
            />
          </div>
        )}

        {fields.map((f) => (
          <DynamicField
            key={f.id}
            field={f}
            value={draft.data[f.id]}
            error={errors[f.id]}
            onChange={(v) => setDataField(f.id, v)}
          />
        ))}

        <label className="field field-full">
          <span className="field-label">Tags</span>
          <input
            className="input"
            value={draft.tagsText}
            onChange={(e) => setDraft((p) => ({ ...p, tagsText: e.target.value }))}
            placeholder="comma, separated, tags"
          />
        </label>

        <label className="field field-full">
          <span className="field-label">Notes & details</span>
          <textarea
            className="textarea"
            rows={4}
            value={draft.content}
            onChange={(e) => setDraft((p) => ({ ...p, content: e.target.value }))}
            placeholder="Longer notes, context or next steps…"
          />
        </label>

        {!fields.some((f) => f.type === 'url') && (
          <label className="field field-full">
            <span className="field-label">Related link (optional)</span>
            <input className="input" type="url" value={draft.url} onChange={(e) => setDraft((p) => ({ ...p, url: e.target.value }))} placeholder="https://…" />
          </label>
        )}
      </div>
    </Modal>
  );
}

function DynamicField({
  field,
  value,
  error,
  onChange,
}: {
  field: FieldDef;
  value: unknown;
  error?: string;
  onChange: (v: unknown) => void;
}) {
  const full = field.type === 'textarea' || field.type === 'milestones';
  const label = (
    <span className="field-label">
      {field.label}
      {field.required && <em className="req"> *</em>}
    </span>
  );

  if (field.type === 'checkbox') {
    return (
      <label className="field field-check">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        <span>{field.label}</span>
      </label>
    );
  }

  return (
    <div className={`field ${full ? 'field-full' : ''}`}>
      {label}
      {field.type === 'textarea' && (
        <textarea
          className={`textarea ${error ? 'input-error' : ''}`}
          rows={3}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
        />
      )}
      {field.type === 'select' && (
        <select className={`select ${error ? 'input-error' : ''}`} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
      {field.type === 'milestones' && <MilestonesEditor value={(value as Milestone[]) ?? []} onChange={(next) => onChange(next)} />}
      {field.type === 'currency' && (
        <div className="input-affix">
          <span>₦</span>
          <input
            className={`input ${error ? 'input-error' : ''}`}
            type="number"
            inputMode="decimal"
            value={value === undefined || value === null || value === '' ? '' : String(value)}
            onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
            placeholder="0"
          />
        </div>
      )}
      {(field.type === 'number' || field.type === 'progress') && (
        <input
          className={`input ${error ? 'input-error' : ''}`}
          type="number"
          inputMode="decimal"
          value={value === undefined || value === null || value === '' ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={field.type === 'progress' ? '0–100' : field.placeholder ?? '0'}
        />
      )}
      {field.type === 'rating' && (
        <select className="select" value={String(value ?? '')} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}>
          <option value="">Not rated</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {'★'.repeat(n)}
            </option>
          ))}
        </select>
      )}
      {field.type === 'date' && (
        <input className={`input ${error ? 'input-error' : ''}`} type="date" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'url' && (
        <input
          className={`input ${error ? 'input-error' : ''}`}
          type="url"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://…"
        />
      )}
      {field.type === 'tags' && (
        <input
          className="input"
          value={Array.isArray(value) ? (value as string[]).join(', ') : String(value ?? '')}
          onChange={(e) => onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
          placeholder="comma, separated"
        />
      )}
      {(field.type === 'text' || !['textarea', 'select', 'milestones', 'currency', 'number', 'progress', 'rating', 'date', 'url', 'tags', 'checkbox'].includes(field.type)) && (
        <input
          className={`input ${error ? 'input-error' : ''}`}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
        />
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export function EntryPreviewMeta({ entry, role }: { entry: Entry; role: CollectionRole }) {
  const parts: string[] = [];
  if (role === 'finance') {
    parts.push(String(entry.data.kind ?? ''), formatFieldValue({ id: 'amount', label: 'Amount', type: 'currency' }, entry.data.amount));
  }
  if (role === 'inventory') parts.push(`${entry.data.quantity ?? 0} in stock`);
  return <span>{parts.filter(Boolean).join(' · ')}</span>;
}
