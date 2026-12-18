import React, { useId, useMemo, useState } from 'react';
import AmountInput from './AmountInput';
import { formatChange } from './StockLevelDialog';
import { Delivery } from '../types/Delivery';
import { Entry } from '../types/Entry';
import { StockLevel } from '../types/StockLevel';
import { balanceOn } from '../lib/inventory';
import { Unit, amountToKg, formatAsSacks, formatKg } from '../lib/units';
import { parseLocalDate, stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  entries: Entry[];
  deliveries: Delivery[];
  levels: StockLevel[];
  onAddDelivery: (date: string, amountKg: number) => Promise<void>;
  onEditDelivery: (delivery: Delivery) => void;
  onEditLevel: (level: StockLevel) => void;
}

type Row =
  | { kind: 'delivery'; date: string; delivery: Delivery }
  | { kind: 'level'; date: string; level: StockLevel; changeKg: number | null };

const formatDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/**
 * Add a delivery to the stock, and list all deliveries and stock levels for editing (under Mer →
 * Lager). A stock level shows the change against what the app counted with that day.
 */
export default function InventoryPanel({
  entries,
  deliveries,
  levels,
  onAddDelivery,
  onEditDelivery,
  onEditLevel,
}: Props) {
  const dateId = useId();
  const today = stripTimeFromDate(new Date());
  const [date, setDate] = useState(today);
  const [unit, setUnit] = useState<Unit>('sacks');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  // Newest first; on the same day the level last, since it is the stock at the end of the day
  const rows = useMemo<Row[]>(() => {
    const all: Row[] = [
      ...deliveries.map(delivery => ({
        kind: 'delivery' as const,
        date: stripTimeFromDate(delivery.date),
        delivery,
      })),
      ...levels.map(level => {
        const date = stripTimeFromDate(level.date);
        const expected = balanceOn(entries, deliveries, levels, date, true);
        return {
          kind: 'level' as const,
          date,
          level,
          changeKg: expected ? level.amountKg - expected.kg : null,
        };
      }),
    ];
    return all.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (a.kind === 'level' ? -1 : 1) - (b.kind === 'level' ? -1 : 1),
    );
  }, [entries, deliveries, levels]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const amountKg = amountToKg(amount, unit);
    if (!date || amountKg === null) {
      return;
    }

    try {
      setLoading(true);
      await onAddDelivery(date, amountKg);
      setAmount('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface rounded shadow">
      <form onSubmit={handleSubmit} className="space-y-4 px-4 py-4 sm:max-w-md">
        <h3 className="text-base font-semibold text-ink">Ny påfyllning</h3>

        <div>
          <label htmlFor={dateId} className="block text-sm font-medium text-body mb-1">
            Datum
          </label>
          <input
            id={dateId}
            type="date"
            value={date}
            max={today}
            onChange={e => setDate(e.target.value)}
            required
            className="w-full min-h-11 px-3 py-2 bg-surface border border-line-strong rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <AmountInput
          unit={unit}
          onUnitChange={setUnit}
          amount={amount}
          onAmountChange={setAmount}
        />

        <button
          type="submit"
          disabled={loading}
          className={`w-full min-h-12 py-2 px-6 rounded-md text-white font-medium ${loading ? 'bg-disabled' : 'bg-blue-600 hover:bg-blue-700'}`}
        >
          {loading ? 'Lägger till...' : 'Lägg till påfyllning'}
        </button>
      </form>

      <div className="border-t border-line">
        <h3 className="px-4 pt-4 pb-2 text-base font-semibold text-ink">
          {levels.length > 0 ? 'Påfyllningar och saldon' : 'Påfyllningar'}
        </h3>
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted">Inga påfyllningar ännu</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map(row =>
              row.kind === 'level' ? (
                <li key={`level-${row.level.id}`}>
                  <button
                    type="button"
                    onClick={() => onEditLevel(row.level)}
                    aria-label={`Redigera saldo ${formatDate(row.date)}`}
                    className="flex w-full min-h-12 items-center justify-between gap-4 px-4 py-2 text-left text-sm hover:bg-subtle active:bg-surface-hover"
                  >
                    <span className="min-w-0">
                      <span className="block text-body">{formatDate(row.date)}</span>
                      <span className="block text-xs text-muted">
                        Saldo ändrat
                        {row.changeKg !== null && <> · {formatChange(row.changeKg)}</>}
                        {row.level.note && <> · {row.level.note}</>}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3 tabular-nums">
                      = {formatAsSacks(row.level.amountKg)}
                      <span aria-hidden="true" className="text-xl text-faint">
                        ›
                      </span>
                    </span>
                  </button>
                </li>
              ) : (
                <li key={row.delivery.id}>
                  <button
                    type="button"
                    onClick={() => onEditDelivery(row.delivery)}
                    aria-label={`Redigera påfyllning ${formatDate(row.delivery.date)}`}
                    className="flex w-full min-h-12 items-center justify-between gap-4 px-4 py-2 text-left text-sm hover:bg-subtle active:bg-surface-hover"
                  >
                    <span className="text-body">{formatDate(row.delivery.date)}</span>
                    <span className="flex items-center gap-3 tabular-nums">
                      +{formatKg(row.delivery.amountKg)}
                      <span aria-hidden="true" className="text-xl text-faint">
                        ›
                      </span>
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
