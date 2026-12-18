import React from 'react';
import ThemeSwitch from './ThemeSwitch';

interface Props {
  /** Shown next to the logout button: the GitHub name, or the username */
  displayName?: string;
  onLogout?: () => void;
}

const SiteHeader = ({ displayName, onLogout }: Props) => {
  return (
    <header className="mb-4 sm:mb-6">
      <div className="flex items-center justify-between gap-4">
        <img src="/pelletlogo.png" alt="PelletTracker" className="logo h-12 w-auto sm:h-20" />
        {onLogout && (
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <ThemeSwitch />
            {displayName && (
              // Hidden on phones, where the theme switch and logout fill the row
              <span
                className="hidden truncate text-sm text-secondary sm:inline"
                title={displayName}
              >
                {displayName}
              </span>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="min-h-11 shrink-0 px-4 rounded-md border border-line-strong bg-surface text-sm text-body hover:bg-surface-hover"
            >
              Logga ut
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default SiteHeader;
