import React, { useId, useState } from 'react';
import { HelpButton, HelpText } from './HelpButton';
import { FORECAST_WINDOW_DAYS, Inventory } from '../lib/inventory';
import { formatAsSacks, formatKg } from '../lib/units';
import { parseLocalDate } from '../utilities/dateUtils';

interface Props {
  inventory: Inventory | null;
  deliveryCount: number;
  onChangeLevel: () => void;
}

// Below this many days left the forecast turns amber as a reminder to order
const ORDER_WARNING_DAYS = 14;

const formatDate = (date: string | Date, withYear = false) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });

export default function InventoryCard({ inventory, deliveryCount, onChangeLevel }: Props) {
  const helpId = useId();
  const [showHelp, setShowHelp] = useState(false);

  return (
    <section className="bg-surface rounded shadow">
      <div className="flex items-center justify-between gap-4 px-4 py-1 border-b border-line">
        <div className="flex items-center gap-1">
          <h2 className="text-lg font-semibold">Lager</h2>
          <HelpButton
            label="Vad är lager?"
            expanded={showHelp}
            onToggle={() => setShowHelp(prev => !prev)}
            controls={helpId}
          />
        </div>
        <button
          type="button"
          onClick={onChangeLevel}
          className="min-h-11 px-2 text-sm font-medium text-accent hover:underline"
        >
          Ändra saldo
        </button>
      </div>
      <HelpText id={helpId} hidden={!showHelp}>
        Pellets du har hemma. Lägg till varje leverans under Ny påfyllning, och första gången det du
        redan har. Saldot är alla påfyllningar minus förbrukningen sedan första påfyllningen.
        Stämmer det inte, t.ex. för att du skrotat blöta säckar, välj Ändra saldo och skriv hur
        mycket som finns kvar: då räknas lagret från det i stället. Prognosen räknar med snittet för
        de senaste {FORECAST_WINDOW_DAYS} dagarna.
      </HelpText>

      {!inventory ? (
        <p className="px-4 py-4 text-sm text-secondary">
          Lägg till en påfyllning nedan för att se lagersaldo och när pelletsen tar slut. Börjar du
          nu, lägg in det du har hemma som första påfyllning.
        </p>
      ) : (
        <>
          <div className="px-4 py-4">
            <div className="flex items-baseline justify-between gap-4">
              <div className="text-3xl font-bold tabular-nums">
                {formatKg(Math.max(inventory.balanceKg, 0), 0)}
              </div>
              {inventory.balanceKg > 0 && (
                <div className="text-sm text-muted tabular-nums">
                  {formatAsSacks(inventory.balanceKg)}
                </div>
              )}
            </div>

            <Forecast inventory={inventory} />
          </div>

          <div className="px-4 py-2 text-xs text-muted border-t border-line">
            {inventory.level ? (
              <>Räknat från saldot {formatDate(inventory.since, true)}</>
            ) : (
              <>
                Räknat från {formatDate(inventory.since, true)} · {deliveryCount}{' '}
                {deliveryCount === 1 ? 'påfyllning' : 'påfyllningar'}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Forecast({ inventory }: { inventory: Inventory }) {
  if (inventory.balanceKg <= 0) {
    return (
      <p className="mt-2 text-sm font-medium text-danger">
        Lagret är slut enligt loggen. Lägg till en påfyllning.
      </p>
    );
  }

  if (inventory.daysLeft === null || !inventory.emptyDate || inventory.dailyAverageKg === null) {
    return (
      <p className="mt-2 text-sm text-secondary">
        Ingen förbrukning de senaste {FORECAST_WINDOW_DAYS} dagarna att göra en prognos på.
      </p>
    );
  }

  const warn = inventory.daysLeft <= ORDER_WARNING_DAYS;
  return (
    <div className="mt-2 text-sm">
      <p className={warn ? 'font-medium text-warn' : 'text-body'}>
        {warn ? 'Dags att beställa – räcker' : 'Räcker'} till ca {formatDate(inventory.emptyDate)} (
        {inventory.daysLeft} {inventory.daysLeft === 1 ? 'dag' : 'dagar'})
      </p>
      <p className="text-xs text-muted">
        Snitt {formatKg(inventory.dailyAverageKg)}/dag de senaste {FORECAST_WINDOW_DAYS} dagarna
      </p>
    </div>
  );
}
