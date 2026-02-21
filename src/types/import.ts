export type SourceStats = {
  rows: number;
  /** First and last date (YYYY-MM-DD) for daily CSV data */
  firstDate?: string;
  lastDate?: string;
  /** First and last month (YYYY-MM) for monthly/payout data */
  firstMonth?: string;
  lastMonth?: string;
} | null;
export type ImportResult = {
  csv: string | null;
  monthly: string | null;
  payout: string | null;
  keyEvents: string | null;
};
