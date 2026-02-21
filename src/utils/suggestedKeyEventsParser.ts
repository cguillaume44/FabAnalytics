import type { ParsedKeyEvent } from '../types/keyEvents';

const SUGGESTED_EVENTS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRmDvGKtJxSrLLQtRBW58bFTbqSkLPeG2IAhfLscoqaPK-0LrwPmApiRHNsLiBRyHkPKqr4Q7wudjpc/pub?output=csv';

/** Looks like YYYY-MM-DD or parseable to it. */
function normalizeDate(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Split CSV line respecting quoted fields. Delimiter: comma or tab. */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
    } else if (inQuotes) {
      current += c;
    } else if (c === ',' || c === '\t') {
      result.push(current.trim());
      current = '';
    } else {
      current += c;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parse suggested key events CSV.
 * Format: Start date, End date, Sale Name (or 2 cols: Start date, Name for single-date).
 * Returns normalized events with YYYY-MM-DD; invalid rows are skipped.
 */
function parseCsvText(csvText: string): ParsedKeyEvent[] {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: ParsedKeyEvent[] = [];

  for (const line of lines) {
    const cells = parseCsvLine(line);
    if (cells.length < 2) continue;

    const startDate = normalizeDate(cells[0] ?? '');
    if (!startDate) continue;

    let endDate: string | undefined;
    let name: string;

    if (cells.length >= 3) {
      const maybeEnd = normalizeDate(cells[1] ?? '');
      if (maybeEnd != null) {
        endDate = maybeEnd;
      }
      name = (cells[2] ?? '').trim();
    } else {
      name = (cells[1] ?? '').trim();
    }

    if (!name) continue;
    out.push({ startDate, endDate, name });
  }

  return out;
}

export async function fetchAndParseSuggestedKeyEvents(): Promise<ParsedKeyEvent[]> {
  const res = await fetch(SUGGESTED_EVENTS_CSV_URL);
  if (!res.ok) throw new Error(`Failed to fetch suggested events: ${res.status}`);
  const text = await res.text();
  return parseCsvText(text);
}
