import { describe, expect, it } from 'vitest';
import {
  energySignature,
  expectedKgPerDay,
  fitSignature,
  mergeEmptyWeeks,
  mondayOf,
  seasonFits,
  weeklyPoints,
  WeekPoint,
} from './energySignature';
import { addDays } from './seasons';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';

// A year of mean temperatures, from about −5 °C in January to 20 °C in July
const seasonalC = (date: string) => {
  const day = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse('2020-01-15T00:00:00Z')) / 86_400_000,
  );
  return 7.5 - 12.5 * Math.cos((2 * Math.PI * day) / 365);
};

// Small deterministic noise, so the fit is not exact
const noise = (i: number) => ((i * 7919) % 13) / 13 - 0.5;

/** Daily entries and temperatures for a house with a known signature */
const house = (from: string, to: string, base: number, slope: number, breakpoint: number) => {
  const entries: Entry[] = [];
  const temperatures: DailyTemperature[] = [];
  let i = 0;
  for (let d = from; d <= to; d = addDays(d, 1), i++) {
    const meanC = seasonalC(d);
    temperatures.push({ date: d, meanC });
    entries.push({ date: d, amountKg: base + slope * Math.max(0, breakpoint - meanC) + noise(i) });
  }
  return { entries, temperatures };
};

const point = (meanC: number, kgPerDay: number, season = 2024): WeekPoint => ({
  monday: '2025-01-06',
  isoWeek: 2,
  weeks: 1,
  emptyWeeks: 0,
  lastIsoWeek: 2,
  season,
  meanC,
  kgPerDay,
});

describe('mondayOf', () => {
  it('finds the Monday of the ISO week', () => {
    expect(mondayOf('2026-12-18')).toBe('2026-12-14'); // Friday
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(mondayOf('2027-01-01')).toBe('2026-12-28'); // across the new year
  });
});

describe('weeklyPoints', () => {
  it('takes whole weeks from the first entry to the last day logged, per day', () => {
    // Wednesday 2025-01-01 to Sunday 2025-01-19: the first week is not whole
    const entries: Entry[] = [];
    for (let d = '2025-01-01'; d <= '2025-01-19'; d = addDays(d, 1))
      entries.push({ date: d, amountKg: 14 });
    const temperatures = entries.map(e => ({ date: e.date, meanC: 2 }));

    const points = weeklyPoints(entries, temperatures);

    expect(points.map(p => p.monday)).toEqual(['2025-01-06', '2025-01-13']);
    expect(points[0]).toMatchObject({ isoWeek: 2, season: 2024, meanC: 2, kgPerDay: 14 });
  });

  it('leaves out weeks with a temperature for fewer than six days', () => {
    const entries = [
      { date: '2025-01-06', amountKg: 70 },
      { date: '2025-01-19', amountKg: 0 },
    ];
    const temperatures = [0, 1, 2, 3, 4].map(i => ({ date: addDays('2025-01-06', i), meanC: 0 }));

    expect(weeklyPoints(entries, temperatures)).toEqual([]);
  });
});

describe('mergeEmptyWeeks', () => {
  const week = (monday: string, kgPerDay: number, meanC = 0): WeekPoint => ({
    monday,
    isoWeek: 0,
    weeks: 1,
    emptyWeeks: kgPerDay === 0 && meanC < 10 ? 1 : 0,
    lastIsoWeek: 0,
    season: 2024,
    meanC,
    kgPerDay,
  });

  it('joins runs that share a neighbour, and leaves mild empty weeks alone', () => {
    const points = [
      week('2025-01-06', 40),
      week('2025-01-13', 0),
      week('2025-01-20', 20),
      week('2025-01-27', 0),
      week('2025-02-03', 20),
      week('2025-02-10', 30),
      week('2025-02-17', 0, 12), // mild: the base load can be nothing
    ];

    const { points: merged, merged: count } = mergeEmptyWeeks(points);

    expect(count).toBe(2);
    expect(merged.map(p => [p.monday, p.weeks])).toEqual([
      ['2025-01-06', 5],
      ['2025-02-10', 1],
      ['2025-02-17', 1],
    ]);
    expect(merged[0].kgPerDay).toBe(16);
    expect(merged.map(p => p.emptyWeeks)).toEqual([2, 0, 0]);
  });

  it('does not reach across a gap in the weeks', () => {
    const points = [week('2025-01-06', 40), week('2025-01-20', 0), week('2025-01-27', 10)];

    expect(mergeEmptyWeeks(points).points.map(p => [p.monday, p.weeks])).toEqual([
      ['2025-01-06', 1],
      ['2025-01-20', 2],
    ]);
  });
});

describe('fitSignature', () => {
  it('finds a known house again', () => {
    const { entries, temperatures } = house('2022-07-04', '2025-06-29', 0.5, 2, 14);

    const fit = fitSignature(weeklyPoints(entries, temperatures))!;

    expect(fit.breakpoint).toBeCloseTo(14, 0);
    expect(fit.slope).toBeCloseTo(2, 1);
    expect(fit.base).toBeCloseTo(0.5, 0);
    expect(fit.r2).toBeGreaterThan(0.95);
  });

  it('needs enough weeks and a spread in temperature', () => {
    const few = Array.from({ length: 19 }, (_, i) => point(i - 5, 30 - i));
    const narrow = Array.from({ length: 30 }, (_, i) => point(i / 5, 20));

    expect(fitSignature(few)).toBeNull();
    expect(fitSignature(narrow)).toBeNull();
  });

  it('gives nothing when consumption does not rise in the cold', () => {
    const backwards = Array.from({ length: 30 }, (_, i) => point(i - 10, i));

    expect(fitSignature(backwards)).toBeNull();
  });

  it('expects the base load above the breakpoint', () => {
    const fit = { base: 1, slope: 2, breakpoint: 15, r2: 1, weeks: 30 };

    expect(expectedKgPerDay(fit, 20)).toBe(1);
    expect(expectedKgPerDay(fit, 5)).toBe(21);
  });
});

describe('seasonFits', () => {
  it('compares the seasons at 0 °C with the breakpoint held', () => {
    const a = house('2023-07-03', '2024-06-30', 0.5, 2, 14);
    const b = house('2024-07-01', '2025-06-29', 0.5, 1.8, 14); // 10 % less per degree
    const points = weeklyPoints(
      [...a.entries, ...b.entries],
      [...a.temperatures, ...b.temperatures],
    );

    const fits = seasonFits(points, 14);

    expect(fits.map(f => f.label)).toEqual(['2023/24', '2024/25']);
    expect(fits[0].atReference).toBeCloseTo(28.5, 0);
    expect(fits[1].atReference).toBeCloseTo(25.7, 0);
    expect(fits[0].change).toBeNull();
    expect(fits[1].change).toBeCloseTo(-0.1, 1);
  });
});

describe('energySignature', () => {
  const { entries, temperatures } = house('2021-07-05', '2025-12-14', 0.5, 2, 14);

  it('fits the latest two whole seasons by default', () => {
    const signature = energySignature(entries, temperatures, 'recent', '2025-12-15')!;

    expect(signature.fittedOn).toEqual(['2024/25', '2023/24']);
    expect(signature.fit.weeks).toBeLessThan(signature.points.length);
  });

  it('fits every week for all seasons', () => {
    const signature = energySignature(entries, temperatures, 'all', '2025-12-15')!;

    expect(signature.fittedOn).toEqual([]);
    expect(signature.fit.weeks).toBe(signature.points.reduce((a, p) => a + p.weeks, 0));
  });

  it('merges cold weeks without pellets with the weeks around them', () => {
    // Three winter weeks (Monday 2023-01-09 to Sunday 2023-01-29) filled up on the Sunday before
    const ahead = entries
      .filter(e => e.date >= '2023-01-09' && e.date <= '2023-01-29')
      .reduce((a, e) => a + e.amountKg, 0);
    const prefilled = entries
      .filter(e => e.date < '2023-01-09' || e.date > '2023-01-29')
      .map(e => (e.date === '2023-01-08' ? { ...e, amountKg: e.amountKg + ahead } : e));

    const signature = energySignature(prefilled, temperatures, 'all', '2025-12-15')!;

    expect(signature.emptyColdWeeks).toBe(3);
    // Season 2022/23 is not among the latest two whole seasons
    expect(energySignature(prefilled, temperatures, 'recent', '2025-12-15')!.emptyColdWeeks).toBe(
      0,
    );
    const block = signature.points.find(p => p.monday === '2023-01-02')!;
    expect(block).toMatchObject({ weeks: 5, isoWeek: 1, lastIsoWeek: 5 });
    expect(block.kgPerDay).toBeCloseTo(expectedKgPerDay(signature.fit, block.meanC), -1);
    expect(signature.fit.slope).toBeCloseTo(2, 1);
  });

  it('gives nothing without temperatures', () => {
    expect(energySignature(entries, [], 'recent', '2025-12-15')).toBeNull();
  });
});
