import { useState } from 'react';
import MonthlySalesChart, { type ChartViewMode } from './MonthlySalesChart';
import KPICards from './KPICards';
import CatalogAnalysisCard from './CatalogAnalysisCard';
import SalesEvolutionCard from './SalesEvolutionCard';
import type { MonthlySalesPoint } from '../utils/monthlySales';
import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

interface DashboardProps {
  monthlySalesData: MonthlySalesPoint[];
  hasData: boolean;
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
  keyEvents?: KeyEvent[];
}

const PRIVACY_MASK_LABEL = 'Hide $ amounts';

export default function Dashboard({
  monthlySalesData,
  hasData,
  dailySales,
  monthlyReports,
  keyEvents = [],
}: DashboardProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('monthly');
  const [privacyMask, setPrivacyMask] = useState(false);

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
      <div className="card">
        <MonthlySalesChart
          data={monthlySalesData}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          privacyMask={privacyMask}
          keyEvents={keyEvents}
        />
        <KPICards data={monthlySalesData} viewMode={viewMode} privacyMask={privacyMask} />
      </div>
      <SalesEvolutionCard dailySales={dailySales} privacyMask={privacyMask} />
      <CatalogAnalysisCard
        dailySales={dailySales}
        monthlyReports={monthlyReports}
        keyEvents={keyEvents}
        privacyMask={privacyMask}
      />
    </>
  );
}
