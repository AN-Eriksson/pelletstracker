import React, { useMemo } from 'react';
import { Entry } from '../types/Entry';
import { Inventory, FORECAST_WINDOW_DAYS } from '../lib/inventory';
import { formatAsSacks, formatKg } from '../lib/units';
import { parseLocalDate, startOfWeek, stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  entries: Entry[];
  inventory: Inventory | null;
  onOpenStock: () => void;
}

// Below this many days left the stock turns amber as a reminder to order
const ORDER_WARNING_DAYS = 14;

const sumFrom = (entries: Entry[], from: string) =>
  entries.reduce(
    (sum, e) => (stripTimeFromDate(e.date) >= from ? sum + Number(e.amountKg || 0) : sum),
    0,
  );

// With the year when it is not this year
const shortDate = (date: Date) =>
  date.toLocaleDateString('sv-SE', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });

/** The day's three numbers: stock, this week and the daily average */
export default function TodaySummary({ entries, inventory, onOpenStock }: Props) {
  const { weekKg, averageKg } = useMemo(() => {
    const today = new Date();
    const windowStart = new Date(today);
    windowStart.setDate(today.getDate() - (FORECAST_WINDOW_DAYS - 1));
    return {
      weekKg: sumFrom(entries, stripTimeFromDate(startOfWeek(today))),
      averageKg: sumFrom(entries, stripTimeFromDate(windowStart)) / FORECAST_WINDOW_DAYS,
    };
  }, [entries]);

  return (
    <section aria-label="Översikt" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <button
        type="button"
        onClick={onOpenStock}
        className="col-span-2 rounded bg-surface p-3 text-left shadow hover:bg-subtle sm:col-span-1 sm:p-4"
      >
        <span className="flex items-center justify-between text-xs text-muted">
          Lager
          <span aria-hidden="true" className="text-base text-faint">
            ›
          </span>
        </span>
        <StockValue inventory={inventory} />
      </button>

      <div className="rounded bg-surface p-3 shadow sm:p-4">
        <div className="text-xs text-muted">Denna vecka</div>
        <div className="text-xl font-bold tabular-nums sm:text-2xl">{formatKg(weekKg)}</div>
        <div className="text-xs text-faint">{formatAsSacks(weekKg)}</div>
      </div>

      <div className="rounded bg-surface p-3 shadow sm:p-4">
        <div className="text-xs text-muted">Snitt per dag</div>
        <div className="text-xl font-bold tabular-nums sm:text-2xl">{formatKg(averageKg)}</div>
        <div className="text-xs text-faint">senaste {FORECAST_WINDOW_DAYS} dagarna</div>
      </div>
    </section>
  );
}

function StockValue({ inventory }: { inventory: Inventory | null }) {
  if (!inventory) {
    return (
      <>
        <span className="block text-base font-semibold text-accent">Lägg till lager</span>
        <span className="block text-xs text-faint">för saldo och när det tar slut</span>
      </>
    );
  }

  const { balanceKg, emptyDate, daysLeft } = inventory;
  const warn = balanceKg <= 0 || (daysLeft !== null && daysLeft <= ORDER_WARNING_DAYS);
  return (
    <>
      <span className="block text-xl font-bold tabular-nums sm:text-2xl">
        {formatKg(Math.max(balanceKg, 0), 0)}
      </span>
      <span className={`block text-xs ${warn ? 'font-medium text-warn' : 'text-faint'}`}>
        {balanceKg <= 0
          ? 'Slut enligt loggen'
          : emptyDate
            ? `räcker till ca ${shortDate(parseLocalDate(emptyDate))}`
            : formatAsSacks(balanceKg)}
      </span>
    </>
  );
}
