/** Dynamic key-value rows from Fab CSV export (2025+) */
export type CSVRow = Record<string, string>;

/** Wrapper stored in Dexie for daily CSV rows */
export interface DailySaleRow {
  id?: number;
  data: CSVRow;
}

/** Typed row for the Detailed Monthly Report (March 2023 – December 2024) */
export interface MonthlyReportRow {
  id?: number;
  period: string;
  productTitle: string;
  netUnitSold: number;
  license: string;
  basePrice: number;
  grossRevenue: number;
  revenueSharePct: number;
  earnedRevenue: number;
  adjustment: number;
  earnedRevenueYTD: number;
}

/** Typed row for the Payout Report (before January 2023) */
export interface PayoutReportRow {
  id?: number;
  nameDate: string;
  status: string;
  date: string;
  payoutAmount: number;
  month: number;
  year: number;
  period: string;
}
