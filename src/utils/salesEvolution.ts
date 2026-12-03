import type { CSVRow, MonthlyReportRow } from '../types/csv';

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

export type Granularity = 'day' | 'week' | 'month' | 'year';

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
  if (n === 0) return { chartData: [], indexRanges: [], granularity: preferredGranularity ?? 'day' };

  if (preferredGranularity === 'year') {
    const byYear = new Map<string, { point: SalesEvolutionPoint; start: number; end: number }>();
    for (let i = 0; i < slice.length; i++) {
      const p = slice[i]!;
      const key = p.date.slice(0, 4);
      const existing = byYear.get(key);
      if (existing) {
        for (const k of assetKeys) {
          (existing.point as Record<string, number>)[k] =
            (Number(existing.point[k]) || 0) + (Number(p[k]) || 0);
        }
        existing.end = i;
      } else {
        const point: SalesEvolutionPoint = { date: key };
        for (const k of assetKeys) point[k] = Number(p[k]) || 0;
        byYear.set(key, { point, start: i, end: i });
      }
    }
    const sorted = [...byYear.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    return {
      chartData: sorted.map(([, v]) => v.point),
      indexRanges: sorted.map(([, v]) => ({ start: v.start, end: v.end })),
      granularity: 'year',
    };
  }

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

/**
 * Aggregates daily sales by month (YYYY-MM). Returns a map of month key -> total revenue.
 * Uses the same column detection as getSalesEvolutionSeries (period/date + revenue).
 */
export function getMonthlyRevenueFromDaily(dailySales: CSVRow[]): Map<string, number> {
  const byMonth = new Map<string, number>();
  let revCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ?? findPeriodColumnFallback(dailySales[0]);
  }
  for (const row of dailySales) {
    const dateRaw = periodCol && row[periodCol] ? parseDateToYYYYMMDD(row[periodCol] ?? '') : null;
    if (!dateRaw) continue;
    const month = dateRaw.slice(0, 7);
    const rev = revCol ? parseNum(row[revCol] ?? '') : 0;
    byMonth.set(month, (byMonth.get(month) ?? 0) + rev);
  }
  return byMonth;
}

/**
 * Aggregates daily sales by month (YYYY-MM). Returns a map of month key -> total quantity (units).
 */
export function getMonthlyQuantityFromDaily(dailySales: CSVRow[]): Map<string, number> {
  const byMonth = new Map<string, number>();
  let qtyCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ?? findPeriodColumnFallback(dailySales[0]);
  }
  for (const row of dailySales) {
    const dateRaw = periodCol && row[periodCol] ? parseDateToYYYYMMDD(row[periodCol] ?? '') : null;
    if (!dateRaw) continue;
    const month = dateRaw.slice(0, 7);
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    byMonth.set(month, (byMonth.get(month) ?? 0) + qty);
  }
  return byMonth;
}

/**
 * Builds monthly time-series for the Sales evolution chart from daily sales (aggregated by month)
 * and monthly reports. Each point has date (YYYY-MM) and one numeric key per asset.
 * Used when the user selects "Monthly" source; no daily/weekly zoom.
 */
export function getMonthlySalesEvolutionSeries(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): SalesEvolutionResult {
  const dailyResult = getSalesEvolutionSeries(dailySales);
  const { series: dailySeries, assetKeys: dailyAssetKeys, assetDisplayNames: dailyDisplayNames, quantityData: dailyQuantity } = dailyResult;

  // Aggregate daily series by month
  const dailyMonthlyAgg =
    dailySeries.length > 0
      ? aggregateSeriesByRange(dailySeries, dailyAssetKeys, 'month')
      : { chartData: [] as SalesEvolutionPoint[], indexRanges: [] as { start: number; end: number }[] };
  const dailyMonthlyByMonth = new Map(dailyMonthlyAgg.chartData.map((point) => [point.date, point] as const));

  // Quantity by month from daily: YYYY-MM -> assetKey -> qty
  const quantityByMonth = new Map<string, Map<string, number>>();
  for (const [date, assetMap] of dailyQuantity) {
    const month = date.slice(0, 7);
    let monthMap = quantityByMonth.get(month);
    if (!monthMap) {
      monthMap = new Map();
      quantityByMonth.set(month, monthMap);
    }
    for (const [assetKey, qty] of assetMap) {
      monthMap.set(assetKey, (monthMap.get(assetKey) ?? 0) + qty);
    }
  }

  // Monthly reports: by period (YYYY-MM), by asset (productTitle), sum earnedRevenue and netUnitSold
  const byPeriod = new Map<string, Map<string, { revenue: number; qty: number; displayName: string }>>();
  for (const row of monthlyReports) {
    const period = row.period;
    if (!period || !/^\d{4}-\d{2}$/.test(period)) continue;
    const dataKey = sanitizeDataKey(row.productTitle ?? '');
    const displayName = (row.productTitle ?? '').trim() || dataKey;
    let periodMap = byPeriod.get(period);
    if (!periodMap) {
      periodMap = new Map();
      byPeriod.set(period, periodMap);
    }
    const existing = periodMap.get(dataKey);
    const rev = Number(row.earnedRevenue) || 0;
    const qty = Number(row.netUnitSold) || 0;
    if (existing) {
      existing.revenue += rev;
      existing.qty += qty;
    } else {
      periodMap.set(dataKey, { revenue: rev, qty, displayName });
    }
  }

  const allMonthsWithData = new Set<string>();
  for (const p of dailyMonthlyAgg.chartData) {
    allMonthsWithData.add(p.date);
  }
  for (const p of byPeriod.keys()) {
    allMonthsWithData.add(p);
  }
  const sortedMonthsWithData = [...allMonthsWithData].sort();

  // Fill every month between first and last so months without sales still take space on the graph
  const sortedMonths: string[] = [];
  if (sortedMonthsWithData.length > 0) {
    const first = sortedMonthsWithData[0]!;
    const last = sortedMonthsWithData[sortedMonthsWithData.length - 1]!;
    const firstParts = first.split('-');
    const lastParts = last.split('-');
    let y = parseInt(firstParts[0] ?? '0', 10);
    let m = parseInt(firstParts[1] ?? '0', 10);
    const lastY = parseInt(lastParts[0] ?? '0', 10);
    const lastM = parseInt(lastParts[1] ?? '0', 10);
    while (y < lastY || (y === lastY && m <= lastM)) {
      sortedMonths.push(`${y}-${String(m).padStart(2, '0')}`);
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  }

  const allAssetKeys = new Set<string>(dailyAssetKeys);
  for (const m of byPeriod.values()) {
    for (const k of m.keys()) allAssetKeys.add(k);
  }
  const assetKeys = [...allAssetKeys].sort();

  const assetDisplayNames: Record<string, string> = { ...dailyDisplayNames };
  for (const periodMap of byPeriod.values()) {
    for (const [key, v] of periodMap) {
      if (!assetDisplayNames[key]) assetDisplayNames[key] = v.displayName;
    }
  }

  // Merge report quantities into quantityByMonth (daily already in there)
  for (const [period, periodMap] of byPeriod) {
    let monthQtyMap = quantityByMonth.get(period);
    if (!monthQtyMap) {
      monthQtyMap = new Map();
      quantityByMonth.set(period, monthQtyMap);
    }
    for (const [dataKey, cell] of periodMap) {
      monthQtyMap.set(dataKey, (monthQtyMap.get(dataKey) ?? 0) + cell.qty);
    }
  }

  const series: SalesEvolutionPoint[] = sortedMonths.map((month) => {
    const point: SalesEvolutionPoint = { date: month };
    const dailyPoint = dailyMonthlyByMonth.get(month);
    const reportMap = byPeriod.get(month);
    for (const dataKey of assetKeys) {
      let revenue = 0;
      if (dailyPoint && typeof dailyPoint[dataKey] === 'number') revenue += Number(dailyPoint[dataKey]);
      if (reportMap) {
        const cell = reportMap.get(dataKey);
        if (cell) revenue += cell.revenue;
      }
      point[dataKey] = revenue;
    }
    return point;
  });

  return { series, assetKeys, assetDisplayNames, quantityData: quantityByMonth };
}

/**
 * Builds yearly time-series for the Sales evolution chart from daily sales and monthly reports
 * aggregated by calendar year (YYYY). Each point has date (YYYY) and one numeric key per asset.
 */
export function getYearlySalesEvolutionSeries(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): SalesEvolutionResult {
  const monthlyResult = getMonthlySalesEvolutionSeries(dailySales, monthlyReports);
  const { series: monthlySeries, assetKeys, assetDisplayNames, quantityData: monthlyQuantity } = monthlyResult;

  if (monthlySeries.length === 0) {
    return {
      series: [],
      assetKeys: [],
      assetDisplayNames: {},
      quantityData: new Map(),
    };
  }

  const startYear = parseInt(monthlySeries[0]!.date.slice(0, 4), 10);
  const endYear = parseInt(monthlySeries[monthlySeries.length - 1]!.date.slice(0, 4), 10);

  const years: string[] = [];
  for (let y = startYear; y <= endYear; y++) {
    years.push(String(y));
  }

  const byYear = new Map<string, SalesEvolutionPoint>();
  for (const year of years) {
    const point: SalesEvolutionPoint = { date: year };
    for (const key of assetKeys) {
      point[key] = 0;
    }
    byYear.set(year, point);
  }

  for (const point of monthlySeries) {
    const year = point.date.slice(0, 4);
    const yearPoint = byYear.get(year);
    if (yearPoint) {
      for (const key of assetKeys) {
        yearPoint[key] = (Number(yearPoint[key]) || 0) + (Number(point[key]) || 0);
      }
    }
  }

  const quantityByYear = new Map<string, Map<string, number>>();
  for (const [month, assetMap] of monthlyQuantity) {
    const year = month.slice(0, 4);
    let yearMap = quantityByYear.get(year);
    if (!yearMap) {
      yearMap = new Map();
      quantityByYear.set(year, yearMap);
    }
    for (const [assetKey, qty] of assetMap) {
      yearMap.set(assetKey, (yearMap.get(assetKey) ?? 0) + qty);
    }
  }

  const series = years.map((year) => byYear.get(year)!);

  return { series, assetKeys, assetDisplayNames, quantityData: quantityByYear };
}
