import { describe, expect, it } from 'vitest';
import { parsePlace, placeHash } from './navigation';

describe('parsePlace', () => {
  it('reads the tab and the section under Mer', () => {
    expect(parsePlace('#/statistik')).toEqual({ tab: 'statistik', section: null });
    expect(parsePlace('#/mer')).toEqual({ tab: 'mer', section: null });
    expect(parsePlace('#/mer/lager')).toEqual({ tab: 'mer', section: 'lager' });
    expect(parsePlace('#/integritet')).toEqual({ tab: 'integritet', section: null });
  });

  it('falls back to Idag, and ignores unknown sections', () => {
    expect(parsePlace('')).toEqual({ tab: 'idag', section: null });
    expect(parsePlace('#/okand')).toEqual({ tab: 'idag', section: null });
    expect(parsePlace('#/mer/okand')).toEqual({ tab: 'mer', section: null });
    expect(parsePlace('#/statistik/lager')).toEqual({ tab: 'statistik', section: null });
  });

  it('round-trips through the hash', () => {
    for (const hash of ['', '#/statistik', '#/mer', '#/mer/historik', '#/integritet']) {
      expect(placeHash(parsePlace(hash))).toBe(hash);
    }
  });
});
