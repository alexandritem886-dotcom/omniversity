import { useEffect, useState } from 'react';
import type { CalendarEvent, Task, TaskPriority } from '../types';
import { useApp } from '../store/AppContext';
import { Modal } from './ui';
import { Icon } from './Icon';
import { nowISO, todayISO, uid } from '../lib/utils';

export function TaskForm({
  open,
  onClose,
  task,
  defaultDate,
  defaultTitle,
  defaultUnitId,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultDate?: string;
  defaultTitle?: string;
  defaultUnitId?: string | null;
}) {
  const { data, saveTask, toast } = useApp();
  const isEdit = Boolean(task);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState(todayISO());
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [unitId, setUnitId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (task) {
      setTitle(task.title);
      setNotes(task.notes);
      setDueDate(task.dueDate);
      setPriority(task.priority);
      setUnitId(task.unitId ?? '');
      setTagsText(task.tags.join(', '));
    } else {
      setTitle(defaultTitle ?? '');
      setNotes('');
      setDueDate(defaultDate ?? todayISO());
      setPriority('medium');
      setUnitId(defaultUnitId ?? '');
      setTagsText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, defaultDate, defaultTitle, defaultUnitId]);

  const handleSave = async () => {
    if (!title.trim()) return setError('Give the task a name.');
    const ts = nowISO();
    const saved: Task = {
      id: task?.id ?? uid('task'),
      title: title.trim(),
      notes: notes.trim(),
      dueDate,
      priority,
      status: task?.status ?? 'todo',
      unitId: unitId || null,
      tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
      completedAt: task?.completedAt,
      createdAt: task?.createdAt ?? ts,
      updatedAt: ts,
    };
    await saveTask(saved);
    toast(isEdit ? 'Task updated.' : 'Task added.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit task' : 'Add a task'}
      size="md"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> Save task</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Task</span>
          <input className={`input ${error ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" autoFocus />
          {error && <span className="field-error">{error}</span>}
        </label>
        <label className="field">
          <span className="field-label">Due date</span>
          <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Priority</span>
          <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Linked unit (optional)</span>
          <select className="select" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">No unit</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Tags</span>
          <input className="input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="comma, separated" />
        </label>
        <label className="field field-full">
          <span className="field-label">Notes</span>
          <textarea className="textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Details, links, next step…" />
        </label>
      </div>
    </Modal>
  );
}

export function EventForm({
  open,
  onClose,
  event,
  defaultDate,
}: {
  open: boolean;
  onClose: () => void;
  event?: CalendarEvent | null;
  defaultDate?: string;
}) {
  const { data, saveEvent, toast } = useApp();
  const isEdit = Boolean(event);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [kind, setKind] = useState<CalendarEvent['kind']>('event');
  const [unitId, setUnitId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (event) {
      setTitle(event.title);
      setDescription(event.description);
      setDate(event.date);
      setStartTime(event.startTime);
      setEndTime(event.endTime);
      setKind(event.kind);
      setUnitId(event.unitId ?? '');
    } else {
      setTitle('');
      setDescription('');
      setDate(defaultDate ?? todayISO());
      setStartTime('09:00');
      setEndTime('10:00');
      setKind('event');
      setUnitId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id, defaultDate]);

  const handleSave = async () => {
    if (!title.trim()) return setError('Give this event a title.');
    if (!date) return setError('Pick a date.');
    const ts = nowISO();
    const saved: CalendarEvent = {
      id: event?.id ?? uid('evt'),
      title: title.trim(),
      description: description.trim(),
      date,
      startTime,
      endTime,
      kind,
      unitId: unitId || null,
      source: event?.source,
      lessonId: event?.lessonId ?? null,
      courseId: event?.courseId ?? null,
      createdAt: event?.createdAt ?? ts,
      updatedAt: ts,
    };
    await saveEvent(saved);
    toast(isEdit ? 'Event updated.' : 'Event added to the calendar.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit event' : 'Add to calendar'}
      size="md"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> Save event</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Event title</span>
          <input className={`input ${error ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Study block: Organic chemistry" autoFocus />
          {error && <span className="field-error">{error}</span>}
        </label>
        <label className="field">
          <span className="field-label">Date</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Kind</span>
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value as CalendarEvent['kind'])}>
            <option value="event">Event</option>
            <option value="study">Study session</option>
            <option value="ritual">Ritual / review</option>
            <option value="deadline">Personal deadline</option>
            <option value="exam">Exam / presentation</option>
          </select>
        </label>
        <label className="field">
          <span className="field-label">Starts</span>
          <input className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Ends</span>
          <input className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </label>
        <label className="field field-full">
          <span className="field-label">Linked unit (optional)</span>
          <select className="select" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">No unit</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Description</span>
          <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Agenda, location, preparation…" />
        </label>
      </div>
    </Modal>
  );
}
