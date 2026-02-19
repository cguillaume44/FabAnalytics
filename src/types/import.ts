export type SourceStats = { rows: number; columns: number } | null;
export type ImportResult = {
  csv: string | null;
  monthly: string | null;
  payout: string | null;
};
