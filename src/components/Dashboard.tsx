import { useState } from 'react';
import MonthlySalesChart, { type ChartViewMode } from './MonthlySalesChart';
import KPICards from './KPICards';
import CatalogAnalysisCard from './CatalogAnalysisCard';
import SalesEvolutionCard from './SalesEvolutionCard';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { CSVRow, MonthlyReportRow } from '../types/csv';

interface DashboardProps {
  monthlySalesData: MonthlySalesPoint[];
  hasData: boolean;
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
}

const PRIVACY_MASK_LABEL = 'Hide $ amounts';

export default function Dashboard({
  monthlySalesData,
  hasData,
  dailySales,
  monthlyReports,
}: DashboardProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('monthly');
  const [privacyMask, setPrivacyMask] = useState(false);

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
      <div className="privacy-toggle-row" role="group" aria-label="Privacy">
        <label className="privacy-toggle-label">
          <input
            type="checkbox"
            checked={privacyMask}
            onChange={(e) => setPrivacyMask(e.target.checked)}
            aria-describedby="privacy-toggle-desc"
          />
          <span>{PRIVACY_MASK_LABEL}</span>
        </label>
        <span id="privacy-toggle-desc" className="privacy-toggle-desc">
          Replaces $ amounts with **$ in KPIs and chart axes. Quantities and % are unchanged.
        </span>
      </div>
      {monthlySalesData.length > 0 && (
        <div className="card">
          <MonthlySalesChart
            data={monthlySalesData}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            privacyMask={privacyMask}
          />
          <KPICards data={monthlySalesData} viewMode={viewMode} privacyMask={privacyMask} />
        </div>
      )}
      <SalesEvolutionCard dailySales={dailySales} privacyMask={privacyMask} />
      <CatalogAnalysisCard
        dailySales={dailySales}
        monthlyReports={monthlyReports}
        privacyMask={privacyMask}
      />
    </>
  );
}
