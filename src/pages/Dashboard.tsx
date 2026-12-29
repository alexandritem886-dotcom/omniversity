import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { HeroDragon } from '../components/DragonLayer';
import { ProgressBar, ProgressRing, StatCard, EmptyState, StatusPill } from '../components/ui';
import { TaskForm } from '../components/CoreForms';
import { EntryForm } from '../components/EntryForm';
import {
  academicOverview,
  activeCoursesSorted,
  activityByDate,
  activityStreak,
  buildNotifications,
  courseProgress,
  entryRole,
  nextLessonForCourse,
  rootUnits,
  childrenOf,
  tasksSorted,
  upcomingItems,
  unitStats,
  priorityRank,
} from '../lib/selectors';
import { daysUntil, dueLabel, formatRelativeDate, formatShortDate, getGreeting, gradeLetter, longToday, pct, todayISO, truncate } from '../lib/utils';

export function Dashboard() {
  const { data, toggleTask, toggleLesson } = useApp();
  const navigate = useNavigate();
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [ideaFormOpen, setIdeaFormOpen] = useState(false);

  const overview = useMemo(() => academicOverview(data), [data]);
  const notifs = useMemo(() => buildNotifications(data), [data]);
  const urgent = notifs.filter((n) => n.tone === 'danger' || n.tone === 'warn');
  const activeCourses = useMemo(() => activeCoursesSorted(data), [data]);
  const today = todayISO();
  const dueTasks = useMemo(
    () =>
      tasksSorted(data.tasks)
        .filter((t) => t.status === 'todo' && t.dueDate && t.dueDate <= today)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || priorityRank(b.priority) - priorityRank(a.priority)),
    [data.tasks, today],
  );
  const openTasks = data.tasks.filter((t) => t.status === 'todo');
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < today);
  const upcoming = useMemo(() => upcomingItems(data, 14).slice(0, 6), [data]);
  const roots = useMemo(() => rootUnits(data.units), [data.units]);
  const ideas = data.entries.filter((e) => e.type === 'idea' && e.status !== 'Promoted' && e.status !== 'Parked').slice(-3).reverse();
  const rhythm = useMemo(() => activityByDate(data, 14), [data]);
  const maxRhythm = Math.max(1, ...rhythm.map((r) => r.count));
  const streak = useMemo(() => activityStreak(data), [data]);
  const deadlineCount = data.entries.filter((e) => {
    if (entryRole(e, data.units) !== 'deadlines') return false;
    const d = daysUntil(String(e.data?.deadline ?? ''));
    return d >= 0 && d <= 14 && !['Applied', 'Interview', 'Offer', 'Closed'].includes(e.status);
  }).length;
  const firstName = (data.settings.userName || 'Scholar').split(/\s+/)[0];

  return (
    <div className="page dashboard-page">
      <section className="hero-panel">
        <div className="hero-glow" aria-hidden="true" />
        <HeroDragon />
        <div className="hero-copy">
          <span className="hero-date">{longToday()}</span>
          <h1>
            {getGreeting()}, {firstName}.
          </h1>
          <p>
            {overview.percent >= 60
              ? 'You are building real momentum. Choose the one thing that matters most today and begin.'
              : 'A university is built one honest hour at a time. Pick up where you left off, or start something new.'}
          </p>
          <div className="hero-actions">
            <Link to="/academics" className="btn btn-hero">
              <Icon name="GraduationCap" size={17} /> Open Academics
            </Link>
            <Link to="/calendar" className="btn btn-hero-ghost">
              <Icon name="CalendarDays" size={17} /> Today’s calendar
            </Link>
          </div>
          <div className="hero-meta">
            <span><strong>{overview.lessonsDone}</strong> of {overview.lessonsTotal} lessons complete</span>
            <span className="dot-sep">·</span>
            <span><strong>{data.units.length}</strong> academic units</span>
            <span className="dot-sep">·</span>
            <span><strong>{data.entries.length}</strong> records preserved</span>
          </div>
        </div>
        <div className="hero-ring-wrap">
          <ProgressRing value={overview.percent} size={148} stroke={11} color="var(--hero-ring)" label={`${overview.percent}%`} sublabel="curriculum" />
          <div className="hero-ring-caption">
            <span>Overall academic progress</span>
            <strong>{overview.activeCourses} active courses</strong>
          </div>
        </div>
      </section>

      {urgent.length > 0 && (
        <Link to="/notifications" className="alert-strip">
          <span className="alert-icon"><Icon name="Bell" size={17} /></span>
          <span>
            <strong>{urgent.length} {urgent.length === 1 ? 'item needs' : 'items need'} your attention.</strong> {urgent[0].title} — {urgent[0].subtitle.toLowerCase()}.
          </span>
          <span className="alert-link">Review <Icon name="ArrowRight" size={14} /></span>
        </Link>
      )}

      <div className="stat-grid">
        <StatCard icon="BookOpen" label="Active courses" value={overview.activeCourses} hint={`${overview.coursesTotal} courses in your catalogue`} tone="primary" onClick={() => navigate('/academics')} />
        <StatCard
          icon="Award"
          label="Weighted average"
          value={overview.average === null ? '—' : `${overview.average.toFixed(0)}%`}
          hint={overview.average === null ? 'No grades yet' : `Grade ${gradeLetter(overview.average)} · ${overview.graded} graded`}
          tone="accent"
          onClick={() => navigate('/academics?tab=grades')}
        />
        <StatCard
          icon="ListTodo"
          label="Open tasks"
          value={openTasks.length}
          hint={overdueTasks.length ? `${overdueTasks.length} overdue · ${dueTasks.length - overdueTasks.length} due today` : `${dueTasks.length} due today`}
          tone="warm"
          onClick={() => navigate('/tasks')}
        />
        <StatCard
          icon="Trophy"
          label="Deadlines · next 14 days"
          value={deadlineCount}
          hint={streak > 0 ? `🔥 ${streak}-day learning streak` : 'Start a streak today'}
          tone="cool"
          onClick={() => navigate('/notifications')}
        />
      </div>

      <div className="dash-columns">
        <div className="dash-main">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Keep going</span>
                <h2>Continue learning</h2>
              </div>
              <Link to="/academics" className="text-link">All courses <Icon name="ArrowRight" size={14} /></Link>
            </div>
            {activeCourses.length === 0 ? (
              <EmptyState
                icon="BookOpen"
                title="No active courses yet"
                text="Create a course inside any department, or reopen a paused course."
                action={<Link to="/academics" className="btn btn-primary btn-sm">Create a course</Link>}
              />
            ) : (
              <div className="course-mini-list">
                {activeCourses.slice(0, 3).map((course) => {
                  const p = courseProgress(data.lessons, course.id);
                  const unit = data.units.find((u) => u.id === course.unitId);
                  return (
                    <div key={course.id} className="course-mini" style={{ ['--unit-color' as string]: unit?.color ?? 'var(--primary)' }}>
                      <div className="course-mini-icon" style={{ background: 'color-mix(in srgb, var(--unit-color) 14%, var(--surface))', color: 'var(--unit-color)' }}>
                        <Icon name={unit?.icon ?? 'BookOpen'} size={20} />
                      </div>
                      <div className="course-mini-body">
                        <div className="course-mini-top">
                          <div>
                            <strong>{course.title}</strong>
                            <span>{unit?.name ?? 'Unassigned'} · {p.done}/{p.total} lessons</span>
                          </div>
                          <span className="course-percent">{p.percent}%</span>
                        </div>
                        <ProgressBar value={p.percent} color="var(--unit-color)" />
                        <div className="course-mini-foot">
                          <span>{p.nextLesson ? <>Next: <em>{p.nextLesson.title}</em></> : 'All lessons complete — well done.'}</span>
                          {p.nextLesson && (
                            <button
                              className="btn btn-ghost btn-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleLesson(p.nextLesson!.id);
                              }}
                              title="Mark next lesson complete"
                            >
                              <Icon name="Check" size={13} /> Mark done
                            </button>
                          )}
                          <Link to={`/course/${course.id}`} className="btn btn-secondary btn-xs">Open <Icon name="ArrowRight" size={13} /></Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Focus</span>
                <h2>Today & overdue</h2>
              </div>
              <div className="section-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => setTaskFormOpen(true)}><Icon name="Plus" size={15} /> Add task</button>
                <Link to="/tasks" className="text-link">All tasks <Icon name="ArrowRight" size={14} /></Link>
              </div>
            </div>
            {dueTasks.length === 0 ? (
              <EmptyState icon="CheckCircle2" title="Nothing overdue or due today" text="A clean slate. Pull something forward or add a task for today." compact />
            ) : (
              <div className="task-mini-list">
                {dueTasks.slice(0, 5).map((task) => {
                  const dl = dueLabel(task.dueDate);
                  const unit = data.units.find((u) => u.id === task.unitId);
                  return (
                    <div key={task.id} className="task-mini">
                      <button className="check-round" onClick={() => void toggleTask(task.id)} aria-label={`Complete ${task.title}`}>
                        <Icon name="Check" size={14} />
                      </button>
                      <div className="task-mini-copy">
                        <strong>{task.title}</strong>
                        <span>
                          {unit && <em style={{ color: unit.color }}>{unit.name}</em>}
                          {unit && ' · '}
                          {task.notes ? truncate(task.notes, 70) : 'No notes'}
                        </span>
                      </div>
                      <span className={`pill pill-${dl.tone}`}>{dl.text}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Your architecture</span>
                <h2>Faculties & schools</h2>
              </div>
              <Link to="/architecture" className="text-link">University Builder <Icon name="ArrowRight" size={14} /></Link>
            </div>
            <div className="faculty-pulse-grid">
              {roots.map((fac) => {
                const stats = unitStats(data, fac.id);
                const kids = childrenOf(data.units, fac.id);
                return (
                  <Link key={fac.id} to={`/unit/${fac.id}`} className="faculty-pulse" style={{ ['--unit-color' as string]: fac.color }}>
                    <div className="faculty-pulse-head">
                      <span className="faculty-pulse-icon"><Icon name={fac.icon} size={19} /></span>
                      <div>
                        <strong>{fac.name}</strong>
                        <span>{fac.type === 'faculty' ? `${kids.length} school${kids.length === 1 ? '' : 's'}` : 'Independent unit'} · {stats.activeCourses} active courses</span>
                      </div>
                      <Icon name="ArrowRight" size={15} className="faculty-pulse-arrow" />
                    </div>
                    <ProgressBar value={stats.lessonPercent} color={fac.color} />
                    <div className="faculty-pulse-foot">
                      <span>{stats.lessonsDone}/{stats.lessonsTotal} lessons</span>
                      <span>{stats.entries} records</span>
                      <span>{stats.lessonPercent}%</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="dash-side">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Next 14 days</span>
                <h2>Upcoming</h2>
              </div>
              <Link to="/calendar" className="text-link">Calendar <Icon name="ArrowRight" size={14} /></Link>
            </div>
            {upcoming.length === 0 ? (
              <EmptyState icon="CalendarDays" title="Nothing scheduled" text="Add a study block or event to give the next fortnight shape." compact action={<Link to="/calendar" className="btn btn-secondary btn-sm">Open calendar</Link>} />
            ) : (
              <div className="upcoming-list">
                {upcoming.map((item) => {
                  const dl = dueLabel(item.date);
                  return (
                    <button key={item.id} className="upcoming-row" onClick={() => navigate(item.route)}>
                      <span className={`date-tile kind-${item.kind}`}>
                        <strong>{formatShortDate(item.date).split(' ')[0]}</strong>
                        <small>{formatShortDate(item.date).split(' ')[1]}</small>
                      </span>
                      <span className="upcoming-copy">
                        <strong>{item.title}</strong>
                        <small>{item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ''} · ` : ''}{item.description ? truncate(item.description, 42) : item.kind}</small>
                      </span>
                      <span className={`pill pill-${dl.tone}`}>{formatRelativeDate(item.date)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel spark-panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Idea Vault</span>
                <h2>Catch a spark</h2>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setIdeaFormOpen(true)}><Icon name="Plus" size={15} /> New idea</button>
            </div>
            {ideas.length === 0 ? (
              <p className="muted small">No loose ideas right now. When one arrives, capture it before it fades.</p>
            ) : (
              <div className="idea-mini-list">
                {ideas.map((idea) => (
                  <Link key={idea.id} to="/ideas" className="idea-mini">
                    <span className="idea-mini-icon"><Icon name="Lightbulb" size={15} /></span>
                    <span>
                      <strong>{idea.title}</strong>
                      <small>{truncate(idea.summary, 72)}</small>
                    </span>
                    <StatusPill status={idea.status} />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Last 14 days</span>
                <h2>Learning rhythm</h2>
              </div>
              <span className="streak-chip"><Icon name="Sparkles" size={14} /> {streak}-day streak</span>
            </div>
            <div className="mini-bars" aria-label="Activity over the last 14 days">
              {rhythm.map((r) => (
                <div key={r.date} className="mini-bar-col" title={`${r.date}: ${r.count} actions`}>
                  <div className="mini-bar" style={{ height: `${Math.max(6, pct(r.count, maxRhythm))}%` }} />
                </div>
              ))}
            </div>
            <div className="mini-bars-axis"><span>2 weeks ago</span><span>Today</span></div>
            <Link to="/analytics" className="text-link block-link">See full analytics <Icon name="ArrowRight" size={14} /></Link>
          </section>
        </aside>
      </div>

      <TaskForm open={taskFormOpen} onClose={() => setTaskFormOpen(false)} defaultDate={today} />
      <EntryForm open={ideaFormOpen} onClose={() => setIdeaFormOpen(false)} mode="global-idea" />
    </div>
  );
}
