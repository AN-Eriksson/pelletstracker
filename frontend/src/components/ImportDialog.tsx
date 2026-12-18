import React, { useId, useRef, useState } from 'react';
import { ImportSummary } from '../types/Import';
import { formatAsSacks, formatKg } from '../lib/units';
import { parseLocalDate } from '../utilities/dateUtils';

interface Props {
  /** Asks the server what the file would change; rejects if the request fails */
  onPreview: (csv: string) => Promise<ImportSummary>;
  /** Imports the file; the parent closes the dialog when it succeeds */
  onImport: (csv: string) => Promise<void>;
  onClose: () => void;
}

/** Same limit as the backend (PelletImportController.MAX_CSV_CHARS), checked here to skip a pointless upload */
const MAX_CSV_CHARS = 1_000_000;

const formatDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Import consumption from CSV: pick a file, see what it would change, confirm.
 * Bottom sheet on mobile, centered dialog from sm (like EditEntryModal).
 */
export default function ImportDialog({ onPreview, onImport, onClose }: Props) {
  const titleId = useId();
  const fileId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'reading' | 'importing' | null>(null);

  const reset = () => {
    setCsv(null);
    setSummary(null);
    setProblem(null);
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    reset();
    if (!file) {
      setFileName('');
      return;
    }
    setFileName(file.name);
    setBusy('reading');
    try {
      const text = await file.text();
      if (text.length > MAX_CSV_CHARS) {
        setProblem(
          'Filen är för stor. En CSV med förbrukning per dag är sällan mer än några hundra kB.',
        );
        return;
      }
      const result = await onPreview(text);
      setCsv(text);
      setSummary(result);
    } catch {
      // The parent has already shown why (toast)
      setProblem('Kunde inte läsa filen. Försök igen.');
    } finally {
      setBusy(null);
    }
  };

  const changes = summary ? summary.created + summary.updated : 0;
  const canImport = summary !== null && summary.errors.length === 0 && changes > 0 && csv !== null;

  const handleImport = async () => {
    if (!canImport) return;
    setBusy('importing');
    try {
      await onImport(csv);
    } catch {
      // The parent shows the error; keep the dialog so the user can try again or pick another file
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 w-full max-h-[90dvh] overflow-y-auto bg-surface rounded-t-2xl shadow-lg p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-md sm:mx-4 sm:rounded-md sm:pb-6">
        <h3 id={titleId} className="text-lg font-semibold mb-2">
          Importera förbrukning
        </h3>

        <div className="mb-4 space-y-2 text-sm text-secondary">
          <p>
            En CSV med datum och antal säckar per rad, som filen från "Exportera CSV" eller ett
            kalkylark:
          </p>
          <pre className="rounded bg-subtle px-3 py-2 text-xs text-body">
            {'2025-11-01;2\n2025-11-02;\n2025-11-03;1,5'}
          </pre>
          <p>
            Dagar som redan har en post får filens mängd. Övriga dagar lämnas orörda. Exportera
            först om du vill kunna gå tillbaka.
          </p>
        </div>

        <label htmlFor={fileId} className="mb-1 block text-xs text-secondary">
          Fil
        </label>
        <input
          ref={fileInput}
          id={fileId}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          onChange={handleFile}
          disabled={busy !== null}
          className="mb-4 block w-full min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded file:border file:border-line-strong file:bg-surface file:px-4 file:text-sm file:font-medium hover:file:bg-surface-hover"
        />

        <div aria-live="polite">
          {busy === 'reading' && <p className="mb-4 text-sm text-secondary">Läser {fileName}…</p>}

          {problem && (
            <p
              role="alert"
              className="mb-4 rounded border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-strong"
            >
              {problem}
            </p>
          )}

          {summary && summary.errors.length > 0 && (
            <div
              role="alert"
              className="mb-4 rounded border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-strong"
            >
              <p className="mb-1 font-medium">
                Filen kan inte importeras. Rätta och välj den igen:
              </p>
              <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5">
                {summary.errors.map(error => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}

          {summary && summary.errors.length === 0 && summary.from && summary.to && (
            <div className="mb-4 rounded border border-line bg-subtle px-3 py-2 text-sm">
              <p className="font-medium">
                {plural(summary.days, 'dag', 'dagar')}, {formatDate(summary.from)} –{' '}
                {formatDate(summary.to)}
              </p>
              <p className="text-secondary tabular-nums">
                {formatKg(summary.totalKg)} ({formatAsSacks(summary.totalKg)})
              </p>
              <p className="mt-1 tabular-nums">
                {summary.created} nya · {summary.updated} ändras · {summary.unchanged} oförändrade
              </p>
              {changes === 0 && (
                <p className="mt-1 text-secondary">
                  Allt i filen finns redan. Inget att importera.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleImport}
            disabled={!canImport || busy !== null}
            className={`flex-1 min-h-11 rounded px-4 py-2 text-white sm:flex-none ${
              canImport && busy === null ? 'bg-blue-600 hover:bg-blue-700' : 'bg-disabled'
            }`}
          >
            {busy === 'importing'
              ? 'Importerar…'
              : canImport
                ? `Importera ${plural(changes, 'dag', 'dagar')}`
                : 'Importera'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded border border-line-strong px-4 py-2 hover:bg-surface-hover sm:flex-none"
          >
            Avbryt
          </button>
        </div>
      </div>
    </div>
  );
}
