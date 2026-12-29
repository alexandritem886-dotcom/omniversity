import { useMemo, useState } from 'react';
import type { Task } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader, StatusPill } from '../components/ui';
import { TaskForm } from '../components/CoreForms';
import { tasksSorted } from '../lib/selectors';
import { dueLabel, formatDate, todayISO } from '../lib/utils';

type TaskView = 'open' | 'today' | 'upcoming' | 'overdue' | 'done' | 'all';

export function TasksPage() {
  const { data, toggleTask, deleteTask, toast } = useApp();
  const [view, setView] = useState<TaskView>('open');
  const [unitFilter, setUnitFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const today = todayISO();
  const all = useMemo(() => tasksSorted(data.tasks), [data.tasks]);

  const counts = useMemo(
    () => ({
      open: all.filter((t) => t.status === 'todo').length,
      today: all.filter((t) => t.status === 'todo' && t.dueDate === today).length,
      upcoming: all.filter((t) => t.status === 'todo' && t.dueDate > today).length,
      overdue: all.filter((t) => t.status === 'todo' && t.dueDate < today).length,
      done: all.filter((t) => t.status === 'done').length,
      all: all.length,
    }),
    [all, today],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((t) => {
      if (view === 'open' && t.status !== 'todo') return false;
      if (view === 'today' && !(t.status === 'todo' && t.dueDate === today)) return false;
      if (view === 'upcoming' && !(t.status === 'todo' && t.dueDate > today)) return false;
      if (view === 'overdue' && !(t.status === 'todo' && t.dueDate < today)) return false;
      if (view === 'done' && t.status !== 'done') return false;
      if (unitFilter && t.unitId !== unitFilter) return false;
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (q && !`${t.title} ${t.notes} ${t.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [all, view, unitFilter, priorityFilter, query, today]);

  const groups = useMemo(() => {
    const order = ['Overdue', 'Today', 'Upcoming', 'No date'];
    const map = new Map<string, Task[]>();
    if (view === 'done' || view === 'all' || view === 'open') {
      // split below
    }
    const open = filtered.filter((t) => t.status === 'todo');
    const done = filtered.filter((t) => t.status === 'done');
    if (view !== 'done') {
      for (const label of order) map.set(label, []);
      for (const t of open) {
        if (!t.dueDate) map.get('No date')!.push(t);
        else if (t.dueDate < today) map.get('Overdue')!.push(t);
        else if (t.dueDate === today) map.get('Today')!.push(t);
        else map.get('Upcoming')!.push(t);
      }
    }
    if (view === 'done' || view === 'all' || view === 'open') {
      if (done.length) map.set('Completed', done);
    }
    return [...map.entries()].filter(([, list]) => list.length > 0);
  }, [filtered, view, today]);

  const openForm = (task: Task | null) => {
    setEditing(task);
    setFormOpen(true);
  };

  const views: { id: TaskView; label: string; count: number }[] = [
    { id: 'open', label: 'Open', count: counts.open },
    { id: 'today', label: 'Today', count: counts.today },
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'overdue', label: 'Overdue', count: counts.overdue },
    { id: 'done', label: 'Completed', count: counts.done },
    { id: 'all', label: 'All', count: counts.all },
  ];

  return (
    <div className="page">
      <PageHeader
        eyebrow="Execution"
        title="Tasks"
        subtitle="Small, concrete actions that move your courses, projects and life forward."
        actions={
          <button className="btn btn-primary" onClick={() => openForm(null)}>
            <Icon name="Plus" size={16} /> Add task
          </button>
        }
      />

      <div className="toolbar card">
        <div className="seg-tabs" role="tablist" aria-label="Task views">
          {views.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} className={`seg-tab ${view === v.id ? 'active' : ''}`} onClick={() => setView(v.id)}>
              {v.label} <span>{v.count}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-filters">
          <div className="input-with-icon">
            <Icon name="Search" size={15} />
            <input className="input input-sm" placeholder="Filter tasks…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter tasks" />
          </div>
          <select className="select select-sm" value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} aria-label="Filter by unit">
            <option value="">All units</option>
            {data.units.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <select className="select select-sm" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} aria-label="Filter by priority">
            <option value="">Any priority</option>
            <option value="high">High priority</option>
            <option value="medium">Medium priority</option>
            <option value="low">Low priority</option>
          </select>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="ListTodo"
            title={query || unitFilter || priorityFilter ? 'No tasks match these filters' : view === 'done' ? 'No completed tasks yet' : 'Nothing here — enjoy the space'}
            text={view === 'open' ? 'Add a task to turn an intention into something you can finish.' : 'Try another view or clear the filters.'}
            action={<button className="btn btn-primary btn-sm" onClick={() => openForm(null)}><Icon name="Plus" size={15} /> Add task</button>}
          />
        </div>
      ) : (
        <div className="task-groups">
          {groups.map(([label, list]) => (
            <section key={label} className="task-group">
              <div className="task-group-head">
                <h3 className={label === 'Overdue' ? 'text-danger' : ''}>{label}</h3>
                <span>{list.length}</span>
              </div>
              <div className="task-list card">
                {list.map((task) => {
                  const dl = dueLabel(task.dueDate);
                  const unit = data.units.find((u) => u.id === task.unitId);
                  return (
                    <div key={task.id} className={`task-row ${task.status === 'done' ? 'done' : ''}`}>
                      <button className={`check-round ${task.status === 'done' ? 'checked' : ''}`} onClick={() => void toggleTask(task.id)} aria-label={task.status === 'done' ? `Reopen ${task.title}` : `Complete ${task.title}`}>
                        <Icon name="Check" size={14} />
                      </button>
                      <div className="task-row-copy" onClick={() => openForm(task)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openForm(task)}>
                        <strong>{task.title}</strong>
                        {task.notes && <p>{task.notes}</p>}
                        <div className="task-row-meta">
                          {unit && (
                            <span className="unit-inline" style={{ color: unit.color }}>
                              <Icon name={unit.icon} size={12} /> {unit.name}
                            </span>
                          )}
                          {task.tags.map((t) => (
                            <span key={t} className="tag">#{t}</span>
                          ))}
                          {task.status === 'done' && task.completedAt && <span className="muted small">Completed {formatDate(task.completedAt.slice(0, 10), { day: 'numeric', month: 'short' })}</span>}
                        </div>
                      </div>
                      <div className="task-row-side">
                        {task.status === 'todo' && <span className={`pill pill-${dl.tone}`}>{dl.text}</span>}
                        <StatusPill status={task.priority === 'high' ? 'High' : task.priority === 'medium' ? 'Medium' : 'Low'} tone={task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warn' : 'muted'} />
                        <button className="icon-btn subtle" onClick={() => openForm(task)} aria-label={`Edit ${task.title}`}>
                          <Icon name="Pencil" size={15} />
                        </button>
                        <button className="icon-btn subtle danger" onClick={() => setDeleteTarget(task)} aria-label={`Delete ${task.title}`}>
                          <Icon name="Trash2" size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <TaskForm open={formOpen} onClose={() => setFormOpen(false)} task={editing} defaultDate={today} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete task?"
        message={`“${deleteTarget?.title ?? ''}” will be permanently removed from your tasks.`}
        confirmLabel="Delete task"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteTask(deleteTarget.id);
            toast('Task deleted.', 'info');
          }
        }}
      />
    </div>
  );
}
