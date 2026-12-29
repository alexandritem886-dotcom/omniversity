import { useEffect, useMemo, useState } from 'react';
import type { AcademicUnit, Assessment, AssessmentKind, AssessmentStatus, Course, CourseLevel, CourseStatus, Lesson, Milestone, Pathway } from '../types';
import { useApp } from '../store/AppContext';
import { Modal } from './ui';
import { Icon } from './Icon';
import { MilestonesEditor } from './EntryForm';
import { addDays, nowISO, todayISO, uid } from '../lib/utils';

function flattenUnits(units: AcademicUnit[]): { unit: AcademicUnit; depth: number }[] {
  const depthOf = (u: AcademicUnit): number => {
    let depth = 0;
    let cur: AcademicUnit | undefined = u;
    while (cur?.parentId) {
      depth += 1;
      cur = units.find((x) => x.id === cur!.parentId);
    }
    return depth;
  };
  return units
    .map((unit) => ({ unit, depth: depthOf(unit) }))
    .sort((a, b) => a.depth - b.depth || a.unit.name.localeCompare(b.unit.name));
}

function UnitOptions({ units, includeNone }: { units: AcademicUnit[]; includeNone?: boolean }) {
  return (
    <>
      {includeNone && <option value="">No specific unit / general</option>}
      {flattenUnits(units).map(({ unit, depth }) => (
        <option key={unit.id} value={unit.id}>
          {'— '.repeat(depth)}
          {unit.name}
        </option>
      ))}
    </>
  );
}

// ---------------- Course ----------------

export function CourseForm({
  open,
  onClose,
  course,
  defaultUnitId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  course?: Course | null;
  defaultUnitId?: string;
  onCreated?: (course: Course) => void;
}) {
  const { data, saveCourse, toast } = useApp();
  const isEdit = Boolean(course);
  const [title, setTitle] = useState('');
  const [unitId, setUnitId] = useState(defaultUnitId ?? '');
  const [description, setDescription] = useState('');
  const [level, setLevel] = useState<CourseLevel>('Foundations');
  const [status, setStatus] = useState<CourseStatus>('active');
  const [tagsText, setTagsText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (course) {
      setTitle(course.title);
      setUnitId(course.unitId);
      setDescription(course.description);
      setLevel(course.level);
      setStatus(course.status);
      setTagsText(course.tags.join(', '));
    } else {
      setTitle('');
      setUnitId(defaultUnitId ?? data.units.find((u) => u.type !== 'faculty')?.id ?? '');
      setDescription('');
      setLevel('Foundations');
      setStatus('active');
      setTagsText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, course?.id, defaultUnitId]);

  const handleSave = async () => {
    if (!title.trim()) return setError('Give the course a title.');
    if (!unitId) return setError('Choose which unit owns this course.');
    const ts = nowISO();
    const saved: Course = {
      id: course?.id ?? uid('course'),
      unitId,
      title: title.trim(),
      description: description.trim(),
      level,
      status,
      tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
      createdAt: course?.createdAt ?? ts,
      updatedAt: ts,
    };
    await saveCourse(saved);
    toast(isEdit ? 'Course updated.' : `Course “${saved.title}” created.`);
    if (!isEdit) onCreated?.(saved);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit course' : 'Create a course'}
      subtitle="Courses can live in any department, discipline, centre or custom unit."
      size="md"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> {isEdit ? 'Save course' : 'Create course'}</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Course title</span>
          <input className={`input ${error && !title.trim() ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Introduction to Astrobiology" autoFocus />
        </label>
        <label className="field field-full">
          <span className="field-label">Owning unit</span>
          <select className="select" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">Choose a unit…</option>
            <UnitOptions units={data.units} />
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Description</span>
          <textarea className="textarea" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will the learner be able to do?" />
        </label>
        <label className="field">
          <span className="field-label">Level</span>
          <select className="select" value={level} onChange={(e) => setLevel(e.target.value as CourseLevel)}>
            {['Foundations', 'Intermediate', 'Advanced', 'Expert'].map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Status</span>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as CourseStatus)}>
            <option value="active">Active</option>
            <option value="planned">Planned</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Tags</span>
          <input className="input" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="comma, separated" />
        </label>
        {error && <span className="field-error field-full">{error}</span>}
      </div>
    </Modal>
  );
}

// ---------------- Lesson ----------------

export function LessonForm({ open, onClose, courseId, lesson }: { open: boolean; onClose: () => void; courseId: string; lesson?: Lesson | null }) {
  const { data, saveLesson, toast } = useApp();
  const isEdit = Boolean(lesson);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(30);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setTitle(lesson?.title ?? '');
    setMinutes(lesson?.minutes ?? 30);
    setNotes(lesson?.notes ?? '');
  }, [open, lesson?.id]);

  const handleSave = async () => {
    if (!title.trim()) return setError('Give the lesson a title.');
    const siblings = data.lessons.filter((l) => l.courseId === courseId);
    const ts = nowISO();
    await saveLesson({
      id: lesson?.id ?? uid('les'),
      courseId,
      title: title.trim(),
      notes: notes.trim(),
      minutes: Number(minutes) || 0,
      completed: lesson?.completed ?? false,
      completedAt: lesson?.completedAt,
      order: lesson?.order ?? (siblings.length ? Math.max(...siblings.map((l) => l.order)) + 1 : 0),
      createdAt: lesson?.createdAt ?? ts,
      updatedAt: ts,
    });
    toast(isEdit ? 'Lesson updated.' : 'Lesson added.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit lesson' : 'Add a lesson'}
      size="md"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> Save lesson</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Lesson title</span>
          <input className={`input ${error ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Reading primary sources critically" autoFocus />
          {error && <span className="field-error">{error}</span>}
        </label>
        <label className="field">
          <span className="field-label">Estimated minutes</span>
          <input className="input" type="number" min={0} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
        <label className="field field-full">
          <span className="field-label">Lesson notes & resources</span>
          <textarea className="textarea" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Outline, key ideas, reading links, questions to answer…" />
        </label>
      </div>
    </Modal>
  );
}

// ---------------- Assessment ----------------

export function AssessmentForm({
  open,
  onClose,
  assessment,
  defaultUnitId,
  defaultCourseId,
  defaultKind,
}: {
  open: boolean;
  onClose: () => void;
  assessment?: Assessment | null;
  defaultUnitId?: string;
  defaultCourseId?: string | null;
  defaultKind?: AssessmentKind;
}) {
  const { data, saveAssessment, toast } = useApp();
  const isEdit = Boolean(assessment);
  const [kind, setKind] = useState<AssessmentKind>(defaultKind ?? 'assignment');
  const [title, setTitle] = useState('');
  const [unitId, setUnitId] = useState(defaultUnitId ?? '');
  const [courseId, setCourseId] = useState(defaultCourseId ?? '');
  const [dueDate, setDueDate] = useState(addDays(todayISO(), 7));
  const [status, setStatus] = useState<AssessmentStatus>('todo');
  const [score, setScore] = useState('');
  const [maxScore, setMaxScore] = useState('100');
  const [weight, setWeight] = useState('20');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (assessment) {
      setKind(assessment.kind);
      setTitle(assessment.title);
      setUnitId(assessment.unitId);
      setCourseId(assessment.courseId ?? '');
      setDueDate(assessment.dueDate);
      setStatus(assessment.status);
      setScore(assessment.score === null ? '' : String(assessment.score));
      setMaxScore(String(assessment.maxScore));
      setWeight(String(assessment.weight));
      setInstructions(assessment.instructions);
    } else {
      setKind(defaultKind ?? 'assignment');
      setTitle('');
      setCourseId(defaultCourseId ?? '');
      const fallbackCourse = data.courses.find((c) => c.id === defaultCourseId);
      setUnitId(fallbackCourse?.unitId ?? defaultUnitId ?? data.units.find((u) => u.type !== 'faculty')?.id ?? '');
      setDueDate(addDays(todayISO(), 7));
      setStatus('todo');
      setScore('');
      setMaxScore(defaultKind === 'exam' ? '100' : '20');
      setWeight('20');
      setInstructions('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assessment?.id, defaultUnitId, defaultCourseId, defaultKind]);

  const coursesForUnit = useMemo(() => data.courses.filter((c) => c.unitId === unitId), [data.courses, unitId]);

  const handleSave = async () => {
    if (!title.trim()) return setError('Give this assessment a title.');
    if (!dueDate) return setError('Choose a due date.');
    if (status === 'graded' && (score === '' || !Number.isFinite(Number(score)))) return setError('Enter the score for a graded assessment.');
    const max = Number(maxScore) || 100;
    const ts = nowISO();
    const saved: Assessment = {
      id: assessment?.id ?? uid('as'),
      unitId,
      courseId: courseId || null,
      kind,
      title: title.trim(),
      instructions: instructions.trim(),
      dueDate,
      status,
      score: score === '' ? null : Number(score),
      maxScore: max,
      weight: Number(weight) || 0,
      createdAt: assessment?.createdAt ?? ts,
      updatedAt: ts,
    };
    await saveAssessment(saved);
    toast(isEdit ? 'Assessment saved.' : `${kind === 'exam' ? 'Exam' : 'Assignment'} added.`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit assessment' : kind === 'exam' ? 'Schedule an examination' : 'Add an assignment'}
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> Save assessment</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Type</span>
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value as AssessmentKind)}>
            <option value="assignment">Assignment</option>
            <option value="exam">Examination</option>
          </select>
        </label>
        <label className="field">
          <span className="field-label">Status</span>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as AssessmentStatus)}>
            <option value="todo">To do</option>
            <option value="in-progress">In progress</option>
            <option value="submitted">Submitted</option>
            <option value="graded">Graded</option>
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Title</span>
          <input className={`input ${error && !title.trim() ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mid-term exam or Policy memo" autoFocus />
        </label>
        <label className="field">
          <span className="field-label">Owning unit</span>
          <select
            className="select"
            value={unitId}
            onChange={(e) => {
              setUnitId(e.target.value);
              if (!data.courses.some((c) => c.id === courseId && c.unitId === e.target.value)) setCourseId('');
            }}
          >
            <option value="">Choose a unit…</option>
            <UnitOptions units={data.units} />
          </select>
        </label>
        <label className="field">
          <span className="field-label">Linked course (optional)</span>
          <select className="select" value={courseId} onChange={(e) => {
            setCourseId(e.target.value);
            const c = data.courses.find((x) => x.id === e.target.value);
            if (c) setUnitId(c.unitId);
          }}>
            <option value="">No specific course</option>
            {coursesForUnit.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{kind === 'exam' ? 'Exam date' : 'Due date'}</span>
          <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Weight (%)</span>
          <input className="input" type="number" min={0} value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Score (if graded)</span>
          <input className="input" type="number" min={0} value={score} onChange={(e) => setScore(e.target.value)} placeholder="—" />
        </label>
        <label className="field">
          <span className="field-label">Maximum score</span>
          <input className="input" type="number" min={1} value={maxScore} onChange={(e) => setMaxScore(e.target.value)} />
        </label>
        <label className="field field-full">
          <span className="field-label">Instructions / rubric</span>
          <textarea className="textarea" rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Requirements, scope, submission notes…" />
        </label>
        {error && <span className="field-error field-full">{error}</span>}
      </div>
    </Modal>
  );
}

// ---------------- Pathway ----------------

export function PathwayForm({ open, onClose, pathway }: { open: boolean; onClose: () => void; pathway?: Pathway | null }) {
  const { data, savePathway, toast } = useApp();
  const isEdit = Boolean(pathway);
  const [title, setTitle] = useState('');
  const [unitId, setUnitId] = useState('');
  const [description, setDescription] = useState('');
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setTitle(pathway?.title ?? '');
    setUnitId(pathway?.unitId ?? '');
    setDescription(pathway?.description ?? '');
    setCourseIds(pathway?.courseIds ?? []);
    setMilestones(pathway?.milestones ?? [{ id: uid('m'), title: '', done: false }]);
  }, [open, pathway?.id]);

  const toggleCourse = (id: string) => setCourseIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const handleSave = async () => {
    if (!title.trim()) return setError('Name the learning pathway.');
    const ts = nowISO();
    const saved: Pathway = {
      id: pathway?.id ?? uid('path'),
      unitId: unitId || null,
      title: title.trim(),
      description: description.trim(),
      courseIds,
      milestones: milestones.filter((m) => m.title.trim()),
      createdAt: pathway?.createdAt ?? ts,
      updatedAt: ts,
    };
    await savePathway(saved);
    toast(isEdit ? 'Pathway updated.' : 'Learning pathway created.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit learning pathway' : 'Design a learning pathway'}
      subtitle="Combine existing courses and milestones into a route toward a capability."
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}><Icon name="Save" size={16} /> Save pathway</button>
        </>
      }
    >
      <div className="form-grid">
        <label className="field field-full">
          <span className="field-label">Pathway title</span>
          <input className={`input ${error && !title.trim() ? 'input-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Data Journalism Foundations" autoFocus />
        </label>
        <label className="field">
          <span className="field-label">Home unit (optional)</span>
          <select className="select" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">Cross-department / no home</option>
            <UnitOptions units={data.units} />
          </select>
        </label>
        <label className="field field-full">
          <span className="field-label">Description</span>
          <textarea className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will this pathway help you achieve?" />
        </label>
        <div className="field field-full">
          <span className="field-label">Courses in this pathway</span>
          <div className="check-grid">
            {data.courses.length === 0 && <span className="muted">No courses yet — create a course first, then add it here.</span>}
            {data.courses.map((c) => (
              <label key={c.id} className={`check-card ${courseIds.includes(c.id) ? 'checked' : ''}`}>
                <input type="checkbox" checked={courseIds.includes(c.id)} onChange={() => toggleCourse(c.id)} />
                <span>
                  <strong>{c.title}</strong>
                  <small>{data.units.find((u) => u.id === c.unitId)?.name ?? 'Unassigned'}</small>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="field field-full">
          <span className="field-label">Milestones & experiences</span>
          <MilestonesEditor value={milestones} onChange={setMilestones} />
        </div>
        {error && <span className="field-error field-full">{error}</span>}
      </div>
    </Modal>
  );
}
