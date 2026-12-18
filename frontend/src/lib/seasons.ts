import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import { stripTimeFromDate } from '../utilities/dateUtils';
import { degreeDays } from './weather';

/**
 * Heating seasons run 1 July – 30 June (named "2025/26"), so the cut falls in summer, when almost
 * nothing is burnt. All dates here are YYYY-MM-DD strings, which compare correctly as text.
 */
export const SEASON_START_MONTH = 7; // July, 1-based as in the date strings

// Degree days and kg per degree day are left out when more of a period's days than this lack a
// temperature, rather than showing a figure that looks exact but is not
const MAX_MISSING_TEMPERATURE_SHARE = 0.1;

const MS_PER_DAY = 86_400_000;

/** Whole days from a to b (b − a); UTC, so daylight saving time does not shift the count */
export const daysBetween = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_PER_DAY);

/** The date `days` days after (or before) `date` */
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10);

/** The calendar year the season of `date` starts in: 2025 for both 2025-07-01 and 2026-06-30 */
export const seasonStartYear = (date: string): number => {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= SEASON_START_MONTH ? year : year - 1;
};

export const seasonLabel = (startYear: number): string =>
  `${startYear}/${String((startYear + 1) % 100).padStart(2, '0')}`;

export const seasonFrom = (startYear: number) =>
  `${startYear}-${String(SEASON_START_MONTH).padStart(2, '0')}-01`;
export const seasonTo = (startYear: number) => addDays(seasonFrom(startYear + 1), -1);

/** 0 on 1 July. A leap day moves the rest of that season one day on, which no chart will show */
export const dayOfSeason = (date: string): number =>
  daysBetween(seasonFrom(seasonStartYear(date)), date);

export type SeasonSummary = {
  startYear: number;
  label: string; // "2025/26"
  from: string; // the first day with data: 1 July, or the first entry in the first season
  to: string; // the last day with data: 30 June, or today in the running season
  /** Logging started after 1 July, so the season's start is missing */
  startsLate: boolean;
  /** The season has not ended yet */
  running: boolean;
  kg: number;
  /** null when more than 10 % of the days lack a temperature (also when there are none at all) */
  degreeDays: number | null;
  kgPerDegreeDay: number | null;
  meanC: number | null;
};

const dayKey = (e: Entry) => stripTimeFromDate(e.date);

const sumKg = (entries: Entry[], from: string, to: string) =>
  entries.reduce((sum, e) => {
    const day = dayKey(e);
    return day >= from && day <= to ? sum + Number(e.amountKg || 0) : sum;
  }, 0);

type TemperatureSums = { degreeDays: number; meanC: number } | null;

const temperatureSums = (
  temperatures: DailyTemperature[],
  from: string,
  to: string,
): TemperatureSums => {
  const days = daysBetween(from, to) + 1;
  const inPeriod = temperatures.filter(t => t.date >= from && t.date <= to);
  if (days <= 0 || inPeriod.length < days * (1 - MAX_MISSING_TEMPERATURE_SHARE)) {
    return null;
  }
  return {
    degreeDays: inPeriod.reduce((sum, t) => sum + degreeDays(t.meanC), 0),
    meanC: inPeriod.reduce((sum, t) => sum + t.meanC, 0) / inPeriod.length,
  };
};

const perDegreeDay = (kg: number, dd: number | null) => (dd !== null && dd >= 1 ? kg / dd : null);

const firstEntryDate = (entries: Entry[]) =>
  entries.reduce<string | null>((first, e) => {
    const day = dayKey(e);
    return first === null || day < first ? day : first;
  }, null);

/** One row per season, newest first, from the season of the first entry to the running one */
export const summarizeSeasons = (
  entries: Entry[],
  temperatures: DailyTemperature[],
  today: string,
): SeasonSummary[] => {
  const first = firstEntryDate(entries);
  if (first === null) return [];

  const rows: SeasonSummary[] = [];
  for (let year = seasonStartYear(today); year >= seasonStartYear(first); year--) {
    const seasonStart = seasonFrom(year);
    const seasonEnd = seasonTo(year);
    const from = first > seasonStart ? first : seasonStart;
    const to = today < seasonEnd ? today : seasonEnd;
    const kg = sumKg(entries, from, to);
    const temps = temperatureSums(temperatures, from, to);

    rows.push({
      startYear: year,
      label: seasonLabel(year),
      from,
      to,
      startsLate: from > seasonStart,
      running: to < seasonEnd,
      kg,
      degreeDays: temps?.degreeDays ?? null,
      kgPerDegreeDay: perDegreeDay(kg, temps?.degreeDays ?? null),
      meanC: temps?.meanC ?? null,
    });
  }
  return rows;
};

export type SeasonMetric = 'kg' | 'degreeDays';

export type SeasonSeries = {
  startYear: number;
  label: string;
  running: boolean;
  /** x: day of the season (0 = 1 July), y: the running total up to and including that day */
  points: { x: number; y: number }[];
};

/**
 * Running totals per season, for drawing the seasons on top of each other. Kilograms count every day
 * from the first entry (days without an entry add 0); degree days only days with a temperature, so a
 * curve stops at the last one.
 */
export const cumulativeSeries = (
  entries: Entry[],
  temperatures: DailyTemperature[],
  metric: SeasonMetric,
  today: string,
): SeasonSeries[] => {
  const perDay = new Map<string, number>();
  if (metric === 'kg') {
    for (const e of entries) {
      perDay.set(dayKey(e), (perDay.get(dayKey(e)) ?? 0) + Number(e.amountKg || 0));
    }
  } else {
    for (const t of temperatures) {
      perDay.set(t.date, degreeDays(t.meanC));
    }
  }

  return summarizeSeasons(entries, temperatures, today)
    .map(season => {
      const points: { x: number; y: number }[] = [];
      let total = 0;
      for (let day = season.from; day <= season.to; day = addDays(day, 1)) {
        const value = perDay.get(day);
        if (metric === 'degreeDays' && value === undefined) continue;
        total += value ?? 0;
        points.push({ x: dayOfSeason(day), y: total });
      }
      return { startYear: season.startYear, label: season.label, running: season.running, points };
    })
    .filter(series => series.points.length > 0);
};

export type ToDateComparison = {
  current: string; // "2026/27"
  previous: string; // "2025/26"
  /** Up to and including the same day of the season */
  through: string;
  kg: number;
  previousKg: number;
  /** current / previous − 1; null when the previous season had nothing so far */
  kgChange: number | null;
  /** Over the days both seasons have temperatures for (SMHI is a day behind); null without them */
  degreeDays: number | null;
  previousDegreeDays: number | null;
  kgPerDegreeDay: number | null;
  previousKgPerDegreeDay: number | null;
  perDegreeDayChange: number | null;
};

const latest = (dates: string[]): string | null =>
  dates.reduce<string | null>((last, d) => (last === null || d > last ? d : last), null);

const change = (now: number | null, before: number | null) =>
  now !== null && before !== null && before > 0 ? now / before - 1 : null;

/**
 * The running season so far against the previous one up to the same day of the season. "So far" is
 * the last day logged this season, not today: days not logged yet would otherwise count as nothing
 * burnt. Null when there is no previous season with data from its start (e.g. logging began in the
 * middle of it), or nothing is logged this season yet.
 */
export const compareToDate = (
  entries: Entry[],
  temperatures: DailyTemperature[],
  today: string,
): ToDateComparison | null => {
  const first = firstEntryDate(entries);
  if (first === null) return null;

  const year = seasonStartYear(today);
  const previousStart = seasonFrom(year - 1);
  if (first > previousStart) return null;

  const currentStart = seasonFrom(year);
  const lastLogged = latest(entries.map(dayKey).filter(day => day >= currentStart && day <= today));
  if (lastLogged === null) return null;

  const day = dayOfSeason(lastLogged);
  const previousThrough = addDays(previousStart, day);
  const kg = sumKg(entries, currentStart, lastLogged);
  const previousKg = sumKg(entries, previousStart, previousThrough);

  // Kilograms per degree day over the same stretch for both seasons: up to the last day logged that
  // also has a temperature (SMHI is a day behind)
  const lastTemperature = latest(
    temperatures.map(t => t.date).filter(date => date >= currentStart && date <= lastLogged),
  );
  let degree: TemperatureSums = null;
  let previousDegree: TemperatureSums = null;
  let kgForDegree = 0;
  let previousKgForDegree = 0;
  if (lastTemperature !== null) {
    const tempDay = dayOfSeason(lastTemperature);
    degree = temperatureSums(temperatures, currentStart, lastTemperature);
    previousDegree = temperatureSums(temperatures, previousStart, addDays(previousStart, tempDay));
    kgForDegree = sumKg(entries, currentStart, lastTemperature);
    previousKgForDegree = sumKg(entries, previousStart, addDays(previousStart, tempDay));
  }
  const kgPerDegreeDay = perDegreeDay(kgForDegree, degree?.degreeDays ?? null);
  const previousKgPerDegreeDay = perDegreeDay(
    previousKgForDegree,
    previousDegree?.degreeDays ?? null,
  );

  return {
    current: seasonLabel(year),
    previous: seasonLabel(year - 1),
    through: previousThrough,
    kg,
    previousKg,
    kgChange: change(kg, previousKg),
    degreeDays: degree?.degreeDays ?? null,
    previousDegreeDays: previousDegree?.degreeDays ?? null,
    kgPerDegreeDay,
    previousKgPerDegreeDay,
    perDegreeDayChange: change(kgPerDegreeDay, previousKgPerDegreeDay),
  };
};
