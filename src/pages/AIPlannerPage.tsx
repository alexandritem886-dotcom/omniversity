import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { SchedulerPrefs } from '../types';
import { useApp } from '../store/AppContext';
import { Icon } from '../components/Icon';
import { ConfirmDialog, EmptyState, PageHeader } from '../components/ui';
import {
  WISH_PRESETS,
  WEEKDAY_SHORT,
  buildLecturePlan,
  diffAiEvents,
  normalizeSchedulerPrefs,
  parseWish,
  planToCalendarEvents,
  plansMatch,
} from '../lib/lectureAI';
import { formatDate, formatRelativeDate, todayISO } from '../lib/utils';

function hoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function NumField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onCommit: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const n = Number(draft);
    if (!Number.isFinite(n) || draft.trim() === '') {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(n)));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <label className="field ai-num-field">
      <span className="field-label">{label}</span>
      <span className="ai-num-input">
        <input
          className="input"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        {suffix && <small>{suffix}</small>}
      </span>
    </label>
  );
}

export function AIPlannerPage() {
  const { data, updateSettings, applyLecturePlan, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const linkedCourseId = params.get('course');
  const linkedCourse = linkedCourseId ? data.courses.find((c) => c.id === linkedCourseId) : undefined;
  const [prefs, setPrefs] = useState<SchedulerPrefs>(() => normalizeSchedulerPrefs(data.settings.scheduler));
  const [wish, setWish] = useState('');
  const [understood, setUnderstood] = useState<string[]>([]);
  const [wishError, setWishError] = useState('');
  const [clearOpen, setClearOpen] = useState(false);

  const effectivePrefs = useMemo<SchedulerPrefs>(
    () => (linkedCourse ? { ...prefs, courseIds: [linkedCourse.id] } : prefs),
    [prefs, linkedCourse],
  );

  const activeCourses = useMemo(() => data.courses.filter((c) => c.status === 'active'), [data.courses]);
  const schedulableCourses = useMemo(
    () => activeCourses.filter((c) => data.lessons.some((l) => l.courseId === c.id && !l.completed)),
    [activeCourses, data.lessons],
  );

  const plan = useMemo(() => buildLecturePlan(data, effectivePrefs), [data, effectivePrefs]);
  const generated = useMemo(() => planToCalendarEvents(plan.sessions), [plan.sessions]);
  const aiEvents = useMemo(() => data.events.filter((e) => e.source === 'ai'), [data.events]);
  const inSync = useMemo(() => aiEvents.length > 0 && plansMatch(data.events, generated), [aiEvents.length, data.events, generated]);
  const diff = useMemo(() => diffAiEvents(data.events, generated), [data.events, generated]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof plan.sessions>();
    for (const s of plan.sessions) {
      const arr = map.get(s.date) ?? [];
      arr.push(s);
      map.set(s.date, arr);
    }
    return [...map.entries()];
  }, [plan.sessions]);

  const unitColor = (unitId: string | null) => data.units.find((u) => u.id === unitId)?.color ?? 'var(--primary)';

  const savePrefs = (patch: Partial<SchedulerPrefs>) => {
    const next = normalizeSchedulerPrefs({ ...prefs, ...patch });
    setPrefs(next);
    void updateSettings({ scheduler: next });
  };

  const toggleDay = (day: number) => {
    const has = prefs.days.includes(day);
    const days = has ? prefs.days.filter((d) => d !== day) : [...prefs.days, day].sort((a, b) => a - b);
    savePrefs({ days });
  };

  const toggleCourse = (id: string) => {
    const activeIds = schedulableCourses.map((c) => c.id);
    const selected = prefs.courseIds.length ? prefs.courseIds.filter((cid) => activeIds.includes(cid)) : activeIds;
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    if (next.length === 0) {
      toast('Keep at least one course selected — use “All active courses” to include everything.', 'info');
      return;
    }
    savePrefs({ courseIds: next.length === activeIds.length ? [] : next });
  };

  const applyWishText = (text: string) => {
    const clean = text.trim();
    if (!clean) {
      setWishError('Tell me how you want your lectures scheduled — for example “weekday evenings after 6, 45 minute sessions”.');
      setUnderstood([]);
      return;
    }
    const result = parseWish(clean, prefs);
    if (!result.matched) {
      setWishError('I didn’t find any schedule details there. Try “weekdays after 6pm, 45 minute sessions, 2 sessions per day, next 3 weeks” or tap a suggestion.');
      setUnderstood([]);
      return;
    }
    setWishError('');
    setUnderstood(result.understood);
    setPrefs(result.prefs);
    void updateSettings({ scheduler: result.prefs });
    toast('Schedule shaped from your wish.', 'info');
  };

  const handleApply = async () => {
    if (plan.sessions.length === 0 || inSync) return;
    await applyLecturePlan(diff.upsert, diff.removeIds);
    const n = plan.sessions.length;
    toast(`Scheduled ${n} lecture${n === 1 ? '' : 's'} in your calendar.`);
  };

  const handleClear = async () => {
    const ids = aiEvents.map((e) => e.id);
    if (!ids.length) return;
    await applyLecturePlan([], ids);
    toast(`Removed ${ids.length} AI lecture${ids.length === 1 ? '' : 's'} from your calendar.`, 'info');
  };

  const today = todayISO();
  const noActive = activeCourses.length === 0;
  const nothingToSchedule = !noActive && schedulableCourses.length === 0;

  const header = (
    <PageHeader
      eyebrow="Personal AI"
      title="Lecture planner"
      subtitle="Your own on-device assistant that turns unfinished lessons into a realistic lecture timetable — placed around your existing calendar."
      actions={
        <Link to="/calendar" className="btn btn-secondary btn-sm">
          <Icon name="CalendarDays" size={15} /> Open calendar
        </Link>
      }
    />
  );

  if (noActive || nothingToSchedule) {
    return (
      <div className="page">
        {header}
        <section className="panel">
          <EmptyState
            icon={noActive ? 'GraduationCap' : 'CheckCircle2'}
            title={noActive ? 'No active courses to schedule' : 'Nothing left to schedule'}
            text={
              noActive
                ? 'Create a course, add its lessons and set it to Active. Your personal AI will turn those lessons into a lecture timetable — no API key, no internet needed.'
                : 'Every lesson in your active courses is complete (or they have no lessons yet). Add lessons to a course, or set another course to Active.'
            }
            action={
              <Link to="/academics" className="btn btn-primary btn-sm">
                <Icon name="GraduationCap" size={15} /> Open Courses &amp; Grades
              </Link>
            }
          />
        </section>
        <p className="ai-foot">
          <span><Icon name="Lock" size={13} /> Runs entirely on this device — free, private, no API key, works offline.</span>
        </p>
      </div>
    );
  }

  const emptyPlanText = linkedCourse
    ? `Nothing left to schedule for “${linkedCourse.title}”. Every lesson is complete, or it has no lessons yet.`
    : 'Unfinished lessons will appear here as soon as an active course has them.';

  return (
    <div className="page">
      {header}

      <div className="ai-layout">
        <div className="ai-side">
          <section className="panel ai-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">Talk to your AI</span>
                <h2>Tell me how you study</h2>
              </div>
              <span className="ai-live"><Icon name="Lock" size={12} /> On-device</span>
            </div>
            <textarea
              className="textarea ai-wish"
              rows={3}
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  applyWishText(wish);
                }
              }}
              placeholder="e.g. Weekday evenings after 6pm, 45 minute sessions, 2 sessions per day, next 3 weeks."
              aria-label="Describe how you want your lectures scheduled"
            />
            <div className="row gap-xs wrap">
              <button className="btn btn-primary btn-sm" onClick={() => applyWishText(wish)}>
                <Icon name="WandSparkles" size={15} /> Read my wish
              </button>
            </div>
            <div className="ai-presets">
              <span className="ai-mini-label">Try a suggestion</span>
              <div className="row gap-xs wrap">
                {WISH_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="ai-chip"
                    onClick={() => {
                      setWish(p.wish);
                      applyWishText(p.wish);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            {understood.length > 0 && (
              <div className="ai-understood" role="status">
                <strong><Icon name="Sparkles" size={13} /> Here’s what I understood</strong>
                <ul>
                  {understood.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
            {wishError && <p className="ai-error" role="alert">{wishError}</p>}
          </section>

          <section className="panel ai-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">Fine-tune</span>
                <h2>Preferences</h2>
              </div>
              <Icon name="SlidersHorizontal" size={17} />
            </div>

            <div className="ai-field">
              <span className="field-label">Study days</span>
              <div className="ai-days" role="group" aria-label="Study days">
                {WEEKDAY_SHORT.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className={`ai-day-btn ${prefs.days.includes(idx) ? 'active' : ''}`}
                    aria-pressed={prefs.days.includes(idx)}
                    aria-label={label}
                    onClick={() => toggleDay(idx)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-time-grid">
              <label className="field">
                <span className="field-label">From</span>
                <input
                  className="input"
                  type="time"
                  value={prefs.dayStart}
                  onChange={(e) => e.target.value && savePrefs({ dayStart: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">Until</span>
                <input
                  className="input"
                  type="time"
                  value={prefs.dayEnd}
                  onChange={(e) => e.target.value && savePrefs({ dayEnd: e.target.value })}
                />
              </label>
            </div>

            <div className="ai-num-grid">
              <NumField label="Session length" value={prefs.sessionMinutes} min={15} max={240} step={5} suffix="min" onCommit={(n) => savePrefs({ sessionMinutes: n })} />
              <NumField label="Sessions per day" value={prefs.sessionsPerDay} min={1} max={12} suffix="/ day" onCommit={(n) => savePrefs({ sessionsPerDay: n })} />
              <NumField label="Break between" value={prefs.breakMinutes} min={0} max={60} step={5} suffix="min" onCommit={(n) => savePrefs({ breakMinutes: n })} />
              <NumField label="Plan ahead" value={prefs.weeks} min={1} max={26} suffix="weeks" onCommit={(n) => savePrefs({ weeks: n })} />
            </div>

            <label className="field">
              <span className="field-label">Start date</span>
              <input
                className="input"
                type="date"
                value={prefs.startDate || today}
                min={today}
                onChange={(e) => savePrefs({ startDate: !e.target.value || e.target.value <= today ? '' : e.target.value })}
              />
            </label>

            {!linkedCourse && (
              <div className="ai-field">
                <span className="field-label">Courses to include</span>
                <div className="row gap-xs wrap">
                  <button
                    type="button"
                    className={`ai-chip ${prefs.courseIds.length === 0 ? 'active' : ''}`}
                    aria-pressed={prefs.courseIds.length === 0}
                    onClick={() => savePrefs({ courseIds: [] })}
                  >
                    All active courses
                  </button>
                  {schedulableCourses.map((c) => {
                    const active = prefs.courseIds.length === 0 || prefs.courseIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`ai-chip ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleCourse(c.id)}
                      >
                        {c.title}
                      </button>
                    );
                  })}
                </div>
                <span className="field-hint">Only active courses with unfinished lessons are planned.</span>
              </div>
            )}
          </section>
        </div>

        <div className="ai-main">
          {linkedCourse && (
            <div className="panel ai-linked">
              <Icon name="BookOpen" size={16} />
              <span>Planning lectures for <strong>{linkedCourse.title}</strong> only.</span>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setParams({}, { replace: true })}>
                Plan all courses
              </button>
            </div>
          )}

          <section className="panel ai-card ai-plan-card">
            <div className="section-head ai-plan-head">
              <div>
                <span className="eyebrow">Proposed timetable</span>
                <h2>
                  {plan.sessions.length === 0
                    ? 'No sessions to plan yet'
                    : `${plan.sessions.length} lecture${plan.sessions.length === 1 ? '' : 's'} ready`}
                </h2>
              </div>
              <div className="row gap-xs wrap">
                {aiEvents.length > 0 && (
                  <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => setClearOpen(true)}>
                    <Icon name="Trash2" size={14} /> Clear AI lectures
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={plan.sessions.length === 0 || inSync}
                  onClick={() => void handleApply()}
                >
                  <Icon name={inSync ? 'CheckCircle2' : 'CalendarPlus'} size={15} />{' '}
                  {inSync ? 'In your calendar' : aiEvents.length > 0 ? 'Update calendar' : 'Apply to calendar'}
                </button>
              </div>
            </div>

            {plan.warnings.map((w) => (
              <div key={w} className="ai-warning">
                <Icon name="Info" size={15} />
                <span>{w}</span>
              </div>
            ))}

            {plan.unscheduled.length > 0 && (
              <div className="ai-warning">
                <Icon name="Info" size={15} />
                <span>
                  {plan.unscheduled.length} session{plan.unscheduled.length === 1 ? '' : 's'} (
                  {hoursLabel(plan.unscheduled.reduce((sum, u) => sum + u.minutes, 0))}) didn’t fit in {prefs.weeks} week
                  {prefs.weeks === 1 ? '' : 's'}. Add study days, widen your time window, plan further ahead — or shorten sessions.
                </span>
              </div>
            )}

            {aiEvents.length > 0 && !inSync && (
              <div className="ai-sync-note">
                <Icon name="Info" size={14} />
                <span>
                  You have {aiEvents.length} AI lecture{aiEvents.length === 1 ? '' : 's'} in your calendar that no longer match this plan.
                  Update the calendar to replace {aiEvents.length === 1 ? 'it' : 'them'} — your own events are never touched.
                </span>
              </div>
            )}

            {plan.sessions.length > 0 && (
              <div className="ai-summary">
                <div><span>Sessions</span><strong>{plan.summary.sessions}</strong></div>
                <div><span>Lessons</span><strong>{plan.summary.lessons}</strong></div>
                <div><span>Total time</span><strong>{hoursLabel(plan.summary.totalMinutes)}</strong></div>
                <div><span>Courses</span><strong>{plan.summary.courses}</strong></div>
                <div>
                  <span>Finishes</span>
                  <strong>{plan.summary.finishDate ? formatDate(plan.summary.finishDate, { day: 'numeric', month: 'short' }) : '—'}</strong>
                </div>
              </div>
            )}

            {plan.sessions.length === 0 ? (
              <div className="ai-empty-preview">
                <EmptyState icon="CalendarDays" title="Nothing scheduled yet" text={emptyPlanText} compact />
              </div>
            ) : (
              <div className="ai-schedule" aria-label="Proposed lecture timetable">
                {grouped.map(([date, list]) => (
                  <div key={date} className="ai-day">
                    <div className="ai-day-head">
                      <strong>{formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
                      <span>{formatRelativeDate(date)}</span>
                    </div>
                    <div className="ai-day-list">
                      {list.map((s) => (
                        <div key={s.key} className="ai-session">
                          <div className="ai-session-time">
                            <strong>{s.startTime}</strong>
                            <small>{s.endTime}</small>
                          </div>
                          <span className="ai-session-dot" style={{ background: unitColor(s.unitId) }} aria-hidden="true" />
                          <div className="ai-session-copy">
                            <strong>{s.title}</strong>
                            <small>{s.courseTitle}</small>
                          </div>
                          <span className="ai-session-min">{s.minutes} min</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="ai-foot">
              <span><Icon name="Lock" size={13} /> Runs entirely on this device — free, private, no API key, works offline.</span>
              {inSync && (
                <span className="ai-synced">
                  <Icon name="CheckCircle2" size={13} /> Calendar up to date · {aiEvents.length} AI lecture{aiEvents.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={clearOpen}
        title="Remove AI lectures?"
        message={`This removes ${aiEvents.length} lecture${aiEvents.length === 1 ? '' : 's'} scheduled by your personal AI from the calendar. Your own events, tasks and deadlines stay untouched.`}
        confirmLabel="Clear AI lectures"
        onClose={() => setClearOpen(false)}
        onConfirm={() => void handleClear()}
      />
    </div>
  );
}
