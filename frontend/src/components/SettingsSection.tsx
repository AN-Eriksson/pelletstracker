import React from 'react';
import ThemeSwitch from './ThemeSwitch';
import { WeatherSettings } from '../types/Weather';

interface Props {
  weatherSettings: WeatherSettings | null;
  onPickStation: () => void;
  displayName?: string;
  onLogout: () => void;
  onShowPrivacy: () => void;
  onDeleteAccount: () => void;
}

const BUTTON =
  'min-h-11 shrink-0 rounded-md border border-line-strong bg-surface px-4 text-sm text-body hover:bg-surface-hover';

/** Weather station, appearance and the account, under Mer */
export default function SettingsSection({
  weatherSettings,
  onPickStation,
  displayName,
  onLogout,
  onShowPrivacy,
  onDeleteAccount,
}: Props) {
  return (
    <div className="divide-y divide-line rounded bg-surface shadow">
      <Row
        label="Väderstation"
        value={weatherSettings?.stationName ? `SMHI ${weatherSettings.stationName}` : 'Ingen vald'}
      >
        <button type="button" onClick={onPickStation} className={BUTTON}>
          {weatherSettings?.stationId ? 'Byt' : 'Välj'}
        </button>
      </Row>
      <Row label="Utseende" value="Som systemet, ljust eller mörkt">
        <ThemeSwitch />
      </Row>
      <Row label="Inloggad som" value={displayName ?? ''}>
        <button type="button" onClick={onLogout} className={BUTTON}>
          Logga ut
        </button>
      </Row>
      <Row label="Integritet" value="Vad appen sparar om dig">
        <button type="button" onClick={onShowPrivacy} className={BUTTON}>
          Läs
        </button>
      </Row>
      <Row label="Ta bort kontot" value="Med allt du fört in">
        <button
          type="button"
          onClick={onDeleteAccount}
          className="min-h-11 shrink-0 rounded-md border border-danger-solid bg-surface px-4 text-sm text-danger-solid hover:bg-danger-bg"
        >
          Ta bort
        </button>
      </Row>
    </div>
  );
}

function Row({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        <div className="truncate text-sm text-muted">{value}</div>
      </div>
      {children}
    </div>
  );
}
