import { useMemo, useState, useCallback, useRef, useEffect, useDeferredValue, startTransition } from 'react';
import {
  BarChart,
  Bar,
  Area,
  AreaChart,
  ReferenceArea,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Brush,
} from 'recharts';
import {
  getSalesEvolutionSeries,
  getMonthlySalesEvolutionSeries,
  getYearlySalesEvolutionSeries,
  aggregateSeriesByRange,
  getOverviewForBrush,
  type Granularity,
} from '../utils/salesEvolution';
import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

/**
 * Convert HSV to RGB color values
 * @param h Hue (0-1)
 * @param s Saturation (0-1)
 * @param v Value/Brightness (0-1)
 * @returns RGB hex color string (e.g., "#ff0000")
 */
function hsvToRgb(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = v - c;
  
  let r = 0, g = 0, b = 0;
  
  if (h < 1/6) {
    r = c; g = x; b = 0;
  } else if (h < 2/6) {
    r = x; g = c; b = 0;
  } else if (h < 3/6) {
    r = 0; g = c; b = x;
  } else if (h < 4/6) {
    r = 0; g = x; b = c;
  } else if (h < 5/6) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }
  
  r = Math.round((r + m) * 255);
  g = Math.round((g + m) * 255);
  b = Math.round((b + m) * 255);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Generate a color palette with evenly spaced hues around the color wheel
 * @param count Number of colors to generate
 * @returns Array of hex color strings
 */
function generateColorPalette(count: number): string[] {
  if (count === 0) return [];
  
  const colors: string[] = [];
  const saturation = 0.72;  // Saturation set to 0.72
  const brightness = 0.7;   // Reduced brightness for less bright colors
  
  // Clamp hue range to avoid dark colors (avoid very low and very high hues)
  // Use range 0.05 to 0.95 to avoid darkest hues at extremes
  const hueMin = 0.05;
  const hueMax = 0.95;
  const hueRange = hueMax - hueMin;
  
  for (let i = 0; i < count; i++) {
    // Calculate evenly spaced hue: h_i = (i / N) mod 1
    const hueRaw = (i / count) % 1;
    // Map to clamped range
    const hue = hueMin + (hueRaw * hueRange);
    colors.push(hsvToRgb(hue, saturation, brightness));
  }
  
  return colors;
}

function formatUSD(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

function formatCurrency(n: number, mask: boolean): string {
  return mask ? '**$' : formatUSD(n);
}

/** Convert week key "YYYY-Www" to day range (e.g. "15–21 Jan") using same week logic as getWeekKey */
function getWeekRangeLabel(weekKey: string): string {
  const match = weekKey.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return weekKey;
  const year = parseInt(match[1]!, 10);
  const weekNum = parseInt(match[2]!, 10);
  const startDayOfYear = (weekNum - 1) * 7 + 1;
  const endDayOfYear = weekNum * 7;
  const startDate = new Date(year, 0, startDayOfYear);
  const endDate = new Date(year, 0, endDayOfYear);
  const monthStr = endDate.toLocaleString('en-US', { month: 'short' });
  const startDay = startDate.getDate();
  const endDay = endDate.getDate();
  const endMonth = endDate.getMonth();
  const startMonth = startDate.getMonth();
  if (startMonth !== endMonth) {
    const startMonthStr = startDate.toLocaleString('en-US', { month: 'short' });
    return `${startDay} ${startMonthStr} – ${endDay} ${monthStr}`;
  }
  return `${startDay}–${endDay} ${monthStr}`;
}

function formatChartDate(ymd: string, granularity?: Granularity): string {
  if ((granularity === 'year' || /^\d{4}$/.test(ymd)) && !ymd.includes('-')) {
    return ymd;
  }
  if (granularity === 'month' && /^\d{4}-\d{2}$/.test(ymd)) {
    const d = new Date(ymd + '-01T12:00:00');
    return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
  }
  if (granularity === 'week' && /^\d{4}-W\d{2}$/.test(ymd)) {
    return getWeekRangeLabel(ymd);
  }
  const d = new Date(ymd + 'T12:00:00');
  const month = d.toLocaleString('en-US', { month: 'short' });
  const day = d.getDate();
  const year = d.getFullYear();
  return `${month} ${day}, ${year}`;
}

function formatAxisDate(ymd: string, granularity?: Granularity): string {
  const parts = getAxisLabelParts(ymd, granularity);
  return parts.line2 ? `${parts.line1}\n${parts.line2}` : parts.line1;
}

/** Returns two lines for weekly/daily axis: day or day range on line1, month on line2. Month-only for monthly. Year-only for yearly. */
function getAxisLabelParts(
  ymd: string,
  granularity?: Granularity,
): { line1: string; line2: string } {
  if (granularity === 'year' || /^\d{4}$/.test(ymd)) {
    return { line1: ymd, line2: '' };
  }
  if (granularity === 'month' && /^\d{4}-\d{2}$/.test(ymd)) {
    const d = new Date(ymd + '-01T12:00:00');
    return {
      line1: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
      line2: '',
    };
  }
  if (granularity === 'week' && /^\d{4}-W\d{2}$/.test(ymd)) {
    const match = ymd.match(/^(\d{4})-W(\d{2})$/);
    if (!match) return { line1: ymd, line2: '' };
    const year = parseInt(match[1]!, 10);
    const weekNum = parseInt(match[2]!, 10);
    const startDayOfYear = (weekNum - 1) * 7 + 1;
    const endDayOfYear = weekNum * 7;
    const startDate = new Date(year, 0, startDayOfYear);
    const endDate = new Date(year, 0, endDayOfYear);
    const monthStr = endDate.toLocaleString('en-US', { month: 'short' });
    const startDay = startDate.getDate();
    const endDay = endDate.getDate();
    const startMonth = startDate.getMonth();
    const endMonth = endDate.getMonth();
    if (startMonth !== endMonth) {
      const startMonthStr = startDate.toLocaleString('en-US', { month: 'short' });
      return { line1: `${startDay} ${startMonthStr} – ${endDay} ${monthStr}`, line2: '' };
    }
    return { line1: `${startDay}–${endDay}`, line2: monthStr };
  }
  if (granularity === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const d = new Date(ymd + 'T12:00:00');
    return {
      line1: String(d.getDate()),
      line2: d.toLocaleString('en-US', { month: 'short' }),
    };
  }
  const d = new Date(ymd + 'T12:00:00');
  const single = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });
  return { line1: single, line2: '' };
}

/** XAxis tick that shows day/range on first line and month on second line for weekly/daily */
function AxisTickTwoLine(props: {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string };
  granularity?: Granularity;
  monthLabelDates?: Set<string>;
}) {
  const { x = 0, y = 0, payload, granularity, monthLabelDates } = props;
  const xNum = typeof x === 'number' ? x : Number(x) || 0;
  const yNum = typeof y === 'number' ? y : Number(y) || 0;
  const value = payload?.value ?? '';
  
  // For daily granularity, only show month on first day of each month
  let shouldShowMonth = true;
  if (granularity === 'day') {
    shouldShowMonth = monthLabelDates ? monthLabelDates.has(String(value)) : true;
  }
  
  const { line1, line2 } = getAxisLabelParts(String(value), granularity);
  return (
    <g transform={`translate(${xNum},${yNum})`}>
      <text textAnchor="middle" fill="var(--color-text-secondary)" fontSize={12}>
        <tspan x={0} dy={0}>{line1}</tspan>
        {line2 && shouldShowMonth ? <tspan x={0} dy="1.2em">{line2}</tspan> : null}
      </text>
    </g>
  );
}

export type SalesEvolutionSource = 'daily' | 'monthly' | 'yearly';

interface SalesEvolutionCardProps {
  dailySales: CSVRow[];
  monthlyReports?: MonthlyReportRow[];
  keyEvents?: KeyEvent[];
  privacyMask?: boolean;
}

export default function SalesEvolutionCard({
  dailySales,
  monthlyReports = [],
  keyEvents = [],
  privacyMask = false,
}: SalesEvolutionCardProps) {
  const [source, setSource] = useState<SalesEvolutionSource>('daily');

  const { series, assetKeys, assetDisplayNames, quantityData } = useMemo(() => {
    if (source === 'yearly') {
      return getYearlySalesEvolutionSeries(dailySales, monthlyReports);
    }
    if (source === 'monthly') {
      return getMonthlySalesEvolutionSeries(dailySales, monthlyReports);
    }
    return getSalesEvolutionSeries(dailySales);
  }, [dailySales, monthlyReports, source]);

  // Generate dynamic color palette based on number of assets
  const chartColors = useMemo(
    () => generateColorPalette(assetKeys.length),
    [assetKeys.length],
  );

  const [brushRange, setBrushRange] = useState<{ startIndex: number; endIndex: number } | null>(null);
  const deferredBrushRange = useDeferredValue(brushRange);
  const pendingBrushRangeRef = useRef<{ startIndex: number; endIndex: number } | null>(null);
  const brushRafRef = useRef<number | null>(null);

  const isDailySource = source === 'daily';
  const visibleSlice = useMemo(() => {
    if (!isDailySource) return series;
    if (!deferredBrushRange || series.length === 0) return series;
    const start = Math.max(0, deferredBrushRange.startIndex);
    const end = Math.min(series.length - 1, Math.max(start, deferredBrushRange.endIndex));
    return series.slice(start, end + 1);
  }, [series, deferredBrushRange, isDailySource]);

  const { overviewIndexRanges } = useMemo(() => {
    if (!isDailySource) return { overviewData: [], overviewIndexRanges: [] };
    return getOverviewForBrush(series, assetKeys);
  }, [series, assetKeys, isDailySource]);

  /** Weekly overview data for the range selector (less smooth than monthly). */
  const { overviewDataWithMa, weeklyIndexRanges } = useMemo(() => {
    if (series.length === 0 || assetKeys.length === 0) return { overviewDataWithMa: [], weeklyIndexRanges: [] };
    // Aggregate by week for the range selector
    const getWeekKey = (ymd: string): string => {
      const d = new Date(ymd + 'T12:00:00');
      const startOfYear = new Date(d.getFullYear(), 0, 1);
      const msPerDay = 86400000;
      const days = Math.floor((d.getTime() - startOfYear.getTime()) / msPerDay);
      const weekNum = Math.floor(days / 7) + 1;
      return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    };
    const byWeek = new Map<string, { total: number; date: string; start: number; end: number }>();
    for (let i = 0; i < series.length; i++) {
      const p = series[i]!;
      const weekKey = getWeekKey(p.date);
      let total = 0;
      for (const k of assetKeys) {
        const v = Number(p[k]);
        if (v > 0) total += v;
      }
      const existing = byWeek.get(weekKey);
      if (existing) {
        existing.total += total;
        existing.end = i;
      } else {
        byWeek.set(weekKey, { total, date: weekKey, start: i, end: i });
      }
    }
    const sorted = [...byWeek.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const data = sorted.map(([, v]) => ({ date: v.date, movingAvg: v.total }));
    const ranges = sorted.map(([, v]) => ({ start: v.start, end: v.end }));
    return { overviewDataWithMa: data, weeklyIndexRanges: ranges };
  }, [series, assetKeys]);

  /** Month dividers for the range selector overlay: positions (0–1) and 3-letter labels. */
  const monthDividers = useMemo(() => {
    if (overviewDataWithMa.length < 2) return [];
    const weekToMonth = (weekKey: string): { label: string; key: string; year: number; month: number } => {
      const match = weekKey.match(/^(\d{4})-W(\d{2})$/);
      if (!match) return { label: '', key: '', year: 0, month: 0 };
      const year = parseInt(match[1]!, 10);
      const weekNum = parseInt(match[2]!, 10);
      const midDayOfYear = (weekNum - 1) * 7 + 4;
      const d = new Date(year, 0, midDayOfYear);
      const mon = d.toLocaleString('en-US', { month: 'short' });
      return { label: mon, year: d.getFullYear(), month: d.getMonth(), key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
    };
    const total = overviewDataWithMa.length;
    const dividers: { label: string; year: number | null; position: number }[] = [];
    let prevKey = weekToMonth(overviewDataWithMa[0]!.date).key;
    for (let i = 1; i < total; i++) {
      const { label, year, month, key } = weekToMonth(overviewDataWithMa[i]!.date);
      if (key !== prevKey) {
        dividers.push({ label, year: month === 0 ? year : null, position: i / (total - 1) });
        prevKey = key;
      }
    }
    return dividers;
  }, [overviewDataWithMa]);

  /** When brush is active, base granularity on number of overview (monthly) segments. When monthly/yearly source, fixed granularity. */
  const preferredGranularity = useMemo((): Granularity | undefined => {
    if (source === 'yearly') return 'year';
    if (source === 'monthly') return 'month';
    if (!deferredBrushRange || overviewIndexRanges.length === 0) return undefined;
    const start = deferredBrushRange.startIndex;
    const end = deferredBrushRange.endIndex;
    let count = 0;
    for (const r of overviewIndexRanges) {
      if (r.end >= start && r.start <= end) count++;
    }
    if (count <= 0) return undefined;
    // Daily aggregation triggers sooner: use daily for up to 4 months instead of 2
    if (count <= 4) return 'day';
    if (count <= 8) return 'week';
    return 'month';
  }, [deferredBrushRange, overviewIndexRanges, source]);

  const brushTickLabelByDate = useMemo(() => {
    const labels = new Map<string, string>();
    for (const p of overviewDataWithMa) {
      labels.set(p.date, formatAxisDate(String(p.date), 'week'));
    }
    return labels;
  }, [overviewDataWithMa]);

  const { chartData: rawChartData, indexRanges, granularity } = useMemo(
    () => aggregateSeriesByRange(visibleSlice, assetKeys, preferredGranularity),
    [visibleSlice, assetKeys, preferredGranularity],
  );

  /** Calculate X-axis label interval based on number of data points in the visible range */
  const xAxisInterval = useMemo(() => {
    // Use rawChartData length (same as chartData length, just before clamping negatives)
    const numPoints = rawChartData.length;
    
    if (granularity === 'day') {
      // For daily granularity, adjust interval based on number of days
      // interval=0 shows all labels, interval=1 shows every other label (every 2 days), etc.
      if (numPoints <= 30) return 0; // Every day for ≤30 days
      if (numPoints <= 90) return 1; // Every 2 days for ≤90 days (skip 1)
      if (numPoints <= 150) return 2; // Every 3 days for ≤150 days (skip 2)
      if (numPoints <= 210) return 3; // Every 4 days for ≤210 days (skip 3)
      // For larger ranges, calculate to show approximately 30-40 labels
      return Math.max(3, Math.floor(numPoints / 30) - 1);
    }
    
    if (granularity === 'week') {
      // For weekly granularity, adjust interval based on number of weeks
      if (numPoints <= 12) return 0; // Every week for ≤12 weeks (~3 months)
      if (numPoints <= 24) return 1; // Every 2 weeks for ≤24 weeks (~6 months)
      if (numPoints <= 36) return 2; // Every 3 weeks for ≤36 weeks (~9 months)
      // For larger ranges, calculate to show approximately 12-15 labels
      return Math.max(2, Math.floor(numPoints / 12) - 1);
    }
    
    if (granularity === 'month') {
      // For monthly granularity, adjust interval based on number of months
      if (numPoints <= 6) return 0; // Every month for ≤6 months
      if (numPoints <= 12) return 0; // Every month for ≤12 months (1 year)
      if (numPoints <= 24) return 1; // Every 2 months for ≤24 months (2 years)
      if (numPoints <= 36) return 2; // Every 3 months for ≤36 months (3 years)
      // For larger ranges, calculate to show approximately 12-15 labels
      return Math.max(2, Math.floor(numPoints / 12) - 1);
    }

    if (granularity === 'year') {
      // For yearly granularity, adjust interval based on number of years
      if (numPoints <= 10) return 0; // Every year for ≤10 years
      if (numPoints <= 20) return 1; // Every 2 years for ≤20 years
      return Math.max(1, Math.floor(numPoints / 10) - 1);
    }
    
    return 0;
  }, [granularity, rawChartData.length]);

  /** Clamp negative sales to 0 so they are ignored in the graph; Y axis stays min 0. */
  const chartData = useMemo(
    () =>
      rawChartData.map((point) => {
        const next: Record<string, string | number> = { date: point.date };
        for (const key of assetKeys) {
          const v = point[key];
          next[key] = typeof v === 'number' && v < 0 ? 0 : (v ?? 0);
        }
        return next as typeof point;
      }),
    [rawChartData, assetKeys],
  );

  const assetIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    assetKeys.forEach((key, index) => map.set(key, index));
    return map;
  }, [assetKeys]);

  const monthLabelDates = useMemo(() => {
    const dates = new Set<string>();
    if (granularity !== 'day') return dates;
    for (let i = 0; i < chartData.length; i++) {
      const current = String(chartData[i]?.date ?? '');
      if (!current) continue;
      if (i === 0) {
        dates.add(current);
        continue;
      }
      const prev = String(chartData[i - 1]?.date ?? '');
      if (current.slice(0, 7) !== prev.slice(0, 7)) dates.add(current);
    }
    return dates;
  }, [chartData, granularity]);

  const quantitiesByChartDate = useMemo(() => {
    const byDate = new Map<string, { byAsset: Record<string, number>; total: number }>();

    for (let chartIndex = 0; chartIndex < chartData.length; chartIndex++) {
      const date = String(chartData[chartIndex]?.date ?? '');
      if (!date) continue;

      const byAsset: Record<string, number> = {};
      let total = 0;
      const range = indexRanges[chartIndex];

      if (range) {
        for (let i = range.start; i <= range.end; i++) {
          const originalPoint = visibleSlice[i];
          if (!originalPoint) continue;
          const qtyMap = quantityData.get(originalPoint.date);
          if (!qtyMap) continue;
          for (const [assetKey, qty] of qtyMap) {
            byAsset[assetKey] = (byAsset[assetKey] ?? 0) + qty;
            total += qty;
          }
        }
      } else {
        const qtyMap = quantityData.get(date);
        if (qtyMap) {
          for (const [assetKey, qty] of qtyMap) {
            byAsset[assetKey] = qty;
            total += qty;
          }
        }
      }

      byDate.set(date, { byAsset, total });
    }

    return byDate;
  }, [chartData, indexRanges, visibleSlice, quantityData]);

  const keyEventAreas = useMemo(() => {
    if (granularity !== 'day' || chartData.length === 0 || keyEvents.length === 0) return [];
    const firstDate = String(chartData[0]?.date ?? '');
    const lastDate = String(chartData[chartData.length - 1]?.date ?? '');
    if (!firstDate || !lastDate) return [];

    return keyEvents
      .filter((e) => e.visibleOnGraph !== false)
      .map((event) => {
        const startDate = event.startDate?.trim();
        const endDate = event.endDate?.trim() ? event.endDate.trim() : startDate;
        const name = event.name?.trim();
        if (!startDate || !endDate || !name) return null;
        if (endDate < firstDate || startDate > lastDate) return null;
        const boundedStart = startDate < firstDate ? firstDate : startDate;
        const boundedEnd = endDate > lastDate ? lastDate : endDate;
        if (boundedStart > boundedEnd) return null;
        return {
          key: `${event.id ?? name}-${startDate}-${endDate}`,
          name,
          x1: boundedStart,
          x2: boundedEnd,
        };
      })
      .filter((event): event is { key: string; name: string; x1: string; x2: string } => event !== null)
      .sort((a, b) => a.x1.localeCompare(b.x1) || a.x2.localeCompare(b.x2));
  }, [granularity, chartData, keyEvents]);

  /** Sort assets by total sales across all periods (descending: highest at bottom) */
  const sortedAssetKeys = useMemo(() => {
    if (chartData.length === 0) return assetKeys;
    
    // Calculate total sales per asset across all periods
    const totals = new Map<string, number>();
    chartData.forEach((point) => {
      assetKeys.forEach((key) => {
        const value = Number(point[key] || 0);
        totals.set(key, (totals.get(key) || 0) + value);
      });
    });
    
    // Sort by total sales (descending) - highest selling assets at bottom of stack
    return [...assetKeys].sort((a, b) => {
      const totalA = totals.get(a) || 0;
      const totalB = totals.get(b) || 0;
      return totalB - totalA; // Descending order
    });
  }, [chartData, assetKeys]);

  const visibleAssetKeys = useMemo(() => {
    const set = new Set<string>();
    for (const point of visibleSlice) {
      for (const key of assetKeys) {
        const v = point[key];
        if (typeof v === 'number' && v > 0) set.add(key);
      }
    }
    // Return visible keys in sorted order
    return sortedAssetKeys.filter((k) => set.has(k));
  }, [visibleSlice, assetKeys, sortedAssetKeys]);

  const handleBrushChange = useCallback(
    (range: { startIndex?: number; endIndex?: number }) => {
      if (
        range.startIndex == null ||
        range.endIndex == null ||
        weeklyIndexRanges.length === 0
      ) return;
      const rs = Math.max(0, Math.min(range.startIndex, weeklyIndexRanges.length - 1));
      const re = Math.max(rs, Math.min(range.endIndex, weeklyIndexRanges.length - 1));
      const newStart = weeklyIndexRanges[rs]!.start;
      const newEnd = weeklyIndexRanges[re]!.end;
      const nextRange = {
        startIndex: newStart,
        endIndex: Math.min(newEnd, series.length - 1),
      };
      const pending = pendingBrushRangeRef.current;
      if (
        pending &&
        pending.startIndex === nextRange.startIndex &&
        pending.endIndex === nextRange.endIndex
      ) {
        return;
      }
      pendingBrushRangeRef.current = nextRange;

      if (brushRafRef.current != null) return;
      brushRafRef.current = requestAnimationFrame(() => {
        brushRafRef.current = null;
        const queued = pendingBrushRangeRef.current;
        if (!queued) return;
        pendingBrushRangeRef.current = null;
        startTransition(() => {
          setBrushRange((prev) => {
            if (
              prev &&
              prev.startIndex === queued.startIndex &&
              prev.endIndex === queued.endIndex
            ) {
              return prev;
            }
            return queued;
          });
        });
      });
    },
    [weeklyIndexRanges, series.length],
  );

  useEffect(() => {
    return () => {
      if (brushRafRef.current != null) {
        cancelAnimationFrame(brushRafRef.current);
      }
    };
  }, []);

  const renderTooltipContent = useCallback(
    (props: unknown) => {
      const { active, payload, label } = (props as { active?: boolean; payload?: Array<{ name?: string; dataKey?: string; value?: number; color?: string }>; label?: string }) ?? {};
      if (!active || !payload || !label) return null;
      const payloadByKey = new Map<string, { name?: string; dataKey?: string; value?: number; color?: string }>();
      for (const p of payload) {
        const key = p.dataKey ?? p.name ?? '';
        if (key && Number(p.value) > 0) payloadByKey.set(key, p);
      }
      if (payloadByKey.size === 0) return null;
      // Order tooltip entries to match visual stack: top bar first, bottom bar last
      // sortedAssetKeys has highest at bottom, so reverse to show top (lowest) first
      const orderedEntries = [...sortedAssetKeys]
        .reverse()
        .filter((key) => payloadByKey.has(key))
        .map((key) => ({ key, p: payloadByKey.get(key)! }));
      
      const tooltipDate = String(label);
      const quantityEntry = quantitiesByChartDate.get(tooltipDate);
      const quantitiesByAsset = quantityEntry?.byAsset ?? {};
      const totalQuantity = quantityEntry?.total ?? 0;
      
      return (
        <div
          className="recharts-default-tooltip"
          style={{
            padding: '8px 12px',
            background: 'var(--color-bg-secondary)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            zIndex: 9999,
            position: 'relative',
          }}
        >
          <p style={{ margin: '0 0 6px 0', color: 'var(--color-text-primary)', fontWeight: 600 }}>
            {formatChartDate(tooltipDate, granularity)}
          </p>
          <p style={{ margin: '0 0 6px 0', fontSize: 11, color: 'var(--color-text-tertiary)' }}>
            {granularity === 'day' ? 'Sales for this day' : granularity === 'week' ? 'Sales for this week' : granularity === 'year' ? 'Sales for this year' : 'Sales for this month'}
          </p>
          <ul style={{ margin: 0, paddingLeft: '1em' }}>
            {orderedEntries.map(({ key: assetKey, p }) => {
              const qty = quantitiesByAsset[assetKey] ?? 0;
              return (
                <li key={assetKey} style={{ color: p.color ?? 'inherit', marginBottom: 2 }}>
                  {assetDisplayNames[assetKey] ?? assetKey}: {formatCurrency(Number(p.value), privacyMask)}
                  {qty > 0 && <span style={{ marginLeft: '8px', fontSize: '0.9em', opacity: 0.8 }}>({qty.toLocaleString()} units)</span>}
                </li>
              );
            })}
          </ul>
          {totalQuantity > 0 && (
            <p style={{ margin: '6px 0 0 0', paddingTop: '6px', borderTop: '1px solid var(--color-border)', fontSize: 11, color: 'var(--color-text-secondary)', fontWeight: 500 }}>
              Total: {formatCurrency(orderedEntries.reduce((sum, { p }) => sum + Number(p.value), 0), privacyMask)} ({totalQuantity.toLocaleString()} units)
            </p>
          )}
        </div>
      );
    },
    [assetDisplayNames, privacyMask, granularity, quantitiesByChartDate, sortedAssetKeys],
  );

  const renderLegend = useCallback(
    (props: { payload?: Array<{ value: string; dataKey: string; color: string }> }) => {
      if (!props.payload) return null;
      const filtered = props.payload.filter((p) => visibleAssetKeys.includes(p.dataKey));
      if (filtered.length === 0) return null;
      return (
        <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 16px', justifyContent: 'center', margin: 0, padding: 0, listStyle: 'none' }}>
          {filtered.map((p) => (
            <li key={p.dataKey} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  backgroundColor: p.color,
                }}
              />
              <span style={{ color: 'var(--color-text-secondary)' }}>
                {assetDisplayNames[p.dataKey] ?? p.dataKey}
              </span>
            </li>
          ))}
        </ul>
      );
    },
    [visibleAssetKeys, assetDisplayNames],
  );

  const chartWrapRef = useRef<HTMLDivElement>(null);
  const [chartLeftOffset, setChartLeftOffset] = useState(0);

  useEffect(() => {
    const measure = () => {
      const el = chartWrapRef.current;
      if (!el) return;
      const grid = el.querySelector('.recharts-cartesian-grid');
      if (grid) {
        const wrapRect = el.getBoundingClientRect();
        const gridRect = grid.getBoundingClientRect();
        setChartLeftOffset(gridRect.left - wrapRect.left);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (chartWrapRef.current) observer.observe(chartWrapRef.current);
    const timer = setTimeout(measure, 300);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [chartData]);

  const showEmptyState =
    (source === 'daily' && dailySales.length === 0) ||
    (series.length === 0 || assetKeys.length === 0);
  const emptyMessage =
    source === 'daily' && dailySales.length === 0
      ? 'No daily sales data. Import daily sales to see evolution.'
      : source === 'monthly'
        ? 'No monthly data. Import daily sales or monthly reports to see evolution.'
        : source === 'yearly'
          ? 'No yearly data. Import daily sales or monthly reports to see evolution.'
          : 'No sales evolution data. Ensure your daily sales have date and asset columns.';

  const dataSourceLabel =
    source === 'yearly'
      ? 'Data source: Yearly (monthly reports + daily aggregated by year)'
      : source === 'monthly'
        ? 'Data source: Monthly (monthly reports + daily aggregated by month)'
        : 'Data source: Daily sales';

  if (showEmptyState) {
    return (
      <div className="card sales-evolution-card">
        <div className="sales-evolution-header">
          <div className="sales-evolution-header-row">
            <h3 className="sales-evolution-title">Sales over time (by asset)</h3>
            <div className="sales-evolution-source-tabs" role="tablist" aria-label="Chart data source">
              <button
                type="button"
                role="tab"
                aria-selected={source === 'daily'}
                className={`sales-evolution-source-tab ${source === 'daily' ? 'sales-evolution-source-tab--active' : ''}`}
                onClick={() => setSource('daily')}
              >
                Daily
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={source === 'monthly'}
                className={`sales-evolution-source-tab ${source === 'monthly' ? 'sales-evolution-source-tab--active' : ''}`}
                onClick={() => setSource('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={source === 'yearly'}
                className={`sales-evolution-source-tab ${source === 'yearly' ? 'sales-evolution-source-tab--active' : ''}`}
                onClick={() => setSource('yearly')}
              >
                Yearly
              </button>
            </div>
          </div>
          <span className="sales-evolution-source">{dataSourceLabel}</span>
        </div>
        <div className="empty-state">
          <p>{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card sales-evolution-card">
      <div className="sales-evolution-header">
        <div className="sales-evolution-header-row">
          <h3 className="sales-evolution-title">Sales over time (by asset)</h3>
          <div className="sales-evolution-source-tabs" role="tablist" aria-label="Chart data source">
            <button
              type="button"
              role="tab"
              aria-selected={source === 'daily'}
              className={`sales-evolution-source-tab ${source === 'daily' ? 'sales-evolution-source-tab--active' : ''}`}
              onClick={() => setSource('daily')}
            >
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={source === 'monthly'}
              className={`sales-evolution-source-tab ${source === 'monthly' ? 'sales-evolution-source-tab--active' : ''}`}
              onClick={() => setSource('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={source === 'yearly'}
              className={`sales-evolution-source-tab ${source === 'yearly' ? 'sales-evolution-source-tab--active' : ''}`}
              onClick={() => setSource('yearly')}
            >
              Yearly
            </button>
          </div>
        </div>
        <span className="sales-evolution-source">{dataSourceLabel}</span>
      </div>
      <div className="sales-evolution-chart-wrap" ref={chartWrapRef}>
        {isDailySource && (
        <div
          className="sales-evolution-range-selector"
          style={chartLeftOffset > 0 ? { marginLeft: chartLeftOffset, width: `calc(100% - ${chartLeftOffset}px)` } : undefined}
        >
          {/* Background: area + line chart showing full-range overview */}
          <div className="sales-evolution-range-bg">
            <ResponsiveContainer width="100%" height={64}>
              <AreaChart
                data={overviewDataWithMa}
                margin={{ top: 6, right: 10, left: 0, bottom: 0 }}
              >
                <XAxis dataKey="date" hide />
                <YAxis hide domain={[0, 'auto']} />
                <defs>
                  <linearGradient id="overviewFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="movingAvg"
                  stroke="var(--color-primary)"
                  strokeWidth={1.5}
                  fill="url(#overviewFill)"
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {/* Month dividers overlay */}
          <div className="sales-evolution-range-months">
            {monthDividers.map((d) => (
              <div
                key={d.label + d.position}
                className="sales-evolution-month-divider"
                style={{ left: `calc(${d.position * 100}% - ${d.position * 10}px)` }}
              >
                <span>{d.label}{d.year != null && <><br />{d.year}</>}</span>
              </div>
            ))}
          </div>
          {/* Foreground: invisible chart with Brush handles for selection */}
          <div className="sales-evolution-range-fg">
            <ResponsiveContainer width="100%" height={64}>
              <BarChart
                data={overviewDataWithMa}
                margin={{ top: 0, right: 10, left: 0, bottom: 0 }}
              >
                <XAxis dataKey="date" hide />
                <YAxis hide />
                <Bar dataKey="movingAvg" fill="transparent" stroke="none" isAnimationActive={false} />
                <Brush
                  dataKey="date"
                  height={64}
                  stroke="var(--color-border)"
                  fill="transparent"
                  tickFormatter={(v) => brushTickLabelByDate.get(String(v)) ?? String(v)}
                  onChange={handleBrushChange}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        )}
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 10, left: 0, bottom: 6 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="date"
              stroke="var(--color-text-tertiary)"
              tick={(props) => <AxisTickTwoLine {...props} granularity={granularity} monthLabelDates={monthLabelDates} />}
              interval={xAxisInterval}
              tickMargin={10}
            />
            <YAxis
              domain={[0, 'auto']}
              tickFormatter={(v) => formatCurrency(v, privacyMask)}
              stroke="var(--color-text-tertiary)"
              tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
            />
            {keyEventAreas.map((eventArea) => (
              <ReferenceArea
                key={eventArea.key}
                x1={eventArea.x1}
                x2={eventArea.x2}
                fill="var(--color-secondary)"
                fillOpacity={0.12}
                stroke="var(--color-secondary)"
                strokeOpacity={0.45}
                label={{
                  value: eventArea.name,
                  position: 'insideTop',
                  dy: 6,
                  fill: 'var(--color-text-secondary)',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            ))}
            <Tooltip content={renderTooltipContent} />
            {sortedAssetKeys.map((dataKey) => {
              // Map sorted asset key back to original index for color
              const originalIndex = assetIndexByKey.get(dataKey) ?? -1;
              return (
                <Bar
                  key={dataKey}
                  dataKey={dataKey}
                  stackId="1"
                  fill={chartColors[originalIndex]}
                  radius={[0, 0, 0, 0]}
                />
              );
            })}
          </BarChart>
        </ResponsiveContainer>
        <div style={{ paddingTop: '24px' }}>
          {renderLegend({ payload: visibleAssetKeys.map((key) => {
            const assetIndex = assetIndexByKey.get(key) ?? -1;
            return {
              value: assetDisplayNames[key] ?? key,
              dataKey: key,
              color: chartColors[assetIndex] ?? 'var(--color-primary)',
            };
          }) })}
        </div>
      </div>
    </div>
  );
}
