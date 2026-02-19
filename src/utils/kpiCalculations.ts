import type { MonthlySalesPoint } from './monthlySales';

export interface KPIMetrics {
  bestPeriod: { label: string; value: number } | null;
  worstPeriod: { label: string; value: number } | null;
  average: number;
  median: number;
  totalSales: number;
}

const SHORT_MONTHS = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatMonthYear(ym: string): string {
  const [, m] = ym.split('-');
  const [y] = ym.split('-');
  const monthStr = SHORT_MONTHS[parseInt(m!, 10)] ?? m ?? '';
  return `${monthStr} ${y}`;
}

/** Current period key to exclude from worst-period (monthly: YYYY-MM, yearly: YYYY-01) */
function getCurrentPeriodKey(isYearly: boolean): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return isYearly ? `${y}-01` : `${y}-${m}`;
}

export interface CalculateKPIOptions {
  /** When true, worst period excludes the current month (monthly) or current year (yearly) */
  excludeCurrentPeriod?: boolean;
  /** When true, data is yearly (period key is YYYY-01); when false, monthly (YYYY-MM) */
  isYearly?: boolean;
}

export function calculateKPIs(
  data: MonthlySalesPoint[],
  options?: CalculateKPIOptions
): KPIMetrics {
  if (data.length === 0) {
    return {
      bestPeriod: null,
      worstPeriod: null,
      average: 0,
      median: 0,
      totalSales: 0,
    };
  }

  const isYearly = options?.isYearly ?? false;
  const excludeCurrent = options?.excludeCurrentPeriod ?? false;
  const currentKey = getCurrentPeriodKey(isYearly);

  const bestData = data.reduce((max, current) =>
    current.sales > max.sales ? current : max
  );
  const bestPeriod = bestData.sales > 0
    ? { label: formatMonthYear(bestData.month), value: bestData.sales }
    : null;

  let nonZeroData = data.filter((d) => d.sales > 0);
  if (excludeCurrent) {
    nonZeroData = nonZeroData.filter((d) => d.month !== currentKey);
  }
  const worstPeriod = nonZeroData.length > 0
    ? (() => {
        const worst = nonZeroData.reduce((min, current) =>
          current.sales < min.sales ? current : min
        );
        return { label: formatMonthYear(worst.month), value: worst.sales };
      })()
    : null;

  const totalSales = data.reduce((sum, d) => sum + d.sales, 0);
  const average = data.length > 0 ? totalSales / data.length : 0;

  const sortedSales = [...data.map((d) => d.sales)].sort((a, b) => a - b);
  const median = sortedSales.length > 0
    ? sortedSales.length % 2 === 0
      ? (sortedSales[sortedSales.length / 2 - 1]! + sortedSales[sortedSales.length / 2]!) / 2
      : sortedSales[Math.floor(sortedSales.length / 2)]!
    : 0;

  return {
    bestPeriod,
    worstPeriod,
    average,
    median,
    totalSales,
  };
}
