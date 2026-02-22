import type { CSVRow, MonthlyReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';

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
const PRICE_KEYS = ['base price', 'price', 'unit price'];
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

export function normalizeAssetName(name: string): string {
  return name.trim().toLowerCase();
}

/** Parse a CSV cell to YYYY-MM-DD. Returns null if not parseable. */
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

/** Classify licence as 'personal' or 'professional' for volume/price split. */
export function classifyLicence(licence: string): 'personal' | 'professional' {
  const lower = licence.trim().toLowerCase();
  if (!lower) return 'personal';
  if (lower.includes('professional') || lower.includes('custom')) return 'professional';
  return 'personal';
}

/** Filter daily sales rows to those matching the selected asset (normalized name). */
export function filterDailySalesByAsset(
  dailySales: CSVRow[],
  selectedAssetName: string,
): CSVRow[] {
  if (!selectedAssetName.trim()) return [];
  const targetKey = normalizeAssetName(selectedAssetName);
  let assetCol: string | null = null;
  if (dailySales.length > 0 && dailySales[0]) {
    assetCol = findColumn(dailySales[0], ASSET_NAME_KEYS);
  }
  if (!assetCol) return [];
  return dailySales.filter((row) => {
    const nameRaw = (row[assetCol!] ?? '').trim();
    return nameRaw && normalizeAssetName(nameRaw) === targetKey;
  });
}

/** Filter monthly report rows to those matching the selected asset. */
export function filterMonthlyReportsByAsset(
  monthlyReports: MonthlyReportRow[],
  selectedAssetName: string,
): MonthlyReportRow[] {
  if (!selectedAssetName.trim()) return [];
  const targetKey = normalizeAssetName(selectedAssetName);
  return monthlyReports.filter((row) => {
    const nameRaw = (row.productTitle ?? '').trim();
    return nameRaw && normalizeAssetName(nameRaw) === targetKey;
  });
}

export interface DailyVolumePricePoint {
  date: string;
  personalVolume: number;
  professionalVolume: number;
  personalPriceAvg: number;
  professionalPriceAvg: number;
}

/**
 * Build daily volume and price series for one asset from daily sales (CSV) only.
 * Volume is split by licence (personal/professional). Price is averaged per day per licence;
 * if multiple prices same day same licence, computes average. Price from CSV column if present, else revenue/quantity.
 */
export function getDailyVolumePriceSeries(
  dailySales: CSVRow[],
  selectedAssetName: string,
): DailyVolumePricePoint[] {
  const rows = filterDailySalesByAsset(dailySales, selectedAssetName);
  if (rows.length === 0) return [];

  const first = rows[0]!;
  const qtyCol = findColumn(first, QUANTITY_KEYS);
  const revCol = findColumn(first, REVENUE_KEYS);
  const licenceCol = findColumn(first, LICENSE_KEYS);
  const periodCol =
    findColumn(first, PERIOD_KEYS) ?? findPeriodColumnFallback(first);
  const priceCol = findColumn(first, PRICE_KEYS);

  if (!periodCol) return [];

  // By date -> personal/professional -> { totalQty, priceSum, priceCount } for averaging
  const byDate = new Map<
    string,
    {
      personal: { qty: number; priceSum: number; priceCount: number };
      professional: { qty: number; priceSum: number; priceCount: number };
    }
  >();

  for (const row of rows) {
    const dateRaw =
      periodCol && row[periodCol]
        ? parseDateToYYYYMMDD(row[periodCol] ?? '')
        : null;
    if (!dateRaw) continue;

    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol] ?? '') : 0;
    const licenceRaw = licenceCol ? (row[licenceCol] ?? '').trim() : '';
    const kind = classifyLicence(licenceRaw);

    let price: number;
    if (priceCol && (row[priceCol] ?? '').trim() !== '') {
      price = parseNum(row[priceCol] ?? '');
    } else {
      price = qty > 0 ? rev / qty : 0;
    }

    let dateEntry = byDate.get(dateRaw);
    if (!dateEntry) {
      dateEntry = {
        personal: { qty: 0, priceSum: 0, priceCount: 0 },
        professional: { qty: 0, priceSum: 0, priceCount: 0 },
      };
      byDate.set(dateRaw, dateEntry);
    }

    const bucket = dateEntry[kind];
    if (qty > 0) bucket.qty += qty;
    if (price > 0) {
      bucket.priceSum += price;
      bucket.priceCount += 1;
    }
  }

  const sortedDates = [...byDate.keys()].sort();
  return sortedDates.map((date) => {
    const entry = byDate.get(date)!;
    const p = entry.personal;
    const prof = entry.professional;
    return {
      date,
      personalVolume: p.qty,
      professionalVolume: prof.qty,
      personalPriceAvg:
        p.priceCount > 0 ? p.priceSum / p.priceCount : 0,
      professionalPriceAvg:
        prof.priceCount > 0 ? prof.priceSum / prof.priceCount : 0,
    };
  });
}

export interface KeyEventRange {
  startDate: string;
  endDate: string;
  name: string;
}

/** Key events to show on chart as bands (visibleOnGraph !== false). */
export function getKeyEventRanges(keyEvents: KeyEvent[]): KeyEventRange[] {
  return keyEvents
    .filter((e) => e.visibleOnGraph !== false)
    .map((e) => ({
      startDate: e.startDate,
      endDate: e.endDate && e.endDate.trim() ? e.endDate : e.startDate,
      name: e.name,
    }));
}

export interface PriceKPI {
  mostPopularPrice: number;
  averagePrice: number;
  medianPrice: number;
  minPrice: number;
  maxPrice: number;
  distinctPrices: number;
  byLicence: {
    personal: { average: number; units: number; revenue: number };
    professional: { average: number; units: number; revenue: number };
  };
}

/**
 * Compute price KPIs for the selected asset from daily + monthly reports.
 */
export function getPriceKPIs(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
  selectedAssetName: string,
): PriceKPI | null {
  const dailyRows = filterDailySalesByAsset(dailySales, selectedAssetName);
  const monthlyRows = filterMonthlyReportsByAsset(
    monthlyReports,
    selectedAssetName,
  );
  if (dailyRows.length === 0 && monthlyRows.length === 0) return null;

  const firstDaily = dailyRows[0];
  const qtyCol = firstDaily ? findColumn(firstDaily, QUANTITY_KEYS) : null;
  const revCol = firstDaily ? findColumn(firstDaily, REVENUE_KEYS) : null;
  const licenceCol = firstDaily ? findColumn(firstDaily, LICENSE_KEYS) : null;
  const priceCol = firstDaily ? findColumn(firstDaily, PRICE_KEYS) : null;

  const allPrices: number[] = [];
  const byLicence = {
    personal: { priceSum: 0, units: 0, revenue: 0 },
    professional: { priceSum: 0, units: 0, revenue: 0 },
  };

  for (const row of dailyRows) {
    const qty = qtyCol ? parseNum(row[qtyCol!] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol!] ?? '') : 0;
    const licenceRaw = licenceCol ? (row[licenceCol!] ?? '').trim() : '';
    const kind = classifyLicence(licenceRaw);

    let price: number;
    if (priceCol && (row[priceCol!] ?? '').trim() !== '') {
      price = parseNum(row[priceCol!] ?? '');
    } else {
      price = qty > 0 ? rev / qty : 0;
    }

    if (price > 0 && qty > 0) {
      for (let i = 0; i < qty; i++) allPrices.push(price);
      if (kind === 'personal') {
        byLicence.personal.priceSum += price * qty;
        byLicence.personal.units += qty;
        byLicence.personal.revenue += rev;
      } else {
        byLicence.professional.priceSum += price * qty;
        byLicence.professional.units += qty;
        byLicence.professional.revenue += rev;
      }
    }
  }

  for (const row of monthlyRows) {
    const qty = row.netUnitSold ?? 0;
    const rev = row.earnedRevenue ?? 0;
    const price = row.basePrice ?? 0;
    const kind = classifyLicence(row.license ?? '');

    if (price > 0 && qty > 0) {
      for (let i = 0; i < qty; i++) allPrices.push(price);
      if (kind === 'personal') {
        byLicence.personal.priceSum += price * qty;
        byLicence.personal.units += qty;
        byLicence.personal.revenue += rev;
      } else {
        byLicence.professional.priceSum += price * qty;
        byLicence.professional.units += qty;
        byLicence.professional.revenue += rev;
      }
    }
  }

  if (allPrices.length === 0) {
    return {
      mostPopularPrice: 0,
      averagePrice: 0,
      medianPrice: 0,
      minPrice: 0,
      maxPrice: 0,
      distinctPrices: 0,
      byLicence: {
        personal: { average: 0, units: 0, revenue: 0 },
        professional: { average: 0, units: 0, revenue: 0 },
      },
    };
  }

  const sorted = [...allPrices].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const averagePrice = sum / sorted.length;
  const medianPrice =
    sorted.length % 2 === 1
      ? sorted[Math.floor(sorted.length / 2)]!
      : (sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2;
  const minPrice = sorted[0]!;
  const maxPrice = sorted[sorted.length - 1]!;

  const priceCounts = new Map<number, number>();
  for (const p of allPrices) {
    priceCounts.set(p, (priceCounts.get(p) ?? 0) + 1);
  }
  let mostPopularPrice = sorted[0]!;
  let maxCount = 0;
  for (const [p, c] of priceCounts) {
    if (c > maxCount) {
      maxCount = c;
      mostPopularPrice = p;
    }
  }

  return {
    mostPopularPrice,
    averagePrice,
    medianPrice,
    minPrice,
    maxPrice,
    distinctPrices: priceCounts.size,
    byLicence: {
      personal: {
        average:
          byLicence.personal.units > 0
            ? byLicence.personal.priceSum / byLicence.personal.units
            : 0,
        units: byLicence.personal.units,
        revenue: byLicence.personal.revenue,
      },
      professional: {
        average:
          byLicence.professional.units > 0
            ? byLicence.professional.priceSum / byLicence.professional.units
            : 0,
        units: byLicence.professional.units,
        revenue: byLicence.professional.revenue,
      },
    },
  };
}

export interface UnitsPerMonthKPI {
  unitsPerMonth: number;
  totalUnits: number;
  monthCount: number;
}

/**
 * Units per month on average for the selected asset (daily + monthly).
 * Month count = months between first and last sale (inclusive).
 */
export function getUnitsPerMonthKPI(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
  selectedAssetName: string,
): UnitsPerMonthKPI | null {
  const dailyRows = filterDailySalesByAsset(dailySales, selectedAssetName);
  const monthlyRows = filterMonthlyReportsByAsset(
    monthlyReports,
    selectedAssetName,
  );
  if (dailyRows.length === 0 && monthlyRows.length === 0) return null;

  const periodCol =
    dailyRows[0] &&
    (findColumn(dailyRows[0], PERIOD_KEYS) ?? findPeriodColumnFallback(dailyRows[0]));
  const qtyCol = dailyRows[0] ? findColumn(dailyRows[0], QUANTITY_KEYS) : null;

  let totalUnits = 0;
  const dailyDates: string[] = [];
  let firstDate: string | null = null;
  let lastDate: string | null = null;

  for (const row of dailyRows) {
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    if (qty > 0) totalUnits += qty;
    const dateRaw =
      periodCol && row[periodCol]
        ? parseDateToYYYYMMDD(row[periodCol] ?? '')
        : null;
    if (dateRaw) {
      dailyDates.push(dateRaw);
      if (!firstDate || dateRaw < firstDate) firstDate = dateRaw;
      if (!lastDate || dateRaw > lastDate) lastDate = dateRaw;
    }
  }

  const monthlyPeriods: string[] = [];
  for (const row of monthlyRows) {
    const qty = row.netUnitSold ?? 0;
    if (qty > 0) {
      totalUnits += qty;
      const period = (row.period ?? '').trim();
      if (/^\d{4}-\d{2}$/.test(period)) {
        monthlyPeriods.push(period);
        const firstOfMonth = `${period}-01`;
        const lastOfMonth = getLastDayOfMonth(period);
        if (!firstDate || firstOfMonth < firstDate) firstDate = firstOfMonth;
        if (!lastDate || lastOfMonth > lastDate) lastDate = lastOfMonth;
      }
    }
  }

  if (totalUnits === 0 || !firstDate || !lastDate) return null;

  const monthCount = getMonthCountBetween(firstDate, lastDate);
  if (monthCount < 1) return { unitsPerMonth: totalUnits, totalUnits, monthCount: 1 };

  return {
    unitsPerMonth: totalUnits / monthCount,
    totalUnits,
    monthCount,
  };
}

function getLastDayOfMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(y!, m!, 0).getDate();
  return `${ym}-${String(lastDay).padStart(2, '0')}`;
}

function getMonthCountBetween(firstDate: string, lastDate: string): number {
  const [y1, m1] = firstDate.slice(0, 7).split('-').map(Number);
  const [y2, m2] = lastDate.slice(0, 7).split('-').map(Number);
  return (y2! - y1!) * 12 + (m2! - m1!) + 1;
}

export interface SaleEveryXDaysKPI {
  saleEveryDays: number;
  firstSaleDate: string;
  lastSaleDate: string;
  sellingDaysCount: number;
}

/**
 * Sale every X.X days: (lastSaleDate - firstSaleDate in days) / sellingDaysCount.
 * First/last sale from daily or monthly (earliest of both, latest of both).
 * Selling days = distinct dates with at least one sale (from daily data only; monthly has no day granularity).
 */
export function getSaleEveryXDaysKPI(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
  selectedAssetName: string,
): SaleEveryXDaysKPI | null {
  const dailyRows = filterDailySalesByAsset(dailySales, selectedAssetName);
  const monthlyRows = filterMonthlyReportsByAsset(
    monthlyReports,
    selectedAssetName,
  );
  if (dailyRows.length === 0 && monthlyRows.length === 0) return null;

  const periodCol =
    dailyRows[0] &&
    (findColumn(dailyRows[0], PERIOD_KEYS) ?? findPeriodColumnFallback(dailyRows[0]));
  const qtyCol = dailyRows[0] ? findColumn(dailyRows[0], QUANTITY_KEYS) : null;

  const sellingDates = new Set<string>();
  let firstDate: string | null = null;
  let lastDate: string | null = null;

  for (const row of dailyRows) {
    const qty = qtyCol ? parseNum(row[qtyCol] ?? '') : 0;
    const dateRaw =
      periodCol && row[periodCol]
        ? parseDateToYYYYMMDD(row[periodCol] ?? '')
        : null;
    if (dateRaw && qty > 0) {
      sellingDates.add(dateRaw);
      if (!firstDate || dateRaw < firstDate) firstDate = dateRaw;
      if (!lastDate || dateRaw > lastDate) lastDate = dateRaw;
    }
  }

  for (const row of monthlyRows) {
    const qty = row.netUnitSold ?? 0;
    const period = (row.period ?? '').trim();
    if (qty > 0 && /^\d{4}-\d{2}$/.test(period)) {
      const firstOfMonth = `${period}-01`;
      const lastOfMonth = getLastDayOfMonth(period);
      if (!firstDate || firstOfMonth < firstDate) firstDate = firstOfMonth;
      if (!lastDate || lastOfMonth > lastDate) lastDate = lastOfMonth;
    }
  }

  if (!firstDate || !lastDate) return null;
  const sellingDaysCount = sellingDates.size || 1;
  const totalDays =
    (new Date(lastDate).getTime() - new Date(firstDate).getTime()) /
      86400000 +
    1;
  const saleEveryDays = totalDays / sellingDaysCount;

  return {
    saleEveryDays,
    firstSaleDate: firstDate,
    lastSaleDate: lastDate,
    sellingDaysCount,
  };
}

export interface PriceDistributionBucket {
  bucketLabel: string;
  count: number;
  min: number;
  max: number;
}

const HISTOGRAM_BUCKET_COUNT = 10;

/**
 * Price distribution histogram data for the selected asset (daily + monthly, price > 0 and qty > 0).
 */
export function getPriceDistribution(
  dailySales: CSVRow[],
  monthlyReports: MonthlyReportRow[],
  selectedAssetName: string,
): PriceDistributionBucket[] {
  const dailyRows = filterDailySalesByAsset(dailySales, selectedAssetName);
  const monthlyRows = filterMonthlyReportsByAsset(
    monthlyReports,
    selectedAssetName,
  );

  const prices: number[] = [];
  const firstDaily = dailyRows[0];
  const qtyCol = firstDaily ? findColumn(firstDaily, QUANTITY_KEYS) : null;
  const revCol = firstDaily ? findColumn(firstDaily, REVENUE_KEYS) : null;
  const priceCol = firstDaily ? findColumn(firstDaily, PRICE_KEYS) : null;

  for (const row of dailyRows) {
    const qty = qtyCol ? parseNum(row[qtyCol!] ?? '') : 0;
    const rev = revCol ? parseNum(row[revCol!] ?? '') : 0;
    let price: number;
    if (priceCol && (row[priceCol!] ?? '').trim() !== '') {
      price = parseNum(row[priceCol!] ?? '');
    } else {
      price = qty > 0 ? rev / qty : 0;
    }
    if (price > 0 && qty > 0) {
      for (let i = 0; i < qty; i++) prices.push(price);
    }
  }

  for (const row of monthlyRows) {
    const qty = row.netUnitSold ?? 0;
    const price = row.basePrice ?? 0;
    if (price > 0 && qty > 0) {
      for (let i = 0; i < qty; i++) prices.push(price);
    }
  }

  if (prices.length === 0) return [];

  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const range = maxP - minP;
  const bucketSize =
    range > 0 ? Math.max(range / HISTOGRAM_BUCKET_COUNT, 0.01) : 0.01;

  const buckets: PriceDistributionBucket[] = [];
  for (let i = 0; i < HISTOGRAM_BUCKET_COUNT; i++) {
    const min = minP + i * bucketSize;
    const max = i === HISTOGRAM_BUCKET_COUNT - 1 ? maxP + 0.001 : minP + (i + 1) * bucketSize;
    const count = prices.filter((p) => p >= min && p < max).length;
    const labelMin = min < 1 ? min.toFixed(2) : min.toFixed(0);
    const labelMax = max < 1 ? max.toFixed(2) : max.toFixed(0);
    buckets.push({
      bucketLabel: `$${labelMin}–$${labelMax}`,
      count,
      min,
      max,
    });
  }
  return buckets;
}
