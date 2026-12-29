// One-time cleanup for databases created by the original demo seed.
// Records are matched by their seeded ids/titles, so anything the owner has
// written or created is left untouched.
import { deleteRecords, getAll } from './db';

export const CONTENT_VERSION_META_KEY = 'contentVersion';
export const CONTENT_VERSION = 2;

const LEGACY_COURSE_IDS = [
  'course-ir101',
  'course-fr101',
  'course-afr201',
  'course-math101',
  'course-cs101',
  'course-phil101',
  'course-cw101',
];

const LEGACY_LESSON_IDS = [
  'les-ir-1',
  'les-ir-2',
  'les-ir-3',
  'les-ir-4',
  'les-ir-5',
  'les-fr-1',
  'les-fr-2',
  'les-fr-3',
  'les-fr-4',
  'les-afr-1',
  'les-afr-2',
  'les-afr-3',
  'les-afr-4',
  'les-math-1',
  'les-math-2',
  'les-math-3',
  'les-math-4',
  'les-math-5',
  'les-cs-1',
  'les-cs-2',
  'les-cs-3',
  'les-cs-4',
  'les-cs-5',
  'les-phil-1',
  'les-phil-2',
  'les-phil-3',
  'les-phil-4',
  'les-cw-1',
  'les-cw-2',
  'les-cw-3',
  'les-cw-4',
];

const LEGACY_ASSESSMENT_IDS = [
  'as-ir-memo',
  'as-fr-pron',
  'as-math-ps3',
  'as-math-mid',
  'as-cs-tracker',
  'as-cs-lab',
  'as-phil-essay',
  'as-afr-leaders',
];

const LEGACY_PATHWAY_IDS = [
  'path-diplomat',
  'path-stem',
];

const LEGACY_ENTRY_TITLES = [
  'Nigeria',
  'Kenya',
  'African Union',
  'Navigating the Sahel: A Nigerian Diplomatic Playbook',
  'Model African Union 2027 — Delegate Applications',
  'Bonjour',
  'Merci beaucoup',
  'S’il vous plaît',
  'Rendez-vous',
  'Négocier',
  'Ambassade',
  'Le subjonctif après « il faut que »',
  'Café conversation — talking about diplomacy',
  'Imagined Communities',
  'The Wretched of the Earth',
  'How Europe Underdeveloped Africa',
  'Decolonising the Digital Archive',
  'Archives, Memory and Postcolonial Sovereignty',
  'The Pan-African Public Sphere',
  'The Derivative',
  'Neuroplasticity',
  'Entropy',
  'Testing spaced recall on vocabulary retention',
  'Personal Knowledge Graph Prototype',
  'Kant, Freedom and the Public Use of Reason',
  'Nana Asma’u',
  'West African Empires: Ghana, Mali and Songhai',
  'The Salt Road',
  'The Cartographer’s Daughter — Chapter 1',
  'Freewriting — the market at dawn',
  'Tailoring',
  'Cooking',
  'Photography',
  'Ankara A-Line Dress',
  'Classic A-line dress block',
  'Social media does more harm than good — Proposition',
  'Social media does more harm than good — Opposition',
  'Ad hominem',
  'Introductory French conversation',
  'Basic tailoring and pattern reading',
  'Photography composition',
  'Public speaking and debate delivery',
  'Language for lens',
  'Independent National Electoral Commission (INEC)',
  'Chapter II — Fundamental Objectives and Directive Principles',
  '2027 General Election — Voter Education Plan',
  'Kingdom of Benin',
  'Great Zimbabwe',
  'Thomas Sankara',
  'Ifá divination system',
  'The Aro Confederacy and the Hinterland Economy',
  'Digital stationery for African universities',
  'Omniversity Stationery Pop-up at Yaba',
  'Template sales — bundle',
  'Design fonts & licence',
  'Custom planner design',
  'Print samples',
  'Packaging & delivery',
  'Weekend bookbinding workshop',
  'A5 Linen Notebook — Terracotta',
  'Hardcover Planner 2027',
  'Kraft Gift Box',
  'Lagos Book Club — notebook bundle',
  'Amaka O. — graduation planner',
  'Yaba Tech Hub — workshop booking',
  'Read 24 books across the year',
  'Build a ₦300,000 emergency buffer',
  'Run 5K without stopping',
  'Morning pages',
  'Evening walk',
  'A quieter kind of confidence',
  'Sunday review',
  'Monthly stipend & tutoring',
  'Food & groceries',
  'Transport & data',
  'Emergency buffer transfer',
  'Books & printing',
  'Freelance proofreading',
  'Policy brief: Sahel diplomacy',
  'Federal BEA Scholarship — Overseas Studies',
  'African Union Youth Fellowship 2027',
  'Global Shapers Lagos Hub — Programmes Internship',
  'Why pan-African institutions need young policy entrepreneurs',
  'Why do cities invent distinct sounds?',
  'Can queueing be modelled as a repeated game?',
  'Seven-day street soundscape diary',
  'Markets are information systems',
  'The two-envelope problem',
  'Things Fall Apart',
  'Braiding Sweetgrass',
  'Half of a Yellow Sun',
  'The Pragmatic Programmer',
  'African Political Thought — Reading List',
  'History is made in the small choices',
  'B.A. Global Affairs & Diplomacy (Self-Designed)',
  'Dean’s List — Michaelmas Term',
  'A neighbourhood skill-exchange day',
  'Audio essays for commuters',
  'Open-source reading-list templates',
  '“One street, ten disciplines” field guide',
  'Build OMNIVERSITY v1',
];

const LEGACY_TASK_TITLES = [
  'Draft outline for IR 101 policy memo',
  'Review French vocabulary deck (15 min)',
  'Submit math problem set 3',
  'Email referee for AU Youth Fellowship',
  'Restock hardcover planners before pop-up',
  'Finish chapter 6 of Braiding Sweetgrass',
  'Set up weekly study plan',
];

const LEGACY_EVENT_TITLES = [
  'Deep work: Calculus',
  'French conversation practice',
  'Library reading hour',
  'Research Institute seminar',
  'Weekly review & reset',
  'SkillSwap: Photography basics with Tunde',
];

const LEGACY_FILE_NAMES = [
  'study-plan-michaelmas.md',
  'african-political-thought-reading-list.md',
];

const LEGACY_ACTIVITY_LABELS = [
  'Completed a lesson',
  'Completed a task',
  'Added a record',
  'Study session',
  'Assessment update',
];

export async function purgeLegacyDemo(): Promise<void> {
  const [courses, lessons, assessments, pathways, entries, tasks, events, files, activity] = await Promise.all([
    getAll('courses'),
    getAll('lessons'),
    getAll('assessments'),
    getAll('pathways'),
    getAll('entries'),
    getAll('tasks'),
    getAll('events'),
    getAll('files'),
    getAll('activity'),
  ]);
  const titles = (list: string[]) => new Set(list);
  const entryTitles = titles(LEGACY_ENTRY_TITLES);
  const taskTitles = titles(LEGACY_TASK_TITLES);
  const eventTitles = titles(LEGACY_EVENT_TITLES);
  const fileNames = titles(LEGACY_FILE_NAMES);
  const activityLabels = titles(LEGACY_ACTIVITY_LABELS);
  const ids = (list: string[]) => new Set(list);
  const courseIds = ids(LEGACY_COURSE_IDS);
  const lessonIds = ids(LEGACY_LESSON_IDS);
  const assessmentIds = ids(LEGACY_ASSESSMENT_IDS);
  const pathwayIds = ids(LEGACY_PATHWAY_IDS);

  await Promise.all([
    deleteRecords('courses', courses.filter((c) => courseIds.has(c.id)).map((c) => c.id)),
    deleteRecords('lessons', lessons.filter((l) => lessonIds.has(l.id)).map((l) => l.id)),
    deleteRecords('assessments', assessments.filter((a) => assessmentIds.has(a.id)).map((a) => a.id)),
    deleteRecords('pathways', pathways.filter((p) => pathwayIds.has(p.id)).map((p) => p.id)),
    deleteRecords('entries', entries.filter((e) => entryTitles.has(e.title)).map((e) => e.id)),
    deleteRecords('tasks', tasks.filter((t) => taskTitles.has(t.title)).map((t) => t.id)),
    deleteRecords('events', events.filter((e) => eventTitles.has(e.title)).map((e) => e.id)),
    deleteRecords('files', files.filter((f) => fileNames.has(f.name)).map((f) => f.id)),
    deleteRecords('activity', activity.filter((a) => activityLabels.has(a.label)).map((a) => a.id)),
  ]);
}
