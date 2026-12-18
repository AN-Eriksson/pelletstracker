import React, { useMemo } from 'react';
import { Entry } from '../types/Entry';
import { DailyTemperature } from '../types/Weather';
import { Inventory } from '../lib/inventory';
import { orderBannerHorizon, planOrder, readOrderUnit } from '../lib/orderPlanner';
import { formatKg } from '../lib/units';
import { stripTimeFromDate } from '../utilities/dateUtils';

interface Props {
  entries: Entry[];
  temperatures: DailyTemperature[];
  inventory: Inventory | null;
  onOpen: () => void;
}

/**
 * "Time to order" on Idag, only when it matters: the stock runs out within a month, or it is the
 * season for ordering (April–June) and the order suggestion is more than nothing.
 */
export default function OrderBanner({ entries, temperatures, inventory, onOpen }: Props) {
  const today = stripTimeFromDate(new Date());
  const horizon = orderBannerHorizon(today, inventory?.daysLeft ?? null);
  const unit = readOrderUnit();

  const plan = useMemo(
    () =>
      horizon === null
        ? null
        : planOrder(entries, temperatures, inventory?.balanceKg ?? 0, horizon, unit, today),
    [entries, temperatures, inventory, horizon, unit, today],
  );

  if (!plan || plan.normal.order.kg === 0) return null;

  const { count, kg } = plan.normal.order;
  const amount = unit === 'bulk' ? formatKg(kg, 0) : `${count} ${count === 1 ? 'pall' : 'pallar'}`;
  const forWhat = horizon === 'nextSeason' ? 'inför nästa säsong' : 'för resten av säsongen';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center justify-between gap-3 rounded border border-info-line bg-info-bg px-4 py-3 text-left text-sm text-info-strong"
    >
      <span>
        <span className="font-semibold">Dags att beställa:</span> ca {amount} {forWhat}
      </span>
      <span aria-hidden="true" className="text-xl">
        ›
      </span>
    </button>
  );
}
