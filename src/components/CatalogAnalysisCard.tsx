import { useMemo, useState } from 'react';
import {
  getCatalogLeaderboard,
  getLicenceShare,
  getSalesByKeyEvent,
  getSalesLeaderboardByKeyEvent,
  getTimeRepartitionByKeyEvent,
  formatAvailabilityDuration,
} from '../utils/catalogAnalysis';
import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

export type CatalogViewMode = 'quantity' | 'revenue' | 'licence' | 'sales';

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
  keyEvents?: KeyEvent[];
  privacyMask?: boolean;
}

function formatUSD(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

/** Format YYYY-MM-DD to (MM/YY) for key event display. */
function formatKeyEventPeriod(startDate: string): string {
  const m = startDate.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return '';
  const yy = m[1]!.slice(-2);
  return `(${m[2]}/${yy})`;
}

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

export default function CatalogAnalysisCard({
  dailySales,
  monthlyReports,
  keyEvents = [],
  privacyMask = false,
}: CatalogAnalysisCardProps) {
  const [mode, setMode] = useState<CatalogViewMode>('revenue');
  const [weightByAvailability, setWeightByAvailability] = useState(false);
  const [weightSalesByDuration, setWeightSalesByDuration] = useState(false);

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

  const salesByKeyEvent = useMemo(
    () => getSalesByKeyEvent(dailySales, monthlyReports, keyEvents),
    [dailySales, monthlyReports, keyEvents],
  );

  const salesLeaderboardByKeyEventRaw = useMemo(
    () => getSalesLeaderboardByKeyEvent(dailySales, keyEvents),
    [dailySales, keyEvents],
  );

  const salesLeaderboardByKeyEvent = useMemo(() => {
    if (salesLeaderboardByKeyEventRaw.length === 0) return [];
    if (weightSalesByDuration) {
      return [...salesLeaderboardByKeyEventRaw].sort((a, b) => {
        const revA = a.revenue / Math.max(1, a.durationDays);
        const revB = b.revenue / Math.max(1, b.durationDays);
        if (revB !== revA) return revB - revA;
        const qtyA = a.quantity / Math.max(1, a.durationDays);
        const qtyB = b.quantity / Math.max(1, b.durationDays);
        return qtyB - qtyA;
      });
    }
    return [...salesLeaderboardByKeyEventRaw].sort((a, b) => {
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return b.quantity - a.quantity;
    });
  }, [salesLeaderboardByKeyEventRaw, weightSalesByDuration]);

  const timeRepartition = useMemo(
    () => getTimeRepartitionByKeyEvent(dailySales, keyEvents),
    [dailySales, keyEvents],
  );

  const hasKeyEventsWithEndDate = useMemo(
    () =>
      keyEvents.some(
        (e) => e.enabled && e.endDate != null && e.endDate.trim() !== '',
      ),
    [keyEvents],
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
            aria-label="Leaderboard by revenue, quantity, licence, or sales"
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
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sales'}
              className={`chart-view-toggle-btn ${mode === 'sales' ? 'active' : ''}`}
              onClick={() => setMode('sales')}
            >
              By sales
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
          {mode === 'sales'
            ? 'Data: Daily sales only (listing title, net units, net sales); matched to enabled key events with start/end date.'
            : mode === 'licence'
              ? 'Data: Daily sales (license); Monthly report (license, net units sold, Earned revenue).'
              : 'Data: Daily sales (listing title, net units, net sales); Monthly report (Product title, net units sold, Earned revenue)'}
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
      ) : mode === 'sales' ? (
        <div className="catalog-sales-view">
          {!hasKeyEventsWithEndDate ? (
            <div className="empty-state">
              <p>
                Add enabled key events with an end date (Data import settings → Key events) to see
                sales during key events.
              </p>
            </div>
          ) : (() => {
            const totalQty =
              salesByKeyEvent.duringKeyEvent.quantity + salesByKeyEvent.outsideKeyEvent.quantity;
            const totalRev =
              salesByKeyEvent.duringKeyEvent.revenue + salesByKeyEvent.outsideKeyEvent.revenue;
            const volumeDuringPct = totalQty > 0 ? (salesByKeyEvent.duringKeyEvent.quantity / totalQty) * 100 : 0;
            const volumeOutsidePct = totalQty > 0 ? (salesByKeyEvent.outsideKeyEvent.quantity / totalQty) * 100 : 0;
            const revenueDuringPct = totalRev > 0 ? (salesByKeyEvent.duringKeyEvent.revenue / totalRev) * 100 : 0;
            const revenueOutsidePct = totalRev > 0 ? (salesByKeyEvent.outsideKeyEvent.revenue / totalRev) * 100 : 0;
            return totalQty === 0 && totalRev === 0 ? (
              <div className="empty-state">
                <p>No sales data to split by key events.</p>
              </div>
            ) : (
              <>
                <div className="catalog-sales-pies">
                  <div className="catalog-sales-pie-block">
                    <h4 className="catalog-sales-pie-title">By volume</h4>
                    <div
                      className="catalog-pie-chart catalog-sales-pie"
                      role="img"
                      aria-label="Sales by volume: during key event vs outside"
                      style={{
                        background:
                          totalQty === 0
                            ? 'var(--color-surface-elevated)'
                            : `conic-gradient(${PIE_COLORS[0]} 0% ${volumeDuringPct}%, ${PIE_COLORS[1]} ${volumeDuringPct}% 100%)`,
                      }}
                    />
                    <table className="catalog-pie-legend-table" aria-label="Volume breakdown">
                      <tbody>
                        <tr>
                          <td className="catalog-pie-legend-td-swatch">
                            <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[0] }} />
                          </td>
                          <td>During key event</td>
                          <td className="catalog-pie-legend-td-num">
                            {salesByKeyEvent.duringKeyEvent.quantity.toLocaleString()}
                          </td>
                          <td className="catalog-pie-legend-td-num">{volumeDuringPct.toFixed(1)}%</td>
                        </tr>
                        <tr>
                          <td className="catalog-pie-legend-td-swatch">
                            <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[1] }} />
                          </td>
                          <td>Outside key event</td>
                          <td className="catalog-pie-legend-td-num">
                            {salesByKeyEvent.outsideKeyEvent.quantity.toLocaleString()}
                          </td>
                          <td className="catalog-pie-legend-td-num">{volumeOutsidePct.toFixed(1)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="catalog-sales-pie-block">
                    <h4 className="catalog-sales-pie-title">By revenue</h4>
                    <div
                      className="catalog-pie-chart catalog-sales-pie"
                      role="img"
                      aria-label="Sales by revenue: during key event vs outside"
                      style={{
                        background:
                          totalRev === 0
                            ? 'var(--color-surface-elevated)'
                            : `conic-gradient(${PIE_COLORS[0]} 0% ${revenueDuringPct}%, ${PIE_COLORS[1]} ${revenueDuringPct}% 100%)`,
                      }}
                    />
                    <table className="catalog-pie-legend-table" aria-label="Revenue breakdown">
                      <tbody>
                        <tr>
                          <td className="catalog-pie-legend-td-swatch">
                            <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[0] }} />
                          </td>
                          <td>During key event</td>
                          <td className="catalog-pie-legend-td-num">
                            {formatCurrency(salesByKeyEvent.duringKeyEvent.revenue, privacyMask)}
                          </td>
                          <td className="catalog-pie-legend-td-num">{revenueDuringPct.toFixed(1)}%</td>
                        </tr>
                        <tr>
                          <td className="catalog-pie-legend-td-swatch">
                            <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[1] }} />
                          </td>
                          <td>Outside key event</td>
                          <td className="catalog-pie-legend-td-num">
                            {formatCurrency(salesByKeyEvent.outsideKeyEvent.revenue, privacyMask)}
                          </td>
                          <td className="catalog-pie-legend-td-num">{revenueOutsidePct.toFixed(1)}%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {timeRepartition != null && (
                    <div className="catalog-sales-pie-block">
                      <h4 className="catalog-sales-pie-title">By time</h4>
                      <div
                        className="catalog-pie-chart catalog-sales-pie"
                        role="img"
                        aria-label="Time repartition: during key event vs outside (since first sale)"
                        style={{
                          background: `conic-gradient(${PIE_COLORS[0]} 0% ${timeRepartition.duringPct}%, ${PIE_COLORS[1]} ${timeRepartition.duringPct}% 100%)`,
                        }}
                      />
                      <table className="catalog-pie-legend-table" aria-label="Time breakdown">
                        <tbody>
                          <tr>
                            <td className="catalog-pie-legend-td-swatch">
                              <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[0] }} />
                            </td>
                            <td>During key event</td>
                            <td className="catalog-pie-legend-td-num">
                              {timeRepartition.duringKeyEventDays.toFixed(0)} days
                            </td>
                            <td className="catalog-pie-legend-td-num">{timeRepartition.duringPct.toFixed(1)}%</td>
                          </tr>
                          <tr>
                            <td className="catalog-pie-legend-td-swatch">
                              <span className="catalog-pie-legend-swatch" style={{ backgroundColor: PIE_COLORS[1] }} />
                            </td>
                            <td>Outside key event</td>
                            <td className="catalog-pie-legend-td-num">
                              {timeRepartition.outsideKeyEventDays.toFixed(0)} days
                            </td>
                            <td className="catalog-pie-legend-td-num">{timeRepartition.outsidePct.toFixed(1)}%</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                {salesLeaderboardByKeyEvent.length > 0 && (
                  <div className="catalog-sales-leaderboard">
                    <div className="catalog-sales-leaderboard-header">
                      <div>
                        <h4 className="catalog-sales-leaderboard-title">Sales leaderboard</h4>
                        <p className="catalog-sales-leaderboard-desc">
                          {weightSalesByDuration
                            ? 'Ranked by revenue and quantity per day (short, high-performing sales rank higher).'
                            : 'Best key events ranked by quantity and revenue during each sale.'}
                        </p>
                      </div>
                      <label className="catalog-weight-checkbox">
                        <input
                          type="checkbox"
                          checked={weightSalesByDuration}
                          onChange={(e) => setWeightSalesByDuration(e.target.checked)}
                          aria-describedby="catalog-sales-weight-help"
                        />
                        <span>Weight by duration</span>
                        <span
                          id="catalog-sales-weight-help"
                          className="catalog-weight-tooltip"
                          title="Rank by revenue and quantity per day. Short sales that generate a lot of volume rank higher."
                        >
                          ?
                        </span>
                      </label>
                    </div>
                    <div className="table-wrapper">
                      <table className="data-table" aria-label="Sales leaderboard by key event">
                        <thead>
                          <tr>
                            <th>Rank</th>
                            <th>Key event</th>
                            {weightSalesByDuration && (
                              <th className="data-table-num">Days</th>
                            )}
                            <th className="data-table-num">Quantity</th>
                            <th className="data-table-num">Revenue</th>
                          </tr>
                        </thead>
                        <tbody>
                          {salesLeaderboardByKeyEvent.map((row, index) => (
                            <tr key={`${row.name}-${row.startDate}-${row.endDate}`}>
                              <td>{index + 1}</td>
                              <td>
                                {row.name} {formatKeyEventPeriod(row.startDate)}
                              </td>
                              {weightSalesByDuration && (
                                <td className="data-table-num">{row.durationDays}</td>
                              )}
                              <td className="data-table-num">{row.quantity.toLocaleString()}</td>
                              <td className="data-table-num">{formatCurrency(row.revenue, privacyMask)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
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
