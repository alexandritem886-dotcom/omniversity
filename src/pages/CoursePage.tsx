import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Assessment, AssessmentKind, Course, Lesson } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, ProgressBar, ProgressRing, StatusPill } from '../components/ui';
import { AssessmentForm, CourseForm, LessonForm } from '../components/AcademicForms';
import { ancestorPath, courseProgress, unitName, weightedAverage } from '../lib/selectors';
import { dueLabel, formatDate, gradeLetter, gradePercent, gradeTone } from '../lib/utils';

export function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, moveLesson, toggleLesson, deleteLesson, deleteCourse, deleteAssessment, savePathway, toast } = useApp();

  const course = data.courses.find((c) => c.id === id);
  const [lessonFormOpen, setLessonFormOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [courseFormOpen, setCourseFormOpen] = useState(false);
  const [assessmentFormOpen, setAssessmentFormOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [newKind, setNewKind] = useState<AssessmentKind>('assignment');
  const [deleteLessonTarget, setDeleteLessonTarget] = useState<Lesson | null>(null);
  const [deleteAssessmentTarget, setDeleteAssessmentTarget] = useState<Assessment | null>(null);
  const [deleteCourseOpen, setDeleteCourseOpen] = useState(false);

  const lessons = useMemo(
    () => (course ? data.lessons.filter((l) => l.courseId === course.id).sort((a, b) => a.order - b.order) : []),
    [data.lessons, course],
  );
  const assessments = useMemo(
    () => (course ? data.assessments.filter((a) => a.courseId === course.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : []),
    [data.assessments, course],
  );

  if (!course) {
    return (
      <div className="page">
        <div className="panel">
          <EmptyState
            icon="BookOpen"
            title="Course not found"
            text="It may have been deleted, or it belongs to an older backup."
            action={<Link to="/academics" className="btn btn-primary btn-sm">Back to Courses &amp; Grades</Link>}
          />
        </div>
      </div>
    );
  }

  const unit = data.units.find((u) => u.id === course.unitId);
  const trail = ancestorPath(data.units, unit?.parentId ?? null).reverse();
  const p = courseProgress(data.lessons, course.id);
  const remainingMinutes = lessons.filter((l) => !l.completed).reduce((sum, l) => sum + l.minutes, 0);
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const grade = weightedAverage(assessments);
  const relatedPathways = data.pathways.filter((pw) => pw.courseIds.includes(course.id));

  const openNewLesson = () => {
    setEditingLesson(null);
    setLessonFormOpen(true);
  };
  const openEditLesson = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setLessonFormOpen(true);
  };
  const openNewAssessment = (kind: AssessmentKind) => {
    setEditingAssessment(null);
    setNewKind(kind);
    setAssessmentFormOpen(true);
  };
  const openEditAssessment = (a: Assessment) => {
    setEditingAssessment(a);
    setNewKind(a.kind);
    setAssessmentFormOpen(true);
  };

  return (
    <div className="page course-page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/academics">Courses &amp; Grades</Link>
        {trail.map((u) => (
          <span key={u.id} className="breadcrumb-seg">
            <Icon name="ChevronRight" size={13} />
            <Link to={`/unit/${u.id}`}>{u.name}</Link>
          </span>
        ))}
        {unit && (
          <span className="breadcrumb-seg">
            <Icon name="ChevronRight" size={13} />
            <Link to={`/unit/${unit.id}`}>{unit.name}</Link>
          </span>
        )}
        <span className="breadcrumb-seg">
          <Icon name="ChevronRight" size={13} />
          <span>{course.title}</span>
        </span>
      </nav>

      <section className="course-hero" style={{ ['--unit-color' as string]: unit?.color ?? 'var(--primary)' }}>
        <div className="course-hero-icon">
          <Icon name={unit?.icon ?? 'BookOpen'} size={28} />
        </div>
        <div className="course-hero-copy">
          <div className="course-hero-tags">
            <span className="unit-badge" style={{ background: 'color-mix(in srgb, var(--unit-color) 14%, var(--surface))', color: 'var(--unit-color)' }}>
              {unit?.name ?? 'Unassigned unit'}
            </span>
            <StatusPill status={course.level} tone="muted" />
            <StatusPill status={course.status[0].toUpperCase() + course.status.slice(1)} />
          </div>
          <h1>{course.title}</h1>
          <p>{course.description || 'No description yet — edit the course to describe what it will help you achieve.'}</p>
          {course.tags.length > 0 && (
            <div className="tag-row">
              {course.tags.map((t) => <span key={t} className="tag">#{t}</span>)}
            </div>
          )}
        </div>
        <div className="course-hero-actions">
          <Link to={`/planner?course=${course.id}`} className="btn btn-secondary btn-sm"><Icon name="Bot" size={15} /> Schedule with AI</Link>
          <button className="btn btn-secondary btn-sm" onClick={() => setCourseFormOpen(true)}><Icon name="Pencil" size={15} /> Edit course</button>
          <button className="btn btn-primary btn-sm" onClick={openNewLesson}><Icon name="Plus" size={15} /> Add lesson</button>
          <button className="btn btn-ghost btn-sm danger-text" onClick={() => setDeleteCourseOpen(true)}><Icon name="Trash2" size={15} /> Delete</button>
        </div>
      </section>

      <div className="stat-grid four">
        <div className="stat-card card compact">
          <div className="stat-copy">
            <span className="stat-label">Course progress</span>
            <strong className="stat-value">{p.percent}%</strong>
            <span className="stat-hint">{p.done} of {p.total} lessons complete</span>
          </div>
          <ProgressRing value={p.percent} size={62} stroke={6} color="var(--unit-color)" />
        </div>
        <div className="stat-card card compact">
          <div className="stat-copy">
            <span className="stat-label">Study time remaining</span>
            <strong className="stat-value">{remainingMinutes}<small> min</small></strong>
            <span className="stat-hint">of {totalMinutes} min planned</span>
          </div>
          <span className="stat-icon"><Icon name="Clock" size={20} /></span>
        </div>
        <div className="stat-card card compact">
          <div className="stat-copy">
            <span className="stat-label">Course average</span>
            <strong className="stat-value">{grade.average === null ? '—' : `${grade.average.toFixed(0)}%`}</strong>
            <span className="stat-hint">{grade.average === null ? 'No grades recorded' : `Grade ${gradeLetter(grade.average)} · ${grade.graded} graded`}</span>
          </div>
          <span className="stat-icon accent"><Icon name="Award" size={20} /></span>
        </div>
        <div className="stat-card card compact">
          <div className="stat-copy">
            <span className="stat-label">Assessments</span>
            <strong className="stat-value">{assessments.length}</strong>
            <span className="stat-hint">{assessments.filter((a) => a.kind === 'exam').length} exam · {assessments.filter((a) => a.kind === 'assignment').length} assignment</span>
          </div>
          <span className="stat-icon warm"><Icon name="ClipboardList" size={20} /></span>
        </div>
      </div>

      <div className="course-layout">
        <section className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Curriculum</span>
              <h2>Lessons</h2>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={openNewLesson}><Icon name="Plus" size={15} /> Add lesson</button>
          </div>

          {lessons.length === 0 ? (
            <EmptyState
              icon="ListChecks"
              title="No lessons yet"
              text="Break this course into lessons with notes and time estimates. Completing lessons updates dashboards, analytics and your learning streak."
              action={<button className="btn btn-primary btn-sm" onClick={openNewLesson}><Icon name="Plus" size={15} /> Add first lesson</button>}
            />
          ) : (
            <>
              <div className="lesson-progress-row">
                <ProgressBar value={p.percent} color="var(--unit-color)" />
                <span>{p.done}/{p.total}</span>
              </div>
              <ol className="lesson-list">
                {lessons.map((lesson, index) => (
                  <li key={lesson.id} className={`lesson-item ${lesson.completed ? 'completed' : ''}`}>
                    <button
                      className={`check-round ${lesson.completed ? 'checked' : ''}`}
                      onClick={() => void toggleLesson(lesson.id)}
                      aria-label={lesson.completed ? `Mark ${lesson.title} incomplete` : `Complete ${lesson.title}`}
                    >
                      <Icon name="Check" size={14} />
                    </button>
                    <span className="lesson-index">{index + 1}</span>
                    <div className="lesson-copy" onClick={() => openEditLesson(lesson)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openEditLesson(lesson)}>
                      <strong>{lesson.title}</strong>
                      {lesson.notes && <p>{lesson.notes}</p>}
                      <div className="lesson-meta">
                        <span><Icon name="Clock" size={12} /> {lesson.minutes} min</span>
                        {lesson.completed && lesson.completedAt && (
                          <span className="lesson-done-label"><Icon name="CheckCircle2" size={12} /> Completed {formatDate(lesson.completedAt.slice(0, 10), { day: 'numeric', month: 'short' })}</span>
                        )}
                      </div>
                    </div>
                    <div className="lesson-actions">
                      <button className="icon-btn subtle" disabled={index === 0} onClick={() => void moveLesson(lesson.id, -1)} aria-label={`Move ${lesson.title} up`}><Icon name="ArrowUp" size={14} /></button>
                      <button className="icon-btn subtle" disabled={index === lessons.length - 1} onClick={() => void moveLesson(lesson.id, 1)} aria-label={`Move ${lesson.title} down`}><Icon name="ArrowDown" size={14} /></button>
                      <button className="icon-btn subtle" onClick={() => openEditLesson(lesson)} aria-label={`Edit ${lesson.title}`}><Icon name="Pencil" size={14} /></button>
                      <button className="icon-btn subtle danger" onClick={() => setDeleteLessonTarget(lesson)} aria-label={`Delete ${lesson.title}`}><Icon name="Trash2" size={14} /></button>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>

        <aside className="course-side">
          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Assessment</span>
                <h2>Assignments &amp; exams</h2>
              </div>
            </div>
            <div className="row gap-xs wrap mb-sm">
              <button className="btn btn-secondary btn-sm" onClick={() => openNewAssessment('assignment')}><Icon name="Plus" size={14} /> Assignment</button>
              <button className="btn btn-secondary btn-sm" onClick={() => openNewAssessment('exam')}><Icon name="GraduationCap" size={14} /> Exam</button>
            </div>
            {assessments.length === 0 ? (
              <p className="muted small">Nothing assessed yet for this course. Add an assignment or exam to schedule it and track your grade.</p>
            ) : (
              <div className="course-assessment-list">
                {assessments.map((a) => {
                  const dl = dueLabel(a.dueDate);
                  const percent = typeof a.score === 'number' ? gradePercent(a.score, a.maxScore) : null;
                  return (
                    <div key={a.id} className={`course-assessment ${a.kind}`}>
                      <button className="course-assessment-main" onClick={() => openEditAssessment(a)}>
                        <span className="course-assessment-icon"><Icon name={a.kind === 'exam' ? 'GraduationCap' : 'ClipboardList'} size={16} /></span>
                        <span className="course-assessment-copy">
                          <strong>{a.title}</strong>
                          <small>{formatDate(a.dueDate)} · {a.kind === 'exam' ? 'Exam' : 'Assignment'} · {a.status === 'graded' ? 'Graded' : a.status === 'todo' ? 'To do' : a.status === 'in-progress' ? 'In progress' : 'Submitted'}</small>
                        </span>
                        {percent !== null ? (
                          <span className={`grade-badge sm tone-${gradeTone(percent)}`}>{percent.toFixed(0)}%</span>
                        ) : (
                          <span className={`pill pill-${dl.tone}`}>{dl.text}</span>
                        )}
                      </button>
                      <button className="icon-btn subtle danger" onClick={() => setDeleteAssessmentTarget(a)} aria-label={`Delete ${a.title}`}><Icon name="Trash2" size={14} /></button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {relatedPathways.length > 0 && (
            <section className="panel">
              <div className="section-head">
                <div>
                  <span className="eyebrow">Part of</span>
                  <h2>Learning pathways</h2>
                </div>
              </div>
              <div className="pathway-mini-list">
                {relatedPathways.map((pw) => (
                  <button
                    key={pw.id}
                    className="pathway-mini"
                    onClick={() => {
                      const has = pw.milestones.some((m) => m.id === `cp-${course.id}`);
                      const next = has
                        ? pw
                        : { ...pw, milestones: [...pw.milestones, { id: `cp-${course.id}`, title: `Complete ${course.title}`, done: false }] };
                      void savePathway(next).then(() => toast(has ? 'This course is already a pathway milestone.' : 'Added as a milestone to the pathway.', 'info'));
                    }}
                  >
                    <span><Icon name="Route" size={15} /> {pw.title}</span>
                    <small>{pw.courseIds.length} courses · {pw.milestones.length} milestones</small>
                  </button>
                ))}
              </div>
              <p className="muted small">Tap a pathway to add this course as a milestone.</p>
            </section>
          )}

          <section className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Ownership</span>
                <h2>Home unit</h2>
              </div>
            </div>
            {unit ? (
              <Link to={`/unit/${unit.id}`} className="owner-card" style={{ ['--unit-color' as string]: unit.color }}>
                <span className="owner-icon"><Icon name={unit.icon} size={20} /></span>
                <span>
                  <strong>{unit.name}</strong>
                  <small>{unitName(data.units, unit.parentId, 'Top-level unit')}</small>
                </span>
                <Icon name="ArrowRight" size={15} />
              </Link>
            ) : (
              <p className="muted small">No owning unit. Edit the course to place it in a unit.</p>
            )}
          </section>
        </aside>
      </div>

      <LessonForm open={lessonFormOpen} onClose={() => setLessonFormOpen(false)} courseId={course.id} lesson={editingLesson} />
      <CourseForm open={courseFormOpen} onClose={() => setCourseFormOpen(false)} course={course} />
      <AssessmentForm open={assessmentFormOpen} onClose={() => setAssessmentFormOpen(false)} assessment={editingAssessment} defaultKind={newKind} defaultUnitId={course.unitId} defaultCourseId={course.id} />

      <ConfirmDialog
        open={Boolean(deleteLessonTarget)}
        title="Delete lesson?"
        message={`“${deleteLessonTarget?.title ?? ''}” will be permanently removed from this course.`}
        confirmLabel="Delete lesson"
        onClose={() => setDeleteLessonTarget(null)}
        onConfirm={() => {
          if (deleteLessonTarget) {
            void deleteLesson(deleteLessonTarget.id);
            toast('Lesson deleted.', 'info');
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteAssessmentTarget)}
        title="Delete assessment?"
        message={`“${deleteAssessmentTarget?.title ?? ''}” will be removed from this course and your gradebook.`}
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
        open={deleteCourseOpen}
        title="Delete this course?"
        message={`“${course.title}”, its ${lessons.length} lesson${lessons.length === 1 ? '' : 's'} and ${assessments.length} assessment${assessments.length === 1 ? '' : 's'} will be permanently deleted.`}
        confirmLabel="Delete course"
        onClose={() => setDeleteCourseOpen(false)}
        onConfirm={() => {
          void deleteCourse(course.id).then(() => {
            toast('Course deleted.', 'info');
            navigate('/academics');
          });
        }}
      />
    </div>
  );
}
