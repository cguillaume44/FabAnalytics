import type { MonthlySalesPoint } from './monthlySales';

const MONTH_NAMES = [
  '',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Build a map of YYYY-MM -> sales from monthly data */
function getMonthToSalesMap(data: MonthlySalesPoint[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const point of data) {
    map.set(point.month, (map.get(point.month) ?? 0) + point.sales);
  }
  return map;
}

/** Unique years present in the data, sorted ascending */
export function getAvailableYears(data: MonthlySalesPoint[]): number[] {
  const years = new Set<number>();
  for (const point of data) {
    const y = parseInt(point.month.slice(0, 4), 10);
    if (!Number.isNaN(y)) years.add(y);
  }
  return [...years].sort((a, b) => a - b);
}

/** Sales per month (1–12) for a given year. Missing months have 0. */
export function getSalesByMonthForYear(
  data: MonthlySalesPoint[],
  year: number
): { monthIndex: number; monthName: string; monthKey: string; sales: number }[] {
  const map = getMonthToSalesMap(data);
  const result: { monthIndex: number; monthName: string; monthKey: string; sales: number }[] = [];
  for (let m = 1; m <= 12; m++) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`;
    result.push({
      monthIndex: m,
      monthName: MONTH_NAMES[m] ?? '',
      monthKey,
      sales: map.get(monthKey) ?? 0,
    });
  }
  return result;
}

export interface MonthComparisonRow {
  monthIndex: number;
  monthName: string;
  baseSales: number;
  compareSales: number;
  diffDollars: number;
  diffPercent: number | null;
}

/** Year-over-year: for each month (1–12), base year vs comparison year with $ and % change */
export function getYearOverYearComparison(
  data: MonthlySalesPoint[],
  baseYear: number,
  compareYear: number
): MonthComparisonRow[] {
  const map = getMonthToSalesMap(data);
  const rows: MonthComparisonRow[] = [];
  for (let m = 1; m <= 12; m++) {
    const baseKey = `${baseYear}-${String(m).padStart(2, '0')}`;
    const compareKey = `${compareYear}-${String(m).padStart(2, '0')}`;
    const baseSales = map.get(baseKey) ?? 0;
    const compareSales = map.get(compareKey) ?? 0;
    const diffDollars = baseSales - compareSales;
    const diffPercent =
      compareSales !== 0 ? ((baseSales - compareSales) / compareSales) * 100 : null;
    rows.push({
      monthIndex: m,
      monthName: MONTH_NAMES[m] ?? '',
      baseSales,
      compareSales,
      diffDollars,
      diffPercent,
    });
  }
  return rows;
}
