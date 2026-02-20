import type { CSVRow } from '../types/csv';

const DATE_COLUMN_KEYS = [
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

function findDateColumn(row: CSVRow): string | null {
  const keys = Object.keys(row);
  const normalized = new Map(keys.map((k) => [normalizeKey(k), k]));
  for (const alias of DATE_COLUMN_KEYS) {
    if (normalized.has(alias)) return normalized.get(alias)!;
  }
  for (const key of keys) {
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

/** Returns first and last date (YYYY-MM-DD) from daily CSV rows, or null if none. */
export function getCsvDateRange(rows: CSVRow[]): { firstDate: string; lastDate: string } | null {
  if (rows.length === 0) return null;
  const dateCol = findDateColumn(rows[0]!);
  if (!dateCol) return null;
  const dates: string[] = [];
  for (const row of rows) {
    const raw = row[dateCol];
    if (raw != null) {
      const d = parseDateToYYYYMMDD(raw);
      if (d) dates.push(d);
    }
  }
  if (dates.length === 0) return null;
  dates.sort();
  return { firstDate: dates[0]!, lastDate: dates[dates.length - 1]! };
}

/** Returns first and last month (YYYY-MM) from a list of period strings. */
export function getPeriodRange(periods: string[]): { firstMonth: string; lastMonth: string } | null {
  const unique = [...new Set(periods.filter((p) => /^\d{4}-\d{2}$/.test(p)))];
  if (unique.length === 0) return null;
  unique.sort();
  return { firstMonth: unique[0]!, lastMonth: unique[unique.length - 1]! };
}
