import { useState } from 'react';
import MonthlySalesChart, { type ChartViewMode } from './MonthlySalesChart';
import KPICards from './KPICards';
import CatalogAnalysisCard from './CatalogAnalysisCard';
import SalesEvolutionCard from './SalesEvolutionCard';
import AssetAnalysisCard from './AssetAnalysisCard';
import SeasonalityAnalysisCard from './SeasonalityAnalysisCard';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

interface DashboardProps {
  monthlySalesData: MonthlySalesPoint[];
  seasonalityMonthlyData: MonthlySalesPoint[];
  seasonalityMonthlyUnitsData: MonthlySalesPoint[];
  hasData: boolean;
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
  keyEvents?: KeyEvent[];
  privacyMask?: boolean;
}

export default function Dashboard({
  monthlySalesData,
  seasonalityMonthlyData,
  seasonalityMonthlyUnitsData,
  hasData: _hasData,
  dailySales,
  monthlyReports,
  keyEvents = [],
  privacyMask = false,
}: DashboardProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('monthly');

  return (
    <>
      <div className="card">
        <MonthlySalesChart
          data={monthlySalesData}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          privacyMask={privacyMask}
        />
        <KPICards data={monthlySalesData} viewMode={viewMode} privacyMask={privacyMask} />
      </div>
      <SalesEvolutionCard
        dailySales={dailySales}
        monthlyReports={monthlyReports}
        keyEvents={keyEvents}
        privacyMask={privacyMask}
      />
      <CatalogAnalysisCard
        dailySales={dailySales}
        monthlyReports={monthlyReports}
        keyEvents={keyEvents}
        privacyMask={privacyMask}
      />
      <AssetAnalysisCard
        dailySales={dailySales}
        monthlyReports={monthlyReports}
        privacyMask={privacyMask}
      />
      <SeasonalityAnalysisCard
        monthlySalesData={seasonalityMonthlyData}
        monthlyUnitsData={seasonalityMonthlyUnitsData}
        privacyMask={privacyMask}
      />
    </>
  );
}
