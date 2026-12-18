import { Delivery } from '../types/Delivery';
import { Entry } from '../types/Entry';
import { StockLevel } from '../types/StockLevel';
import { stripTimeFromDate } from '../utilities/dateUtils';

// Consumption over this many days (including today) drives the forecast
export const FORECAST_WINDOW_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type Inventory = {
  balanceKg: number;
  since: string; // YYYY-MM-DD the balance is counted from; earlier consumption is not counted
  level: StockLevel | null; // the stock level it is counted from, or null for the first delivery
  dailyAverageKg: number | null; // null when nothing was consumed in the window
  daysLeft: number | null; // null when there is no average to forecast with
  emptyDate: Date | null;
};

const sumKg = (items: { amountKg: number }[]) =>
  items.reduce((acc, item) => acc + Number(item.amountKg || 0), 0);

const addDays = (date: Date, days: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

const day = (date: string) => stripTimeFromDate(date);

export type Balance = { kg: number; since: string; level: StockLevel | null };

/**
 * The stock at the end of `date`, counted from the latest stock level on or before it (or before
 * it, with `beforeLevelOn`, for what the app expected when a level was set): the level plus the
 * deliveries and minus the consumption after it. Without a level, from the first delivery: all
 * deliveries minus the consumption from that day on. Null with neither.
 */
export const balanceOn = (
  entries: Entry[],
  deliveries: Delivery[],
  levels: StockLevel[],
  date: string,
  beforeLevelOn = false,
): Balance | null => {
  const level =
    levels
      .filter(l => (beforeLevelOn ? day(l.date) < date : day(l.date) <= date))
      .sort((a, b) => day(a.date).localeCompare(day(b.date)))
      .at(-1) ?? null;

  if (level) {
    const after = (d: string) => d > day(level.date) && d <= date;
    return {
      kg:
        level.amountKg +
        sumKg(deliveries.filter(d => after(day(d.date)))) -
        sumKg(entries.filter(e => after(day(e.date)))),
      since: day(level.date),
      level,
    };
  }

  // YYYY-MM-DD strings compare correctly as text
  const delivered = deliveries.filter(d => day(d.date) <= date);
  if (delivered.length === 0) return null;
  const since = delivered.map(d => day(d.date)).sort()[0];
  const consumed = entries.filter(e => day(e.date) >= since && day(e.date) <= date);
  return { kg: sumKg(delivered) - sumKg(consumed), since, level: null };
};

/**
 * Stock balance and refill forecast.
 *
 * The balance is counted from the latest stock level the user set, or else from the first delivery
 * (register the stock on hand as a delivery when starting to track); see balanceOn. The forecast
 * divides the balance by the average daily consumption over the last FORECAST_WINDOW_DAYS days,
 * or since the first consumption entry if that is more recent, so a short history is not diluted.
 * Returns null until there is a delivery or a stock level.
 */
export const computeInventory = (
  entries: Entry[],
  deliveries: Delivery[],
  levels: StockLevel[] = [],
  now: Date = new Date(),
): Inventory | null => {
  // Everything logged, also a date ahead of today
  const balance = balanceOn(entries, deliveries, levels, '9999-12-31');
  if (!balance) return null;
  const { kg: balanceKg, since, level } = balance;

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayIso = stripTimeFromDate(today);

  const firstEntry = entries.map(e => stripTimeFromDate(e.date)).sort()[0];
  const windowStart = stripTimeFromDate(addDays(today, -(FORECAST_WINDOW_DAYS - 1)));
  const from = firstEntry && firstEntry > windowStart ? firstEntry : windowStart;

  const inWindow = entries.filter(e => {
    const date = stripTimeFromDate(e.date);
    return date >= from && date <= todayIso;
  });
  const days = Math.round((today.getTime() - new Date(`${from}T00:00:00`).getTime()) / DAY_MS) + 1;
  const windowKg = sumKg(inWindow);
  const dailyAverageKg = windowKg > 0 && days > 0 ? windowKg / days : null;

  if (balanceKg <= 0) {
    return { balanceKg, since, level, dailyAverageKg, daysLeft: 0, emptyDate: today };
  }

  if (dailyAverageKg === null) {
    return { balanceKg, since, level, dailyAverageKg, daysLeft: null, emptyDate: null };
  }

  const daysLeft = Math.floor(balanceKg / dailyAverageKg);
  return { balanceKg, since, level, dailyAverageKg, daysLeft, emptyDate: addDays(today, daysLeft) };
};
