import { useMemo, useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  getAvailableYears,
  getYearOverYearComparison,
  getSalesByMonthForYear,
  type MonthComparisonRow,
} from '../utils/seasonality';
import type { MonthlySalesPoint } from '../utils/monthlySales';

const MONTH_COLORS = [
  '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#06B6D4',
  '#6366F1', '#F97316', '#14B8A6', '#A855F7', '#EF4444', '#84CC16',
];

const EMPTY_MONTH_COLOR = 'var(--color-border)';

function formatUSD(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

interface SeasonalityAnalysisCardProps {
  monthlySalesData: MonthlySalesPoint[];
  monthlyUnitsData?: MonthlySalesPoint[];
  privacyMask?: boolean;
}

type TabId = 'yoy' | 'monthly';
type YoyViewBy = 'amount' | 'units';

export default function SeasonalityAnalysisCard({
  monthlySalesData,
  monthlyUnitsData = [],
  privacyMask = false,
}: SeasonalityAnalysisCardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('yoy');
  const [yoyViewBy, setYoyViewBy] = useState<YoyViewBy>('amount');
  const availableYears = useMemo(
    () => getAvailableYears(monthlySalesData),
    [monthlySalesData],
  );

  const currentYear = new Date().getFullYear();
  const defaultBaseYear = availableYears.includes(currentYear) ? currentYear : availableYears[availableYears.length - 1] ?? currentYear;
  const defaultCompareYear = availableYears.includes(currentYear - 1) ? currentYear - 1 : availableYears[availableYears.length - 2] ?? defaultBaseYear - 1;

  const [baseYear, setBaseYear] = useState(defaultBaseYear);
  const [compareYear, setCompareYear] = useState(defaultCompareYear);
  const [pieYear, setPieYear] = useState(defaultBaseYear);

  const effectiveBaseYear = availableYears.includes(baseYear) ? baseYear : defaultBaseYear;
  const effectiveCompareYear = availableYears.includes(compareYear) ? compareYear : defaultCompareYear;
  const effectivePieYear = availableYears.includes(pieYear) ? pieYear : defaultBaseYear;

  const yoyData = yoyViewBy === 'amount' ? monthlySalesData : monthlyUnitsData;
  const yoyRows = useMemo(
    () => getYearOverYearComparison(yoyData, effectiveBaseYear, effectiveCompareYear),
    [yoyData, effectiveBaseYear, effectiveCompareYear],
  );

  const monthlyPieData = useMemo(() => {
    const byMonth = getSalesByMonthForYear(monthlySalesData, effectivePieYear);
    const total = byMonth.reduce((s, m) => s + m.sales, 0);
    const emptyCount = byMonth.filter((m) => m.sales === 0).length;
    const tinyShare = total > 0 && emptyCount > 0 ? total * 0.002 : 1;
    return byMonth.map((m) => ({
      name: m.monthName,
      value: m.sales,
      monthIndex: m.monthIndex,
      hasSales: m.sales > 0,
      displayValue: m.sales > 0 ? m.sales : tinyShare,
      percent: total > 0 && m.sales > 0 ? (m.sales / total) * 100 : 0,
    }));
  }, [monthlySalesData, effectivePieYear]);

  const hasData = monthlySalesData.length > 0 && availableYears.length > 0;

  if (!hasData) {
    return (
      <div className="card seasonality-card">
        <h3 className="catalog-analysis-title">Seasonality analysis</h3>
        <div className="empty-state">
          <p>Import daily sales and/or monthly reports to see seasonality analysis.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card seasonality-card">
      <div className="catalog-analysis-header">
        <div className="catalog-analysis-header-left">
          <h3 className="catalog-analysis-title">Seasonality analysis</h3>
          <div
            className="chart-view-toggle"
            role="tablist"
            aria-label="Seasonality analysis tabs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'yoy'}
              className={`chart-view-toggle-btn ${activeTab === 'yoy' ? 'active' : ''}`}
              onClick={() => setActiveTab('yoy')}
            >
              Year over Year Analysis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'monthly'}
              className={`chart-view-toggle-btn ${activeTab === 'monthly' ? 'active' : ''}`}
              onClick={() => setActiveTab('monthly')}
            >
              Monthly performance
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'yoy' && (
        <div className="seasonality-yoy">
          <div className="seasonality-yoy-controls">
            <p className="seasonality-compare-label">
              Compare{' '}
              <select
                value={effectiveCompareYear}
                onChange={(e) => setCompareYear(Number(e.target.value))}
                className="seasonality-select seasonality-select-inline"
                aria-label="First year to compare"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              {' '}with{' '}
              <select
                value={effectiveBaseYear}
                onChange={(e) => setBaseYear(Number(e.target.value))}
                className="seasonality-select seasonality-select-inline"
                aria-label="Second year to compare"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              {' '}by{' '}
              <select
                value={yoyViewBy}
                onChange={(e) => setYoyViewBy(e.target.value as YoyViewBy)}
                className="seasonality-select seasonality-select-inline"
                aria-label="View by amount or units"
              >
                <option value="amount">amount</option>
                <option value="units">units</option>
              </select>
              .
            </p>
          </div>
          <p className="seasonality-source">
            {yoyViewBy === 'amount' ? 'Total sales per month.' : 'Total units per month.'} Data source: daily sales and monthly reports.
          </p>
          <div className="seasonality-table-wrap">
            <table className="seasonality-table" role="table">
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">{effectiveCompareYear} {yoyViewBy === 'amount' ? 'sales' : 'units'}</th>
                  <th scope="col">{effectiveBaseYear} {yoyViewBy === 'amount' ? 'sales' : 'units'}</th>
                  <th scope="col">{yoyViewBy === 'amount' ? '$ change' : 'Change'}</th>
                  <th scope="col">% change</th>
                </tr>
              </thead>
              <tbody>
                {yoyRows.map((row) => (
                  <YoYRow
                    key={row.monthIndex}
                    row={row}
                    privacyMask={privacyMask}
                    viewBy={yoyViewBy}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <div className="seasonality-yoy-chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart
                data={yoyRows.map((row) => ({
                  month: row.monthName,
                  [String(effectiveCompareYear)]: row.compareSales,
                  [String(effectiveBaseYear)]: row.baseSales,
                }))}
                margin={{ top: 10, right: 10, left: 0, bottom: 6 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="month"
                  stroke="var(--color-text-tertiary)"
                  tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                  tickMargin={8}
                />
                <YAxis
                  stroke="var(--color-text-tertiary)"
                  tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                  tickFormatter={(v) => yoyViewBy === 'amount' ? formatCurrency(v, privacyMask) : String(Number(v).toLocaleString())}
                  tickMargin={8}
                  domain={[0, 'auto']}
                />
                <Tooltip
                  formatter={(value: number | undefined) => value == null ? '' : (yoyViewBy === 'amount' ? formatCurrency(value, privacyMask) : Number(value).toLocaleString())}
                  labelFormatter={(label) => label}
                  contentStyle={{
                    background: 'var(--color-bg-secondary)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-md)',
                  }}
                  labelStyle={{ color: 'var(--color-text-primary)' }}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '12px' }}
                  formatter={(value) => value}
                  iconType="line"
                  iconSize={10}
                />
                <Line
                  type="monotone"
                  dataKey={String(effectiveCompareYear)}
                  name={String(effectiveCompareYear)}
                  stroke="var(--color-primary)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-primary)', strokeWidth: 0 }}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-bg-secondary)' }}
                />
                <Line
                  type="monotone"
                  dataKey={String(effectiveBaseYear)}
                  name={String(effectiveBaseYear)}
                  stroke="var(--color-warning)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--color-warning)', strokeWidth: 0 }}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-bg-secondary)' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {activeTab === 'monthly' && (
        <div className="seasonality-monthly">
          <div className="seasonality-monthly-controls">
            <label className="seasonality-select-wrap">
              <span className="seasonality-select-label">Year</span>
              <select
                value={effectivePieYear}
                onChange={(e) => setPieYear(Number(e.target.value))}
                className="seasonality-select"
                aria-label="Year for monthly performance"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="seasonality-source">
            Sales share by month (daily sales + monthly reports). Months without sales appear as empty.
          </p>
          <div className="seasonality-pie-wrap">
            <ResponsiveContainer width="100%" height={320}>
              <PieChart>
                <Pie
                  data={monthlyPieData}
                  dataKey="displayValue"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius="75%"
                  label={(props: { name?: string; value?: number; hasSales?: boolean }) => {
                    const name = props.name ?? '';
                    const hasSales = 'hasSales' in props && props.hasSales;
                    const value = props.value ?? 0;
                    return hasSales ? `${name}: ${formatCurrency(value, privacyMask)}` : name;
                  }}
                >
                  {monthlyPieData.map((entry) => (
                    <Cell
                      key={`cell-${entry.monthIndex}`}
                      fill={entry.hasSales ? MONTH_COLORS[(entry.monthIndex - 1) % MONTH_COLORS.length] : EMPTY_MONTH_COLOR}
                      stroke="var(--color-bg-secondary)"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const p = payload[0].payload;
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
                        <p style={{ margin: 0, fontWeight: 600 }}>{p.name}</p>
                        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-text-tertiary)' }}>
                          {p.hasSales
                            ? `${formatCurrency(p.value, privacyMask)} (${(p.percent as number).toFixed(1)}%)`
                            : 'No sales'}
                        </p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

function YoYRow({
  row,
  privacyMask,
  viewBy,
}: {
  row: MonthComparisonRow;
  privacyMask: boolean;
  viewBy: YoyViewBy;
}) {
  const noComparisonSales = row.compareSales === 0 || row.baseSales === 0;
  const diffPositive = !noComparisonSales && row.diffDollars > 0;
  const diffNegative = !noComparisonSales && row.diffDollars < 0;
  const diffNeutral = !noComparisonSales && row.diffDollars === 0;
  const diffClass = diffPositive ? 'seasonality-diff--up' : diffNegative ? 'seasonality-diff--down' : diffNeutral ? 'seasonality-diff--neutral' : '';
  const formatVal = viewBy === 'amount' ? (n: number) => formatCurrency(n, privacyMask) : (n: number) => n.toLocaleString();
  const changeStr = noComparisonSales ? '—' : (row.diffDollars === 0 ? '—' : viewBy === 'amount' ? `${row.diffDollars >= 0 ? '+' : ''}${formatCurrency(row.diffDollars, privacyMask)}` : `${row.diffDollars >= 0 ? '+' : ''}${Math.round(row.diffDollars).toLocaleString()}`);
  const pctStr = noComparisonSales || row.diffPercent == null ? '—' : `${row.diffPercent >= 0 ? '+' : ''}${row.diffPercent.toFixed(1)}%`;
  return (
    <tr>
      <td>{row.monthName}</td>
      <td>{formatVal(row.compareSales)}</td>
      <td>{formatVal(row.baseSales)}</td>
      <td className={diffClass}>{changeStr}</td>
      <td className={diffClass}>{pctStr}</td>
    </tr>
  );
}
