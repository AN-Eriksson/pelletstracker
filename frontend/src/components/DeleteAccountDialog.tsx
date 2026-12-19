import React, { useId, useState } from 'react';
import { CSV_EXPORT_URL } from './RecentInputsTable';

interface Props {
  username: string;
  /** Deletes the account; rejects if the server did not. The app shows the login screen after it */
  onDelete: () => Promise<void>;
  onClose: () => void;
}

/**
 * Deletes the account and everything in it, after the user has typed their username.
 * Bottom sheet on mobile, centered dialog from sm (like ImportDialog).
 */
export default function DeleteAccountDialog({ username, onDelete, onClose }: Props) {
  const titleId = useId();
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const confirmed = typed.trim() === username;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onDelete();
    } catch {
      setProblem('Kontot kunde inte tas bort. Ingenting har raderats. Försök igen.');
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="fixed inset-0 bg-black/50" onClick={busy ? undefined : onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-h-[90dvh] overflow-y-auto bg-surface rounded-t-2xl shadow-lg p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-md sm:mx-4 sm:rounded-md sm:pb-6"
      >
        <h3 id={titleId} className="mb-2 text-lg font-semibold">
          Ta bort kontot
        </h3>
        <div className="mb-4 space-y-2 text-sm text-secondary">
          <p>
            Kontot raderas med all förbrukning, alla påfyllningar och saldon. Det går inte att
            ångra, och du loggas ut på alla enheter.
          </p>
          <p>
            Vill du spara din förbrukning?{' '}
            <a href={CSV_EXPORT_URL} className="text-accent underline">
              Exportera den som CSV
            </a>{' '}
            först. Påfyllningar och saldon följer inte med i filen.
          </p>
        </div>

        <label htmlFor={inputId} className="mb-1 block text-sm text-body">
          Skriv <strong className="font-semibold text-ink">{username}</strong> för att bekräfta
        </label>
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={typed}
          onChange={e => setTyped(e.target.value)}
          className="mb-4 w-full min-h-11 rounded border border-line-strong bg-surface px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        {problem && (
          <p
            role="alert"
            className="mb-4 rounded border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-strong"
          >
            {problem}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!confirmed || busy}
            className="flex-1 min-h-11 rounded bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            {busy ? 'Tar bort…' : 'Ta bort kontot'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 min-h-11 rounded border border-line-strong px-4 py-2 hover:bg-surface-hover sm:flex-none"
          >
            Avbryt
          </button>
        </div>
      </form>
    </div>
  );
}
