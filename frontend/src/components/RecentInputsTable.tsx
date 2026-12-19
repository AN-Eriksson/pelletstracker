import React, { useMemo, useState } from 'react';
import { Entry } from '../types/Entry';
import { parseLocalDate } from '../utilities/dateUtils';
import { formatAsSacks, formatKg } from '../lib/units';

interface Props {
  entries?: Entry[];
  onEdit: (entry: Entry) => void;
  title: string;
  /** Rows per page; with onShowAll only the first page, without pages */
  rows: number;
  /** A "Visa alla" link in the header instead of pages (the short list on Idag) */
  onShowAll?: () => void;
  /** Import and export in the header (the full history under Mer) */
  onImport?: () => void;
}

/** All consumption, in the CSV format the import (and scripts/import_numbers_csv.py) reads */
export const CSV_EXPORT_URL = '/api/pellets/export.csv';

export default function RecentInputsTable({
  entries = [],
  onEdit,
  title,
  rows,
  onShowAll,
  onImport,
}: Props) {
  const [page, setPage] = useState(0);

  const formatDate = (dateVal?: string | Date): string => {
    if (!dateVal) {
      return '';
    }

    const date = parseLocalDate(dateVal);
    return date.toLocaleDateString('sv-SE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      // Older pages go back years
      ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
    });
  };

  const pages = Math.max(1, Math.ceil(entries.length / rows));
  // A deleted entry can leave the last page empty: show the one before it
  const currentPage = Math.min(page, pages - 1);
  const firstRow = currentPage * rows;

  const latestEntries = useMemo(() => {
    return [...entries]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(firstRow, firstRow + rows);
  }, [entries, firstRow, rows]);

  return (
    <div className="bg-surface rounded shadow overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="-my-2 flex items-center gap-4">
          {onShowAll && entries.length > rows && (
            <button
              type="button"
              onClick={onShowAll}
              className="flex min-h-11 items-center text-sm font-medium text-info hover:underline"
            >
              Visa alla
            </button>
          )}
          {/* Also with no entries: importing old data is what a new user may want first */}
          {onImport && (
            <button
              type="button"
              onClick={onImport}
              className="flex min-h-11 items-center text-sm font-medium text-info hover:underline"
            >
              Importera
            </button>
          )}
          {onImport && entries.length > 0 && (
            // A plain link: the browser downloads the file and sends the session cookie itself
            <a
              href={CSV_EXPORT_URL}
              download
              className="flex min-h-11 items-center text-sm font-medium text-info hover:underline"
            >
              Exportera
            </a>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="px-4 py-6 text-sm text-muted">Inga poster ännu</div>
      ) : (
        <>
          {/* Mobile: the whole row is the tap target */}
          <ul className="divide-y divide-line sm:hidden">
            {latestEntries.map(entry => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => onEdit(entry)}
                  aria-label={`Redigera ${formatDate(entry.date)}`}
                  className="flex w-full min-h-14 items-center justify-between gap-4 px-4 py-2 text-left active:bg-surface-hover"
                >
                  <span>{formatDate(entry.date)}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-right tabular-nums">
                      {formatKg(entry.amountKg)}
                      <span className="block text-xs text-faint">
                        {formatAsSacks(entry.amountKg)}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-xl text-faint">
                      ›
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto sm:block">
            <table className="min-w-full">
              <thead className="bg-subtle">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-muted uppercase tracking-wider">
                    Datum
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-muted uppercase tracking-wider">
                    Mängd
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-muted uppercase tracking-wider">
                    Åtgärder
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {latestEntries.map(entry => (
                  <tr key={entry.id} className="hover:bg-subtle">
                    <td className="px-4 py-2">{formatDate(entry.date)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatKg(entry.amountKg)}
                      <div className="text-xs text-faint">{formatAsSacks(entry.amountKg)}</div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onEdit(entry)}
                        className="text-sm border border-line-strong px-3 py-1 rounded hover:bg-surface-hover"
                      >
                        Redigera
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!onShowAll && (
            <nav
              aria-label="Sidor"
              className="flex items-center justify-between gap-2 border-t border-line px-2 py-1 text-sm"
            >
              <PageButton
                label="‹ Nyare"
                disabled={currentPage === 0}
                onClick={() => setPage(p => Math.max(Math.min(p, pages - 1) - 1, 0))}
              />
              <span className="text-xs text-muted tabular-nums">
                {latestEntries.length === 1
                  ? firstRow + 1
                  : `${firstRow + 1}–${firstRow + latestEntries.length}`}{' '}
                av {entries.length}
              </span>
              <PageButton
                label="Äldre ›"
                disabled={currentPage >= pages - 1}
                onClick={() => setPage(p => Math.min(p + 1, pages - 1))}
              />
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function PageButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-11 min-w-24 rounded-md px-3 font-medium text-info hover:bg-surface-hover disabled:text-faint disabled:hover:bg-transparent"
    >
      {label}
    </button>
  );
}
