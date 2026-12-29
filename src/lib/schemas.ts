import type { CollectionRole, FieldDef } from '../types';

export const PROJECT_FIELDS: FieldDef[] = [
  { id: 'objective', label: 'Objective', type: 'textarea' },
  { id: 'dueDate', label: 'Target date', type: 'date' },
  { id: 'milestones', label: 'Milestones', type: 'milestones' },
  { id: 'outcome', label: 'Outcome / notes', type: 'textarea' },
];

export const IDEA_FIELDS: FieldDef[] = [
  { id: 'effort', label: 'Effort', type: 'select', options: ['Low', 'Medium', 'High'] },
  { id: 'impact', label: 'Potential impact', type: 'select', options: ['Low', 'Medium', 'High'] },
  { id: 'nextStep', label: 'Tiny next step', type: 'text' },
];

export const ROLE_STATUS_OPTIONS: Record<CollectionRole, string[]> = {
  general: ['Active', 'In Progress', 'Done', 'Archived'],
  projects: ['Planning', 'Active', 'On Hold', 'Completed'],
  books: ['Want to Read', 'Reading', 'Finished', 'Paused', 'Abandoned'],
  finance: ['Recorded', 'Pending', 'Reconciled'],
  inventory: ['In Stock', 'Low Stock', 'Out of Stock', 'Discontinued'],
  deadlines: ['Saved', 'Preparing', 'Applied', 'Interview', 'Offer', 'Closed'],
  vocabulary: ['Learning', 'Mastered'],
  debates: ['Active', 'Researched', 'Contested', 'Archived'],
  goals: ['Active', 'On Track', 'Achieved', 'Paused'],
  journal: ['Draft', 'Written'],
  practice: ['Logged', 'Planned'],
  references: ['Saved', 'Reading', 'Cited', 'Archived'],
};

export const IDEA_STATUS_OPTIONS = ['Spark', 'Exploring', 'Building', 'Parked', 'Promoted'];

export function defaultStatusFor(role: CollectionRole): string {
  return ROLE_STATUS_OPTIONS[role][0] ?? 'Active';
}

export function statusOptionsFor(role: CollectionRole, current?: string): string[] {
  const base = ROLE_STATUS_OPTIONS[role] ?? ROLE_STATUS_OPTIONS.general;
  return current && !base.includes(current) ? [...base, current] : base;
}

export function showRating(role: CollectionRole): boolean {
  return role === 'books' || role === 'debates';
}

export function showMasterySlider(role: CollectionRole): boolean {
  return role === 'vocabulary' || role === 'goals';
}

export function masteryLabel(role: CollectionRole): string {
  return role === 'vocabulary' ? 'Deck mastery' : 'Overall progress';
}
