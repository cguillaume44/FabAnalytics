import { useState } from 'react';
import MonthlySalesChart, { type ChartViewMode } from './MonthlySalesChart';
import KPICards from './KPICards';
import CatalogAnalysisCard from './CatalogAnalysisCard';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { CSVRow, MonthlyReportRow } from '../types/csv';

interface DashboardProps {
  monthlySalesData: MonthlySalesPoint[];
  hasData: boolean;
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
}

export default function Dashboard({
  monthlySalesData,
  hasData,
  dailySales,
  monthlyReports,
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
      <CatalogAnalysisCard dailySales={dailySales} monthlyReports={monthlyReports} />
    </>
  );
}
