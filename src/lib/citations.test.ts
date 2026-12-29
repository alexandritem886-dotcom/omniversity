import { describe, expect, it } from 'vitest';
import type { Entry } from '../types';
import { formatCitation, inTextCitation } from './citations';

function ref(data: Record<string, unknown>, title = 'The Art of Diplomacy'): Entry {
  return {
    id: 'r1',
    unitId: null,
    collectionId: 'references',
    type: 'reference',
    title,
    summary: '',
    content: '',
    tags: [],
    status: '',
    rating: 0,
    progress: 0,
    url: '',
    data,
    createdAt: '',
    updatedAt: '',
  };
}

describe('citations', () => {
  it('formats a single author in each style', () => {
    const entry = ref({ authors: 'Amara Okafor', year: '2021', source: 'Lagos University Press', doiOrUrl: 'https://doi.org/10.1000/xyz' });
    expect(formatCitation(entry, 'apa')).toBe('Okafor, A. (2021). The Art of Diplomacy. Lagos University Press. https://doi.org/10.1000/xyz');
    expect(formatCitation(entry, 'mla')).toBe('Okafor, Amara. The Art of Diplomacy. Lagos University Press, 2021. https://doi.org/10.1000/xyz');
    expect(formatCitation(entry, 'chicago')).toBe('Okafor, Amara. The Art of Diplomacy. Lagos University Press, 2021. https://doi.org/10.1000/xyz');
  });

  it('handles two and three authors', () => {
    const two = ref({ authors: 'Amara Okafor; Tunde Bello', year: '2020', source: 'Journal of World Affairs' });
    expect(formatCitation(two, 'apa')).toBe('Okafor, A., & Bello, T. (2020). The Art of Diplomacy. Journal of World Affairs.');
    expect(formatCitation(two, 'mla')).toBe('Okafor, Amara, and Tunde Bello. The Art of Diplomacy. Journal of World Affairs, 2020.');
    const three = ref({ authors: 'Amara Okafor; Tunde Bello; Zainab Musa', year: '2019' });
    expect(formatCitation(three, 'apa')).toBe('Okafor, A., Bello, T., & Musa, Z. (2019). The Art of Diplomacy.');
    expect(formatCitation(three, 'mla')).toContain('Okafor, Amara, et al.');
  });

  it('falls back when metadata is missing', () => {
    const bare = ref({}, 'Untitled Notes');
    expect(formatCitation(bare, 'apa')).toBe('(n.d.). Untitled Notes.');
    expect(formatCitation(bare, 'mla')).toBe('Untitled Notes. n.d.');
  });

  it('produces in-text citations', () => {
    const one = ref({ authors: 'Amara Okafor', year: '2021' });
    expect(inTextCitation(one, 'apa')).toBe('(Okafor, 2021)');
    const two = ref({ authors: 'Amara Okafor; Tunde Bello', year: '2020' });
    expect(inTextCitation(two, 'apa')).toBe('(Okafor & Bello, 2020)');
    const three = ref({ authors: 'Amara Okafor; Tunde Bello; Zainab Musa', year: '2019' });
    expect(inTextCitation(three, 'apa')).toBe('(Okafor et al., 2019)');
    expect(inTextCitation(three, 'mla')).toBe('(Okafor et al.)');
    expect(inTextCitation(ref({}, 'Anonymous'), 'apa')).toBe('(Anonymous, n.d.)');
  });
});
