import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Assessment, AssessmentKind, Course, Pathway } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader, ProgressBar, ProgressRing, StatCard, StatusPill } from '../components/ui';
import { AssessmentForm, CourseForm, PathwayForm } from '../components/AcademicForms';
import {
  academicOverview,
  courseProgress,
  pathwayProgress,
  unitName,
  weightedAverage,
} from '../lib/selectors';
import { clamp, daysUntil, dueLabel, formatDate, gradeLetter, gradePercent, gradeTone, pct, todayISO } from '../lib/utils';

type TabId = 'courses' | 'assessments' | 'grades' | 'pathways';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'courses', label: 'Courses', icon: 'BookOpen' },
  { id: 'assessments', label: 'Assignments & Exams', icon: 'ClipboardList' },
  { id: 'grades', label: 'Grades', icon: 'Award' },
  { id: 'pathways', label: 'Pathways', icon: 'Route' },
];

export function AcademicsPage() {
  const { data, savePathway, deletePathway, deleteCourse, deleteAssessment, toast } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as TabId) || 'courses';
  const setTab = (t: TabId) => setParams(t === 'courses' ? {} : { tab: t }, { replace: true });

  const [courseFormOpen, setCourseFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [assessmentFormOpen, setAssessmentFormOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [assessmentKind, setAssessmentKind] = useState<AssessmentKind>('assignment');
  const [pathwayFormOpen, setPathwayFormOpen] = useState(false);
  const [editingPathway, setEditingPathway] = useState<Pathway | null>(null);
  const [deleteCourseTarget, setDeleteCourseTarget] = useState<Course | null>(null);
  const [deleteAssessmentTarget, setDeleteAssessmentTarget] = useState<Assessment | null>(null);
  const [deletePathwayTarget, setDeletePathwayTarget] = useState<Pathway | null>(null);

  const [courseQuery, setCourseQuery] = useState('');
  const [courseUnit, setCourseUnit] = useState('');
  const [courseStatus, setCourseStatus] = useState('');
  const [asKind, setAsKind] = useState('');
  const [asStatus, setAsStatus] = useState('');
  const [asQuery, setAsQuery] = useState('');

  const overview = useMemo(() => academicOverview(data), [data]);

  const courses = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    return data.courses
      .filter((c) => !courseUnit || c.unitId === courseUnit)
      .filter((c) => !courseStatus || c.status === courseStatus)
      .filter((c) => !q || `${c.title} ${c.description} ${c.tags.join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [data.courses, courseQuery, courseUnit, courseStatus]);

  const assessments = useMemo(() => {
    const q = asQuery.trim().toLowerCase();
    return data.assessments
      .filter((a) => !asKind || a.kind === asKind)
      .filter((a) => !asStatus || a.status === asStatus)
      .filter((a) => !q || `${a.title} ${a.instructions}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const aDone = a.status === 'graded' ? 1 : 0;
        const bDone = b.status === 'graded' ? 1 : 0;
        return aDone - bDone || a.dueDate.localeCompare(b.dueDate);
      });
  }, [data.assessments, asKind, asStatus, asQuery]);

  const graded = useMemo(
    () => data.assessments.filter((a) => a.status === 'graded' && typeof a.score === 'number').sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [data.assessments],
  );

  const openNewCourse = () => {
    setEditingCourse(null);
    setCourseFormOpen(true);
  };
  const openEditCourse = (course: Course) => {
    setEditingCourse(course);
    setCourseFormOpen(true);
  };
  const openNewAssessment = (kind: AssessmentKind) => {
    setEditingAssessment(null);
    setAssessmentKind(kind);
    setAssessmentFormOpen(true);
  };
  const openEditAssessment = (a: Assessment) => {
    setEditingAssessment(a);
    setAssessmentKind(a.kind);
    setAssessmentFormOpen(true);
  };
  const openNewPathway = () => {
    setEditingPathway(null);
    setPathwayFormOpen(true);
  };
  const openEditPathway = (p: Pathway) => {
    setEditingPathway(p);
    setPathwayFormOpen(true);
  };

  const tabAction = () => {
    if (tab === 'courses') return <button className="btn btn-primary" onClick={openNewCourse}><Icon name="Plus" size={16} /> New course</button>;
    if (tab === 'assessments')
      return (
        <div className="page-actions">
          <button className="btn btn-secondary" onClick={() => openNewAssessment('exam')}><Icon name="GraduationCap" size={16} /> Schedule exam</button>
          <button className="btn btn-primary" onClick={() => openNewAssessment('assignment')}><Icon name="Plus" size={16} /> Add assignment</button>
        </div>
      );
    if (tab === 'pathways') return <button className="btn btn-primary" onClick={openNewPathway}><Icon name="Plus" size={16} /> Design pathway</button>;
    return null;
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="University · Academics"
        title="Courses & academic progress"
        subtitle="Every course, lesson, assignment, examination and grade across your evolving university — wherever you place them."
        actions={tabAction()}
      />

      <div className="stat-grid">
        <StatCard icon="BookOpen" label="Active courses" value={overview.activeCourses} hint={`${overview.coursesTotal} total · ${overview.pathways} pathways`} tone="primary" />
        <StatCard icon="CheckCircle2" label="Lessons completed" value={`${overview.lessonsDone}/${overview.lessonsTotal}`} hint={`${overview.percent}% of all lessons`} tone="cool" />
        <StatCard
          icon="Award"
          label="Weighted average"
          value={overview.average === null ? '—' : `${overview.average.toFixed(1)}%`}
          hint={overview.average === null ? 'Grade an assessment to begin' : `Grade ${gradeLetter(overview.average)} · ${overview.graded} graded`}
          tone="accent"
        />
        <StatCard icon="ClipboardList" label="Open assessments" value={overview.openAssessments} hint={overview.overdueAssessments ? `${overview.overdueAssessments} overdue` : 'Nothing overdue'} tone={overview.overdueAssessments ? 'warm' : 'default'} />
      </div>

      <div className="tab-bar" role="tablist" aria-label="Academic sections">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={16} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'courses' && (
        <>
          <div className="toolbar card">
            <div className="input-with-icon grow">
              <Icon name="Search" size={15} />
              <input className="input input-sm" placeholder="Search courses, descriptions, tags…" value={courseQuery} onChange={(e) => setCourseQuery(e.target.value)} aria-label="Search courses" />
            </div>
            <select className="select select-sm" value={courseUnit} onChange={(e) => setCourseUnit(e.target.value)} aria-label="Filter courses by unit">
              <option value="">All units</option>
              {data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            <select className="select select-sm" value={courseStatus} onChange={(e) => setCourseStatus(e.target.value)} aria-label="Filter courses by status">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="planned">Planned</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {courses.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon="BookOpen"
                title={data.courses.length ? 'No courses match these filters' : 'Your curriculum starts here'}
                text="Create a course in any department, discipline, centre or custom module. Add lessons and watch progress flow into dashboards and analytics."
                action={<button className="btn btn-primary btn-sm" onClick={openNewCourse}><Icon name="Plus" size={15} /> New course</button>}
              />
            </div>
          ) : (
            <div className="course-grid">
              {courses.map((course) => {
                const p = courseProgress(data.lessons, course.id);
                const unit = data.units.find((u) => u.id === course.unitId);
                const courseAs = data.assessments.filter((a) => a.courseId === course.id);
                const avg = weightedAverage(courseAs);
                return (
                  <article key={course.id} className="course-card card" style={{ ['--unit-color' as string]: unit?.color ?? 'var(--primary)' }}>
                    <div className="course-card-top">
                      <span className="unit-badge" style={{ background: 'color-mix(in srgb, var(--unit-color) 13%, var(--surface))', color: 'var(--unit-color)' }}>
                        <Icon name={unit?.icon ?? 'BookOpen'} size={15} /> {unit?.name ?? 'Unassigned'}
                      </span>
                      <div className="course-card-actions">
                        <button className="icon-btn subtle" onClick={() => openEditCourse(course)} aria-label={`Edit ${course.title}`}><Icon name="Pencil" size={15} /></button>
                        <button className="icon-btn subtle danger" onClick={() => setDeleteCourseTarget(course)} aria-label={`Delete ${course.title}`}><Icon name="Trash2" size={15} /></button>
                      </div>
                    </div>
                    <Link to={`/course/${course.id}`} className="course-card-link">
                      <h3>{course.title}</h3>
                      <p>{course.description || 'No description yet.'}</p>
                    </Link>
                    <div className="course-card-tags">
                      <StatusPill status={course.level} tone="muted" />
                      <StatusPill status={course.status[0].toUpperCase() + course.status.slice(1)} />
                      {avg.average !== null && <StatusPill status={`Avg ${avg.average.toFixed(0)}%`} tone={gradeTone(avg.average)} />}
                    </div>
                    <div className="course-card-progress">
                      <div className="row-between">
                        <span>{p.done} of {p.total} lessons complete</span>
                        <strong>{p.percent}%</strong>
                      </div>
                      <ProgressBar value={p.percent} color="var(--unit-color)" />
                    </div>
                    <div className="course-card-foot">
                      <span className="course-next">{p.nextLesson ? <>Next: {p.nextLesson.title}</> : p.total ? 'All lessons complete' : 'No lessons yet'}</span>
                      <Link to={`/course/${course.id}`} className="btn btn-secondary btn-sm">Open <Icon name="ArrowRight" size={14} /></Link>
                    </div>
                  </article>
                );
              })}
              <button className="course-add-card" onClick={openNewCourse}>
                <span className="course-add-icon"><Icon name="Plus" size={22} /></span>
                <strong>Create another course</strong>
                <span>Place it in any unit, from any faculty to a brand-new module.</span>
              </button>
            </div>
          )}
        </>
      )}

      {tab === 'assessments' && (
        <>
          <div className="toolbar card">
            <div className="input-with-icon grow">
              <Icon name="Search" size={15} />
              <input className="input input-sm" placeholder="Search assignments and exams…" value={asQuery} onChange={(e) => setAsQuery(e.target.value)} aria-label="Search assessments" />
            </div>
            <select className="select select-sm" value={asKind} onChange={(e) => setAsKind(e.target.value)} aria-label="Filter by kind">
              <option value="">Assignments & exams</option>
              <option value="assignment">Assignments</option>
              <option value="exam">Examinations</option>
            </select>
            <select className="select select-sm" value={asStatus} onChange={(e) => setAsStatus(e.target.value)} aria-label="Filter by status">
              <option value="">Any status</option>
              <option value="todo">To do</option>
              <option value="in-progress">In progress</option>
              <option value="submitted">Submitted</option>
              <option value="graded">Graded</option>
            </select>
          </div>

          {assessments.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon="ClipboardList"
                title={data.assessments.length ? 'No assessments match' : 'No assignments or exams yet'}
                text="Add assignments and examinations to any unit or course. Due dates flow into your calendar and notifications, and grades flow into analytics."
                action={
                  <div className="row gap-sm wrap">
                    <button className="btn btn-primary btn-sm" onClick={() => openNewAssessment('assignment')}><Icon name="Plus" size={15} /> Add assignment</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => openNewAssessment('exam')}><Icon name="GraduationCap" size={15} /> Schedule exam</button>
                  </div>
                }
              />
            </div>
          ) : (
            <div className="assessment-list">
              {assessments.map((a) => {
                const dl = dueLabel(a.dueDate);
                const course = data.courses.find((c) => c.id === a.courseId);
                const unit = data.units.find((u) => u.id === a.unitId);
                const percent = typeof a.score === 'number' ? gradePercent(a.score, a.maxScore) : null;
                const isClosed = a.status === 'graded' || a.status === 'submitted';
                return (
                  <article key={a.id} className={`assessment-card card ${a.kind} ${a.status === 'graded' ? 'graded' : ''}`}>
                    <span className={`assessment-kind ${a.kind}`}>
                      <Icon name={a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList'} size={19} />
                    </span>
                    <div className="assessment-copy">
                      <div className="assessment-title-row">
                        <h3>{a.title}</h3>
                        <StatusPill status={a.status === 'todo' ? 'To do' : a.status === 'in-progress' ? 'In progress' : a.status === 'submitted' ? 'Submitted' : 'Graded'} />
                      </div>
                      {a.instructions && <p>{a.instructions}</p>}
                      <div className="assessment-meta">
                        <span><Icon name="Layers" size={13} /> {unit?.name ?? 'Unassigned'}</span>
                        {course && <span><Icon name="BookOpen" size={13} /> {course.title}</span>}
                        <span><Icon name="CalendarDays" size={13} /> {formatDate(a.dueDate)}</span>
                        <span><Icon name="Scale" size={13} /> Weight {a.weight}%</span>
                      </div>
                    </div>
                    <div className="assessment-score-side">
                      {percent !== null ? (
                        <div className={`score-box tone-${gradeTone(percent)}`}>
                          <strong>{a.score}<small>/{a.maxScore}</small></strong>
                          <span>{percent.toFixed(0)}% · {gradeLetter(percent)}</span>
                        </div>
                      ) : (
                        !isClosed && <span className={`pill pill-${dl.tone}`}>{dl.text}</span>
                      )}
                      {a.status === 'submitted' && <span className="pill pill-info">Awaiting grade</span>}
                      {a.status === 'graded' && daysUntil(a.dueDate) < 0 && <span className="muted small">Recorded</span>}
                      <div className="assessment-actions">
                        <button className="icon-btn subtle" onClick={() => openEditAssessment(a)} aria-label={`Edit ${a.title}`}><Icon name="Pencil" size={15} /></button>
                        <button className="icon-btn subtle danger" onClick={() => setDeleteAssessmentTarget(a)} aria-label={`Delete ${a.title}`}><Icon name="Trash2" size={15} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'grades' && (
        <div className="grades-layout">
          <section className="panel grade-hero">
            <div className="grade-hero-copy">
              <span className="eyebrow">Academic standing</span>
              <h2>{overview.average === null ? 'Your transcript is waiting for its first grade' : gradeLetter(overview.average) === 'A' ? 'Excellent standing' : gradeLetter(overview.average) === 'B' ? 'Strong standing' : gradeLetter(overview.average) === 'C' ? 'Solid standing' : 'Room to grow'}</h2>
              <p>
                {overview.average === null
                  ? 'Mark an assessment as graded and enter the score. Weighted averages appear here automatically.'
                  : `Weighted across ${overview.graded} graded assessment${overview.graded === 1 ? '' : 's'}, using each assessment’s weight. Ungraded work is excluded until scored.`}
              </p>
              <div className="grade-scale">
                {[['A', '90–100'], ['B', '80–89'], ['C', '70–79'], ['D', '60–69'], ['E', '50–59'], ['F', '<50']].map(([g, r]) => (
                  <span key={g}><strong>{g}</strong> {r}</span>
                ))}
              </div>
            </div>
            <div className="grade-hero-ring">
              <ProgressRing
                value={overview.average ?? 0}
                size={156}
                stroke={12}
                label={overview.average === null ? '—' : gradeLetter(overview.average)}
                sublabel={overview.average === null ? 'no grades' : `${overview.average.toFixed(1)}%`}
                color={overview.average === null ? 'var(--muted)' : overview.average >= 70 ? 'var(--ok)' : overview.average >= 50 ? 'var(--warn)' : 'var(--danger)'}
              />
            </div>
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">By course</span>
                <h2>Course grades</h2>
              </div>
            </div>
            {data.courses.length === 0 ? (
              <EmptyState icon="Award" title="No courses yet" compact />
            ) : (
              <div className="grade-course-grid">
                {data.courses.map((c) => {
                  const own = data.assessments.filter((a) => a.courseId === c.id);
                  const g = weightedAverage(own);
                  const gradedCount = g.graded;
                  const unit = data.units.find((u) => u.id === c.unitId);
                  return (
                    <Link to={`/course/${c.id}`} key={c.id} className="grade-course-card">
                      <div className="row-between">
                        <span className="unit-inline" style={{ color: unit?.color }}><Icon name={unit?.icon ?? 'BookOpen'} size={13} /> {unit?.name}</span>
                        {g.average !== null ? (
                          <span className={`grade-badge tone-${gradeTone(g.average)}`}>{gradeLetter(g.average)}</span>
                        ) : (
                          <span className="pill pill-muted">Ungraded</span>
                        )}
                      </div>
                      <strong>{c.title}</strong>
                      {g.average !== null ? (
                        <>
                          <ProgressBar value={g.average} color={g.average >= 70 ? 'var(--ok)' : g.average >= 50 ? 'var(--warn)' : 'var(--danger)'} />
                          <span className="muted small">{g.average.toFixed(1)}% · {gradedCount} graded assessment{gradedCount === 1 ? '' : 's'}</span>
                        </>
                      ) : (
                        <span className="muted small">{own.length} assessment{own.length === 1 ? '' : 's'} · no grades recorded yet</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Transcript</span>
                <h2>Graded assessments</h2>
              </div>
              <span className="muted small">{graded.length} record{graded.length === 1 ? '' : 's'}</span>
            </div>
            {graded.length === 0 ? (
              <EmptyState icon="ClipboardList" title="No grades recorded yet" text="Open any assessment, set its status to Graded and enter the score." compact />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Units & course</th>
                      <th>Date</th>
                      <th>Score</th>
                      <th>%</th>
                      <th>Grade</th>
                      <th>Weight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graded.map((a) => {
                      const percent = gradePercent(Number(a.score), a.maxScore);
                      return (
                        <tr key={a.id}>
                          <td>
                            <strong>{a.title}</strong>
                            <span className="cell-sub">{a.kind === 'exam' ? 'Examination' : 'Assignment'}</span>
                          </td>
                          <td>
                            {unitName(data.units, a.unitId)}
                            <span className="cell-sub">{data.courses.find((c) => c.id === a.courseId)?.title ?? 'No course'}</span>
                          </td>
                          <td>{formatDate(a.dueDate)}</td>
                          <td>{a.score}/{a.maxScore}</td>
                          <td>{percent.toFixed(1)}%</td>
                          <td><span className={`grade-badge sm tone-${gradeTone(percent)}`}>{gradeLetter(percent)}</span></td>
                          <td>{a.weight}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'pathways' && (
        <>
          {data.pathways.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon="Route"
                title="Design learning pathways"
                text="A pathway stitches courses and real-world milestones into a route toward a capability — a diplomat’s foundation, a maker’s apprenticeship, anything you can imagine."
                action={<button className="btn btn-primary btn-sm" onClick={openNewPathway}><Icon name="Plus" size={15} /> Design pathway</button>}
              />
            </div>
          ) : (
            <div className="pathway-grid">
              {data.pathways.map((p) => {
                const percent = pathwayProgress(p, data);
                const home = data.units.find((u) => u.id === p.unitId);
                return (
                  <article key={p.id} className="pathway-card card">
                    <div className="pathway-head">
                      <div>
                        <span className="unit-inline" style={{ color: home?.color ?? 'var(--primary)' }}>
                          <Icon name={home?.icon ?? 'Route'} size={14} /> {home?.name ?? 'Cross-department pathway'}
                        </span>
                        <h3>{p.title}</h3>
                        <p>{p.description || 'No description.'}</p>
                      </div>
                      <ProgressRing value={percent} size={72} stroke={7} />
                    </div>
                    <div className="pathway-section">
                      <span className="field-label">Courses on this route</span>
                      {p.courseIds.length === 0 && <span className="muted small">No courses linked yet.</span>}
                      {p.courseIds.map((cid) => {
                        const c = data.courses.find((x) => x.id === cid);
                        if (!c) return null;
                        const cp = courseProgress(data.lessons, cid);
                        return (
                          <Link key={cid} to={`/course/${cid}`} className="pathway-course">
                            <span>
                              <strong>{c.title}</strong>
                              <small>{cp.done}/{cp.total} lessons</small>
                            </span>
                            <span className="pathway-course-bar"><ProgressBar value={cp.percent} /></span>
                            <span className="pathway-course-pct">{cp.percent}%</span>
                          </Link>
                        );
                      })}
                    </div>
                    <div className="pathway-section">
                      <span className="field-label">Milestones & experiences</span>
                      {p.milestones.length === 0 && <span className="muted small">No milestones yet.</span>}
                      {p.milestones.map((m) => (
                        <label key={m.id} className={`milestone-check ${m.done ? 'done' : ''}`}>
                          <input
                            type="checkbox"
                            checked={m.done}
                            onChange={() => {
                              const next = { ...p, milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) };
                              void savePathway(next);
                            }}
                          />
                          <span>{m.title}</span>
                        </label>
                      ))}
                    </div>
                    <div className="pathway-foot">
                      <span className="muted small">{p.courseIds.length} course{p.courseIds.length === 1 ? '' : 's'} · {p.milestones.length} milestone{p.milestones.length === 1 ? '' : 's'}</span>
                      <div className="row gap-xs">
                        <button className="btn btn-ghost btn-sm" onClick={() => openEditPathway(p)}><Icon name="Pencil" size={14} /> Edit</button>
                        <button className="icon-btn subtle danger" onClick={() => setDeletePathwayTarget(p)} aria-label={`Delete ${p.title}`}><Icon name="Trash2" size={15} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <CourseForm open={courseFormOpen} onClose={() => setCourseFormOpen(false)} course={editingCourse} defaultUnitId={courseUnit || undefined} onCreated={(c) => navigate(`/course/${c.id}`)} />
      <AssessmentForm open={assessmentFormOpen} onClose={() => setAssessmentFormOpen(false)} assessment={editingAssessment} defaultKind={assessmentKind} />
      <PathwayForm open={pathwayFormOpen} onClose={() => setPathwayFormOpen(false)} pathway={editingPathway} />

      <ConfirmDialog
        open={Boolean(deleteCourseTarget)}
        title="Delete course?"
        message={`“${deleteCourseTarget?.title ?? ''}” and all its lessons and linked assessments will be permanently deleted. Pathway links will be removed.`}
        confirmLabel="Delete course"
        onClose={() => setDeleteCourseTarget(null)}
        onConfirm={() => {
          if (deleteCourseTarget) {
            void deleteCourse(deleteCourseTarget.id);
            toast('Course deleted.', 'info');
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteAssessmentTarget)}
        title="Delete assessment?"
        message={`“${deleteAssessmentTarget?.title ?? ''}” will be removed from your gradebook, calendar and notifications.`}
        confirmLabel="Delete assessment"
        onClose={() => setDeleteAssessmentTarget(null)}
        onConfirm={() => {
          if (deleteAssessmentTarget) {
            void deleteAssessment(deleteAssessmentTarget.id);
            toast('Assessment deleted.', 'info');
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(deletePathwayTarget)}
        title="Delete pathway?"
        message={`“${deletePathwayTarget?.title ?? ''}” will be removed. Your courses and their progress are untouched.`}
        confirmLabel="Delete pathway"
        onClose={() => setDeletePathwayTarget(null)}
        onConfirm={() => {
          if (deletePathwayTarget) {
            void deletePathway(deletePathwayTarget.id);
            toast('Pathway deleted.', 'info');
          }
        }}
      />
    </div>
  );
}
