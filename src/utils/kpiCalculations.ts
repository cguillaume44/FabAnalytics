import type { MonthlySalesPoint } from './monthlySales';

export interface KPIMetrics {
  bestMonth: { month: string; value: number } | null;
  worstMonth: { month: string; value: number } | null;
  average: number;
  median: number;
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

export function calculateKPIs(data: MonthlySalesPoint[]): KPIMetrics {
  if (data.length === 0) {
    return {
      bestMonth: null,
      worstMonth: null,
      average: 0,
      median: 0,
    };
  }

  // Find best month (highest sales)
  const bestMonthData = data.reduce((max, current) => 
    current.sales > max.sales ? current : max
  );
  const bestMonth = bestMonthData.sales > 0 
    ? { month: formatMonthYear(bestMonthData.month), value: bestMonthData.sales }
    : null;

  // Find worst month excluding zeros (lowest non-zero sales)
  const nonZeroData = data.filter(d => d.sales > 0);
  const worstMonth = nonZeroData.length > 0
    ? (() => {
        const worst = nonZeroData.reduce((min, current) => 
          current.sales < min.sales ? current : min
        );
        return { month: formatMonthYear(worst.month), value: worst.sales };
      })()
    : null;

  // Calculate average
  const totalSales = data.reduce((sum, d) => sum + d.sales, 0);
  const average = data.length > 0 ? totalSales / data.length : 0;

  // Calculate median
  const sortedSales = [...data.map(d => d.sales)].sort((a, b) => a - b);
  const median = sortedSales.length > 0
    ? sortedSales.length % 2 === 0
      ? (sortedSales[sortedSales.length / 2 - 1]! + sortedSales[sortedSales.length / 2]!) / 2
      : sortedSales[Math.floor(sortedSales.length / 2)]!
    : 0;

  return {
    bestMonth,
    worstMonth,
    average,
    median,
  };
}
