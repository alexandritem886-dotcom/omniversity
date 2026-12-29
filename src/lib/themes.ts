import type { ThemeId } from '../types';

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  tagline: string;
  description: string;
  swatches: string[];
  themeColor: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'atelier',
    label: 'Scholar’s Atelier',
    tagline: 'Parchment · Brick · Deep Teal · Antique Gold',
    description: 'The signature Omniversity look: warm parchment, editorial serif type, brick-red ink and deep teal accents.',
    swatches: ['#F4EFE6', '#8C3B2E', '#1F4E4A', '#C6953F', '#231F1A'],
    themeColor: '#F4EFE6',
  },
  {
    id: 'plum',
    label: 'Imperial Plum',
    tagline: 'Imperial Blue · Dusty Plum · Shade Pink',
    description: 'Regal and soft: imperial blue authority, dusty plum depth and shade-pink highlights on pale blush.',
    swatches: ['#F5EFF2', '#1F3A73', '#7C5A80', '#D8A2B4', '#1B2340'],
    themeColor: '#F5EFF2',
  },
  {
    id: 'grove',
    label: 'Midnight Grove',
    tagline: 'Dark Green · Moss · Beige · Rosy Brown · Midnight Green · Burgundy · Royal Purple',
    description: 'A seven-colour botanical palette: forest and moss greens, warm beige, rosy brown, midnight green, burgundy and royal purple.',
    swatches: ['#EFE9DA', '#0F3D2E', '#2F5A3C', '#9E5B62', '#123B3B', '#6B2233', '#5B3A8C'],
    themeColor: '#EFE9DA',
  },
  {
    id: 'electric',
    label: 'Electric Burgundy',
    tagline: 'Electric Blue · Burgundy · Porcelain · Brass',
    description: 'Bold and charged: electric-blue authority and deep burgundy over cool porcelain with brass highlights.',
    swatches: ['#EEF2FB', '#1662F2', '#7A1F3D', '#C9963F', '#0E1430'],
    themeColor: '#EEF2FB',
  },
];

export function themeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function nextTheme(id: ThemeId): ThemeId {
  const idx = THEMES.findIndex((t) => t.id === id);
  return THEMES[(idx + 1) % THEMES.length].id;
}

export function applyTheme(id: ThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', themeMeta(id).themeColor);
}
