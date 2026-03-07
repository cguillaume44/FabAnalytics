import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

export interface CatalogAsset {
  assetName: string;
  quantity: number;
  revenue: number;
  /** Count of distinct periods (e.g. months) in which the asset had sales */
  periodsAvailable: number;
  /** Earliest period (YYYY-MM) in which the asset had sales */
  firstPeriod: string;
}

export interface CatalogLeaderboardResult {
  assets: CatalogAsset[];
  /** Latest period (YYYY-MM) in the dataset, for duration display */
  endPeriod: string;
}

/**
 * Formats duration between two YYYY-MM periods as "1Y 5M" (no days).
 * Returns "—" if either period is missing or invalid.
 */
export function formatAvailabilityDuration(
  firstPeriod: string,
  endPeriod: string,
): string {
  if (!firstPeriod || !endPeriod || !/^\d{4}-\d{2}$/.test(firstPeriod) || !/^\d{4}-\d{2}$/.test(endPeriod)) {
    return '—';
  }
  const [sy, sm] = firstPeriod.split('-').map(Number);
  const [ey, em] = endPeriod.split('-').map(Number);
  const totalMonths = (ey! * 12 + em!) - (sy! * 12 + sm!);
  if (totalMonths < 0) return '—';
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years}Y`);
  if (months > 0) parts.push(`${months}M`);
  return parts.length > 0 ? parts.join(' ') : '0M';
}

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
const LICENSE_KEYS = ['license', 'licence'];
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

/** Fallback: find any CSV column that looks like a date/period (for "Available since"). */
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

function normalizeAssetName(name: string): string {
  return name.trim().toLowerCase();
}

/** Parse a CSV cell to a YYYY-MM period. Returns null if not parseable. */
function parsePeriod(value: string): string | null {
  if (value == null || value === '') return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 7);
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, a, b, y] = slashMatch;
    const n1 = parseInt(a!, 10);
    const n2 = parseInt(b!, 10);
    const year = parseInt(y!, 10);
    const month =
      n1 >= 1 && n1 <= 12 ? n1 : n2 >= 1 && n2 <= 12 ? n2 : null;
    if (month !== null && n1 >= 1 && n1 <= 31 && n2 >= 1 && n2 <= 31) {
      return `${year}-${String(month).padStart(2, '0')}`;
    }
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return null;
}

/**
 * Builds a catalog leaderboard by merging Daily Sales (CSV) and Detailed Monthly Report.
 * CSV columns are resolved case-insensitively with common aliases.
 * Assets are grouped by normalized name (trim + lowercase); display name is the first seen.
 * periodsAvailable = count of distinct periods (months) in which the asset had sales.
 * firstPeriod = earliest period; endPeriod = latest period in the full dataset.
 */
export function getCatalogLeaderboard(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): CatalogLeaderboardResult {
  const byKey = new Map<
    string,
    { quantity: number; revenue: number; displayName: string; periods: Set<string> }
  >();

  // Resolve CSV columns from first row if any
  let assetCol: string | null = null;
  let qtyCol: string | null = null;
  let revCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    assetCol = findColumn(dailySales[0], ASSET_NAME_KEYS);
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ??
      findPeriodColumnFallback(dailySales[0]);
  }

  let globalMaxPeriod = '';
  let globalMinPeriod = '';

  for (const row of dailySales) {
    const nameRaw = assetCol ? (row[assetCol] ?? '').trim() : '';
    if (!nameRaw) continue;
    const key = normalizeAssetName(nameRaw);
    const existing = byKey.get(key);
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol] ?? '') : 0;
    const period =
      periodCol && row[periodCol] ? parsePeriod(row[periodCol] ?? '') : null;
    if (existing) {
      existing.quantity += qty;
      existing.revenue += rev;
      if (period) {
        existing.periods.add(period);
        if (period > globalMaxPeriod) globalMaxPeriod = period;
        if (!globalMinPeriod || period < globalMinPeriod) globalMinPeriod = period;
      }
    } else {
      const periods = new Set<string>();
      if (period) {
        periods.add(period);
        if (period > globalMaxPeriod) globalMaxPeriod = period;
        if (!globalMinPeriod || period < globalMinPeriod) globalMinPeriod = period;
      }
      byKey.set(key, {
        quantity: qty,
        revenue: rev,
        displayName: nameRaw,
        periods,
      });
    }
  }

  for (const row of monthlyReports) {
    const nameRaw = (row.productTitle ?? '').trim();
    if (!nameRaw) continue;
    const key = normalizeAssetName(nameRaw);
    const existing = byKey.get(key);
    const qty = row.netUnitSold ?? 0;
    const rev = row.earnedRevenue ?? 0;
    const period = (row.period ?? '').trim();
    const periodNorm = /^\d{4}-\d{2}$/.test(period) ? period : parsePeriod(period);
    if (existing) {
      existing.quantity += qty;
      existing.revenue += rev;
      if (periodNorm) {
        existing.periods.add(periodNorm);
        if (periodNorm > globalMaxPeriod) globalMaxPeriod = periodNorm;
        if (!globalMinPeriod || periodNorm < globalMinPeriod) globalMinPeriod = periodNorm;
      }
    } else {
      const periods = new Set<string>();
      if (periodNorm) {
        periods.add(periodNorm);
        if (periodNorm > globalMaxPeriod) globalMaxPeriod = periodNorm;
        if (!globalMinPeriod || periodNorm < globalMinPeriod) globalMinPeriod = periodNorm;
      }
      byKey.set(key, {
        quantity: qty,
        revenue: rev,
        displayName: nameRaw,
        periods,
      });
    }
  }

  return {
    assets: [...byKey.entries()].map(([, v]) => {
      const periodsSorted = [...v.periods].sort();
      const firstPeriod =
        periodsSorted.length > 0 ? periodsSorted[0]! : globalMinPeriod;
      return {
        assetName: v.displayName,
        quantity: v.quantity,
        revenue: v.revenue,
        periodsAvailable: v.periods.size,
        firstPeriod,
      };
    }),
    endPeriod: globalMaxPeriod,
  };
}

const UE_MARKETPLACE_LICENSE = 'ue marketplace license';

function shouldIgnoreLicence(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (normalizeKey(trimmed) === UE_MARKETPLACE_LICENSE) return true;
  return false;
}

export interface LicenceShare {
  licenceName: string;
  quantity: number;
  revenue: number;
  percentage: number;
}

/**
 * Aggregates quantity and revenue by licence from Daily Sales (CSV) and Monthly Report.
 * Ignores empty licences and "UE Marketplace License" (case-insensitive).
 */
export function getLicenceShare(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
): LicenceShare[] {
  const byLicence = new Map<string, { quantity: number; revenue: number }>();

  let licenceCol: string | null = null;
  let qtyCol: string | null = null;
  let revCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    licenceCol = findColumn(dailySales[0], LICENSE_KEYS);
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
  }

  for (const row of dailySales) {
    const licenceRaw = licenceCol ? (row[licenceCol] ?? '').trim() : '';
    if (shouldIgnoreLicence(licenceRaw)) continue;
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol] ?? '') : 0;
    if (qty <= 0 && rev <= 0) continue;
    const key = licenceRaw;
    const existing = byLicence.get(key);
    if (existing) {
      existing.quantity += qty;
      existing.revenue += rev;
    } else {
      byLicence.set(key, { quantity: qty, revenue: rev });
    }
  }

  for (const row of monthlyReports) {
    const licenceRaw = (row.license ?? '').trim();
    if (shouldIgnoreLicence(licenceRaw)) continue;
    const qty = row.netUnitSold ?? 0;
    const rev = row.earnedRevenue ?? 0;
    if (qty <= 0 && rev <= 0) continue;
    const key = licenceRaw;
    const existing = byLicence.get(key);
    if (existing) {
      existing.quantity += qty;
      existing.revenue += rev;
    } else {
      byLicence.set(key, { quantity: qty, revenue: rev });
    }
  }

  const totalQty = [...byLicence.values()].reduce((a, v) => a + v.quantity, 0);
  if (totalQty === 0) return [];

  return [...byLicence.entries()]
    .map(([licenceName, { quantity, revenue }]) => ({
      licenceName,
      quantity,
      revenue,
      percentage: (quantity / totalQty) * 100,
    }))
    .sort((a, b) => b.quantity - a.quantity);
}

export interface SalesByKeyEventResult {
  duringKeyEvent: { quantity: number; revenue: number };
  outsideKeyEvent: { quantity: number; revenue: number };
}

/**
 * Returns true if the given YYYY-MM period overlaps any of the key event date ranges [start, end] (inclusive).
 * Key events must have endDate defined.
 */
function isPeriodDuringKeyEvent(
  period: string,
  keyEventRanges: { start: number; end: number }[],
): boolean {
  if (!/^\d{4}-\d{2}$/.test(period)) return false;
  const [y, m] = period.split('-').map(Number);
  const monthStart = new Date(y!, m! - 1, 1).getTime();
  const monthEnd = new Date(y!, m!, 0).getTime();
  return keyEventRanges.some(
    (r) => r.start <= monthEnd && r.end >= monthStart,
  );
}

/**
 * Splits sales into "during an enabled key event" vs "outside" by volume and revenue.
 * Only considers enabled key events that have an end date (start/end inclusive).
 * Uses only daily sales (CSV): monthly reports are ignored because they have no daily
 * dates and cannot be reliably matched to key event date ranges.
 */
export function getSalesByKeyEvent(
  dailySales: CSVRow[],
  _monthlyReports: MonthlyReportRow[],
  keyEvents: KeyEvent[],
): SalesByKeyEventResult {
  const ranges = keyEvents
    .filter((e) => e.enabled && e.endDate != null && e.endDate.trim() !== '')
    .map((e) => {
      const start = new Date(e.startDate).getTime();
      const end = new Date(e.endDate!).getTime();
      return { start, end };
    })
    .filter((r) => !Number.isNaN(r.start) && !Number.isNaN(r.end));

  const result: SalesByKeyEventResult = {
    duringKeyEvent: { quantity: 0, revenue: 0 },
    outsideKeyEvent: { quantity: 0, revenue: 0 },
  };

  if (ranges.length === 0) {
    return result;
  }

  let assetCol: string | null = null;
  let qtyCol: string | null = null;
  let revCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    assetCol = findColumn(dailySales[0], ASSET_NAME_KEYS);
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ??
      findPeriodColumnFallback(dailySales[0]);
  }

  for (const row of dailySales) {
    if (assetCol && !(row[assetCol] ?? '').trim()) continue;
    const qty = qtyCol ? parseNum(row[qtyCol ?? ''] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol ?? ''] ?? '') : 0;
    const period =
      periodCol && row[periodCol] ? parsePeriod(row[periodCol] ?? '') : null;
    if (period == null) {
      result.outsideKeyEvent.quantity += qty;
      result.outsideKeyEvent.revenue += rev;
      continue;
    }
    if (isPeriodDuringKeyEvent(period, ranges)) {
      result.duringKeyEvent.quantity += qty;
      result.duringKeyEvent.revenue += rev;
    } else {
      result.outsideKeyEvent.quantity += qty;
      result.outsideKeyEvent.revenue += rev;
    }
  }

  return result;
}

export interface SalesLeaderboardByKeyEventItem {
  name: string;
  startDate: string;
  endDate: string;
  quantity: number;
  revenue: number;
  /** Duration in days (inclusive) for weighting by rate. */
  durationDays: number;
}

/**
 * Returns a leaderboard of key events (sales) ranked by quantity and revenue
 * from daily sales during each event's date range. Uses daily sales only.
 * Only includes enabled key events with an end date.
 */
export function getSalesLeaderboardByKeyEvent(
  dailySales: CSVRow[],
  keyEvents: KeyEvent[],
): SalesLeaderboardByKeyEventItem[] {
  const events = keyEvents
    .filter((e) => e.enabled && e.endDate != null && e.endDate.trim() !== '')
    .map((e) => ({
      name: e.name,
      start: new Date(e.startDate).getTime(),
      end: new Date(e.endDate!).getTime(),
      startDate: e.startDate,
      endDate: e.endDate!,
    }))
    .filter((r) => !Number.isNaN(r.start) && !Number.isNaN(r.end));

  if (events.length === 0) return [];

  let assetCol: string | null = null;
  let qtyCol: string | null = null;
  let revCol: string | null = null;
  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    assetCol = findColumn(dailySales[0], ASSET_NAME_KEYS);
    qtyCol = findColumn(dailySales[0], QUANTITY_KEYS);
    revCol = findColumn(dailySales[0], REVENUE_KEYS);
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ??
      findPeriodColumnFallback(dailySales[0]);
  }

  if (!periodCol) return [];

  const results: SalesLeaderboardByKeyEventItem[] = events.map((e) => {
    const durationDays = Math.max(1, Math.floor((e.end - e.start) / (24 * 60 * 60 * 1000)) + 1);
    return {
      name: e.name,
      startDate: e.startDate,
      endDate: e.endDate,
      quantity: 0,
      revenue: 0,
      durationDays,
    };
  });

  for (const row of dailySales) {
    if (assetCol && !(row[assetCol] ?? '').trim()) continue;
    const qty = qtyCol ? parseNum(row[qtyCol ?? ''] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol ?? ''] ?? '') : 0;
    const period =
      periodCol && row[periodCol] ? parsePeriod(row[periodCol] ?? '') : null;
    if (period == null) continue;

    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      if (isPeriodDuringKeyEvent(period, [{ start: e.start, end: e.end }])) {
        results[i]!.quantity += qty;
        results[i]!.revenue += rev;
      }
    }
  }

  return results.filter((r) => r.quantity > 0 || r.revenue > 0);
}

export interface TimeRepartitionByKeyEventResult {
  /** Total calendar days from first sale period to last sale period (in data). */
  totalDays: number;
  /** Calendar days covered by (enabled) key events, merged and clipped to data range. */
  duringKeyEventDays: number;
  /** totalDays - duringKeyEventDays */
  outsideKeyEventDays: number;
  duringPct: number;
  outsidePct: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Merge overlapping [start, end] ranges (timestamps). */
function mergeRanges(ranges: { start: number; end: number }[]): { start: number; end: number }[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [{ ...sorted[0]! }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const last = merged[merged.length - 1]!;
    if (cur.start <= last.end + 1) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/**
 * Returns the repartition of time (since first sale in data to last sale in data) between
 * "during key event" and "outside key event". Key events are merged when overlapping.
 * Only considers enabled key events with an end date; uses daily sales only for the date range.
 */
export function getTimeRepartitionByKeyEvent(
  dailySales: CSVRow[],
  keyEvents: KeyEvent[],
): TimeRepartitionByKeyEventResult | null {
  const ranges = keyEvents
    .filter((e) => e.enabled && e.endDate != null && e.endDate.trim() !== '')
    .map((e) => {
      const start = new Date(e.startDate).getTime();
      const end = new Date(e.endDate!).getTime();
      return { start, end };
    })
    .filter((r) => !Number.isNaN(r.start) && !Number.isNaN(r.end));

  if (ranges.length === 0) return null;

  let periodCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    periodCol =
      findColumn(dailySales[0], PERIOD_KEYS) ??
      findPeriodColumnFallback(dailySales[0]);
  }
  if (!periodCol) return null;

  let minPeriod: string | null = null;
  let maxPeriod: string | null = null;
  for (const row of dailySales) {
    const period = row[periodCol] ? parsePeriod(row[periodCol] ?? '') : null;
    if (period) {
      if (!minPeriod || period < minPeriod) minPeriod = period;
      if (!maxPeriod || period > maxPeriod) maxPeriod = period;
    }
  }
  if (!minPeriod || !maxPeriod || !/^\d{4}-\d{2}$/.test(minPeriod) || !/^\d{4}-\d{2}$/.test(maxPeriod)) {
    return null;
  }

  const [minY, minM] = minPeriod.split('-').map(Number);
  const [maxY, maxM] = maxPeriod.split('-').map(Number);
  const firstDate = new Date(minY!, minM! - 1, 1).getTime();
  const lastDate = new Date(maxY!, maxM!, 0, 23, 59, 59, 999).getTime();
  const totalMs = lastDate - firstDate + 1;
  if (totalMs <= 0) return null;
  const totalDays = totalMs / MS_PER_DAY;

  const merged = mergeRanges(ranges);
  let duringMs = 0;
  for (const r of merged) {
    const clipStart = Math.max(r.start, firstDate);
    const clipEnd = Math.min(r.end, lastDate);
    if (clipEnd >= clipStart) duringMs += clipEnd - clipStart + 1;
  }
  const duringKeyEventDays = duringMs / MS_PER_DAY;
  const outsideKeyEventDays = Math.max(0, totalDays - duringKeyEventDays);
  const duringPct = totalDays > 0 ? (duringKeyEventDays / totalDays) * 100 : 0;
  const outsidePct = totalDays > 0 ? (outsideKeyEventDays / totalDays) * 100 : 0;

  return {
    totalDays,
    duringKeyEventDays,
    outsideKeyEventDays,
    duringPct,
    outsidePct,
  };
}
