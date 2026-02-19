import { useState } from 'react';
import MonthlySalesChart, { type ChartViewMode } from './MonthlySalesChart';
import KPICards from './KPICards';
import type { MonthlySalesPoint } from '../utils/monthlySales';

interface DashboardProps {
  monthlySalesData: MonthlySalesPoint[];
  hasData: boolean;
}

export default function Dashboard({
  monthlySalesData,
  hasData,
}: DashboardProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('monthly');

  if (!hasData) {
    return (
      <div className="card">
        <div className="empty-state">
          <h2>No Dataset Loaded</h2>
          <p>Import your sales data to get started with analytics</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {monthlySalesData.length > 0 && (
        <div className="card">
          <MonthlySalesChart
            data={monthlySalesData}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
          <KPICards data={monthlySalesData} viewMode={viewMode} />
        </div>
      )}
    </>
  );
}
