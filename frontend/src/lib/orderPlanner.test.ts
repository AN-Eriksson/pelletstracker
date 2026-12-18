import { describe, expect, it } from 'vitest';
import {
  defaultHorizon,
  degreeDayCurves,
  expectedKg,
  houseModel,
  lastsUntil,
  orderBannerHorizon,
  planOrder,
  roundOrder,
} from './orderPlanner';
import { addDays, summarizeSeasons } from './seasons';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';

const temps = (from: string, to: string, meanC: (date: string) => number): DailyTemperature[] => {
  const result: DailyTemperature[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) result.push({ date: d, meanC: meanC(d) });
  return result;
};

const daily = (from: string, to: string, kg: (date: string) => number): Entry[] => {
  const result: Entry[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) result.push({ date: d, amountKg: kg(d) });
  return result;
};

// Summer (May–September) 20 °C, winter 7 °C: 10 degree days a day from October to April
const isWinter = (date: string) => {
  const month = Number(date.slice(5, 7));
  return month >= 10 || month <= 4;
};
const meanC = (date: string) => (isWinter(date) ? 7 : 20);

describe('houseModel', () => {
  it('splits a season into a base load (July) and kg per degree day', () => {
    // 2 kg every day, plus 30 kg a day in winter: 3 kg per degree day on top of the base
    const entries = daily('2024-07-01', '2025-06-30', d => 2 + (isWinter(d) ? 30 : 0));
    const temperatures = temps('2024-07-01', '2025-06-30', meanC);
    const seasons = summarizeSeasons(entries, temperatures, '2025-08-01');

    const model = houseModel(entries, seasons)!;

    expect(model.baseKgPerDay).toBeCloseTo(2);
    expect(model.kgPerDegreeDay).toBeCloseTo(3);
    expect(model.from).toEqual(['2024/25']);
  });

  it('uses the two latest whole seasons, not one that starts late or is running', () => {
    const entries = daily('2021-09-02', '2025-08-01', d => (isWinter(d) ? 10 : 0));
    const temperatures = temps('2021-09-02', '2025-08-01', meanC);
    const seasons = summarizeSeasons(entries, temperatures, '2025-08-01');

    expect(houseModel(entries, seasons)!.from).toEqual(['2024/25', '2023/24']);
  });

  it('needs a whole season with temperatures', () => {
    const entries = daily('2024-09-02', '2025-08-01', () => 10);
    const temperatures = temps('2024-09-02', '2025-08-01', meanC);

    expect(houseModel(entries, summarizeSeasons(entries, temperatures, '2025-08-01'))).toBeNull();
    expect(houseModel(entries, summarizeSeasons(entries, [], '2025-08-01'))).toBeNull();
  });
});

describe('degreeDayCurves', () => {
  it('averages each day over the seasons, and takes the coldest season whole', () => {
    const entries = daily('2023-07-01', '2025-06-30', () => 10);
    // 2023/24 at 7 °C (10 degree days a day), 2024/25 at 12 °C (5 a day)
    const temperatures = temps('2023-07-01', '2025-06-30', d => (d < '2024-07-01' ? 7 : 12));
    const seasons = summarizeSeasons(entries, temperatures, '2025-08-01');

    const curves = degreeDayCurves(temperatures, seasons)!;

    expect(curves.normal[0]).toBeCloseTo(7.5);
    expect(curves.normal[200]).toBeCloseTo(7.5);
    expect(curves.cold[100]).toBe(10);
    expect(curves.coldSeason).toBe('2023/24');
    expect(curves.seasons).toBe(2);
  });
});

describe('expectedKg and lastsUntil', () => {
  const model = { baseKgPerDay: 1, kgPerDegreeDay: 2, from: [] };
  const curve = new Array(366).fill(4); // 1 + 2 × 4 = 9 kg a day

  it('adds up every day of a period, across the new year and into the next season', () => {
    expect(expectedKg('2025-12-30', '2026-01-02', curve, model)).toBe(36);
    expect(expectedKg('2026-06-29', '2026-07-02', curve, model)).toBe(36);
  });

  it('finds the last day the stock lasts', () => {
    expect(lastsUntil(27, '2026-01-01', curve, model)).toBe('2026-01-03');
    expect(lastsUntil(26, '2026-01-01', curve, model)).toBe('2026-01-02');
    expect(lastsUntil(5, '2026-01-01', curve, model)).toBe('2025-12-31');
  });

  it('gives up after three years', () => {
    expect(lastsUntil(1_000_000, '2026-01-01', curve, model)).toBeNull();
  });
});

describe('roundOrder', () => {
  it('rounds up to whole pallets of 832 kg', () => {
    expect(roundOrder(7270, 'pallets')).toEqual({ count: 9, kg: 7488 });
    expect(roundOrder(832, 'pallets')).toEqual({ count: 1, kg: 832 });
  });

  it('rounds bulk up to whole 100 kg', () => {
    expect(roundOrder(7201, 'bulk')).toEqual({ count: 7300, kg: 7300 });
  });

  it('orders nothing when nothing is needed', () => {
    expect(roundOrder(0, 'pallets')).toEqual({ count: 0, kg: 0 });
    expect(roundOrder(-50, 'bulk')).toEqual({ count: 0, kg: 0 });
  });
});

describe('defaultHorizon', () => {
  it('suggests next season from April to June', () => {
    expect(defaultHorizon('2026-03-31')).toBe('season');
    expect(defaultHorizon('2026-04-01')).toBe('nextSeason');
    expect(defaultHorizon('2026-06-30')).toBe('nextSeason');
    expect(defaultHorizon('2026-07-01')).toBe('season');
    expect(defaultHorizon('2026-12-01')).toBe('season');
  });
});

describe('planOrder', () => {
  // One whole season: no base load, 3 kg per degree day, 10 degree days a day in winter
  // The whole 2024/25 season, and 2025/26 so far
  const entries = daily('2024-07-01', '2026-03-31', d => (isWinter(d) ? 30 : 0));
  const temperatures = temps('2024-07-01', '2026-03-31', meanC);

  it('orders what the rest of the season needs minus the stock', () => {
    // From 1 April through 30 April: 30 winter days × 30 kg = 900 kg; May and June are summer
    const plan = planOrder(entries, temperatures, 100, 'season', 'pallets', '2026-03-31')!;

    expect(plan.until).toBe('2026-06-30');
    expect(plan.normal.needKg).toBeCloseTo(900);
    expect(plan.normal.orderKg).toBeCloseTo(800);
    expect(plan.normal.order).toEqual({ count: 1, kg: 832 });
  });

  it('adds a whole season for next season', () => {
    // 212 winter days (October–April) × 30 kg
    const plan = planOrder(entries, temperatures, 0, 'nextSeason', 'bulk', '2026-06-30')!;

    expect(plan.until).toBe('2027-06-30');
    expect(plan.normal.needKg).toBeCloseTo(6360);
    expect(plan.normal.order).toEqual({ count: 6400, kg: 6400 });
  });

  it('orders nothing when the stock is enough', () => {
    const plan = planOrder(entries, temperatures, 5000, 'season', 'pallets', '2026-03-31')!;

    expect(plan.normal.order.count).toBe(0);
  });

  it('counts a negative balance as an empty store', () => {
    const plan = planOrder(entries, temperatures, -300, 'season', 'pallets', '2026-03-31')!;

    expect(plan.stockKg).toBe(0);
    expect(plan.normal.orderKg).toBeCloseTo(900);
  });

  it('gives nothing without a whole season', () => {
    expect(planOrder(entries, [], 0, 'season', 'pallets', '2026-03-31')).toBeNull();
  });
});

describe('orderBannerHorizon', () => {
  it('shows for the rest of the season when the stock runs out within 30 days', () => {
    expect(orderBannerHorizon('2026-01-10', 29)).toBe('season');
    expect(orderBannerHorizon('2026-01-10', 0)).toBe('season');
  });

  it('stays hidden in winter with enough stock, or without a forecast', () => {
    expect(orderBannerHorizon('2026-01-10', 30)).toBeNull();
    expect(orderBannerHorizon('2026-01-10', null)).toBeNull();
  });

  it('shows for next season from April to June, whatever the stock', () => {
    expect(orderBannerHorizon('2026-04-01', 200)).toBe('nextSeason');
    expect(orderBannerHorizon('2026-05-15', null)).toBe('nextSeason');
    expect(orderBannerHorizon('2026-05-15', 10)).toBe('nextSeason');
    expect(orderBannerHorizon('2026-07-01', 200)).toBeNull();
  });
});
