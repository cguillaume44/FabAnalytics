import Dexie, { type Table } from 'dexie';
import type { DailySaleRow, MonthlyReportRow, PayoutReportRow, CSVRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';
import type { ArchiveExport } from '../types/archive';

class FabAnalyticsDB extends Dexie {
  dailySales!: Table<DailySaleRow>;
  monthlyReports!: Table<MonthlyReportRow>;
  payoutReports!: Table<PayoutReportRow>;
  keyEvents!: Table<KeyEvent>;

  constructor() {
    super('FabAnalyticsDB');

    this.version(1).stores({
      datasets: '++id, name, createdAt',
      rows: '++id, datasetId',
    });

    this.version(2).stores({
      datasets: null,
      rows: null,
      dailySales: '++id',
      monthlyReports: '++id, productTitle',
      payoutReports: '++id, period',
    });

    this.version(3).stores({
      dailySales: '++id',
      monthlyReports: '++id, period, productTitle',
      payoutReports: '++id, period',
    });

    this.version(4).stores({
      keyEvents: '++id, startDate, enabled',
    });
  }
}

const db = new FabAnalyticsDB();

export async function initDB(): Promise<void> {
  await db.open();
}

// --------------- helpers ---------------

function generateRowKey(row: CSVRow): string {
  const sorted = Object.entries(row).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(sorted);
}

function payoutKey(r: PayoutReportRow): string {
  return r.period;
}

// --------------- Daily Sales (CSV) ---------------

export async function saveDailySales(
  rows: CSVRow[]
): Promise<{ added: number; skipped: number }> {
  const existing = await db.dailySales.toArray();
  const existingKeys = new Set(existing.map((r) => generateRowKey(r.data)));
  const batchKeys = new Set<string>();

  const toAdd: DailySaleRow[] = [];
  let skipped = 0;

  for (const row of rows) {
    const key = generateRowKey(row);
    if (existingKeys.has(key) || batchKeys.has(key)) {
      skipped++;
    } else {
      batchKeys.add(key);
      toAdd.push({ data: row });
    }
  }

  if (toAdd.length > 0) await db.dailySales.bulkAdd(toAdd);
  return { added: toAdd.length, skipped };
}

export async function getDailySales(): Promise<CSVRow[]> {
  const all = await db.dailySales.toArray();
  return all.map((r) => r.data);
}

// --------------- Monthly Reports ---------------

export async function deleteMonthlyReportsByPeriod(period: string): Promise<void> {
  await db.monthlyReports.where('period').equals(period).delete();
}

export async function saveMonthlyReports(
  period: string,
  rows: MonthlyReportRow[]
): Promise<{ added: number }> {
  await deleteMonthlyReportsByPeriod(period);

  const tagged = rows.map((r) => ({ ...r, period }));
  if (tagged.length > 0) await db.monthlyReports.bulkAdd(tagged);
  return { added: tagged.length };
}

export async function getMonthlyReports(): Promise<MonthlyReportRow[]> {
  return db.monthlyReports.toArray();
}

export async function getImportedMonthlyPeriods(): Promise<Set<string>> {
  const all = await db.monthlyReports.orderBy('period').uniqueKeys();
  return new Set(all.map(String));
}

// --------------- Payout Reports ---------------

export async function savePayoutReports(
  rows: PayoutReportRow[]
): Promise<{ added: number }> {
  const periods = [...new Set(rows.map(payoutKey))];
  for (const period of periods) {
    await db.payoutReports.where('period').equals(period).delete();
  }
  if (rows.length > 0) await db.payoutReports.bulkAdd(rows);
  return { added: rows.length };
}

export async function getPayoutReports(): Promise<PayoutReportRow[]> {
  return db.payoutReports.toArray();
}

// --------------- Clear ---------------

export async function clearDailySales(): Promise<void> {
  await db.dailySales.clear();
}

export async function clearMonthlyReports(): Promise<void> {
  await db.monthlyReports.clear();
}

export async function clearPayoutReports(): Promise<void> {
  await db.payoutReports.clear();
}

export async function clearAllData(): Promise<void> {
  await db.dailySales.clear();
  await db.monthlyReports.clear();
  await db.payoutReports.clear();
  await db.keyEvents.clear();
}

// --------------- Archive (full backup / restore) ---------------

export async function importArchive(archive: ArchiveExport): Promise<void> {
  await clearAllData();

  if (archive.dailySales.length > 0) {
    const toAdd: DailySaleRow[] = archive.dailySales.map((data) => ({ data }));
    await db.dailySales.bulkAdd(toAdd);
  }

  if (archive.monthlyReports.length > 0) {
    const byPeriod = new Map<string, MonthlyReportRow[]>();
    for (const row of archive.monthlyReports) {
      const period = row.period ?? '';
      if (!byPeriod.has(period)) byPeriod.set(period, []);
      byPeriod.get(period)!.push(row);
    }
    for (const [period, rows] of byPeriod) {
      await db.monthlyReports.bulkAdd(rows.map((r) => ({ ...r, period })));
    }
  }

  if (archive.payoutReports.length > 0) {
    await db.payoutReports.bulkAdd(archive.payoutReports);
  }

  for (const event of archive.keyEvents) {
    await db.keyEvents.add({
      ...event,
      enabled: event.enabled ?? true,
      visibleOnGraph: event.visibleOnGraph !== false,
    } as KeyEvent);
  }
}

// --------------- Key Events ---------------

function keyEventUniquenessKey(e: { startDate: string; name: string }): string {
  return `${e.startDate}\t${e.name}`;
}

export async function getKeyEvents(): Promise<KeyEvent[]> {
  const list = await db.keyEvents.orderBy('startDate').toArray();
  return list;
}

export async function saveKeyEvent(event: Omit<KeyEvent, 'id'>): Promise<number> {
  const id = await db.keyEvents.add({
    ...event,
    enabled: event.enabled ?? true,
    visibleOnGraph: event.visibleOnGraph !== false,
  } as KeyEvent);
  return id as number;
}

export async function updateKeyEvent(
  id: number,
  partial: Partial<Pick<KeyEvent, 'startDate' | 'endDate' | 'name' | 'enabled' | 'visibleOnGraph'>>
): Promise<void> {
  await db.keyEvents.update(id, partial);
}

export async function deleteKeyEvent(id: number): Promise<void> {
  await db.keyEvents.delete(id);
}

export async function clearKeyEvents(): Promise<void> {
  await db.keyEvents.clear();
}

export async function importSuggestedKeyEvents(
  events: Array<{ startDate: string; endDate?: string; name: string }>
): Promise<{ added: number; skipped: number }> {
  const existing = await db.keyEvents.toArray();
  const existingKeys = new Set(existing.map((e) => keyEventUniquenessKey({ startDate: e.startDate, name: e.name })));
  const batchKeys = new Set<string>();
  let added = 0;
  let skipped = 0;

  for (const e of events) {
    const key = keyEventUniquenessKey({ startDate: e.startDate, name: e.name });
    if (existingKeys.has(key) || batchKeys.has(key)) {
      skipped++;
    } else {
      batchKeys.add(key);
      await db.keyEvents.add({
        startDate: e.startDate,
        endDate: e.endDate,
        name: e.name,
        enabled: true,
        visibleOnGraph: false,
      });
      added++;
    }
  }

  return { added, skipped };
}
