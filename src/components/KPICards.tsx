import { useMemo } from 'react';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { ChartViewMode } from './MonthlySalesChart';
import { calculateKPIs } from '../utils/kpiCalculations';
import KPICard from './KPICard';

interface Props {
  data: MonthlySalesPoint[];
  viewMode: ChartViewMode;
  privacyMask?: boolean;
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

const FORMULA = {
  bestPeriod: 'The period with the highest payout. Formula: max(payout) over all periods.',
  worstPeriod: 'The period with the lowest payout, excluding the current period. Formula: min(payout) among past periods.',
  average: 'Sum of all period payouts divided by the number of periods. Formula: total ÷ count.',
  median: 'Middle value when all period payouts are sorted. Formula: middle of sorted payouts (or average of two middle values if even count).',
  totalPayout: 'Sum of all period payouts. Formula: Σ payout for each period.',
} as const;

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

export default function KPICards({ data, viewMode, privacyMask = false }: Props) {
  const kpis = useMemo(() => {
    const sourceData = viewMode === 'yearly' ? aggregateByYear(data) : data;
    const isYearly = viewMode === 'yearly';
    return calculateKPIs(sourceData, {
      excludeCurrentPeriod: true,
      isYearly,
    });
  }, [data, viewMode]);

  const isYearly = viewMode === 'yearly';
  const bestLabel = isYearly ? 'Best Year' : 'Best Month';
  const worstLabel = isYearly ? 'Worst Year' : 'Worst Month';
  const averageLabel = isYearly ? 'Average per year' : 'Average payout';
  const medianLabel = isYearly ? 'Median per year' : 'Median payout';
  const periodDisplay = (label: string) => (isYearly ? label.split(' ')[1] ?? label : label);

  const hasData = data.length > 0;

  return (
    <div className="kpi-cards">
      {hasData && kpis.bestPeriod ? (
        <KPICard label={bestLabel} formulaHelp={FORMULA.bestPeriod}>
          {formatCurrency(kpis.bestPeriod.value, privacyMask)}
          <span className="kpi-card-date-inline">{periodDisplay(kpis.bestPeriod.label)}</span>
        </KPICard>
      ) : (
        <KPICard label={bestLabel} formulaHelp={FORMULA.bestPeriod}>
          ---
        </KPICard>
      )}

      {hasData && kpis.worstPeriod ? (
        <KPICard label={worstLabel} formulaHelp={FORMULA.worstPeriod}>
          {formatCurrency(kpis.worstPeriod.value, privacyMask)}
          <span className="kpi-card-date-inline">{periodDisplay(kpis.worstPeriod.label)}</span>
        </KPICard>
      ) : (
        <KPICard label={worstLabel} formulaHelp={FORMULA.worstPeriod}>
          ---
        </KPICard>
      )}

      <KPICard label={averageLabel} formulaHelp={FORMULA.average}>
        {hasData ? formatCurrency(kpis.average, privacyMask) : '---'}
      </KPICard>

      <KPICard label={medianLabel} formulaHelp={FORMULA.median}>
        {hasData ? formatCurrency(kpis.median, privacyMask) : '---'}
      </KPICard>

      <KPICard label="Total Payout" formulaHelp={FORMULA.totalPayout}>
        {hasData ? formatCurrency(kpis.totalSales, privacyMask) : '---'}
      </KPICard>
    </div>
  );
}
