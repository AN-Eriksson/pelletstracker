import React, { useId, useMemo, useState } from 'react';
import { HelpButton, HelpText } from './HelpButton';
import SegmentedControl, { Option } from './SegmentedControl';
import { Delivery } from '../types/Delivery';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import { computeInventory } from '../lib/inventory';
import {
  Horizon,
  OrderPlan,
  OrderUnit,
  RATE_SEASONS,
  Scenario,
  defaultHorizon,
  planOrder,
} from '../lib/orderPlanner';
import { PALLET_KG, PALLET_SACKS, SACK_KG, formatKg } from '../lib/units';
import { parseLocalDate, stripTimeFromDate } from '../utilities/dateUtils';
import { BASE_TEMP_C } from '../lib/weather';

interface Props {
  entries: Entry[];
  deliveries: Delivery[];
  temperatures: DailyTemperature[];
}

const UNIT_STORAGE_KEY = 'pelletstracker.orderUnit';

const HORIZON_OPTIONS: Option<Horizon>[] = [
  { value: 'season', label: 'Resten av säsongen' },
  { value: 'nextSeason', label: 'Även nästa säsong' },
];

const UNIT_OPTIONS: Option<OrderUnit>[] = [
  { value: 'pallets', label: 'Pallar' },
  { value: 'bulk', label: 'Bulk (kg)' },
];

const readUnit = (): OrderUnit => {
  try {
    return localStorage.getItem(UNIT_STORAGE_KEY) === 'bulk' ? 'bulk' : 'pallets';
  } catch {
    return 'pallets';
  }
};

const number = (value: number, digits = 0) =>
  value.toLocaleString('sv-SE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const formatDate = (date: string) =>
  parseLocalDate(date).toLocaleDateString('sv-SE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

// "9 pallar (7 488 kg)" or "7 300 kg"
const orderText = (scenario: Scenario, unit: OrderUnit) => {
  const { count, kg } = scenario.order;
  if (unit === 'bulk') return formatKg(kg, 0);
  return `${count} ${count === 1 ? 'pall' : 'pallar'} (${formatKg(kg, 0)})`;
};

const lastsText = (scenario: Scenario) =>
  scenario.lastsUntil === null ? 'mer än tre år' : `ungefär ${formatDate(scenario.lastsUntil)}`;

/**
 * How much to order now to last until the end of this (or next) heating season, from the user's
 * own seasons and weather. See lib/orderPlanner.ts for the model.
 */
export default function OrderPlanner({ entries, deliveries, temperatures }: Props) {
  const today = stripTimeFromDate(new Date());
  const [horizon, setHorizon] = useState<Horizon>(() => defaultHorizon(today));
  const [unit, setUnit] = useState<OrderUnit>(readUnit);
  const helpId = useId();
  const [showHelp, setShowHelp] = useState(false);

  const inventory = useMemo(() => computeInventory(entries, deliveries), [entries, deliveries]);
  const plan = useMemo(
    () => planOrder(entries, temperatures, inventory?.balanceKg ?? 0, horizon, unit, today),
    [entries, temperatures, inventory, horizon, unit, today],
  );

  // Nothing to compute from yet: needs a weather station and a whole season with temperatures
  if (!plan) return null;

  const changeUnit = (next: OrderUnit) => {
    setUnit(next);
    try {
      localStorage.setItem(UNIT_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: the choice just is not remembered
    }
  };

  return (
    <section className="bg-white rounded shadow">
      <div className="flex items-center gap-1 px-4 py-1 border-b border-gray-200">
        <h2 className="text-lg font-semibold">Beställa pellets</h2>
        <HelpButton
          label="Hur räknas beställningsförslaget?"
          expanded={showHelp}
          onToggle={() => setShowHelp(prev => !prev)}
          controls={helpId}
        />
      </div>
      <HelpText id={helpId} hidden={!showHelp}>
        <p>
          Förslaget räknar ut hur mycket du väntas elda från i morgon till 30 juni (resten av
          säsongen, eller även hela nästa säsong), drar av det du har i lager och avrundar uppåt
          till hela pallar ({PALLET_SACKS} säckar à {SACK_KG} kg = {number(PALLET_KG)} kg) eller
          hela 100 kg bulk.
        </p>
        <p className="mt-2">
          Förbrukningen är en grundförbrukning per dag (det du eldar i juli, t.ex. för varmvatten)
          plus en del per graddag (antal grader under {BASE_TEMP_C} °C per dygn), räknat på dina{' '}
          {RATE_SEASONS} senaste hela säsonger. Vädret är ett snitt av dina säsonger dag för dag;
          kall vinter räknar med din kallaste säsong. Lagret kommer från Lager, så logga leveranser
          där.
        </p>
      </HelpText>

      <div className="flex flex-wrap gap-x-3 gap-y-2 px-4 pt-3">
        <SegmentedControl
          label="Hur långt fram"
          options={HORIZON_OPTIONS}
          value={horizon}
          onChange={setHorizon}
        />
        <SegmentedControl label="Enhet" options={UNIT_OPTIONS} value={unit} onChange={changeUnit} />
      </div>

      <Suggestion plan={plan} unit={unit} />

      <div className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200">
        Räknat på{' '}
        {plan.model.baseKgPerDay >= 0.05 && `${number(plan.model.baseKgPerDay, 1)} kg/dag + `}
        {number(plan.model.kgPerDegreeDay, 2)} kg per graddag ({plan.model.from.join(', ')}) och
        vädret från {plan.curves.seasons} {plan.curves.seasons === 1 ? 'säsong' : 'säsonger'}.
        {plan.curves.seasons === 1 && ' Osäkert: bara en säsong att räkna på.'}
        {!inventory && ' Inget lager loggat, räknat som tomt.'}
      </div>
    </section>
  );
}

function Suggestion({ plan, unit }: { plan: OrderPlan; unit: OrderUnit }) {
  const { normal, cold, until, stockKg } = plan;
  const needLine = (
    <p className="text-xs text-gray-500">
      Behov till {formatDate(until)}: ca {formatKg(Math.round(normal.needKg / 10) * 10, 0)} (
      {formatKg(Math.round(cold.needKg / 10) * 10, 0)} vid kall vinter) · i lager idag:{' '}
      {formatKg(stockKg, 0)}
    </p>
  );

  if (normal.order.kg === 0) {
    return (
      <div className="space-y-1 px-4 py-4 text-sm">
        <p className="text-lg font-semibold">Ingen beställning behövs</p>
        <p className="text-gray-700">
          Lagret räcker till {lastsText(normal)} med en normal vinter
          {cold.order.kg > 0
            ? `, men en kall vinter kan kräva ${orderText(cold, unit)}.`
            : ', även om vintern blir kall.'}
        </p>
        {needLine}
      </div>
    );
  }

  return (
    <div className="space-y-1 px-4 py-4 text-sm">
      <p className="text-lg">
        <span className="font-semibold">Beställ {orderText(normal, unit)}</span>{' '}
        <span className="text-gray-600">för en normal vinter</span>
      </p>
      <p className="text-gray-700">
        Kall vinter: {cold.order.kg === normal.order.kg ? 'samma' : orderText(cold, unit)}
      </p>
      <p className="text-gray-700">
        Med beställningen räcker lagret till {lastsText(normal)} (normal vinter).
      </p>
      {needLine}
    </div>
  );
}
