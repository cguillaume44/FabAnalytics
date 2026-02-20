import { useRef, useState, useEffect, useMemo } from 'react';
import type { MonthlySalesPoint } from '../utils/monthlySales';

export type ChartViewMode = 'monthly' | 'yearly';

interface YearlyPoint {
  year: string;
  sales: number;
}

const SHORT_MONTHS = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function getMonthLabel(ym: string): string {
  const [, m] = ym.split('-');
  return SHORT_MONTHS[parseInt(m!, 10)] ?? m ?? '';
}

function getYear(ym: string): string {
  const [y] = ym.split('-');
  return y ?? '';
}

function formatMonthYear(ym: string): string {
  const monthStr = getMonthLabel(ym);
  const yearStr = getYear(ym);
  return `${monthStr} ${yearStr}`;
}

function aggregateByYear(data: MonthlySalesPoint[]): YearlyPoint[] {
  const byYear = new Map<string, number>();
  for (const point of data) {
    const year = getYear(point.month);
    byYear.set(year, (byYear.get(year) ?? 0) + point.sales);
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([year, sales]) => ({ year, sales }));
}

function formatUSD(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

/** Smallest "nice" value >= max for a tight but readable Y scale */
function computeNiceMax(maxSales: number): number {
  if (maxSales <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxSales)));
  const normalized = maxSales / magnitude;
  const steps = [1, 2, 2.5, 5, 7.5, 10];
  const step = steps.find((s) => s >= normalized) ?? 10;
  return step * magnitude;
}

/**
 * Calculate smart window size for moving average based on data length
 */
function getMovingAverageWindow(dataLength: number): number {
  if (dataLength < 6) return 3;
  if (dataLength <= 12) return 6;
  return 12;
}

/**
 * Calculate moving average for each point
 */
function calculateMovingAverage(data: MonthlySalesPoint[], window: number): number[] {
  const result: number[] = [];
  
  for (let i = 0; i < data.length; i++) {
    const start = Math.max(0, i - Math.floor(window / 2));
    const end = Math.min(data.length, i + Math.ceil(window / 2));
    const windowData = data.slice(start, end);
    const sum = windowData.reduce((acc, d) => acc + d.sales, 0);
    result.push(sum / windowData.length);
  }
  
  return result;
}

interface Props {
  data: MonthlySalesPoint[];
  viewMode: ChartViewMode;
  onViewModeChange: (mode: ChartViewMode) => void;
  privacyMask?: boolean;
}

/** One point for rendering (monthly or yearly) */
interface DisplayPoint {
  key: string;
  label: string;
  shortLabel: string;
  sales: number;
}

const CHART_HEIGHT = 260;
const TOP_PAD = 30;
const BOTTOM_PAD = 62;
const LEFT_PAD = 54;
const RIGHT_PAD = 16;
const BAR_GAP_RATIO = 0.3;
const Y_TICK_COUNT = 5;
const LABEL_ANGLE = -90;
const YEAR_LABEL_OFFSET = 26; /* px below month label for horizontal year */

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

export default function MonthlySalesChart({ data, viewMode, onViewModeChange, privacyMask = false }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hovered, setHovered] = useState<number | null>(null);

  const yearlyData = useMemo(() => aggregateByYear(data), [data]);
  const hasYearlyView = yearlyData.length > 0;

  const displayData: DisplayPoint[] = useMemo(() => {
    if (viewMode === 'yearly') {
      return yearlyData.map((d) => ({
        key: d.year,
        label: d.year,
        shortLabel: d.year,
        sales: d.sales,
      }));
    }
    return data.map((d) => ({
      key: d.month,
      label: formatMonthYear(d.month),
      shortLabel: getMonthLabel(d.month),
      sales: d.sales,
    }));
  }, [viewMode, data, yearlyData]);

  const monthlySalesForMovingAvg = viewMode === 'monthly' ? data : [];

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setWidth(entry.contentRect.width);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  if (data.length === 0) {
    return (
      <div className="monthly-sales-chart">
        <div className="monthly-sales-chart-header">
          <div className="monthly-sales-chart-header-left">
            <h3 className="monthly-sales-chart-title">
              {viewMode === 'monthly' ? 'Monthly payout' : 'Yearly payout'}
            </h3>
          </div>
          <span className="monthly-sales-chart-source">Data source: Monthly payout history</span>
        </div>
        <div className="empty-state">
          <h2>No Dataset Loaded</h2>
          <p>Import your sales data to get started with analytics</p>
        </div>
      </div>
    );
  }

  const maxSales = Math.max(...displayData.map((d) => d.sales), 1);

  const plotW = width - LEFT_PAD - RIGHT_PAD;
  const plotH = CHART_HEIGHT - TOP_PAD - BOTTOM_PAD;
  const barSlotW = plotW / displayData.length;
  const barW = barSlotW * (1 - BAR_GAP_RATIO);

  // Moving average only in monthly view
  const movingAvgWindow = getMovingAverageWindow(monthlySalesForMovingAvg.length);
  const movingAverages = calculateMovingAverage(monthlySalesForMovingAvg, movingAvgWindow);
  const maxMovingAvg = Math.max(...movingAverages, 1);
  const showMovingAverage = viewMode === 'monthly' && movingAverages.length > 0;

  const niceMax = computeNiceMax(
    showMovingAverage ? Math.max(maxSales, maxMovingAvg) : maxSales
  );
  const yScale = (v: number) => plotH - (v / niceMax) * plotH;

  const yTicks: number[] = [];
  for (let i = 0; i <= Y_TICK_COUNT; i++) {
    yTicks.push((niceMax / Y_TICK_COUNT) * i);
  }

  return (
    <div ref={containerRef} className="monthly-sales-chart">
      <div className="monthly-sales-chart-header">
        <div className="monthly-sales-chart-header-left">
          <h3 className="monthly-sales-chart-title">
            {viewMode === 'monthly' ? 'Monthly payout' : 'Yearly payout'}
          </h3>
          {hasYearlyView && (
            <div className="chart-view-toggle" role="tablist" aria-label="Chart view">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'monthly'}
                className={`chart-view-toggle-btn ${viewMode === 'monthly' ? 'active' : ''}`}
                onClick={() => onViewModeChange('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'yearly'}
                className={`chart-view-toggle-btn ${viewMode === 'yearly' ? 'active' : ''}`}
                onClick={() => onViewModeChange('yearly')}
              >
                Yearly
              </button>
            </div>
          )}
        </div>
        <span className="monthly-sales-chart-source">Data source: Monthly payout history</span>
      </div>
      <svg
        width={width}
        height={CHART_HEIGHT}
        viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
        role="img"
        aria-label={viewMode === 'monthly' ? 'Monthly sales bar chart' : 'Yearly sales bar chart'}
      >
        {/* Y-axis grid lines and labels */}
        {yTicks.map((tick) => {
          const y = TOP_PAD + yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={LEFT_PAD}
                y1={y}
                x2={width - RIGHT_PAD}
                y2={y}
                stroke="var(--color-border-light)"
                strokeDasharray={tick === 0 ? undefined : '4 4'}
              />
              <text
                x={LEFT_PAD - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--color-text-tertiary)"
                fontSize={11}
                fontFamily="var(--font-family)"
              >
                {formatCurrency(tick, privacyMask)}
              </text>
            </g>
          );
        })}

        {/* Moving average line (monthly view only) */}
        {showMovingAverage && (
          <polyline
            points={movingAverages
              .map((avg, i) => {
                const x = LEFT_PAD + i * barSlotW + barSlotW / 2;
                const y = TOP_PAD + yScale(avg);
                return `${x},${y}`;
              })
              .join(' ')}
            fill="none"
            stroke="var(--color-secondary)"
            strokeWidth={2}
            strokeDasharray="4 4"
            opacity={0.8}
          />
        )}

        {/* Bars */}
        {displayData.map((point, i) => {
          const x = LEFT_PAD + i * barSlotW + (barSlotW - barW) / 2;
          const barH = point.sales > 0 ? Math.max((point.sales / niceMax) * plotH, 2) : 0;
          const y = TOP_PAD + plotH - barH;
          const isHovered = hovered === i;

          return (
            <g
              key={point.key}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: 'default' }}
            >
              {/* Invisible hit area for hover */}
              <rect
                x={LEFT_PAD + i * barSlotW}
                y={TOP_PAD}
                width={barSlotW}
                height={plotH + BOTTOM_PAD}
                fill="transparent"
              />

              {/* Bar */}
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={Math.min(3, barW / 2)}
                fill={isHovered ? 'var(--color-primary-hover)' : 'var(--color-primary)'}
                opacity={point.sales === 0 ? 0 : isHovered ? 1 : 0.85}
                style={{ transition: 'opacity 150ms ease, fill 150ms ease' }}
              />

              {/* Zero-sales marker */}
              {point.sales === 0 && (
                <line
                  x1={x}
                  y1={TOP_PAD + plotH}
                  x2={x + barW}
                  y2={TOP_PAD + plotH}
                  stroke="var(--color-border)"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}

              {/* Tooltip on hover */}
              {isHovered && (
                <g transform={`translate(${x + barW / 2}, ${y - 8})`}>
                  <text
                    y={0}
                    textAnchor="middle"
                    fill="var(--color-text-primary)"
                    fontSize={11}
                    fontWeight={500}
                    fontFamily="var(--font-family)"
                  >
                    {point.label}
                  </text>
                  <text
                    y={14}
                    textAnchor="middle"
                    fill="var(--color-text-primary)"
                    fontSize={12}
                    fontWeight={600}
                    fontFamily="var(--font-family)"
                  >
                    {formatCurrency(point.sales, privacyMask)}
                  </text>
                </g>
              )}

              {/* Label below bar: monthly = rotated month + year under Jan; yearly = horizontal year */}
              {(() => {
                const barCenterX = LEFT_PAD + i * barSlotW + barSlotW / 2;
                const labelY = TOP_PAD + plotH + BOTTOM_PAD / 2;
                if (viewMode === 'yearly') {
                  return (
                    <g transform={`translate(${barCenterX}, ${labelY})`}>
                      <text
                        textAnchor="middle"
                        fill="var(--color-text-tertiary)"
                        fontSize={10}
                        fontFamily="var(--font-family)"
                      >
                        {point.shortLabel}
                      </text>
                    </g>
                  );
                }
                return (
                  <g transform={`translate(${barCenterX}, ${labelY})`}>
                    <text
                      transform={`rotate(${LABEL_ANGLE})`}
                      textAnchor="middle"
                      fill="var(--color-text-tertiary)"
                      fontSize={10}
                      fontFamily="var(--font-family)"
                    >
                      {point.shortLabel}
                    </text>
                    {point.shortLabel === 'Jan' && (
                      <text
                        y={YEAR_LABEL_OFFSET}
                        textAnchor="middle"
                        fill="var(--color-text-tertiary)"
                        fontSize={10}
                        fontFamily="var(--font-family)"
                      >
                        {point.label.split(' ')[1]}
                      </text>
                    )}
                  </g>
                );
              })()}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
