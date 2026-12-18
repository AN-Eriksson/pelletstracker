// The stock as the user says it is at the end of a day; the balance is counted from the latest one
export type StockLevel = {
  id?: string | number;
  date: string;
  amountKg: number;
  note?: string | null;
};
