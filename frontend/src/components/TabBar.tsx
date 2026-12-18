import React from 'react';
import { Tab } from '../lib/navigation';

interface Props {
  tab: Tab;
  onChange: (tab: Tab) => void;
}

const TABS: { value: Tab; label: string; icon: string }[] = [
  {
    value: 'idag',
    label: 'Idag',
    // A house
    icon: 'M9.293 2.293a1 1 0 0 1 1.414 0l7 7A1 1 0 0 1 17 11h-1v6a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6H3a1 1 0 0 1-.707-1.707l7-7Z',
  },
  {
    value: 'statistik',
    label: 'Statistik',
    // Bars
    icon: 'M15.5 2A1.5 1.5 0 0 0 14 3.5v13a1.5 1.5 0 0 0 1.5 1.5h1a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 16.5 2h-1ZM9.5 6A1.5 1.5 0 0 0 8 7.5v9A1.5 1.5 0 0 0 9.5 18h1a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 10.5 6h-1ZM3.5 10A1.5 1.5 0 0 0 2 11.5v5A1.5 1.5 0 0 0 3.5 18h1A1.5 1.5 0 0 0 6 16.5v-5A1.5 1.5 0 0 0 4.5 10h-1Z',
  },
  {
    value: 'mer',
    label: 'Mer',
    // Three dots
    icon: 'M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Zm5.5 0a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Z',
  },
];

/**
 * The tabs: a bar fixed to the bottom on phones, where the thumb reaches, and a row under the
 * logo from sm. Both are rendered; CSS shows one.
 */
export default function TabBar({ tab, onChange }: Props) {
  const buttons = (variant: 'bottom' | 'top') =>
    TABS.map(t => {
      const active = t.value === tab;
      return (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          aria-current={active ? 'page' : undefined}
          className={
            variant === 'bottom'
              ? `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? 'text-accent' : 'text-muted'
                }`
              : `min-h-11 px-4 text-sm font-medium first:rounded-l-md last:rounded-r-md ${
                  active ? 'bg-blue-600 text-white' : 'text-body hover:bg-surface-hover'
                }`
          }
        >
          {variant === 'bottom' && (
            <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-6 w-6">
              <path fillRule="evenodd" clipRule="evenodd" d={t.icon} />
            </svg>
          )}
          {t.label}
        </button>
      );
    });

  return (
    <>
      <nav
        aria-label="Flikar"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {buttons('bottom')}
      </nav>
      <nav
        aria-label="Flikar"
        className="mb-4 hidden w-fit rounded-md border border-line-strong bg-surface sm:mb-6 sm:flex"
      >
        {buttons('top')}
      </nav>
    </>
  );
}
