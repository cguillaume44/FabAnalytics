import { useState } from 'react';

export interface KPICardProps {
  /** Card title (e.g. "Best Month", "Total Payout") */
  label: string;
  /** Main value content (e.g. formatted amount, optional inline subtitle) */
  children: React.ReactNode;
  /** Short explanation + formula for the ? tooltip */
  formulaHelp: string;
}

export default function KPICard({ label, children, formulaHelp }: KPICardProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="kpi-card">
      <div className="kpi-card-header">
        <span className="kpi-card-label">{label}</span>
        <div
          className="kpi-card-help"
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          <button
            type="button"
            className="kpi-card-help-btn"
            aria-label="How is this calculated?"
          >
            ?
          </button>
          {showTooltip && (
            <div className="kpi-card-tooltip" role="tooltip">
              {formulaHelp}
            </div>
          )}
        </div>
      </div>
      <div className="kpi-card-amount">{children}</div>
    </div>
  );
}
