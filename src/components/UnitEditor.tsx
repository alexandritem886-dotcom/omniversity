import { useEffect, useMemo, useState } from 'react';
import type { AcademicUnit, CollectionDef, CollectionRole, FieldDef, FieldType, Milestone, TemplateId, UnitType } from '../types';
import { cloneCollections, useApp } from '../store/AppContext';
import { Modal } from './ui';
import { Icon, ICON_CHOICES } from './Icon';
import { COLLECTION_ROLES, TEMPLATE_IDS, TEMPLATES, UNIT_COLORS, UNIT_TYPE_LABELS } from '../modules/blueprints';
import { FIELD_TYPE_LABELS, slugify, uid } from '../lib/utils';
import { subtreeIds } from '../lib/selectors';

interface UnitEditorProps {
  open: boolean;
  onClose: () => void;
  unit?: AcademicUnit | null;
  defaultParentId?: string | null;
  defaultType?: UnitType;
  onCreated?: (unit: AcademicUnit) => void;
}

interface Draft {
  name: string;
  type: UnitType;
  parentId: string;
  template: TemplateId;
  icon: string;
  color: string;
  description: string;
  tagsText: string;
  status: AcademicUnit['status'];
  collections: CollectionDef[];
}

function makeDraft(unit: AcademicUnit | null | undefined, defaults?: { parentId?: string | null; type?: UnitType }): Draft {
  if (unit) {
    return {
      name: unit.name,
      type: unit.type,
      parentId: unit.parentId ?? '',
      template: unit.template,
      icon: unit.icon,
      color: unit.color,
      description: unit.description,
      tagsText: unit.tags.join(', '),
      status: unit.status,
      collections: JSON.parse(JSON.stringify(unit.collections)) as CollectionDef[],
    };
  }
  const template = (defaults?.type === 'faculty' ? 'general' : 'general') as TemplateId;
  return {
    name: '',
    type: defaults?.type ?? 'department',
    parentId: defaults?.parentId ?? '',
    template,
    icon: defaults?.type === 'faculty' ? 'Landmark' : TEMPLATES[template].icon,
    color: TEMPLATES[template].color,
    description: '',
    tagsText: '',
    status: 'active',
    collections: defaults?.type === 'faculty' ? [] : cloneCollections(template),
  };
}

export function UnitEditor({ open, onClose, unit, defaultParentId, defaultType, onCreated }: UnitEditorProps) {
  const { data, createUnit, saveUnit, toast } = useApp();
  const isEdit = Boolean(unit);
  const [draft, setDraft] = useState<Draft>(() => makeDraft(unit, { parentId: defaultParentId, type: defaultType }));
  const [editingCollection, setEditingCollection] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(makeDraft(unit, { parentId: defaultParentId, type: defaultType }));
      setEditingCollection(null);
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, unit?.id, defaultParentId, defaultType]);

  const parentOptions = useMemo(() => {
    const excluded = new Set<string>(unit ? subtreeIds(data.units, unit.id) : []);
    return data.units
      .filter((u) => !excluded.has(u.id))
      .map((u) => {
        let depth = 0;
        let cur: AcademicUnit | undefined = u;
        while (cur?.parentId) {
          depth += 1;
          cur = data.units.find((x) => x.id === cur!.parentId);
        }
        return { unit: u, depth };
      })
      .sort((a, b) => a.depth - b.depth || a.unit.name.localeCompare(b.unit.name));
  }, [data.units, unit]);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));

  const changeTemplate = (template: TemplateId) => {
    setDraft((prev) => {
      if (isEdit) return { ...prev, template };
      return {
        ...prev,
        template,
        icon: prev.type === 'faculty' ? 'Landmark' : TEMPLATES[template].icon,
        color: TEMPLATES[template].color,
        collections: prev.type === 'faculty' ? [] : cloneCollections(template),
      };
    });
    setEditingCollection(null);
  };

  const updateCollection = (id: string, patch: Partial<CollectionDef>) => {
    update(
      'collections',
      draft.collections.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );
  };

  const addCollection = () => {
    const col: CollectionDef = {
      id: uid('col'),
      name: 'New collection',
      singular: 'Record',
      icon: 'FolderOpen',
      description: '',
      role: 'general',
      fields: [{ id: 'notes', label: 'Details', type: 'textarea' }],
    };
    update('collections', [...draft.collections, col]);
    setEditingCollection(col.id);
  };

  const removeCollection = (id: string) => {
    update('collections', draft.collections.filter((c) => c.id !== id));
    if (editingCollection === id) setEditingCollection(null);
  };

  const moveCollection = (id: string, dir: -1 | 1) => {
    const idx = draft.collections.findIndex((c) => c.id === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= draft.collections.length) return;
    const next = [...draft.collections];
    [next[idx], next[swap]] = [next[swap], next[idx]];
    update('collections', next);
  };

  const addField = (colId: string) => {
    const col = draft.collections.find((c) => c.id === colId);
    if (!col) return;
    let n = col.fields.length + 1;
    let id = `field_${n}`;
    while (col.fields.some((f) => f.id === id)) {
      n += 1;
      id = `field_${n}`;
    }
    updateCollection(colId, { fields: [...col.fields, { id, label: 'New field', type: 'text' }] });
  };

  const updateField = (colId: string, fieldId: string, patch: Partial<FieldDef>) => {
    const col = draft.collections.find((c) => c.id === colId);
    if (!col) return;
    updateCollection(colId, { fields: col.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)) });
  };

  const removeField = (colId: string, fieldId: string) => {
    const col = draft.collections.find((c) => c.id === colId);
    if (!col) return;
    updateCollection(colId, { fields: col.fields.filter((f) => f.id !== fieldId) });
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setError('Give this academic unit a name.');
      return;
    }
    const cleanCollections = draft.collections.map((c) => ({
      ...c,
      name: c.name.trim() || 'Untitled collection',
      singular: c.singular.trim() || 'Record',
      fields: c.fields
        .filter((f) => f.label.trim())
        .map((f) => ({
          ...f,
          id: f.id || slugify(f.label),
          label: f.label.trim(),
          type: f.type as FieldType,
          options: f.type === 'select' ? (f.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
        })),
    }));
    const tags = draft.tagsText.split(',').map((t) => t.trim()).filter(Boolean);
    if (isEdit && unit) {
      await saveUnit({
        ...unit,
        name: draft.name.trim(),
        type: draft.type,
        parentId: draft.parentId || null,
        template: draft.template,
        icon: draft.icon,
        color: draft.color,
        description: draft.description.trim(),
        tags,
        status: draft.status,
        collections: cleanCollections,
      });
      toast('Department updated — navigation and search refreshed.');
      onClose();
    } else {
      const created = await createUnit({
        name: draft.name.trim(),
        type: draft.type,
        parentId: draft.parentId || null,
        template: draft.template,
        icon: draft.icon,
        color: draft.color,
        description: draft.description.trim(),
        tags,
        status: draft.status,
        collections: cleanCollections,
      });
      toast(`“${created.name}” created and added to Omniversity.`);
      onCreated?.(created);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${unit?.name}` : 'Create a new academic unit'}
      subtitle={isEdit ? 'Rename, reorganise, restyle or reshape its tools. No code changes needed.' : 'Faculties, departments, disciplines, subjects, centres, labs, pathways and independent modules share one extensible structure.'}
      size="xl"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            <Icon name="Save" size={16} /> {isEdit ? 'Save unit' : 'Create unit'}
          </button>
        </>
      }
    >
      <div className="unit-editor">
        <section className="editor-section">
          <h4 className="editor-heading">Identity</h4>
          <div className="form-grid">
            <label className="field field-full">
              <span className="field-label">Name</span>
              <input
                className={`input ${error ? 'input-error' : ''}`}
                value={draft.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="e.g. Department of Astrobiology, Centre for Oral History, School of Fashion"
                autoFocus
              />
              {error && <span className="field-error">{error}</span>}
            </label>
            <label className="field">
              <span className="field-label">Unit type</span>
              <select className="select" value={draft.type} onChange={(e) => update('type', e.target.value as UnitType)}>
                {(Object.keys(UNIT_TYPE_LABELS) as UnitType[]).map((t) => (
                  <option key={t} value={t}>
                    {UNIT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Belongs under</span>
              <select className="select" value={draft.parentId} onChange={(e) => update('parentId', e.target.value)}>
                <option value="">Top level (independent)</option>
                {parentOptions.map(({ unit: u, depth }) => (
                  <option key={u.id} value={u.id}>
                    {'— '.repeat(depth)}
                    {u.name} · {UNIT_TYPE_LABELS[u.type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Workspace studio</span>
              <select className="select" value={draft.template} onChange={(e) => changeTemplate(e.target.value as TemplateId)}>
                {TEMPLATE_IDS.map((t) => (
                  <option key={t} value={t}>
                    {TEMPLATES[t].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Status</span>
              <select className="select" value={draft.status} onChange={(e) => update('status', e.target.value as AcademicUnit['status'])}>
                <option value="active">Active</option>
                <option value="planned">Planned</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="field field-full">
              <span className="field-label">Description</span>
              <textarea className="textarea" rows={2} value={draft.description} onChange={(e) => update('description', e.target.value)} placeholder="What is studied, built or explored here?" />
            </label>
          </div>
          <p className="editor-hint">{TEMPLATES[draft.template].description} {!isEdit && 'Choosing a studio loads its starter tools; edit them freely below.'}</p>

          <div className="form-grid">
            <div className="field field-full">
              <span className="field-label">Emblem</span>
              <div className="icon-picker">
                {ICON_CHOICES.slice(0, 30).map((name) => (
                  <button key={name} type="button" className={`icon-choice ${draft.icon === name ? 'active' : ''}`} onClick={() => update('icon', name)} title={name}>
                    <Icon name={name} size={19} />
                  </button>
                ))}
              </div>
            </div>
            <div className="field field-full">
              <span className="field-label">Signature colour</span>
              <div className="color-row">
                {UNIT_COLORS.map((c) => (
                  <button key={c} type="button" className={`color-swatch ${draft.color === c ? 'active' : ''}`} style={{ background: c }} onClick={() => update('color', c)} aria-label={`Use colour ${c}`} />
                ))}
                <label className="color-custom" title="Custom colour">
                  <input type="color" value={draft.color} onChange={(e) => update('color', e.target.value)} />
                  <span>Custom</span>
                </label>
              </div>
            </div>
            <label className="field field-full">
              <span className="field-label">Tags</span>
              <input className="input" value={draft.tagsText} onChange={(e) => update('tagsText', e.target.value)} placeholder="comma, separated" />
            </label>
          </div>
        </section>

        <section className="editor-section">
          <div className="editor-head-row">
            <div>
              <h4 className="editor-heading">Tools & categories</h4>
              <p className="editor-hint">Collections are the tools inside this unit. Give one a special role to connect it to the Project Manager, Library, Opportunity Centre, DebateRoom, finance summaries or citation tool automatically.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addCollection}>
              <Icon name="Plus" size={15} /> Add collection
            </button>
          </div>

          {draft.collections.length === 0 && (
            <div className="inline-empty">No tools yet. Add a collection to give this unit a working workspace.</div>
          )}

          <div className="collection-editor-list">
            {draft.collections.map((c, idx) => {
              const isOpen = editingCollection === c.id;
              return (
                <div key={c.id} className={`collection-editor ${isOpen ? 'open' : ''}`}>
                  <div className="collection-editor-head">
                    <span className="col-icon">
                      <Icon name={c.icon} size={17} />
                    </span>
                    <button type="button" className="collection-title-btn" onClick={() => setEditingCollection(isOpen ? null : c.id)}>
                      <strong>{c.name || 'Untitled collection'}</strong>
                      <span>
                        {c.role === 'general' ? 'General' : COLLECTION_ROLES.find((r) => r.id === c.role)?.label} · {c.fields.length} field{c.fields.length === 1 ? '' : 's'}
                      </span>
                    </button>
                    <div className="collection-editor-actions">
                      <button type="button" className="icon-btn subtle" disabled={idx === 0} onClick={() => moveCollection(c.id, -1)} aria-label="Move collection up">
                        <Icon name="ChevronUp" size={16} />
                      </button>
                      <button type="button" className="icon-btn subtle" disabled={idx === draft.collections.length - 1} onClick={() => moveCollection(c.id, 1)} aria-label="Move collection down">
                        <Icon name="ChevronDown" size={16} />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCollection(isOpen ? null : c.id)}>
                        <Icon name="Pencil" size={14} /> {isOpen ? 'Done' : 'Edit'}
                      </button>
                      <button type="button" className="icon-btn subtle danger" onClick={() => removeCollection(c.id)} aria-label="Remove collection">
                        <Icon name="Trash2" size={15} />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="collection-editor-body">
                      <div className="form-grid">
                        <label className="field">
                          <span className="field-label">Collection name (plural)</span>
                          <input className="input" value={c.name} onChange={(e) => updateCollection(c.id, { name: e.target.value })} />
                        </label>
                        <label className="field">
                          <span className="field-label">Singular name</span>
                          <input className="input" value={c.singular} onChange={(e) => updateCollection(c.id, { singular: e.target.value })} />
                        </label>
                        <label className="field">
                          <span className="field-label">Icon</span>
                          <select className="select" value={c.icon} onChange={(e) => updateCollection(c.id, { icon: e.target.value })}>
                            {Array.from(new Set([c.icon, ...ICON_CHOICES])).map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          <span className="field-label">Smart role</span>
                          <select className="select" value={c.role} onChange={(e) => updateCollection(c.id, { role: e.target.value as CollectionRole })}>
                            {COLLECTION_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field field-full">
                          <span className="field-label">Description</span>
                          <input className="input" value={c.description ?? ''} onChange={(e) => updateCollection(c.id, { description: e.target.value })} placeholder="What is this tool for?" />
                        </label>
                      </div>
                      <p className="editor-hint">{COLLECTION_ROLES.find((r) => r.id === c.role)?.hint}</p>

                      <div className="field-builder">
                        <div className="field-builder-head">
                          <span className="field-label">Form fields</span>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addField(c.id)}>
                            <Icon name="Plus" size={14} /> Add field
                          </button>
                        </div>
                        {c.fields.length === 0 && <div className="inline-empty">This collection relies on the built-in title, summary, status, tags and notes fields.</div>}
                        {c.fields.map((f) => (
                          <div className="field-row" key={f.id}>
                            <input className="input" value={f.label} onChange={(e) => updateField(c.id, f.id, { label: e.target.value })} placeholder="Field label" aria-label="Field label" />
                            <select className="select" value={f.type} onChange={(e) => updateField(c.id, f.id, { type: e.target.value as FieldType })} aria-label="Field type">
                              {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map((t) => (
                                <option key={t} value={t}>
                                  {FIELD_TYPE_LABELS[t]}
                                </option>
                              ))}
                            </select>
                            {f.type === 'select' && (
                              <input
                                className="input field-options"
                                value={(f.options ?? []).join(', ')}
                                onChange={(e) => updateField(c.id, f.id, { options: e.target.value.split(',').map((o) => o.trimStart()) })}
                                placeholder="Option A, Option B, Option C"
                                aria-label="Select options"
                              />
                            )}
                            <label className="field-req" title="Required field">
                              <input type="checkbox" checked={Boolean(f.required)} onChange={(e) => updateField(c.id, f.id, { required: e.target.checked })} />
                              <span>Required</span>
                            </label>
                            <button type="button" className="icon-btn subtle danger" onClick={() => removeField(c.id, f.id)} aria-label="Remove field">
                              <Icon name="Trash2" size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {draft.collections.some((c) => c.fields.some((f) => f.type === 'milestones' || f.type === 'tags')) && (
            <p className="editor-hint">
              <Icon name="Info" size={13} /> Existing values of a renamed field keep their stored key; new values follow the label until saved.
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}
