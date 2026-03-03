import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';
import { getMonthlyRevenueFromDaily, getMonthlyQuantityFromDaily } from './salesEvolution';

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
 * Builds monthly sales data from daily sales and monthly reports only (no payout).
 * For each month, sales = sum from daily (aggregated by month) + sum from monthly reports (earnedRevenue by period).
 */
export function computeMonthlySalesFromDailyAndMonthly(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): MonthlySalesPoint[] {
  const dailyByMonth = getMonthlyRevenueFromDaily(dailySales);
  const monthlyByPeriod = new Map<string, number>();
  for (const row of monthlyReports) {
    if (!row.period || !/^\d{4}-\d{2}$/.test(row.period)) continue;
    const rev = Number(row.earnedRevenue) || 0;
    monthlyByPeriod.set(row.period, (monthlyByPeriod.get(row.period) ?? 0) + rev);
  }
  const allMonths = new Set<string>([...dailyByMonth.keys(), ...monthlyByPeriod.keys()]);
  const sorted = [...allMonths].sort();
  if (sorted.length === 0) return [];
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const result: MonthlySalesPoint[] = [];
  let current = first;
  while (current <= last) {
    const dailyVal = dailyByMonth.get(current) ?? 0;
    const monthlyVal = monthlyByPeriod.get(current) ?? 0;
    const sales = dailyVal + monthlyVal;
    const source: MonthlySalesPoint['source'] =
      dailyVal > 0 ? 'daily' : monthlyVal > 0 ? 'monthly' : 'none';
    result.push({ month: current, sales, source });
    current = nextMonth(current);
  }
  return result;
}

/**
 * Builds monthly units (quantity) data from daily sales and monthly reports only (no payout).
 * For each month, units = sum from daily (quantity by month) + sum from monthly reports (netUnitSold by period).
 */
export function computeMonthlyUnitsFromDailyAndMonthly(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): MonthlySalesPoint[] {
  const dailyByMonth = getMonthlyQuantityFromDaily(dailySales);
  const monthlyByPeriod = new Map<string, number>();
  for (const row of monthlyReports) {
    if (!row.period || !/^\d{4}-\d{2}$/.test(row.period)) continue;
    const qty = Number(row.netUnitSold) || 0;
    monthlyByPeriod.set(row.period, (monthlyByPeriod.get(row.period) ?? 0) + qty);
  }
  const allMonths = new Set<string>([...dailyByMonth.keys(), ...monthlyByPeriod.keys()]);
  const sorted = [...allMonths].sort();
  if (sorted.length === 0) return [];
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const result: MonthlySalesPoint[] = [];
  let current = first;
  while (current <= last) {
    const dailyVal = dailyByMonth.get(current) ?? 0;
    const monthlyVal = monthlyByPeriod.get(current) ?? 0;
    const sales = dailyVal + monthlyVal;
    const source: MonthlySalesPoint['source'] =
      dailyVal > 0 ? 'daily' : monthlyVal > 0 ? 'monthly' : 'none';
    result.push({ month: current, sales, source });
    current = nextMonth(current);
  }
  return result;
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
