import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';

export interface MonthlySalesPoint {
  month: string;
  sales: number;
  source: 'daily' | 'monthly' | 'payout' | 'none';
}

function parseNumber(raw: string): number {
  const cleaned = raw.replace(/[$,%]/g, '').replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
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

export function computeMonthlySales(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
  payoutReports: PayoutReportRow[],
): MonthlySalesPoint[] {
  const dailyMap = new Map<string, number>();
  const monthlyMap = new Map<string, number>();
  const payoutMap = new Map<string, number>();

  for (const row of dailySales) {
    const day = row['Day'] ?? '';
    const match = /^(\d{4}-\d{2})/.exec(day);
    if (!match) continue;
    const month = match[1]!;
    const netSales = parseNumber(row['Net Sales'] ?? '0');
    sumByMonth(dailyMap, month, netSales);
  }

  for (const row of monthlyReports) {
    if (!row.period) continue;
    sumByMonth(monthlyMap, row.period, row.earnedRevenue);
  }

  for (const row of payoutReports) {
    if (!row.period) continue;
    sumByMonth(payoutMap, row.period, row.payoutAmount);
  }

  const allMonths = new Set<string>([
    ...dailyMap.keys(),
    ...monthlyMap.keys(),
    ...payoutMap.keys(),
  ]);

  if (allMonths.size === 0) return [];

  const sorted = [...allMonths].sort();
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;

  const result: MonthlySalesPoint[] = [];
  let current = first;

  while (current <= last) {
    if (dailyMap.has(current)) {
      result.push({ month: current, sales: dailyMap.get(current)!, source: 'daily' });
    } else if (monthlyMap.has(current)) {
      result.push({ month: current, sales: monthlyMap.get(current)!, source: 'monthly' });
    } else if (payoutMap.has(current)) {
      result.push({ month: current, sales: payoutMap.get(current)!, source: 'payout' });
    } else {
      result.push({ month: current, sales: 0, source: 'none' });
    }
    current = nextMonth(current);
  }

  return result;
}
