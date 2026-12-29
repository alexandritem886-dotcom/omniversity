import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader, ProgressBar, StatCard } from '../components/ui';
import {
  academicOverview,
  activityByDate,
  activityStreak,
  courseProgress,
  entryRole,
  financeTotals,
  readingStats,
  rootUnits,
  unitStats,
  weightedAverage,
} from '../lib/selectors';
import { clamp, formatShortDate, gradeLetter, gradeTone, pct, todayISO } from '../lib/utils';

const ROLE_LABELS: Record<string, string> = {
  general: 'General notes',
  projects: 'Projects',
  books: 'Books',
  finance: 'Finance records',
  inventory: 'Inventory',
  deadlines: 'Opportunities',
  vocabulary: 'Vocabulary',
  debates: 'Debates',
  goals: 'Goals',
  journal: 'Journal entries',
  practice: 'Practice logs',
  references: 'References',
};

export function AnalyticsPage() {
  const { data } = useApp();
  const overview = useMemo(() => academicOverview(data), [data]);
  const streak = useMemo(() => activityStreak(data), [data]);
  const days = useMemo(() => activityByDate(data, 28), [data]);
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  const roots = useMemo(() => rootUnits(data.units), [data.units]);

  const weekCount = useMemo(() => days.slice(-7).reduce((sum, d) => sum + d.count, 0), [days]);
  const activeDays = days.filter((d) => d.count > 0).length;
  const weeklyGoal = Math.max(1, data.settings.weeklyGoal || 5);
  const weeklyPercent = pct(weekCount, weeklyGoal);

  const courseRows = useMemo(
    () =>
      data.courses
        .map((c) => {
          const p = courseProgress(data.lessons, c.id);
          const g = weightedAverage(data.assessments.filter((a) => a.courseId === c.id));
          const unit = data.units.find((u) => u.id === c.unitId);
          return { course: c, p, g, unit };
        })
        .sort((a, b) => b.p.percent - a.p.percent || a.course.title.localeCompare(b.course.title)),
    [data],
  );

  const gradedCourses = courseRows.filter((r) => r.g.average !== null);

  const roleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of data.entries) {
      const role = entryRole(e, data.units);
      map.set(role, (map.get(role) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);
  const maxRole = Math.max(1, ...roleCounts.map(([, n]) => n));

  const minutesDone = useMemo(() => {
    const ids = new Set(data.lessons.filter((l) => l.completed).map((l) => l.id));
    return data.lessons.filter((l) => ids.has(l.id)).reduce((sum, l) => sum + l.minutes, 0);
  }, [data.lessons]);

  const reading = useMemo(() => readingStats(data.entries.filter((e) => entryRole(e, data.units) === 'books')), [data]);
  const finance = useMemo(() => financeTotals(data.entries.filter((e) => entryRole(e, data.units) === 'finance')), [data]);
  const projects = data.entries.filter((e) => entryRole(e, data.units) === 'projects');
  const projectsDone = projects.filter((p) => p.status === 'Completed').length;

  const today = todayISO();
  const weekBars = days.slice(-14);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Progress Analytics"
        title="Your learning, seen clearly"
        subtitle="Progress, grades, consistency and breadth across every faculty, course and collection you create. Everything is computed live from your own records."
      />

      <div className="stat-grid four">
        <StatCard icon="GraduationCap" label="Curriculum progress" value={`${overview.percent}%`} hint={`${overview.lessonsDone} of ${overview.lessonsTotal} lessons complete`} tone="primary" />
        <StatCard icon="Award" label="Weighted average" value={overview.average === null ? '—' : `${overview.average.toFixed(1)}%`} hint={overview.average === null ? 'Grade an assessment to begin' : `Grade ${gradeLetter(overview.average)} · ${overview.graded} graded`} tone="accent" />
        <StatCard icon="Sparkles" label="Learning streak" value={`${streak} day${streak === 1 ? '' : 's'}`} hint={`Active on ${activeDays} of the last 28 days`} tone="cool" />
        <StatCard icon="Clock" label="Lesson time completed" value={`${Math.round(minutesDone / 60)}h ${minutesDone % 60}m`} hint={`${minutesDone} minutes logged across completed lessons`} tone="warm" />
      </div>

      <div className="analytics-grid">
        <section className="panel analytics-activity">
          <div className="section-head">
            <div>
              <span className="eyebrow">Consistency</span>
              <h2>Activity rhythm — last 28 days</h2>
            </div>
            <div className="weekly-goal">
              <span>Last 7 days: <strong>{weekCount}</strong> / {weeklyGoal} goal</span>
              <span className="goal-pill">{weeklyPercent}%</span>
            </div>
          </div>
          <div className="weekly-goal-bar"><ProgressBar value={weeklyPercent} color={weeklyPercent >= 100 ? 'var(--ok)' : 'var(--primary)'} /></div>
          <div className="activity-chart" role="img" aria-label={`Activity over the last 28 days; ${weekCount} actions in the last 7 days`}>
            {days.map((d) => {
              const isToday = d.date === today;
              return (
                <div key={d.date} className="activity-col" title={`${formatShortDate(d.date)}: ${d.count} action${d.count === 1 ? '' : 's'}`}>
                  <span className="activity-count">{d.count > 0 ? d.count : ''}</span>
                  <div className={`activity-bar ${d.count === 0 ? 'empty' : ''} ${isToday ? 'today' : ''}`} style={{ height: `${Math.max(5, pct(d.count, maxDay))}%` }} />
                  <span className="activity-date">{isToday ? 'Today' : d.date.slice(8)}</span>
                </div>
              );
            })}
          </div>
          <p className="muted small">Each bar counts learning actions: completed lessons, finished tasks, new records, graded assessments and archived files.</p>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Breadth</span>
              <h2>Faculty & school balance</h2>
            </div>
            <Link to="/architecture" className="text-link">Architecture <Icon name="ArrowRight" size={13} /></Link>
          </div>
          {roots.length === 0 ? (
            <EmptyState icon="Layers" title="No units yet" compact />
          ) : (
            <div className="balance-list">
              {roots.map((u) => {
                const s = unitStats(data, u.id);
                return (
                  <Link key={u.id} to={`/unit/${u.id}`} className="balance-row" style={{ ['--unit-color' as string]: u.color }}>
                    <span className="balance-icon"><Icon name={u.icon} size={17} /></span>
                    <div className="balance-copy">
                      <div className="row-between">
                        <strong>{u.name}</strong>
                        <span className="balance-pct">{s.lessonPercent}%</span>
                      </div>
                      <ProgressBar value={s.lessonPercent} color={u.color} />
                      <div className="balance-meta">
                        <span>{s.courses} course{s.courses === 1 ? '' : 's'}</span>
                        <span>{s.lessonsDone}/{s.lessonsTotal} lessons</span>
                        <span>{s.entries} records</span>
                        {s.average !== null && <span>Avg {s.average.toFixed(0)}%</span>}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Mastery</span>
              <h2>Grades by course</h2>
            </div>
            <Link to="/academics?tab=grades" className="text-link">Gradebook <Icon name="ArrowRight" size={13} /></Link>
          </div>
          {gradedCourses.length === 0 ? (
            <EmptyState icon="Award" title="No graded courses yet" text="Once you grade an assessment linked to a course, its weighted average appears here." compact />
          ) : (
            <div className="grade-bar-list">
              {gradedCourses.map(({ course, g, unit }) => (
                <Link key={course.id} to={`/course/${course.id}`} className="grade-bar-row">
                  <div className="row-between">
                    <span className="grade-bar-title">
                      <i style={{ background: unit?.color ?? 'var(--primary)' }} />
                      <strong>{course.title}</strong>
                    </span>
                    <span className="row gap-xs">
                      <span className="muted small">{g.average!.toFixed(1)}% · {g.graded} graded</span>
                      <span className={`grade-badge sm tone-${gradeTone(g.average!)}`}>{gradeLetter(g.average!)}</span>
                    </span>
                  </div>
                  <ProgressBar value={clamp(g.average!)} color={g.average! >= 70 ? 'var(--ok)' : g.average! >= 50 ? 'var(--warn)' : 'var(--danger)'} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Completion</span>
              <h2>Course progress</h2>
            </div>
            <Link to="/academics" className="text-link">All courses <Icon name="ArrowRight" size={13} /></Link>
          </div>
          {courseRows.length === 0 ? (
            <EmptyState icon="BookOpen" title="No courses yet" compact />
          ) : (
            <div className="completion-list">
              {courseRows.slice(0, 8).map(({ course, p, unit }) => (
                <Link key={course.id} to={`/course/${course.id}`} className="completion-row">
                  <span className="completion-dot" style={{ background: unit?.color ?? 'var(--primary)' }} />
                  <span className="completion-copy">
                    <strong>{course.title}</strong>
                    <small>{unit?.name ?? 'Unassigned'} · {p.done}/{p.total} lessons</small>
                  </span>
                  <span className="completion-bar"><ProgressBar value={p.percent} color={unit?.color ?? 'var(--primary)'} /></span>
                  <strong className="completion-pct">{p.percent}%</strong>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Knowledge footprint</span>
              <h2>What you are building</h2>
            </div>
            <span className="muted small">{data.entries.length} records · {data.units.length} units</span>
          </div>
          <div className="footprint-chips">
            <Link to="/ideas" className="footprint-chip"><Icon name="Lightbulb" size={15} /><strong>{data.entries.filter((e) => e.type === 'idea' && e.unitId === null).length}</strong><span>Ideas</span></Link>
            <Link to="/projects" className="footprint-chip"><Icon name="FolderKanban" size={15} /><strong>{projects.length}</strong><span>Projects ({projectsDone} done)</span></Link>
            <div className="footprint-chip"><Icon name="Library" size={15} /><strong>{reading.reading + reading.finished}</strong><span>Books ({reading.finished} finished)</span></div>
            <div className="footprint-chip"><Icon name="Languages" size={15} /><strong>{roleCounts.find(([r]) => r === 'vocabulary')?.[1] ?? 0}</strong><span>Vocabulary cards</span></div>
            <div className="footprint-chip"><Icon name="Scale" size={15} /><strong>{roleCounts.find(([r]) => r === 'debates')?.[1] ?? 0}</strong><span>Debate arguments</span></div>
            <div className="footprint-chip"><Icon name="Trophy" size={15} /><strong>{roleCounts.find(([r]) => r === 'deadlines')?.[1] ?? 0}</strong><span>Opportunities tracked</span></div>
            <div className="footprint-chip"><Icon name="Wallet" size={15} /><strong>{finance.net >= 0 ? '+' : ''}₦{Math.round(Math.abs(finance.net)).toLocaleString('en-NG')}</strong><span>Net finance recorded</span></div>
          </div>
        </section>

        <section className="panel analytics-wide">
          <div className="section-head">
            <div>
              <span className="eyebrow">All collections</span>
              <h2>Records by activity type</h2>
            </div>
          </div>
          {roleCounts.length === 0 ? (
            <EmptyState icon="Layers" title="No records yet" compact />
          ) : (
            <div className="role-bars">
              {roleCounts.map(([role, count]) => (
                <div key={role} className="role-bar-row">
                  <span>{ROLE_LABELS[role] ?? role}</span>
                  <div className="role-bar"><i style={{ width: `${Math.max(4, (count / maxRole) * 100)}%` }} /></div>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel analytics-wide">
          <div className="section-head">
            <div>
              <span className="eyebrow">Daily actions</span>
              <h2>Last 14 days in detail</h2>
            </div>
            <span className="streak-chip"><Icon name="Sparkles" size={14} /> {streak}-day streak</span>
          </div>
          <div className="mini-bars large" aria-label="Activity over the last 14 days">
            {weekBars.map((r) => (
              <div key={r.date} className="mini-bar-col" title={`${formatShortDate(r.date)}: ${r.count} actions`}>
                <span className="mini-bar-count">{r.count > 0 ? r.count : ''}</span>
                <div className="mini-bar" style={{ height: `${Math.max(5, pct(r.count, Math.max(1, ...weekBars.map((x) => x.count))))}%` }} />
                <span className="mini-bar-label">{r.date === today ? 'Today' : formatShortDate(r.date).split(' ')[0]}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
