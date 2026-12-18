import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import { stripTimeFromDate } from '../utilities/dateUtils';
import { SeasonSummary, addDays, seasonLabel, seasonStartYear, summarizeSeasons } from './seasons';

/**
 * The house's energy signature: consumption per day against the outdoor temperature, fitted as
 *
 *   kg per day = base + slope × max(0, breakpoint − mean temperature)
 *
 * Below the breakpoint the house needs heat, and needs `slope` kg more per day for every degree
 * colder; above it only the base load is burnt (hot water, losses). Fitted on whole ISO weeks,
 * since sacks are logged when they go into the boiler, not when they burn. Dates are YYYY-MM-DD.
 */

/** Breakpoints tried, in °C */
export const BREAKPOINT_MIN = 8;
export const BREAKPOINT_MAX = 20;
const BREAKPOINT_STEP = 0.5;

/** A fit needs at least this many weeks spread over at least this many degrees */
export const MIN_WEEKS = 20;
export const MIN_SPREAD_C = 10;
/** Per season (with the breakpoint fixed) a little less is enough */
const MIN_SEASON_WEEKS = 8;
const MIN_SEASON_SPREAD_C = 5;

/** A week needs a temperature for at least this many of its days */
const MIN_DAYS_WITH_TEMPERATURE = 6;

/**
 * A week with no pellets while it was colder than this was most likely burnt from a fill logged
 * the week before (filled up before a trip) or after (the hopper lasted). Such weeks are merged
 * with the weeks on either side; a boiler that really stood still is rare enough to live with
 */
export const EMPTY_WEEK_BELOW_C = 10;

/** Below this share of the variation explained, the fit is called uncertain */
export const CONFIDENT_R2 = 0.7;

/** The latest whole seasons the house model is fitted on, by default */
export const RECENT_SEASONS = 2;

export type WeekPoint = {
  monday: string; // of the first week
  isoWeek: number; // of the first week
  weeks: number; // 1, or more when empty weeks are merged with their neighbours
  emptyWeeks: number; // cold weeks without pellets in it (see EMPTY_WEEK_BELOW_C)
  lastIsoWeek: number;
  season: number; // start year of the heating season the week's Thursday is in
  meanC: number;
  kgPerDay: number;
};

export type Fit = {
  base: number; // kg per day
  slope: number; // kg per day per degree below the breakpoint
  breakpoint: number; // °C
  r2: number; // share of the variation explained, 0–1
  weeks: number;
};

/** Monday of the ISO week of `date` */
export const mondayOf = (date: string): string => {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
};

/** ISO week number: the week of the year its Thursday is in */
const isoWeek = (monday: string): number => {
  const thursday = addDays(monday, 3);
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  const dayOfYear = Math.round(
    (Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${jan1}T00:00:00Z`)) / 86_400_000,
  );
  return Math.floor(dayOfYear / 7) + 1;
};

/**
 * One point per whole ISO week from the first entry to the last day logged: kilograms per day and
 * the mean temperature. Weeks with a temperature for fewer than six days are left out, and so is
 * the week of the first entry and of the last day logged unless they are whole.
 */
export const weeklyPoints = (entries: Entry[], temperatures: DailyTemperature[]): WeekPoint[] => {
  if (entries.length === 0) return [];

  const kgByDay = new Map<string, number>();
  let first: string | null = null;
  let last: string | null = null;
  for (const e of entries) {
    const day = stripTimeFromDate(e.date);
    kgByDay.set(day, (kgByDay.get(day) ?? 0) + Number(e.amountKg || 0));
    if (first === null || day < first) first = day;
    if (last === null || day > last) last = day;
  }
  const tempByDay = new Map(temperatures.map(t => [t.date, t.meanC]));

  const points: WeekPoint[] = [];
  // From the first whole week: a week starting before the first entry would count days before
  // logging began as nothing burnt
  let monday = mondayOf(first!);
  if (monday < first!) monday = addDays(monday, 7);
  for (; addDays(monday, 6) <= last!; monday = addDays(monday, 7)) {
    let kg = 0;
    let tempSum = 0;
    let tempDays = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDays(monday, i);
      kg += kgByDay.get(day) ?? 0;
      const t = tempByDay.get(day);
      if (t !== undefined) {
        tempSum += t;
        tempDays++;
      }
    }
    if (tempDays < MIN_DAYS_WITH_TEMPERATURE) continue;
    points.push({
      monday,
      isoWeek: isoWeek(monday),
      weeks: 1,
      emptyWeeks: kg === 0 && tempSum / tempDays < EMPTY_WEEK_BELOW_C ? 1 : 0,
      lastIsoWeek: isoWeek(monday),
      season: seasonStartYear(addDays(monday, 3)),
      meanC: tempSum / tempDays,
      kgPerDay: kg / 7,
    });
  }
  return points;
};

/**
 * Merges every run of empty cold weeks with the week before and after it (when they follow on
 * directly) into one point: total kilograms per day and mean temperature over the block.
 */
export const mergeEmptyWeeks = (points: WeekPoint[]): { points: WeekPoint[]; merged: number } => {
  const isEmptyCold = (p: WeekPoint) => p.kgPerDay === 0 && p.meanC < EMPTY_WEEK_BELOW_C;
  const follows = (a: WeekPoint, b: WeekPoint) => addDays(a.monday, 7 * a.weeks) === b.monday;

  // [from, to] index blocks, the empty run widened by one neighbour on each side
  const blocks: [number, number][] = [];
  let merged = 0;
  for (let i = 0; i < points.length; i++) {
    if (!isEmptyCold(points[i])) continue;
    let j = i;
    while (j + 1 < points.length && isEmptyCold(points[j + 1]) && follows(points[j], points[j + 1]))
      j++;
    merged += j - i + 1;
    const from = i > 0 && follows(points[i - 1], points[i]) ? i - 1 : i;
    const to = j + 1 < points.length && follows(points[j], points[j + 1]) ? j + 1 : j;
    const last = blocks[blocks.length - 1];
    if (last && from <= last[1]) last[1] = to;
    else blocks.push([from, to]);
    i = j;
  }

  const result: WeekPoint[] = [];
  let next = 0;
  for (const [from, to] of blocks) {
    result.push(...points.slice(next, from));
    const block = points.slice(from, to + 1);
    const days = block.reduce((a, p) => a + 7 * p.weeks, 0);
    result.push({
      ...block[0],
      weeks: block.reduce((a, p) => a + p.weeks, 0),
      emptyWeeks: block.reduce((a, p) => a + p.emptyWeeks, 0),
      lastIsoWeek: block[block.length - 1].lastIsoWeek,
      meanC: block.reduce((a, p) => a + p.meanC * 7 * p.weeks, 0) / days,
      kgPerDay: block.reduce((a, p) => a + p.kgPerDay * 7 * p.weeks, 0) / days,
    });
    next = to + 1;
  }
  result.push(...points.slice(next));
  return { points: result, merged };
};

const spread = (points: WeekPoint[]) => {
  const temps = points.map(p => p.meanC);
  return Math.max(...temps) - Math.min(...temps);
};

/** Least squares with the breakpoint given; null when the slope is not positive */
const fitAt = (points: WeekPoint[], breakpoint: number): Fit | null => {
  const n = points.length;
  const xs = points.map(p => Math.max(0, breakpoint - p.meanC));
  const ys = points.map(p => p.kgPerDay);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - meanX) ** 2;
    sxy += (xs[i] - meanX) * (ys[i] - meanY);
    syy += (ys[i] - meanY) ** 2;
  }
  if (sxx === 0) return null;

  let slope = sxy / sxx;
  let base = meanY - slope * meanX;
  // No negative base load: refit through the origin
  if (base < 0) {
    const sxx0 = xs.reduce((a, x) => a + x * x, 0);
    slope = xs.reduce((a, x, i) => a + x * ys[i], 0) / sxx0;
    base = 0;
  }
  if (!(slope > 0)) return null;

  const sse = ys.reduce((a, y, i) => a + (y - base - slope * xs[i]) ** 2, 0);
  return {
    base,
    slope,
    breakpoint,
    r2: syy > 0 ? 1 - sse / syy : 0,
    weeks: points.reduce((a, p) => a + p.weeks, 0),
  };
};

/** The best breakpoint between 8 and 20 °C; null with too few weeks or too little spread */
export const fitSignature = (points: WeekPoint[]): Fit | null => {
  if (points.length < MIN_WEEKS || spread(points) < MIN_SPREAD_C) return null;

  let best: Fit | null = null;
  for (let bp = BREAKPOINT_MIN; bp <= BREAKPOINT_MAX + 1e-9; bp += BREAKPOINT_STEP) {
    const fit = fitAt(points, bp);
    if (fit && (best === null || fit.r2 > best.r2)) best = fit;
  }
  return best;
};

/** kg per day the fit expects at a mean temperature */
export const expectedKgPerDay = (fit: Fit, meanC: number) =>
  fit.base + fit.slope * Math.max(0, fit.breakpoint - meanC);

/** The seasons are compared at this outdoor temperature */
export const REFERENCE_C = 0;

export type SeasonFit = {
  season: number;
  label: string;
  base: number;
  slope: number;
  weeks: number;
  /**
   * kg per day the season's fit expects at 0 °C. Base and slope trade off against each other within
   * one season (few warm weeks), so this, which uses both, compares seasons more steadily
   */
  atReference: number;
  /** atReference against the season before it in the list; null for the first one */
  change: number | null;
};

/**
 * Base load and slope per season with the breakpoint held fixed, so the slopes compare directly.
 * Oldest first; seasons with too few weeks are left out.
 */
export const seasonFits = (points: WeekPoint[], breakpoint: number): SeasonFit[] => {
  const bySeason = new Map<number, WeekPoint[]>();
  for (const p of points) bySeason.set(p.season, [...(bySeason.get(p.season) ?? []), p]);

  const fits: SeasonFit[] = [];
  for (const season of [...bySeason.keys()].sort()) {
    const seasonPoints = bySeason.get(season)!;
    if (seasonPoints.length < MIN_SEASON_WEEKS || spread(seasonPoints) < MIN_SEASON_SPREAD_C) {
      continue;
    }
    const fit = fitAt(seasonPoints, breakpoint);
    if (!fit) continue;
    const previous = fits[fits.length - 1];
    const atReference = expectedKgPerDay(fit, REFERENCE_C);
    fits.push({
      season,
      label: seasonLabel(season),
      base: fit.base,
      slope: fit.slope,
      weeks: fit.weeks,
      atReference,
      change: previous ? atReference / previous.atReference - 1 : null,
    });
  }
  return fits;
};

export type SignatureScope = 'recent' | 'all';

export type Signature = {
  points: WeekPoint[]; // every point, for the chart
  /** Cold weeks without pellets in the weeks fitted on, merged with their neighbours */
  emptyColdWeeks: number;
  fit: Fit;
  fittedOn: string[]; // labels of the seasons the fit uses, newest first; empty = all
  seasons: SeasonFit[];
};

/**
 * The signature from the latest two whole seasons ('recent', how the house is now), or from every
 * week ('all'). 'recent' falls back to every week when there are no whole seasons. Null without
 * enough weeks.
 */
export const energySignature = (
  entries: Entry[],
  temperatures: DailyTemperature[],
  scope: SignatureScope,
  today: string,
): Signature | null => {
  const { points } = mergeEmptyWeeks(weeklyPoints(entries, temperatures));

  let used = points;
  let fittedOn: string[] = [];
  if (scope === 'recent') {
    const whole = summarizeSeasons(entries, temperatures, today)
      .filter((s: SeasonSummary) => !s.running && !s.startsLate && s.degreeDays !== null)
      .slice(0, RECENT_SEASONS);
    const recent = points.filter(p => whole.some(s => s.startYear === p.season));
    if (recent.length >= MIN_WEEKS) {
      used = recent;
      fittedOn = whole.map(s => s.label);
    }
  }

  const fit = fitSignature(used);
  if (!fit) return null;
  return {
    points,
    emptyColdWeeks: used.reduce((a, p) => a + p.emptyWeeks, 0),
    fit,
    fittedOn,
    seasons: seasonFits(points, fit.breakpoint),
  };
};
