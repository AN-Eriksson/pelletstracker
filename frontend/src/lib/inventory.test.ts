import { describe, expect, it } from 'vitest';
import { balanceOn, computeInventory } from './inventory';

const entries = [
  { date: '2026-12-01', amountKg: 32 },
  { date: '2026-12-10', amountKg: 32 },
  { date: '2026-12-14', amountKg: 16 },
  { date: '2026-12-15', amountKg: 16 },
];
const deliveries = [
  { date: '2026-11-20', amountKg: 800 },
  { date: '2026-12-14', amountKg: 160 },
];
const now = new Date('2026-12-18T12:00:00');

describe('balanceOn', () => {
  it('counts from the first delivery without a stock level', () => {
    expect(balanceOn(entries, deliveries, [], '2026-12-14')).toEqual({
      kg: 800 + 160 - 32 - 32 - 16,
      since: '2026-11-20',
      level: null,
    });
  });

  it('counts from the latest stock level, which includes that day', () => {
    const levels = [
      { date: '2026-12-05', amountKg: 500 },
      { date: '2026-12-14', amountKg: 600, note: '3 blöta säckar' },
    ];

    const balance = balanceOn(entries, deliveries, levels, '2026-12-31')!;

    // The delivery and the consumption on the 14th are in the level already
    expect(balance.kg).toBe(600 - 16);
    expect(balance.since).toBe('2026-12-14');
    expect(balance.level?.note).toBe('3 blöta säckar');
  });

  it('gives what the app expected on the day of a level', () => {
    const levels = [
      { date: '2026-12-05', amountKg: 500 },
      { date: '2026-12-14', amountKg: 600 },
    ];

    expect(balanceOn(entries, deliveries, levels, '2026-12-14', true)!.kg).toBe(
      500 - 32 + 160 - 16,
    );
  });

  it('is null with no delivery or level up to the date', () => {
    expect(balanceOn(entries, deliveries, [], '2026-11-19')).toBeNull();
  });
});

describe('computeInventory', () => {
  it('is null with nothing to count from', () => {
    expect(computeInventory(entries, [], [], now)).toBeNull();
  });

  it('works with a stock level and no deliveries', () => {
    const inventory = computeInventory(entries, [], [{ date: '2026-12-12', amountKg: 400 }], now)!;

    expect(inventory.balanceKg).toBe(400 - 16 - 16);
    expect(inventory.since).toBe('2026-12-12');
  });

  it('forecasts from the average over the last 30 days', () => {
    const inventory = computeInventory(entries, deliveries, [], now)!;

    expect(inventory.balanceKg).toBe(960 - 96);
    expect(inventory.dailyAverageKg).toBeCloseTo(96 / 18); // since the first entry, 1–18 Dec
    expect(inventory.daysLeft).toBe(Math.floor(864 / (96 / 18)));
  });
});
