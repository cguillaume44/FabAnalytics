import { useMemo, useState } from 'react';
import {
  getCatalogLeaderboard,
  getLicenceShare,
  formatAvailabilityDuration,
} from '../utils/catalogAnalysis';
import type { CSVRow, MonthlyReportRow } from '../types/csv';

export type CatalogViewMode = 'quantity' | 'revenue' | 'licence';

const PIE_COLORS = [
  'var(--color-primary)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-danger)',
  'var(--color-secondary)',
  '#7c3aed',
  '#0ea5e9',
  '#f59e0b',
];

interface CatalogAnalysisCardProps {
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
  privacyMask?: boolean;
}

function formatUSD(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

export default function CatalogAnalysisCard({
  dailySales,
  monthlyReports,
  privacyMask = false,
}: CatalogAnalysisCardProps) {
  const [mode, setMode] = useState<CatalogViewMode>('revenue');
  const [weightByAvailability, setWeightByAvailability] = useState(false);

  const { assets: leaderboard } = useMemo(
    () => getCatalogLeaderboard(dailySales, monthlyReports),
    [dailySales, monthlyReports],
  );

  const todayPeriod = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();

  const licenceShare = useMemo(
    () => getLicenceShare(dailySales, monthlyReports),
    [dailySales, monthlyReports],
  );

  const { sorted, valueLabel, getDisplayValue, getPct } = useMemo(() => {
    const periods = (r: (typeof leaderboard)[0]) =>
      Math.max(r.periodsAvailable, 1);
    if (mode === 'quantity') {
      if (weightByAvailability) {
        const withRate = leaderboard.map((r) => ({
          ...r,
          rate: r.quantity / periods(r),
        }));
        const sortedByRate = [...withRate].sort((a, b) => b.rate - a.rate);
        const totalRate = sortedByRate.reduce((s, r) => s + r.rate, 0);
        return {
          sorted: sortedByRate,
          total: totalRate,
          valueLabel: 'Quantity (per period)',
          getDisplayValue: (r: (typeof sortedByRate)[0]) =>
            r.rate.toLocaleString(undefined, { maximumFractionDigits: 1 }),
          getPct: (r: (typeof sortedByRate)[0]) =>
            totalRate > 0 ? (r.rate / totalRate) * 100 : 0,
        };
      }
      const sortedByQty = [...leaderboard].sort((a, b) => b.quantity - a.quantity);
      const totalQty = sortedByQty.reduce((s, r) => s + r.quantity, 0);
      return {
        sorted: sortedByQty,
        total: totalQty,
        valueLabel: 'Quantity',
        getDisplayValue: (r: (typeof leaderboard)[0]) =>
          r.quantity.toLocaleString(),
        getPct: (r: (typeof leaderboard)[0]) =>
          totalQty > 0 ? (r.quantity / totalQty) * 100 : 0,
      };
    }
    if (mode === 'revenue') {
      if (weightByAvailability) {
        const withRate = leaderboard.map((r) => ({
          ...r,
          rate: r.revenue / periods(r),
        }));
        const sortedByRate = [...withRate].sort((a, b) => b.rate - a.rate);
        const totalRate = sortedByRate.reduce((s, r) => s + r.rate, 0);
        return {
          sorted: sortedByRate,
          total: totalRate,
          valueLabel: 'Revenue (per period)',
          getDisplayValue: (r: (typeof sortedByRate)[0]) =>
            formatCurrency(r.rate, privacyMask),
          getPct: (r: (typeof sortedByRate)[0]) =>
            totalRate > 0 ? (r.rate / totalRate) * 100 : 0,
        };
      }
      const sortedByRev = [...leaderboard].sort((a, b) => b.revenue - a.revenue);
      const totalRev = sortedByRev.reduce((s, r) => s + r.revenue, 0);
      return {
        sorted: sortedByRev,
        total: totalRev,
        valueLabel: 'Revenue',
        getDisplayValue: (r: (typeof leaderboard)[0]) =>
          formatCurrency(r.revenue, privacyMask),
        getPct: (r: (typeof leaderboard)[0]) =>
          totalRev > 0 ? (r.revenue / totalRev) * 100 : 0,
      };
    }
    return {
      sorted: [],
      total: 0,
      valueLabel: '',
      getDisplayValue: () => '',
      getPct: () => 0,
    };
  }, [leaderboard, mode, weightByAvailability, privacyMask]);

  if (leaderboard.length === 0) {
    return (
      <div className="card">
        <h3 className="catalog-analysis-title">Catalog analysis</h3>
        <div className="empty-state">
          <p>No catalog data from daily sales or monthly reports.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="catalog-analysis-header">
        <div className="catalog-analysis-header-left">
          <h3 className="catalog-analysis-title">Catalog analysis</h3>
          <div
            className="chart-view-toggle"
            role="tablist"
            aria-label="Leaderboard by revenue, quantity, or licence"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'revenue'}
              className={`chart-view-toggle-btn ${mode === 'revenue' ? 'active' : ''}`}
              onClick={() => setMode('revenue')}
            >
              By Revenue
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'quantity'}
              className={`chart-view-toggle-btn ${mode === 'quantity' ? 'active' : ''}`}
              onClick={() => setMode('quantity')}
            >
              By quantity
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'licence'}
              className={`chart-view-toggle-btn ${mode === 'licence' ? 'active' : ''}`}
              onClick={() => setMode('licence')}
            >
              By licence
            </button>
          </div>
          {(mode === 'quantity' || mode === 'revenue') && (
            <label className="catalog-weight-checkbox">
              <input
                type="checkbox"
                checked={weightByAvailability}
                onChange={(e) => setWeightByAvailability(e.target.checked)}
                aria-describedby="catalog-weight-help"
              />
              <span>Weight by availability</span>
              <span
                id="catalog-weight-help"
                className="catalog-weight-tooltip"
                title="Ranks by quantity (or revenue) per period the asset had sales. Evens the playing field for newer or less frequently listed assets."
              >
                ?
              </span>
            </label>
          )}
        </div>
        <span className="monthly-sales-chart-source">
          Data: Daily sales (listing title, net units, net sales); Monthly report (Product title,
          net units sold, Earned revenue)
        </span>
      </div>
      {mode === 'licence' ? (
        <div className="catalog-licence-view">
          {licenceShare.length === 0 ? (
            <div className="empty-state">
              <p>No licence data (empty and &quot;UE Marketplace License&quot; are excluded).</p>
            </div>
          ) : (
            <>
              <div
                className="catalog-pie-chart"
                role="img"
                aria-label="Licence share by quantity"
                style={{
                  background: `conic-gradient(${licenceShare
                    .map(
                      (_item, i) =>
                        `${PIE_COLORS[i % PIE_COLORS.length]} ${licenceShare
                          .slice(0, i)
                          .reduce((sum, x) => sum + x.percentage, 0)}% ${licenceShare
                          .slice(0, i + 1)
                          .reduce((sum, x) => sum + x.percentage, 0)}%`,
                    )
                    .join(', ')})`,
                }}
              />
              <table className="catalog-pie-legend-table" aria-label="Licence breakdown">
                <thead>
                  <tr>
                    <th scope="col" className="catalog-pie-legend-th-swatch" />
                    <th scope="col">Licence</th>
                    <th scope="col" className="catalog-pie-legend-th-num">Quantity</th>
                    <th scope="col" className="catalog-pie-legend-th-num">Revenue</th>
                    <th scope="col" className="catalog-pie-legend-th-num">%</th>
                  </tr>
                </thead>
                <tbody>
                  {licenceShare.map((s, i) => (
                    <tr key={s.licenceName}>
                      <td className="catalog-pie-legend-td-swatch">
                        <span
                          className="catalog-pie-legend-swatch"
                          style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                      </td>
                      <td>{s.licenceName}</td>
                      <td className="catalog-pie-legend-td-num">{s.quantity.toLocaleString()}</td>
                      <td className="catalog-pie-legend-td-num">{formatCurrency(s.revenue, privacyMask)}</td>
                      <td className="catalog-pie-legend-td-num">{s.percentage.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="data-table" aria-label="Catalog leaderboard">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Asset Name</th>
                <th>{valueLabel}</th>
                <th>% of total</th>
                <th>Available since</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row, index) => (
                <tr key={`${row.assetName}-${index}`}>
                  <td>{index + 1}</td>
                  <td>{row.assetName}</td>
                  <td>{getDisplayValue(row as never)}</td>
                  <td>{getPct(row as never).toFixed(1)}%</td>
                  <td>
                    {formatAvailabilityDuration(row.firstPeriod, todayPeriod)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
