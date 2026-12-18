import React from 'react';
import { ThemeChoice, useThemeChoice } from '../lib/theme';

const ICON_PATHS: Record<ThemeChoice, string> = {
  // A screen: follow the phone's or computer's setting
  system:
    'M3 5.25A2.25 2.25 0 0 1 5.25 3h9.5A2.25 2.25 0 0 1 17 5.25v6.5A2.25 2.25 0 0 1 14.75 14h-3v1.5h1.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1 0-1.5h1.5V14h-3A2.25 2.25 0 0 1 3 11.75v-6.5Zm2.25-.75a.75.75 0 0 0-.75.75v6.5c0 .414.336.75.75.75h9.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-9.5Z',
  light:
    'M10 2a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 2Zm0 13a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 15Zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm5.657-1.596a.75.75 0 1 0-1.06-1.06l-1.061 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06Zm-9.193 9.192a.75.75 0 1 0-1.06-1.06l-1.06 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06ZM18 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 18 10ZM5 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 5 10Zm9.596 5.657a.75.75 0 0 0 1.06-1.06l-1.06-1.061a.75.75 0 1 0-1.06 1.06l1.06 1.06ZM5.404 6.464a.75.75 0 0 0 1.06-1.06l-1.06-1.06a.75.75 0 1 0-1.061 1.06l1.06 1.06Z',
  dark: 'M7.455 2.004a.75.75 0 0 1 .26.77 7 7 0 0 0 9.958 7.967.75.75 0 0 1 1.067.853A8.5 8.5 0 1 1 6.647 1.921a.75.75 0 0 1 .808.083Z',
};

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Som systemet' },
  { value: 'light', label: 'Ljust' },
  { value: 'dark', label: 'Mörkt' },
];

/** Three icon buttons: follow the system, light or dark */
export default function ThemeSwitch() {
  const [choice, setChoice] = useThemeChoice();

  return (
    <div
      role="group"
      aria-label="Utseende"
      className="inline-flex shrink-0 rounded-md border border-line-strong bg-surface"
    >
      {OPTIONS.map(option => (
        <button
          key={option.value}
          type="button"
          aria-label={option.label}
          aria-pressed={choice === option.value}
          title={option.label}
          onClick={() => setChoice(option.value)}
          className={`inline-flex min-h-11 min-w-10 items-center justify-center first:rounded-l-md last:rounded-r-md ${
            choice === option.value
              ? 'bg-surface-hover text-ink'
              : 'text-faint hover:text-secondary hover:bg-surface-hover'
          }`}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5">
            <path fillRule="evenodd" clipRule="evenodd" d={ICON_PATHS[option.value]} />
          </svg>
        </button>
      ))}
    </div>
  );
}
