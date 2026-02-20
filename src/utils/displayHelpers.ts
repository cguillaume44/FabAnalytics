import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';

const MONTH_NAMES = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function usd(n: number): string {
  return n === 0 ? '-' : `$${n.toFixed(2)}`;
}

/** Format YYYY-MM to "January 2023". */
export function formatPeriod(period: string): string {
  const [y, m] = period.split('-');
  const mi = parseInt(m ?? '0', 10);
  return `${MONTH_NAMES[mi] ?? m} ${y}`;
}

export function monthlyRowsToDisplay(rows: MonthlyReportRow[]): CSVRow[] {
  return rows.map((r) => ({
    'Period': formatPeriod(r.period),
    'Product Title': r.productTitle,
    'Net Units Sold': String(r.netUnitSold),
    'License': r.license,
    'Base Price': usd(r.basePrice),
    'Gross Revenue': usd(r.grossRevenue),
    'Revenue Share': r.revenueSharePct ? `${r.revenueSharePct}%` : '-',
    'Earned Revenue': usd(r.earnedRevenue),
    'Adjustment': usd(r.adjustment),
    'Earned Revenue YTD': usd(r.earnedRevenueYTD),
  }));
}

export function payoutRowsToDisplay(rows: PayoutReportRow[]): CSVRow[] {
  return rows.map((r) => ({
    'Period': `${MONTH_NAMES[r.month] ?? ''} ${r.year}`,
    'Description': r.nameDate,
    'Status': r.status,
    'Date': r.date,
    'Payout Amount': r.payoutAmount === 0 ? '-' : `$${r.payoutAmount.toFixed(2)}`,
  }));
}
