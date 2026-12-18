import React, { useId, useState } from 'react';
import AmountInput from './AmountInput';
import { Delivery } from '../types/Delivery';
import { Entry } from '../types/Entry';
import { StockLevel } from '../types/StockLevel';
import { balanceOn } from '../lib/inventory';
import { SACK_KG, Unit, amountToKg, formatAsSacks, formatKg } from '../lib/units';
import { stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  level: StockLevel | null; // null: set a new one
  entries: Entry[];
  deliveries: Delivery[];
  levels: StockLevel[];
  onClose: () => void;
  onSave: (level: StockLevel) => Promise<void>;
  onDelete: (level: StockLevel) => Promise<void>;
}

// "−3 säckar (−48 kg)", "≈ +1,5 säckar (+24 kg)", "±0"
export const formatChange = (kg: number) => {
  if (kg === 0) return '±0';
  const sign = kg > 0 ? '+' : '−';
  const sacks = formatAsSacks(Math.abs(kg)); // "3 säckar" or "≈ 3,9 säckar"
  const signed = sacks.startsWith('≈ ') ? `≈ ${sign}${sacks.slice(2)}` : `${sign}${sacks}`;
  return `${signed} (${sign}${formatKg(Math.abs(kg), 0)})`;
};

/**
 * Says how much is left in the stock on a day, e.g. after throwing out wet sacks. Shows what the
 * app counts with that day and the change. Deliveries and consumption are left as they are.
 */
export default function StockLevelDialog({
  level,
  entries,
  deliveries,
  levels,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const titleId = useId();
  const dateId = useId();
  const noteId = useId();
  const today = stripTimeFromDate(new Date());
  const startsInSacks = !level || level.amountKg % SACK_KG === 0;
  const [date, setDate] = useState(level ? stripTimeFromDate(level.date) : today);
  const [unit, setUnit] = useState<Unit>(startsInSacks ? 'sacks' : 'kg');
  const [amount, setAmount] = useState(
    level ? String(startsInSacks ? level.amountKg / SACK_KG : level.amountKg) : '',
  );
  const [note, setNote] = useState(level?.note ?? '');
  const [busy, setBusy] = useState(false);

  const amountKg = amountToKg(amount, unit, 0);
  const others = levels.filter(l => l.id !== level?.id);
  const expected = date ? balanceOn(entries, deliveries, others, date, true) : null;

  // The parent closes the dialog when the request succeeds and keeps it open when it fails
  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!date || amountKg === null) return;
    setBusy(true);
    try {
      await onSave({ ...level, date, amountKg, note: note.trim() || null });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (
      !level ||
      !window.confirm('Ta bort saldoändringen? Lagret räknas då som om den inte fanns.')
    )
      return;
    setBusy(true);
    try {
      await onDelete(level);
    } finally {
      setBusy(false);
    }
  };

  return (
    // Bottom sheet on mobile, centered dialog from sm, as EditEntryModal
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <form
        onSubmit={handleSave}
        className="relative z-10 w-full max-h-[90dvh] overflow-y-auto bg-surface rounded-t-2xl shadow-lg p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-md sm:mx-4 sm:rounded-md sm:pb-6 space-y-4"
      >
        <div>
          <h3 id={titleId} className="text-lg font-semibold">
            {level ? 'Redigera saldo' : 'Ändra saldo'}
          </h3>
          <p className="mt-1 text-sm text-secondary">
            Skriv hur mycket som finns kvar, t.ex. efter att du skrotat blöta säckar. Lagret räknas
            sedan från det; påfyllningar och förbrukning ändras inte.
          </p>
        </div>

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
          <p className="mt-1 text-xs text-muted">
            Gäller i slutet av dagen, efter dagens loggade förbrukning.
          </p>
        </div>

        <AmountInput
          unit={unit}
          onUnitChange={setUnit}
          amount={amount}
          onAmountChange={setAmount}
          min={0}
          labels={{ sacks: 'Säckar kvar i lagret', kg: 'Kvar i lagret (kg)' }}
        />

        <p className="rounded-md bg-subtle px-3 py-2 text-sm text-body" aria-live="polite">
          {expected === null ? (
            'Appen har inget lager att jämföra med den dagen.'
          ) : (
            <>
              Appen räknar med {formatAsSacks(Math.max(expected.kg, 0))} (
              {formatKg(Math.max(expected.kg, 0), 0)}) den dagen.
              {amountKg !== null && (
                <>
                  {' '}
                  Ändringen blir{' '}
                  <span className="font-semibold tabular-nums">
                    {formatChange(amountKg - expected.kg)}
                  </span>
                  .
                </>
              )}
            </>
          )}
        </p>

        <div>
          <label htmlFor={noteId} className="block text-sm font-medium text-body mb-1">
            Anteckning <span className="font-normal text-muted">(frivillig)</span>
          </label>
          <input
            id={noteId}
            type="text"
            value={note}
            maxLength={200}
            placeholder="t.ex. 3 blöta säckar skrotade"
            onChange={e => setNote(e.target.value)}
            className="w-full min-h-11 px-3 py-2 bg-surface border border-line-strong rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:items-center">
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className={`flex-1 min-h-11 text-white px-4 py-2 rounded sm:flex-none ${busy ? 'bg-disabled' : 'bg-blue-600 hover:bg-blue-700'}`}
            >
              {busy ? 'Sparar…' : 'Spara'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-11 border border-line-strong px-4 py-2 rounded hover:bg-surface-hover sm:flex-none"
            >
              Avbryt
            </button>
          </div>
          {level && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={busy}
              className="min-h-11 text-danger-solid border border-danger-solid px-3 py-2 rounded hover:bg-danger-bg sm:min-h-0 sm:py-1"
            >
              Ta bort
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
