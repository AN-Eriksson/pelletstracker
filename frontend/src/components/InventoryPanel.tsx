import React, { useId, useMemo, useState } from 'react';
import AmountInput from './AmountInput';
import { Delivery } from '../types/Delivery';
import { Unit, amountToKg, formatKg } from '../lib/units';
import { parseLocalDate, stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  deliveries: Delivery[];
  onAddDelivery: (date: string, amountKg: number) => Promise<void>;
  onEditDelivery: (delivery: Delivery) => void;
}

const formatDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Add a delivery to the stock, and list all deliveries for editing (under Mer → Lager) */
export default function InventoryPanel({ deliveries, onAddDelivery, onEditDelivery }: Props) {
  const dateId = useId();
  const today = stripTimeFromDate(new Date());
  const [date, setDate] = useState(today);
  const [unit, setUnit] = useState<Unit>('sacks');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);

  const sortedDeliveries = useMemo(
    () => [...deliveries].sort((a, b) => b.date.localeCompare(a.date)),
    [deliveries],
  );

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
        <h3 className="px-4 pt-4 pb-2 text-base font-semibold text-ink">Påfyllningar</h3>
        {sortedDeliveries.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted">Inga påfyllningar ännu</p>
        ) : (
          <ul className="divide-y divide-line">
            {sortedDeliveries.map(delivery => (
              <li key={delivery.id}>
                <button
                  type="button"
                  onClick={() => onEditDelivery(delivery)}
                  aria-label={`Redigera påfyllning ${formatDate(delivery.date)}`}
                  className="flex w-full min-h-12 items-center justify-between gap-4 px-4 py-2 text-left text-sm hover:bg-subtle active:bg-surface-hover"
                >
                  <span className="text-body">{formatDate(delivery.date)}</span>
                  <span className="flex items-center gap-3 tabular-nums">
                    +{formatKg(delivery.amountKg)}
                    <span aria-hidden="true" className="text-xl text-faint">
                      ›
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
