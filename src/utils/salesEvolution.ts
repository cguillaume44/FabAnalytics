import type { CSVRow } from '../types/csv';

const ASSET_NAME_KEYS = [
  'listing title',
  'product title',
  'product name',
  'asset name',
  'title',
];
const QUANTITY_KEYS = ['net units', 'net unit sold', 'quantity', 'units', 'net units sold'];
const REVENUE_KEYS = [
  'net sales',
  'earned revenue',
  'revenue',
  'net revenue',
  'gross revenue',
  'sales',
];
const PERIOD_KEYS = [
  'period',
  'date',
  'sale date',
  'sales date',
  'month',
  'transaction date',
  'order date',
  'reporting period',
  'report date',
  'purchase date',
  'listing date',
  'day',
  'year month',
  'year-month',
];

function normalizeKey(k: string): string {
  return k.trim().toLowerCase();
}

function findColumn(row: CSVRow, aliases: string[]): string | null {
  const keys = Object.keys(row);
  const normalized = new Map(keys.map((k) => [normalizeKey(k), k]));
  for (const alias of aliases) {
    if (normalized.has(alias)) return normalized.get(alias)!;
  }
  return null;
}

function findPeriodColumnFallback(row: CSVRow): string | null {
  for (const key of Object.keys(row)) {
    const n = normalizeKey(key);
    if (
      n === 'date' ||
      n === 'period' ||
      n === 'month' ||
      n === 'day' ||
      n.includes('date') ||
      n.includes('period') ||
      (n.includes('month') && !n.includes('name'))
    ) {
      return key;
    }
  }
  return null;
}

function parseNum(value: string): number {
  if (value == null || value === '') return 0;
  const cleaned = String(value).replace(/[$,%\s]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Sanitize asset name for use as Recharts dataKey (no spaces or special chars). */
function sanitizeDataKey(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'unknown';
}

/**
 * Parse a CSV cell to YYYY-MM-DD for daily granularity. Returns null if not parseable.
 */
function parseDateToYYYYMMDD(value: string): string | null {
  if (value == null || value === '') return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, a, b, y] = slashMatch;
    const month = parseInt(a!, 10);
    const day = parseInt(b!, 10);
    const year = parseInt(y!, 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return null;
}

export interface SalesEvolutionPoint {
  date: string;
  [assetKey: string]: string | number;
}

export interface SalesEvolutionResult {
  series: SalesEvolutionPoint[];
  /** Ordered list of asset keys (dataKeys) for consistent Bar order and legend */
  assetKeys: string[];
  /** Display name for each asset key (for legend) */
  assetDisplayNames: Record<string, string>;
  /** Quantity data: date -> assetKey -> quantity */
  quantityData: Map<string, Map<string, number>>;
}

export type Granularity = 'day' | 'week' | 'month';

export interface AggregatedChartData {
  chartData: SalesEvolutionPoint[];
  /** For each point in chartData, the range of indices in the original slice: [start, end] inclusive */
  indexRanges: { start: number; end: number }[];
  granularity: Granularity;
}

const MAX_DAILY_BARS = 120; // ~4 months of daily data
const MAX_WEEKLY_BARS = 150;

/** Get ISO week key (e.g. "2024-W03") for a YYYY-MM-DD date string */
function getWeekKey(ymd: string): string {
  const d = new Date(ymd + 'T12:00:00');
  const startOfYear = new Date(d.getFullYear(), 0, 1);
  const msPerDay = 86400000;
  const days = Math.floor((d.getTime() - startOfYear.getTime()) / msPerDay);
  const weekNum = Math.floor(days / 7) + 1;
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

/**
 * Aggregates a slice of daily series into chart data with adaptive granularity:
 * - ≤120 points (or preferredGranularity 'day'): daily (one bar per day)
 * - ≤150 points (or preferredGranularity 'week'): weekly (one bar per week)
 * - else (or preferredGranularity 'month'): monthly (one bar per month)
 * When preferredGranularity is set (e.g. from brush "number of months"), use it so the same
 * range size keeps the same view when moving the selection.
 * Also returns indexRanges so brush selection can be mapped back to the original slice.
 */
export function aggregateSeriesByRange(
  slice: SalesEvolutionPoint[],
  assetKeys: string[],
  preferredGranularity?: Granularity,
): AggregatedChartData {
  const n = slice.length;
  if (n === 0) return { chartData: [], indexRanges: [], granularity: 'day' };

  const useDaily =
    preferredGranularity === 'day' || (!preferredGranularity && n <= MAX_DAILY_BARS);
  const useWeekly =
    preferredGranularity === 'week' || (!preferredGranularity && n > MAX_DAILY_BARS && n <= MAX_WEEKLY_BARS);

  if (useDaily) {
    return {
      chartData: slice.map((p) => ({ ...p })),
      indexRanges: slice.map((_, i) => ({ start: i, end: i })),
      granularity: 'day',
    };
  }

  if (useWeekly) {
    const byWeek = new Map<string, { point: SalesEvolutionPoint; start: number; end: number }>();
    for (let i = 0; i < slice.length; i++) {
      const p = slice[i]!;
      const key = getWeekKey(p.date);
      const existing = byWeek.get(key);
      if (existing) {
        for (const k of assetKeys) {
          (existing.point as Record<string, number>)[k] =
            (Number(existing.point[k]) || 0) + (Number(p[k]) || 0);
        }
        existing.end = i;
      } else {
        const point: SalesEvolutionPoint = { date: key };
        for (const k of assetKeys) point[k] = Number(p[k]) || 0;
        byWeek.set(key, { point, start: i, end: i });
      }
    }
    const sorted = [...byWeek.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return {
      chartData: sorted.map(([, v]) => v.point),
      indexRanges: sorted.map(([, v]) => ({ start: v.start, end: v.end })),
      granularity: 'week',
    };
  }

  const byMonth = new Map<string, { point: SalesEvolutionPoint; start: number; end: number }>();
  for (let i = 0; i < slice.length; i++) {
    const p = slice[i]!;
    const key = p.date.slice(0, 7);
    const existing = byMonth.get(key);
    if (existing) {
      for (const k of assetKeys) {
        (existing.point as Record<string, number>)[k] =
          (Number(existing.point[k]) || 0) + (Number(p[k]) || 0);
      }
      existing.end = i;
    } else {
      const point: SalesEvolutionPoint = { date: key };
      for (const k of assetKeys) point[k] = Number(p[k]) || 0;
      byMonth.set(key, { point, start: i, end: i });
    }
  }
  const sorted = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    chartData: sorted.map(([, v]) => v.point),
    indexRanges: sorted.map(([, v]) => ({ start: v.start, end: v.end })),
    granularity: 'month',
  };
}

/**
 * Returns a fixed monthly overview of the full series for the range selector (Brush).
 * The Brush uses this stable data so its selection does not reset when the main chart zooms.
 */
export function getOverviewForBrush(
  fullSeries: SalesEvolutionPoint[],
  assetKeys: string[],
): { overviewData: SalesEvolutionPoint[]; overviewIndexRanges: { start: number; end: number }[] } {
  if (fullSeries.length === 0) {
    return { overviewData: [], overviewIndexRanges: [] };
  }
  const result = aggregateSeriesByRange(fullSeries, assetKeys);
  if (result.granularity === 'month' && result.chartData.length > 0) {
    return { overviewData: result.chartData, overviewIndexRanges: result.indexRanges };
  }
  const byMonth = new Map<string, { point: SalesEvolutionPoint; start: number; end: number }>();
  for (let i = 0; i < fullSeries.length; i++) {
    const p = fullSeries[i]!;
    const key = p.date.slice(0, 7);
    const existing = byMonth.get(key);
    if (existing) {
      for (const k of assetKeys) {
        (existing.point as Record<string, number>)[k] =
          (Number(existing.point[k]) || 0) + (Number(p[k]) || 0);
      }
      existing.end = i;
    } else {
      const point: SalesEvolutionPoint = { date: key };
      for (const k of assetKeys) point[k] = Number(p[k]) || 0;
      byMonth.set(key, { point, start: i, end: i });
    }
  }
  const sorted = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    overviewData: sorted.map(([, v]) => v.point),
    overviewIndexRanges: sorted.map(([, v]) => ({ start: v.start, end: v.end })),
  };
}

/**
 * Builds time-series data for the Sales evolution chart from daily sales (CSV) only.
 * Each point has date (YYYY-MM-DD) and one numeric key per asset: revenue for that day.
 * Asset keys are sanitized for Recharts dataKey.
 */
export function getSalesEvolutionSeries(
  dailySales: CSVRow[],
): SalesEvolutionResult {
  const byDate = new Map<
    string,
    Map<string, { revenue: number; displayName: string }>
  >();
  const quantityByDate = new Map<string, Map<string, number>>();

  let assetCol: string | null = null;
  let revCol: string | null = null;
  let qtyCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    assetCol = findColumn(dailySales[0], ASSET_NAME_KEYS);
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ?? findPeriodColumnFallback(dailySales[0]);
  }

  const displayNameByKey = new Map<string, string>();

  for (const row of dailySales) {
    const nameRaw = assetCol ? (row[assetCol] ?? '').trim() : '';
    if (!nameRaw) continue;
    const rev = revCol ? parseNum(row[revCol] ?? '') : 0;
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    const dateRaw = periodCol && row[periodCol] ? parseDateToYYYYMMDD(row[periodCol] ?? '') : null;
    if (!dateRaw) continue;

    const dataKey = sanitizeDataKey(nameRaw);
    if (!displayNameByKey.has(dataKey)) displayNameByKey.set(dataKey, nameRaw);

    let dateMap = byDate.get(dateRaw);
    if (!dateMap) {
      dateMap = new Map();
      byDate.set(dateRaw, dateMap);
    }
    const existing = dateMap.get(dataKey);
    if (existing) {
      existing.revenue += rev;
    } else {
      dateMap.set(dataKey, { revenue: rev, displayName: nameRaw });
    }

    // Track quantity separately
    let qtyDateMap = quantityByDate.get(dateRaw);
    if (!qtyDateMap) {
      qtyDateMap = new Map();
      quantityByDate.set(dateRaw, qtyDateMap);
    }
    const existingQty = qtyDateMap.get(dataKey) ?? 0;
    qtyDateMap.set(dataKey, existingQty + qty);
  }

  const sortedDates = [...byDate.keys()].sort();
  const allDataKeys = new Set<string>();
  for (const m of byDate.values()) {
    for (const k of m.keys()) allDataKeys.add(k);
  }
  const assetKeys = [...allDataKeys].sort();

  // Fill in all days between min and max dates, even if they have no sales
  const allDates: string[] = [];
  if (sortedDates.length > 0) {
    const minDate = sortedDates[0]!;
    const maxDate = sortedDates[sortedDates.length - 1]!;
    const start = new Date(minDate + 'T12:00:00');
    const end = new Date(maxDate + 'T12:00:00');
    const current = new Date(start);
    while (current <= end) {
      const y = current.getFullYear();
      const m = String(current.getMonth() + 1).padStart(2, '0');
      const d = String(current.getDate()).padStart(2, '0');
      allDates.push(`${y}-${m}-${d}`);
      current.setDate(current.getDate() + 1);
    }
  }

  const series: SalesEvolutionPoint[] = allDates.map((date) => {
    const dateMap = byDate.get(date);
    const point: SalesEvolutionPoint = { date };
    for (const dataKey of assetKeys) {
      const cell = dateMap?.get(dataKey);
      point[dataKey] = cell?.revenue ?? 0;
    }
    return point;
  });

  const assetDisplayNames: Record<string, string> = {};
  for (const [k, v] of displayNameByKey) assetDisplayNames[k] = v;

  return { series, assetKeys, assetDisplayNames, quantityData: quantityByDate };
}
