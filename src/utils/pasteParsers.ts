import type { MonthlyReportRow, PayoutReportRow } from '../types/csv';

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function splitRow(line: string): string[] {
  if (line.includes('\t')) return line.split('\t');
  return line.split(/\s{2,}/g);
}

function num(raw: string): number {
  const cleaned = raw.replace(/[$,%]/g, '').replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

// Column name -> index mapping helpers
const HEADER_ALIASES: Record<string, string> = {
  'listing title': 'productTitle',
  'net units': 'netUnitSold',
  'licence': 'license',
  'license': 'license',
  'price': 'basePrice',
  'gross revenue': 'grossRevenue',
  'revenue share': 'revenueSharePct',
  'earned revenue': 'earnedRevenue',
  'adjustment': 'adjustment',
  'earned revenue ytd': 'earnedRevenueYTD',
};

function normalizeHeader(h: string): string {
  return HEADER_ALIASES[h.trim().toLowerCase()] ?? h.trim();
}

/**
 * Parses a Detailed Monthly Report (March 2023 - December 2024).
 * Expected columns (tab-separated):
 *   Listing title | Net units | Licence | Price | Gross revenue |
 *   Revenue share | Earned revenue | Adjustment | Earned revenue YTD
 * Rows with Net units = 0 are ignored.
 */
export function parseDetailedMonthlyReport(text: string): MonthlyReportRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headersRaw = splitRow(lines[0] as string);
  const headers = headersRaw.map(normalizeHeader);
  if (headers.length === 0) return [];

  const col = (name: string) => headers.indexOf(name);
  const get = (values: string[], name: string) => (values[col(name)] ?? '').trim();

  const rows: MonthlyReportRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = splitRow(lines[i] as string);

    const netUnitSold = num(get(values, 'netUnitSold'));
    if (netUnitSold === 0) continue;

    const row: MonthlyReportRow = {
      period: '',
      productTitle: get(values, 'productTitle'),
      netUnitSold,
      license: get(values, 'license'),
      basePrice: num(get(values, 'basePrice')),
      grossRevenue: num(get(values, 'grossRevenue')),
      revenueSharePct: num(get(values, 'revenueSharePct')),
      earnedRevenue: num(get(values, 'earnedRevenue')),
      adjustment: num(get(values, 'adjustment')),
      earnedRevenueYTD: num(get(values, 'earnedRevenueYTD')),
    };

    if (row.productTitle) rows.push(row);
  }

  return rows;
}

/**
 * Parses a Payout Report (before March 2023).
 * Duplicate periods are merged by summing their payout amounts.
 */
export function parsePayoutReport(text: string): PayoutReportRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  const rows: PayoutReportRow[] = [];
  const periodMap = new Map<string, PayoutReportRow>();
  const payoutLineRe = /payout/i;
  const monthYearRe =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\s*(\d{4})/i;
  const amountRe = /^\$[\d,]+(?:\.\d{1,2})?$/;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';

    if (!payoutLineRe.test(line)) {
      i++;
      continue;
    }

    const nameDate = line;
    const monthMatch = monthYearRe.exec(nameDate);
    let month = 0;
    let year = 0;
    if (monthMatch) {
      const key = (monthMatch[1] ?? '').toLowerCase().slice(0, 3);
      month = MONTH_MAP[key] ?? 0;
      year = parseInt(monthMatch[2] ?? '0', 10);
    }

    let status = '';
    let date = '';
    let payoutAmount = 0;

    let j = i + 1;
    const scanLimit = Math.min(j + 5, lines.length);
    while (j < scanLimit) {
      const val = lines[j] ?? '';
      if (payoutLineRe.test(val)) break;
      if (!status && /^(paid|pending|processing|unpaid)$/i.test(val)) {
        status = val;
      } else if (!date && dateRe.test(val)) {
        date = val;
      } else if (payoutAmount === 0 && amountRe.test(val)) {
        payoutAmount = num(val);
      }
      j++;
    }

    if (month && year) {
      const mm = String(month).padStart(2, '0');
      const period = `${year}-${mm}`;

      const existing = periodMap.get(period);
      if (existing) {
        existing.payoutAmount += payoutAmount;
      } else {
        const row: PayoutReportRow = {
          nameDate,
          status,
          date,
          payoutAmount,
          month,
          year,
          period,
        };
        periodMap.set(period, row);
        rows.push(row);
      }
    }

    i = j;
  }

  return rows;
}
