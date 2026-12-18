import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareToDate,
  cumulativeSeries,
  dayOfSeason,
  seasonLabel,
  seasonStartYear,
  summarizeSeasons,
} from './seasons';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';

const entry = (date: string, amountKg: number): Entry => ({ date, amountKg });

/** One temperature per day from `from` through `to` */
const temps = (from: string, to: string, meanC: number): DailyTemperature[] => {
  const result: DailyTemperature[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) result.push({ date: d, meanC });
  return result;
};

describe('season boundaries', () => {
  it('starts a season on 1 July', () => {
    expect(seasonStartYear('2025-06-30')).toBe(2024);
    expect(seasonStartYear('2025-07-01')).toBe(2025);
    expect(seasonStartYear('2026-01-15')).toBe(2025);
  });

  it('names a season after both years', () => {
    expect(seasonLabel(2025)).toBe('2025/26');
    expect(seasonLabel(2099)).toBe('2099/00');
  });

  it('counts days from 1 July, across daylight saving time and the new year', () => {
    expect(dayOfSeason('2025-07-01')).toBe(0);
    expect(dayOfSeason('2025-10-27')).toBe(118); // the day after the clocks go back
    expect(dayOfSeason('2026-01-01')).toBe(184);
    expect(dayOfSeason('2026-06-30')).toBe(364);
  });
});

describe('summarizeSeasons', () => {
  it('gives nothing without entries', () => {
    expect(summarizeSeasons([], [], '2026-01-10')).toEqual([]);
  });

  it('lists seasons newest first, marks a late start and the running season', () => {
    const entries = [
      entry('2024-09-02', 32), // first entry: the 2024/25 season starts late
      entry('2025-06-30', 16),
      entry('2025-07-01', 48), // first day of 2025/26
      entry('2026-01-10', 16),
      entry('2026-01-11', 999), // after "today": not counted
    ];

    const rows = summarizeSeasons(entries, [], '2026-01-10');

    expect(rows.map(r => r.label)).toEqual(['2025/26', '2024/25']);
    expect(rows[0]).toMatchObject({
      from: '2025-07-01',
      to: '2026-01-10',
      kg: 64,
      startsLate: false,
      running: true,
      degreeDays: null,
    });
    expect(rows[1]).toMatchObject({
      from: '2024-09-02',
      to: '2025-06-30',
      kg: 48,
      startsLate: true,
      running: false,
    });
  });

  it('computes degree days, kg per degree day and the mean temperature', () => {
    const entries = [entry('2025-07-01', 100), entry('2026-01-01', 100)];
    // 7 °C every day: 10 degree days per day (base 17 °C)
    const rows = summarizeSeasons(entries, temps('2025-07-01', '2026-06-30', 7), '2026-08-01');

    const season = rows.find(r => r.label === '2025/26')!;
    expect(season.degreeDays).toBe(3650);
    expect(season.kgPerDegreeDay).toBeCloseTo(200 / 3650);
    expect(season.meanC).toBe(7);
  });

  it('leaves out degree days when more than 10 % of the days lack a temperature', () => {
    const entries = [entry('2025-07-01', 100)];
    // 40 of 100 days, 1 July – 8 Oct
    const rows = summarizeSeasons(entries, temps('2025-07-01', '2025-08-09', 7), '2025-10-08');

    expect(rows[0]).toMatchObject({ degreeDays: null, kgPerDegreeDay: null, meanC: null });
  });
});

describe('cumulativeSeries', () => {
  it('adds up kilograms day by day, from the first entry to today', () => {
    const entries = [entry('2025-07-02', 16), entry('2025-07-04', 32)];

    const [series] = cumulativeSeries(entries, [], 'kg', '2025-07-05');

    expect(series.label).toBe('2025/26');
    expect(series.running).toBe(true);
    expect(series.points).toEqual([
      { x: 1, y: 16 },
      { x: 2, y: 16 },
      { x: 3, y: 48 },
      { x: 4, y: 48 },
    ]);
  });

  it('adds up degree days only on days with a temperature', () => {
    const entries = [entry('2025-07-01', 16)];
    const temperatures = [
      { date: '2025-07-01', meanC: 15 },
      { date: '2025-07-03', meanC: 20 },
    ];

    const [series] = cumulativeSeries(entries, temperatures, 'degreeDays', '2025-07-04');

    expect(series.points).toEqual([
      { x: 0, y: 2 },
      { x: 2, y: 2 },
    ]);
  });
});

describe('compareToDate', () => {
  it('compares with the previous season up to the same day of the season', () => {
    const entries = [
      entry('2024-07-01', 10), // logging started at the start of 2024/25
      entry('2024-07-10', 100), // previous season, day 9
      entry('2024-07-20', 500), // previous season, after the same day: not counted
      entry('2025-07-05', 120), // running season, day 4
      entry('2025-07-10', 20), // running season, day 9: the last day logged
    ];
    const temperatures = [
      ...temps('2024-07-01', '2024-07-10', 7),
      ...temps('2025-07-01', '2025-07-09', 12), // SMHI a day behind: nothing for 10 July yet
    ];

    const result = compareToDate(entries, temperatures, '2025-07-10');

    expect(result).toMatchObject({
      current: '2025/26',
      previous: '2024/25',
      through: '2024-07-10',
      kg: 140,
      previousKg: 110,
      degreeDays: 45, // 9 days × 5
      previousDegreeDays: 90, // the same 9 days × 10
    });
    expect(result!.kgChange).toBeCloseTo(140 / 110 - 1);
    expect(result!.kgPerDegreeDay).toBeCloseTo(120 / 45);
    // Up to 9 July only: the 100 kg on 10 July is outside the stretch with temperatures
    expect(result!.previousKgPerDegreeDay).toBeCloseTo(10 / 90);
  });

  it('stops at the last day logged this season, not today', () => {
    const entries = [
      entry('2024-07-01', 10),
      entry('2024-07-05', 20),
      entry('2024-07-20', 500), // same day of the season as "today", but after the last day logged
      entry('2025-07-05', 16),
    ];

    const result = compareToDate(entries, [], '2025-07-20');

    expect(result).toMatchObject({ through: '2024-07-05', kg: 16, previousKg: 30 });
  });

  it('gives nothing before anything is logged this season', () => {
    const entries = [entry('2024-07-01', 16)];

    expect(compareToDate(entries, [], '2025-07-02')).toBeNull();
  });

  it('gives nothing when logging started after the previous season began', () => {
    const entries = [entry('2024-09-02', 16), entry('2025-08-01', 16)];

    expect(compareToDate(entries, [], '2025-08-01')).toBeNull();
  });

  it('has no change in percent when the previous season had nothing so far', () => {
    const entries = [entry('2024-07-01', 0), entry('2025-07-02', 16)];

    expect(compareToDate(entries, [], '2025-07-02')!.kgChange).toBeNull();
  });
});
