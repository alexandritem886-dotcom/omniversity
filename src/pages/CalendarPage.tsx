import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { CalendarEvent } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader } from '../components/ui';
import { EventForm } from '../components/CoreForms';
import { calendarItems, eventSubtypeLabel, unitName, type CalendarItemKind } from '../lib/selectors';
import { addDays, formatDate, formatRelativeDate, monthLabel, monthMatrix, parseISODate, todayISO } from '../lib/utils';

const KIND_LABEL: Record<string, string> = {
  event: 'Event',
  study: 'Study',
  ritual: 'Ritual',
  task: 'Task',
  assignment: 'Assignment',
  exam: 'Exam',
  deadline: 'Deadline',
};

export function CalendarPage() {
  const { data, deleteEvent, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayISO();
  const initialDate = params.get('date') || today;
  const initial = parseISODate(initialDate);
  const [cursor, setCursor] = useState({ year: initial.getFullYear(), month: initial.getMonth() });
  const [selected, setSelected] = useState(initialDate);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);

  const items = useMemo(() => calendarItems(data), [data]);
  const byDate = useMemo(() => {
    const map = new Map<string, typeof items>();
    for (const item of items) {
      const arr = map.get(item.date) ?? [];
      arr.push(item);
      map.set(item.date, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99') || a.title.localeCompare(b.title));
    }
    return map;
  }, [items]);

  const days = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor]);
  const selectedItems = byDate.get(selected) ?? [];

  const selectDate = (iso: string) => {
    setSelected(iso);
    setParams({ date: iso }, { replace: true });
  };

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const goToday = () => {
    const d = parseISODate(today);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
    selectDate(today);
  };

  const openForm = (event: CalendarEvent | null, date?: string) => {
    setEditing(event);
    if (date) setSelected(date);
    setFormOpen(true);
  };

  const kindClass = (kind: CalendarItemKind | string) => `kind-${kind}`;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Time & rhythm"
        title="Calendar"
        subtitle="Your study blocks and events alongside every task, assignment, exam and opportunity deadline."
        actions={
          <>
            <Link to="/planner" className="btn btn-secondary">
              <Icon name="Bot" size={16} /> Plan with AI
            </Link>
            <button className="btn btn-primary" onClick={() => openForm(null, selected)}>
              <Icon name="Plus" size={16} /> Add event
            </button>
          </>
        }
      />

      <div className="calendar-layout">
        <section className="panel calendar-panel">
          <div className="cal-toolbar">
            <div className="cal-nav">
              <button className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month"><Icon name="ChevronLeft" size={19} /></button>
              <h2>{monthLabel(cursor.year, cursor.month)}</h2>
              <button className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month"><Icon name="ChevronRight" size={19} /></button>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={goToday}>Today</button>
          </div>

          <div className="cal-legend">
            <span><i className="legend-dot kind-event" /> Events</span>
            <span><i className="legend-dot kind-study" /> Study</span>
            <span><i className="legend-dot kind-task" /> Tasks</span>
            <span><i className="legend-dot kind-assignment" /> Assignments</span>
            <span><i className="legend-dot kind-exam" /> Exams</span>
            <span><i className="legend-dot kind-deadline" /> Deadlines</span>
          </div>

          <div className="cal-grid" role="grid" aria-label={monthLabel(cursor.year, cursor.month)}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="cal-weekday">{d}</div>
            ))}
            {days.map((iso) => {
              const d = parseISODate(iso);
              const inMonth = d.getMonth() === cursor.month;
              const dayItems = byDate.get(iso) ?? [];
              const isToday = iso === today;
              const isSelected = iso === selected;
              return (
                <button
                  key={iso}
                  className={`cal-day ${inMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                  onClick={() => selectDate(iso)}
                  onDoubleClick={() => openForm(null, iso)}
                  aria-label={`${formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}, ${dayItems.length} items`}
                  aria-pressed={isSelected}
                >
                  <span className="cal-day-num">{d.getDate()}</span>
                  <span className="cal-chips">
                    {dayItems.slice(0, 3).map((item) => (
                      <span key={item.id} className={`cal-chip ${kindClass(item.kind)} ${item.done ? 'done' : ''}`}>
                        {item.startTime ? `${item.startTime} ` : ''}
                        {item.title}
                      </span>
                    ))}
                    {dayItems.length > 3 && <span className="cal-more">+{dayItems.length - 3} more</span>}
                  </span>
                  <span className="cal-dots">
                    {dayItems.slice(0, 4).map((item) => (
                      <i key={item.id} className={`legend-dot ${kindClass(item.kind)}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="panel cal-agenda">
          <div className="agenda-head">
            <div>
              <span className="eyebrow">{selected === today ? 'Today' : formatRelativeDate(selected)}</span>
              <h2>{formatDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => openForm(null, selected)}><Icon name="Plus" size={15} /> Event</button>
          </div>

          {selectedItems.length === 0 ? (
            <EmptyState
              icon="CalendarDays"
              title="Nothing on this day"
              text="Add a study block, class, ritual or personal deadline. Tasks and assessments appear here automatically."
              compact
              action={<button className="btn btn-primary btn-sm" onClick={() => openForm(null, selected)}><Icon name="Plus" size={15} /> Add event</button>}
            />
          ) : (
            <div className="agenda-list">
              {selectedItems.map((item) => {
                const own = !item.derived;
                const event = own ? data.events.find((e) => e.id === item.id) : undefined;
                const unit = unitName(data.units, item.unitId, '');
                return (
                  <div key={item.id} className={`agenda-item ${kindClass(item.kind)} ${item.done ? 'done' : ''}`}>
                    <div className="agenda-time">
                      {item.startTime ? (
                        <>
                          <strong>{item.startTime}</strong>
                          <small>{item.endTime || ''}</small>
                        </>
                      ) : (
                        <Icon name={item.kind === 'task' ? 'ListTodo' : item.kind === 'exam' ? 'GraduationCap' : item.kind === 'assignment' ? 'ClipboardList' : 'Trophy'} size={18} />
                      )}
                    </div>
                    <div className="agenda-copy">
                      <span className="agenda-kind">{event?.source === 'ai' ? 'AI lecture' : (KIND_LABEL[item.kind] ?? eventSubtypeLabel(item.kind))}{unit ? ` · ${unit}` : ''}</span>
                      <strong>{item.title}</strong>
                      {item.description && <p>{item.description}</p>}
                      <div className="agenda-actions">
                        {own ? (
                          <>
                            <button className="btn btn-ghost btn-xs" onClick={() => openForm(event ?? null, selected)}><Icon name="Pencil" size={13} /> Edit</button>
                            {event && (
                              <button className="btn btn-ghost btn-xs danger-text" onClick={() => setDeleteTarget(event)}><Icon name="Trash2" size={13} /> Delete</button>
                            )}
                          </>
                        ) : (
                          <button className="btn btn-ghost btn-xs" onClick={() => navigate(item.route)}>Open source <Icon name="ArrowRight" size={13} /></button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="agenda-footnote">
            <Icon name="Info" size={14} />
            <span>Tip: double-click any day to add an event. Derived items come from Tasks, Courses &amp; Grades and Opportunity deadlines.</span>
          </div>
        </aside>
      </div>

      <div className="cal-quick-strip">
        <button className="btn btn-secondary btn-sm" onClick={() => selectDate(addDays(today, 1))}>Jump to tomorrow</button>
        <button className="btn btn-secondary btn-sm" onClick={() => selectDate(addDays(today, 7))}>Jump to next week</button>
      </div>

      <EventForm open={formOpen} onClose={() => setFormOpen(false)} event={editing} defaultDate={selected} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        message={`“${deleteTarget?.title ?? ''}” will be removed from your calendar. Derived tasks and deadlines are managed in their own sections.`}
        confirmLabel="Delete event"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteEvent(deleteTarget.id);
            toast('Event removed from calendar.', 'info');
          }
        }}
      />
    </div>
  );
}
