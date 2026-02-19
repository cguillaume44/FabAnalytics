import { useMemo } from 'react';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { ChartViewMode } from './MonthlySalesChart';
import { calculateKPIs } from '../utils/kpiCalculations';

interface Props {
  data: MonthlySalesPoint[];
  viewMode: ChartViewMode;
}

function formatUSD(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function aggregateByYear(data: MonthlySalesPoint[]): MonthlySalesPoint[] {
  const byYear = new Map<string, number>();
  for (const point of data) {
    const year = point.month.split('-')[0]!;
    byYear.set(year, (byYear.get(year) ?? 0) + point.sales);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, sales]) => ({ month: `${year}-01`, sales, source: 'payout' as const }));
}

export default function KPICards({ data, viewMode }: Props) {
  const kpis = useMemo(() => {
    const sourceData = viewMode === 'yearly' ? aggregateByYear(data) : data;
    const isYearly = viewMode === 'yearly';
    return calculateKPIs(sourceData, {
      excludeCurrentPeriod: true,
      isYearly,
    });
  }, [data, viewMode]);

  if (data.length === 0) return null;

  const isYearly = viewMode === 'yearly';
  const bestLabel = isYearly ? 'Best Year' : 'Best Month';
  const worstLabel = isYearly ? 'Worst Year' : 'Worst Month';
  const averageLabel = isYearly ? 'Average per year' : 'Average payout';
  const medianLabel = isYearly ? 'Median per year' : 'Median payout';
  const periodDisplay = (label: string) => (isYearly ? label.split(' ')[1] ?? label : label);

  return (
    <div className="kpi-cards">
      {kpis.bestPeriod && (
        <div className="kpi-card">
          <div className="kpi-card-label">{bestLabel}</div>
          <div className="kpi-card-amount">
            {formatUSD(kpis.bestPeriod.value)}
            <span className="kpi-card-date-inline">{periodDisplay(kpis.bestPeriod.label)}</span>
          </div>
        </div>
      )}

      {kpis.worstPeriod && (
        <div className="kpi-card">
          <div className="kpi-card-label">{worstLabel}</div>
          <div className="kpi-card-amount">
            {formatUSD(kpis.worstPeriod.value)}
            <span className="kpi-card-date-inline">{periodDisplay(kpis.worstPeriod.label)}</span>
          </div>
        </div>
      )}

      <div className="kpi-card">
        <div className="kpi-card-label">{averageLabel}</div>
        <div className="kpi-card-amount">{formatUSD(kpis.average)}</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-card-label">{medianLabel}</div>
        <div className="kpi-card-amount">{formatUSD(kpis.median)}</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-card-label">Total Payout</div>
        <div className="kpi-card-amount">{formatUSD(kpis.totalSales)}</div>
      </div>
    </div>
  );
}
