/** What a CSV import changes (preview) or changed; mirrors ImportSummary in the backend */
export interface ImportSummary {
  days: number;
  from: string | null;
  to: string | null;
  totalKg: number;
  created: number;
  updated: number;
  unchanged: number;
  /** "rad N: …"; nothing can be imported while there are any */
  errors: string[];
}
