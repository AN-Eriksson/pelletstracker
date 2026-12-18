import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import { stripTimeFromDate } from '../utilities/dateUtils';
import { PALLET_KG } from './units';
import {
  SeasonSummary,
  addDays,
  dayOfSeason,
  daysBetween,
  seasonFrom,
  seasonStartYear,
  seasonTo,
  summarizeSeasons,
} from './seasons';
import { degreeDays } from './weather';

/**
 * How much pellets to order now to last until a given date, from the user's own seasons:
 * consumption = base load (hot water, losses; kg per day all year) + kg per degree day, with the
 * degree days of an average season (and of the coldest one) from the user's weather history.
 * All dates are YYYY-MM-DD strings.
 */

/** Kilograms per day and per degree day are taken from this many of the latest whole seasons */
export const RATE_SEASONS = 2;

// Bulk is ordered in whole 100 kg
const BULK_STEP_KG = 100;

// "Lasts until" stops looking this far ahead
const MAX_LASTS_DAYS = 3 * 366;

// Days in a season by day of the season; index 365 is 30 June after a leap day
const CURVE_DAYS = 366;

export type Horizon = 'season' | 'nextSeason';
export type OrderUnit = 'pallets' | 'bulk';

export type HouseModel = {
  /** Burnt every day whatever the weather: the average per day in July of the seasons used */
  baseKgPerDay: number;
  /** On top of the base load, per degree day */
  kgPerDegreeDay: number;
  /** The seasons the model is computed from, newest first, e.g. ["2025/26", "2024/25"] */
  from: string[];
};

export type DegreeDayCurves = {
  /** Degree days per day of the season, averaged over the whole seasons with temperatures */
  normal: number[];
  /** The same for the coldest of those seasons (most degree days in all) */
  cold: number[];
  coldSeason: string;
  seasons: number; // how many seasons the normal curve averages
};

/** A season with data for every day and temperatures for (almost) every day */
const isWhole = (s: SeasonSummary) => !s.running && !s.startsLate && s.degreeDays !== null;

const kgBetween = (entries: Entry[], from: string, to: string) =>
  entries.reduce((sum, e) => {
    const day = stripTimeFromDate(e.date);
    return day >= from && day <= to ? sum + Number(e.amountKg || 0) : sum;
  }, 0);

/**
 * Base load and kg per degree day from the latest whole seasons. The base load is July's average
 * per day (no heating in July); the rest of the season's consumption is put on its degree days.
 * Null without a whole season.
 */
export const houseModel = (entries: Entry[], seasons: SeasonSummary[]): HouseModel | null => {
  const used = seasons.filter(isWhole).slice(0, RATE_SEASONS);
  if (used.length === 0) return null;

  const bases: number[] = [];
  const rates: number[] = [];
  for (const season of used) {
    const julyEnd = addDays(seasonFrom(season.startYear), 30);
    const days = daysBetween(season.from, season.to) + 1;
    const seasonBase = kgBetween(entries, season.from, julyEnd) / 31;
    const heatingKg = season.kg - seasonBase * days;
    const dd = season.degreeDays ?? 0;
    // A July with more than the season can carry (e.g. a sack-heavy month) is not a base load
    if (heatingKg > 0 && dd >= 1) {
      bases.push(seasonBase);
      rates.push(heatingKg / dd);
    } else {
      bases.push(0);
      rates.push(dd >= 1 ? season.kg / dd : 0);
    }
  }
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  return {
    baseKgPerDay: mean(bases),
    kgPerDegreeDay: mean(rates),
    from: used.map(s => s.label),
  };
};

/**
 * Degree days per day of the season for an average and for the coldest of the whole seasons.
 * Days without a temperature in any season take the day before's value.
 */
export const degreeDayCurves = (
  temperatures: DailyTemperature[],
  seasons: SeasonSummary[],
): DegreeDayCurves | null => {
  const whole = seasons.filter(isWhole);
  if (whole.length === 0) return null;

  const byDate = new Map(temperatures.map(t => [t.date, degreeDays(t.meanC)]));
  const perSeason = whole.map(season => {
    const values: (number | undefined)[] = new Array(CURVE_DAYS).fill(undefined);
    for (let day = season.from; day <= season.to; day = addDays(day, 1)) {
      values[dayOfSeason(day)] = byDate.get(day);
    }
    return values;
  });

  const normal: number[] = [];
  for (let i = 0; i < CURVE_DAYS; i++) {
    const known = perSeason.map(v => v[i]).filter((v): v is number => v !== undefined);
    normal.push(
      known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : (normal[i - 1] ?? 0),
    );
  }

  const coldIndex = whole.reduce(
    (best, s, i) => ((s.degreeDays ?? 0) > (whole[best].degreeDays ?? 0) ? i : best),
    0,
  );
  const cold = perSeason[coldIndex].map((v, i) => v ?? normal[i]);

  return { normal, cold, coldSeason: whole[coldIndex].label, seasons: whole.length };
};

/** Expected kilograms from `from` through `to`, both included */
export const expectedKg = (from: string, to: string, curve: number[], model: HouseModel) => {
  let kg = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    kg += model.baseKgPerDay + model.kgPerDegreeDay * curve[dayOfSeason(day)];
  }
  return kg;
};

/**
 * The last day `stockKg` lasts, counting from `from` (the day before `from` when it does not even
 * last that day); null when it lasts beyond three years
 */
export const lastsUntil = (
  stockKg: number,
  from: string,
  curve: number[],
  model: HouseModel,
): string | null => {
  let left = stockKg;
  let day = from;
  for (let i = 0; i < MAX_LASTS_DAYS; i++, day = addDays(day, 1)) {
    left -= model.baseKgPerDay + model.kgPerDegreeDay * curve[dayOfSeason(day)];
    if (left < 0) return addDays(day, -1);
  }
  return null;
};

/** The order in whole pallets or whole 100 kg of bulk; 0 when nothing is needed */
export const roundOrder = (kg: number, unit: OrderUnit) => {
  if (kg <= 0) return { count: 0, kg: 0 };
  if (unit === 'pallets') {
    const count = Math.ceil(kg / PALLET_KG);
    return { count, kg: count * PALLET_KG };
  }
  const rounded = Math.ceil(kg / BULK_STEP_KG) * BULK_STEP_KG;
  return { count: rounded, kg: rounded };
};

/** From April the order is usually for next season too, before that for the rest of this one */
export const defaultHorizon = (today: string): Horizon => {
  const month = Number(today.slice(5, 7));
  return month >= 4 && month < 7 ? 'nextSeason' : 'season';
};

export type Scenario = {
  needKg: number; // expected consumption from tomorrow until the horizon
  orderKg: number; // need minus stock, at least 0
  order: { count: number; kg: number }; // rounded to the unit
  /** How long stock plus the rounded order lasts; null when it lasts beyond three years */
  lastsUntil: string | null;
};

export type OrderPlan = {
  horizon: Horizon;
  until: string; // the last day of the horizon, 30 June
  stockKg: number;
  model: HouseModel;
  curves: DegreeDayCurves;
  normal: Scenario;
  cold: Scenario;
};

/**
 * The order needed now to last until the end of this season (or of the next), for an average and
 * for a cold winter. `stockKg` is today's balance (0 when no deliveries are logged). Null without a
 * whole season with temperatures to compute from.
 */
export const planOrder = (
  entries: Entry[],
  temperatures: DailyTemperature[],
  stockKg: number,
  horizon: Horizon,
  unit: OrderUnit,
  today: string,
): OrderPlan | null => {
  const seasons = summarizeSeasons(entries, temperatures, today);
  const model = houseModel(entries, seasons);
  const curves = degreeDayCurves(temperatures, seasons);
  if (model === null || curves === null) return null;

  const from = addDays(today, 1);
  const until = seasonTo(seasonStartYear(today) + (horizon === 'nextSeason' ? 1 : 0));
  const stock = Math.max(stockKg, 0);

  const scenario = (curve: number[]): Scenario => {
    const needKg = expectedKg(from, until, curve, model);
    const orderKg = Math.max(needKg - stock, 0);
    const order = roundOrder(orderKg, unit);
    return { needKg, orderKg, order, lastsUntil: lastsUntil(stock + order.kg, from, curve, model) };
  };

  return {
    horizon,
    until,
    stockKg: stock,
    model,
    curves,
    normal: scenario(curves.normal),
    cold: scenario(curves.cold),
  };
};

/** The order banner on Idag shows when the stock runs out within this many days */
export const BANNER_DAYS_LEFT = 30;

/**
 * Which order the banner on Idag suggests, or null when it should not show: when the stock runs
 * out within BANNER_DAYS_LEFT days (from the stock forecast), or from April to June, when the
 * order for next season is usually placed. The banner also stays hidden when the suggestion is
 * to order nothing.
 */
export const orderBannerHorizon = (today: string, daysLeft: number | null): Horizon | null => {
  if (daysLeft !== null && daysLeft < BANNER_DAYS_LEFT) return defaultHorizon(today);
  return defaultHorizon(today) === 'nextSeason' ? 'nextSeason' : null;
};

const ORDER_UNIT_KEY = 'pelletstracker.orderUnit';

/** Pallets or bulk, as last picked on the order card */
export const readOrderUnit = (): OrderUnit => {
  try {
    return localStorage.getItem(ORDER_UNIT_KEY) === 'bulk' ? 'bulk' : 'pallets';
  } catch {
    return 'pallets';
  }
};

export const saveOrderUnit = (unit: OrderUnit) => {
  try {
    localStorage.setItem(ORDER_UNIT_KEY, unit);
  } catch {
    // Private mode etc.: the choice just is not remembered
  }
};
