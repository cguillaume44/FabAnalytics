import { useMemo } from 'react';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import { calculateKPIs } from '../utils/kpiCalculations';

interface Props {
  data: MonthlySalesPoint[];
}

function formatUSD(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

export default function KPICards({ data }: Props) {
  const kpis = useMemo(() => calculateKPIs(data), [data]);

  if (data.length === 0) return null;

  return (
    <div className="kpi-cards">
      {kpis.bestMonth && (
        <div className="kpi-card">
          <div className="kpi-card-label">Best Month</div>
          <div className="kpi-card-value">{kpis.bestMonth.month}</div>
          <div className="kpi-card-amount">{formatUSD(kpis.bestMonth.value)}</div>
        </div>
      )}
      
      {kpis.worstMonth && (
        <div className="kpi-card">
          <div className="kpi-card-label">Worst Month</div>
          <div className="kpi-card-value">{kpis.worstMonth.month}</div>
          <div className="kpi-card-amount">{formatUSD(kpis.worstMonth.value)}</div>
        </div>
      )}
      
      <div className="kpi-card">
        <div className="kpi-card-label">Average</div>
        <div className="kpi-card-amount">{formatUSD(kpis.average)}</div>
      </div>
      
      <div className="kpi-card">
        <div className="kpi-card-label">Median</div>
        <div className="kpi-card-amount">{formatUSD(kpis.median)}</div>
      </div>
    </div>
  );
}
