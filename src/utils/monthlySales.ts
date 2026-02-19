import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';

export interface MonthlySalesPoint {
  month: string;
  sales: number;
  source: 'daily' | 'monthly' | 'payout' | 'none';
}

function sumByMonth(map: Map<string, number>, key: string, value: number) {
  map.set(key, (map.get(key) ?? 0) + value);
}

function nextMonth(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  let y = parseInt(yStr!, 10);
  let m = parseInt(mStr!, 10);
  m++;
  if (m > 12) {
    m = 1;
    y++;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Builds monthly sales data for the graph and KPI cards using only the
 * monthly payout report source. Daily and monthly report sources are ignored.
 */
export function computeMonthlySales(
  _dailySales: CSVRow[],
  _monthlyReports: MonthlyReportRow[],
  payoutReports: PayoutReportRow[],
): MonthlySalesPoint[] {
  const payoutMap = new Map<string, number>();

  for (const row of payoutReports) {
    if (!row.period) continue;
    sumByMonth(payoutMap, row.period, row.payoutAmount);
  }

  const allMonths = [...payoutMap.keys()].sort();
  if (allMonths.length === 0) return [];

  const first = allMonths[0]!;
  const last = allMonths[allMonths.length - 1]!;

  const result: MonthlySalesPoint[] = [];
  let current = first;

  while (current <= last) {
    const sales = payoutMap.get(current) ?? 0;
    result.push({ month: current, sales, source: sales > 0 ? 'payout' : 'none' });
    current = nextMonth(current);
  }

  return result;
}
