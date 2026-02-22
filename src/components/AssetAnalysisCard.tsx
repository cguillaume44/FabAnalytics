import { useMemo, useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { getCatalogLeaderboard } from '../utils/catalogAnalysis';
import {
  getDailyVolumePriceSeries,
  getPriceKPIs,
  getUnitsPerMonthKPI,
  getSaleEveryXDaysKPI,
  getPriceDistribution,
  type DailyVolumePricePoint,
} from '../utils/assetAnalysis';
import type { CSVRow, MonthlyReportRow } from '../types/csv';
import KPICard from './KPICard';

const ASSET_FORMULA = {
  unitsPerMonth:
    'Average units sold per calendar month. Formula: total units ÷ number of months between first and last sale (inclusive).',
  saleEveryDays:
    'Average interval between days with at least one sale. Formula: (last sale date − first sale date + 1) days ÷ count of distinct days with sales (daily data only).',
  mostPopularPrice:
    'The price at which the most units were sold (mode of unit-weighted prices). Formula: price with max count of units.',
  averagePrice:
    'Average price per unit sold. Formula: sum of (price × quantity) over all rows ÷ total units.',
  medianPrice:
    'Middle value when all unit prices are sorted. Formula: median of the list of prices (one entry per unit sold).',
  minMax: 'Lowest and highest price at which at least one unit was sold.',
  distinctPrices: 'Number of unique price points at which this asset was sold.',
} as const;

export type AssetAnalysisTab = 'volume-price' | 'price-insights';

export type PriceLineMode = 'personal' | 'professional';

function formatUSD(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

/** Use only days that have sales for the given licence (ignore days without sales for that licence). */
function onlyDaysWithSalesForLicence(
  series: DailyVolumePricePoint[],
  mode: PriceLineMode,
): DailyVolumePricePoint[] {
  return series.filter((p) =>
    mode === 'personal' ? p.personalVolume > 0 : p.professionalVolume > 0,
  );
}

function formatChartDate(ymd: string): string {
  const d = new Date(ymd + 'T12:00:00');
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface AssetAnalysisCardProps {
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
  privacyMask?: boolean;
}

export default function AssetAnalysisCard({
  dailySales,
  monthlyReports,
  privacyMask = false,
}: AssetAnalysisCardProps) {
  const [selectedAsset, setSelectedAsset] = useState<string>('');
  const [tab, setTab] = useState<AssetAnalysisTab>('volume-price');
  const [priceLineMode, setPriceLineMode] = useState<PriceLineMode>('personal');

  const { assets } = useMemo(
    () => getCatalogLeaderboard(dailySales, monthlyReports),
    [dailySales, monthlyReports],
  );

  /** Exclude free assets (sale price 0) from price analysis dropdown. */
  const sortedAssets = useMemo(
    () =>
      [...assets]
        .filter((a) => a.revenue > 0)
        .sort((a, b) => a.assetName.localeCompare(b.assetName)),
    [assets],
  );

  const effectiveAsset = useMemo(() => {
    if (selectedAsset && sortedAssets.some((a) => a.assetName === selectedAsset))
      return selectedAsset;
    return sortedAssets[0]?.assetName ?? '';
  }, [selectedAsset, sortedAssets]);

  const dailySeries = useMemo(
    () => getDailyVolumePriceSeries(dailySales, effectiveAsset),
    [dailySales, effectiveAsset],
  );

  const chartData = useMemo(
    () => onlyDaysWithSalesForLicence(dailySeries, priceLineMode),
    [dailySeries, priceLineMode],
  );

  /** Chart data with price ≤ 0 as null so the price line is not drawn for those points. */
  const chartDataForChart = useMemo(
    () =>
      chartData.map((d) => ({
        ...d,
        personalPriceAvg: d.personalPriceAvg > 0 ? d.personalPriceAvg : null,
        professionalPriceAvg: d.professionalPriceAvg > 0 ? d.professionalPriceAvg : null,
      })),
    [chartData],
  );

  const priceKPIs = useMemo(
    () => getPriceKPIs(dailySales, monthlyReports, effectiveAsset),
    [dailySales, monthlyReports, effectiveAsset],
  );

  const unitsPerMonthKPI = useMemo(
    () => getUnitsPerMonthKPI(dailySales, monthlyReports, effectiveAsset),
    [dailySales, monthlyReports, effectiveAsset],
  );

  const saleEveryXDaysKPI = useMemo(
    () => getSaleEveryXDaysKPI(dailySales, monthlyReports, effectiveAsset),
    [dailySales, monthlyReports, effectiveAsset],
  );

  const priceDistribution = useMemo(
    () => getPriceDistribution(dailySales, monthlyReports, effectiveAsset),
    [dailySales, monthlyReports, effectiveAsset],
  );

  const hasNoAssets = sortedAssets.length === 0;
  const hasVolumePriceData = chartData.length > 0;
  const hasPriceInsightsData = priceKPIs != null;

  const renderVolumePriceTooltip = (props: unknown) => {
    const { active, payload, label } = (props as { active?: boolean; payload?: unknown[]; label?: string }) ?? {};
    if (!active || !payload?.length || !label) return null;
    const point = chartData.find((d) => d.date === label);
    if (!point) return null;
    return (
      <div
        className="recharts-default-tooltip"
        style={{
          padding: '8px 12px',
          background: 'var(--color-bg-secondary)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
        }}
      >
        <p style={{ margin: '0 0 6px 0', fontWeight: 600 }}>
          {formatChartDate(label)}
        </p>
        <p style={{ margin: '0 0 6px 0', fontSize: 11, color: 'var(--color-text-tertiary)' }}>
          {priceLineMode === 'personal' ? 'Personal' : 'Professional'} volume: {(priceLineMode === 'personal' ? point.personalVolume : point.professionalVolume).toLocaleString()}
        </p>
        <p style={{ margin: 0, fontSize: 11, color: 'var(--color-text-tertiary)' }}>
          {priceLineMode === 'personal' ? 'Personal' : 'Professional'} price: {(priceLineMode === 'personal' ? point.personalPriceAvg : point.professionalPriceAvg) > 0
            ? formatCurrency(priceLineMode === 'personal' ? point.personalPriceAvg : point.professionalPriceAvg, privacyMask)
            : '—'}
        </p>
      </div>
    );
  };

  if (hasNoAssets) {
    return (
      <div className="card">
        <h3 className="catalog-analysis-title">Asset analysis</h3>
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
          <h3 className="catalog-analysis-title">Asset analysis</h3>
          <select
            className="asset-analysis-select"
            value={effectiveAsset}
            onChange={(e) => setSelectedAsset(e.target.value)}
            aria-label="Select an asset"
          >
            {sortedAssets.map((a) => (
              <option key={a.assetName} value={a.assetName}>
                {a.assetName}
              </option>
            ))}
          </select>
          <div
            className="chart-view-toggle"
            role="tablist"
            aria-label="Asset analysis tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'volume-price'}
              className={`chart-view-toggle-btn ${tab === 'volume-price' ? 'active' : ''}`}
              onClick={() => setTab('volume-price')}
            >
              Volume & price
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'price-insights'}
              className={`chart-view-toggle-btn ${tab === 'price-insights' ? 'active' : ''}`}
              onClick={() => setTab('price-insights')}
            >
              Price insights
            </button>
          </div>
        </div>
        <span className="monthly-sales-chart-source">
          {tab === 'volume-price'
            ? 'Data source: Daily sales only'
            : 'Data source: Daily sales + monthly reports'}
        </span>
      </div>

      {tab === 'volume-price' && (
        <>
          {!hasVolumePriceData ? (
            <>
              {dailySeries.length > 0 && (
                <div
                  className="chart-view-toggle asset-analysis-price-toggle"
                  role="tablist"
                  aria-label="Volume and price by licence"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={priceLineMode === 'personal'}
                    className={`chart-view-toggle-btn ${priceLineMode === 'personal' ? 'active' : ''}`}
                    onClick={() => setPriceLineMode('personal')}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={priceLineMode === 'professional'}
                    className={`chart-view-toggle-btn ${priceLineMode === 'professional' ? 'active' : ''}`}
                    onClick={() => setPriceLineMode('professional')}
                  >
                    Professional
                  </button>
                </div>
              )}
              <div className="empty-state">
                <p>
                  {dailySeries.length === 0
                    ? 'No volume/price data for this asset. Import daily sales with date and asset columns.'
                    : `No sales for ${priceLineMode === 'personal' ? 'Personal' : 'Professional'} in the selected data.`}
                </p>
              </div>
            </>
          ) : (
            <div className="asset-analysis-chart-wrap">
              <div
                className="chart-view-toggle asset-analysis-price-toggle"
                role="tablist"
                aria-label="Volume and price by licence"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={priceLineMode === 'personal'}
                  className={`chart-view-toggle-btn ${priceLineMode === 'personal' ? 'active' : ''}`}
                  onClick={() => setPriceLineMode('personal')}
                >
                  Personal
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={priceLineMode === 'professional'}
                  className={`chart-view-toggle-btn ${priceLineMode === 'professional' ? 'active' : ''}`}
                  onClick={() => setPriceLineMode('professional')}
                >
                  Professional
                </button>
              </div>
              <ResponsiveContainer width="100%" height={320}>
                <ComposedChart
                  data={chartDataForChart}
                  margin={{ top: 16, right: 24, left: 0, bottom: 8 }}
                  barCategoryGap="20%"
                  barSize={32}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="var(--color-text-tertiary)"
                    tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                    tickFormatter={(v) => {
                      const d = new Date(v + 'T12:00:00');
                      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                    }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    yAxisId="volume"
                    orientation="left"
                    domain={[0, 'auto']}
                    tickFormatter={(v) => (typeof v === 'number' ? v.toLocaleString() : v)}
                    stroke="var(--color-text-tertiary)"
                    tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                  />
                  <YAxis
                    yAxisId="price"
                    orientation="right"
                    domain={[0, 'auto']}
                    tickFormatter={(v) => formatCurrency(Number(v), privacyMask)}
                    stroke="var(--color-text-tertiary)"
                    tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                  />
                  <Tooltip content={renderVolumePriceTooltip} />
                  <Legend />
                  {priceLineMode === 'personal' ? (
                    <Bar
                      dataKey="personalVolume"
                      name="Personal volume"
                      yAxisId="volume"
                      fill="var(--color-primary)"
                      radius={[2, 2, 2, 2]}
                    />
                  ) : (
                    <Bar
                      dataKey="professionalVolume"
                      name="Professional volume"
                      yAxisId="volume"
                      fill="var(--color-chart-primary)"
                      radius={[2, 2, 2, 2]}
                    />
                  )}
                  {priceLineMode === 'personal' ? (
                    <Line
                      type="monotone"
                      dataKey="personalPriceAvg"
                      name="Personal price (avg)"
                      yAxisId="price"
                      stroke="var(--color-success)"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  ) : (
                    <Line
                      type="monotone"
                      dataKey="professionalPriceAvg"
                      name="Professional price (avg)"
                      yAxisId="price"
                      stroke="var(--color-warning)"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
              {(unitsPerMonthKPI != null || saleEveryXDaysKPI != null) && (
                <div className="asset-analysis-volume-kpis kpi-cards kpi-cards--compact">
                  {unitsPerMonthKPI != null && (
                    <KPICard label="Units per month on average" formulaHelp={ASSET_FORMULA.unitsPerMonth}>
                      {unitsPerMonthKPI.unitsPerMonth.toLocaleString(undefined, {
                        maximumFractionDigits: 1,
                        minimumFractionDigits: 0,
                      })}
                    </KPICard>
                  )}
                  {saleEveryXDaysKPI != null && (
                    <KPICard label="Sale every" formulaHelp={ASSET_FORMULA.saleEveryDays}>
                      {saleEveryXDaysKPI.saleEveryDays.toLocaleString(undefined, {
                        maximumFractionDigits: 1,
                        minimumFractionDigits: 1,
                      })}{' '}
                      days
                    </KPICard>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'price-insights' && (
        <>
          {!hasPriceInsightsData ? (
            <div className="empty-state">
              <p>No price data for this asset.</p>
            </div>
          ) : (
            <div className="asset-analysis-kpis">
              <div className="asset-analysis-kpi-grid kpi-cards kpi-cards--compact">
                <KPICard label="Most popular price" formulaHelp={ASSET_FORMULA.mostPopularPrice}>
                  {formatCurrency(priceKPIs!.mostPopularPrice, privacyMask)}
                </KPICard>
                <KPICard label="Average price" formulaHelp={ASSET_FORMULA.averagePrice}>
                  {formatCurrency(priceKPIs!.averagePrice, privacyMask)}
                </KPICard>
                <KPICard label="Median price" formulaHelp={ASSET_FORMULA.medianPrice}>
                  {formatCurrency(priceKPIs!.medianPrice, privacyMask)}
                </KPICard>
                <KPICard label="Min / Max" formulaHelp={ASSET_FORMULA.minMax}>
                  {formatCurrency(priceKPIs!.minPrice, privacyMask)} / {formatCurrency(priceKPIs!.maxPrice, privacyMask)}
                </KPICard>
                <KPICard label="Distinct prices" formulaHelp={ASSET_FORMULA.distinctPrices}>
                  {priceKPIs!.distinctPrices}
                </KPICard>
              </div>
              {priceDistribution.length > 0 && (
                <div className="asset-analysis-histogram-wrap">
                  <h4 className="asset-analysis-histogram-title">Price distribution</h4>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={priceDistribution}
                      margin={{ top: 8, right: 16, left: 0, bottom: 56 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                      <XAxis
                        dataKey="bucketLabel"
                        stroke="var(--color-text-tertiary)"
                        tick={{ fill: 'var(--color-text-secondary)', fontSize: 10 }}
                        interval={0}
                        angle={-45}
                        textAnchor="end"
                        height={56}
                        tickMargin={8}
                      />
                      <YAxis
                        allowDecimals={false}
                        stroke="var(--color-text-tertiary)"
                        tick={{ fill: 'var(--color-text-secondary)', fontSize: 11 }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.[0]) return null;
                          const d = payload[0].payload;
                          return (
                            <div
                              className="recharts-default-tooltip"
                              style={{
                                padding: '6px 10px',
                                background: 'var(--color-bg-secondary)',
                                border: '1px solid var(--color-border)',
                                borderRadius: 'var(--radius-md)',
                              }}
                            >
                              <div style={{ fontWeight: 600 }}>{d.bucketLabel}</div>
                              <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)' }}>
                                {d.count} unit{d.count !== 1 ? 's' : ''} sold
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Units sold"
                        fill="var(--color-primary)"
                        radius={[2, 2, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="asset-analysis-licence-table-wrap">
                <table className="asset-analysis-licence-table" aria-label="Price by licence">
                  <thead>
                    <tr>
                      <th>Licence</th>
                      <th className="asset-analysis-kpi-th-num">Units</th>
                      <th className="asset-analysis-kpi-th-num">Revenue</th>
                      <th className="asset-analysis-kpi-th-num">Avg price</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Personal</td>
                      <td className="asset-analysis-kpi-td-num">
                        {priceKPIs!.byLicence.personal.units.toLocaleString()}
                      </td>
                      <td className="asset-analysis-kpi-td-num">
                        {formatCurrency(priceKPIs!.byLicence.personal.revenue, privacyMask)}
                      </td>
                      <td className="asset-analysis-kpi-td-num">
                        {formatCurrency(priceKPIs!.byLicence.personal.average, privacyMask)}
                      </td>
                    </tr>
                    <tr>
                      <td>Professional</td>
                      <td className="asset-analysis-kpi-td-num">
                        {priceKPIs!.byLicence.professional.units.toLocaleString()}
                      </td>
                      <td className="asset-analysis-kpi-td-num">
                        {formatCurrency(priceKPIs!.byLicence.professional.revenue, privacyMask)}
                      </td>
                      <td className="asset-analysis-kpi-td-num">
                        {formatCurrency(priceKPIs!.byLicence.professional.average, privacyMask)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
