// One sack of pellets; entries are stored in kg and sacks are only an input/display unit
export const SACK_KG = 16;

// A pallet of sacks, as pellets are usually sold
export const PALLET_SACKS = 52;
export const PALLET_KG = PALLET_SACKS * SACK_KG;

export type Unit = 'sacks' | 'kg';

export const sacksToKg = (sacks: number) => sacks * SACK_KG;

export const kgToSacks = (kg: number) => kg / SACK_KG;

const formatNumber = (value: number, maximumFractionDigits = 1) =>
  value.toLocaleString('sv-SE', { maximumFractionDigits });

export const formatKg = (kg: number, maximumFractionDigits = 1) =>
  `${formatNumber(kg, maximumFractionDigits)} kg`;

/**
 * Formats kg as an approximate number of sacks, e.g. "≈ 2,5 säckar"
 */
export const formatAsSacks = (kg: number) => {
  const sacks = kgToSacks(kg);
  const exact = Number.isInteger(sacks);
  const label = sacks === 1 ? 'säck' : 'säckar';
  return `${exact ? '' : '≈ '}${formatNumber(sacks)} ${label}`;
};

/**
 * Converts a typed amount in the given unit to whole kg, or null when it is not a positive integer
 */
export const amountToKg = (amount: string, unit: Unit, min = 1): number | null => {
  const parsed = parseInt(amount, 10);
  if (Number.isNaN(parsed) || parsed < min) return null;
  return unit === 'sacks' ? sacksToKg(parsed) : parsed;
};
