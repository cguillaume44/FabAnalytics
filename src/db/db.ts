import Dexie, { Table } from 'dexie';
import type { Dataset, Row, CSVRow } from '../types/csv';

class FabAnalyticsDB extends Dexie {
  datasets!: Table<Dataset>;
  rows!: Table<Row>;

  constructor() {
    super('FabAnalyticsDB');
    this.version(1).stores({
      datasets: '++id, name, createdAt',
      rows: '++id, datasetId'
    });
  }
}

const db = new FabAnalyticsDB();

export interface DatasetWithRows {
  dataset: Dataset;
  rows: CSVRow[];
}

/**
 * Generates a unique key for a CSV row by stringifying all values in sorted order
 */
function generateRowKey(row: CSVRow): string {
  const sortedEntries = Object.entries(row)
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB));
  return JSON.stringify(sortedEntries);
}


export async function initDB(): Promise<void> {
  await db.open();
}

export async function saveDataset(
  name: string,
  rows: CSVRow[],
  skipDuplicates: boolean = true
): Promise<{ datasetId: number; added: number; skipped: number }> {
  const now = new Date();
  const datasetId = await db.datasets.add({
    name,
    createdAt: now
  });

  if (datasetId === undefined) {
    throw new Error('Failed to create dataset');
  }

  let added = 0;
  let skipped = 0;

  if (skipDuplicates) {
    // Get all existing rows from database
    const existingRows = await db.rows.toArray();
    const existingKeys = new Set<string>(
      existingRows.map(row => generateRowKey(row.data))
    );

    // Track keys in current batch to avoid duplicates within the batch
    const batchKeys = new Set<string>();
    const newRows: Row[] = [];
    
    for (const row of rows) {
      const rowKey = generateRowKey(row);
      
      // Check if duplicate exists in database or in current batch
      if (existingKeys.has(rowKey) || batchKeys.has(rowKey)) {
        skipped++;
      } else {
        batchKeys.add(rowKey);
        newRows.push({
          datasetId,
          data: row
        });
        added++;
      }
    }

    if (newRows.length > 0) {
      await db.rows.bulkAdd(newRows);
    }
  } else {
    const rowEntries: Row[] = rows.map((row) => ({
      datasetId,
      data: row
    }));

    await db.rows.bulkAdd(rowEntries);
    added = rows.length;
  }

  return { datasetId, added, skipped };
}

export async function getLatestDataset(): Promise<DatasetWithRows | null> {
  const dataset = await db.datasets
    .orderBy('createdAt')
    .reverse()
    .first();

  if (!dataset || dataset.id === undefined) {
    return null;
  }

  const rows = await db.rows
    .where('datasetId')
    .equals(dataset.id)
    .toArray();

  return {
    dataset,
    rows: rows.map((row) => row.data)
  };
}

/**
 * Gets all rows from all datasets, removing duplicates
 */
export async function getAllRows(): Promise<CSVRow[]> {
  const allRows = await db.rows.toArray();
  const uniqueRows = new Map<string, CSVRow>();

  for (const row of allRows) {
    const key = generateRowKey(row.data);
    if (!uniqueRows.has(key)) {
      uniqueRows.set(key, row.data);
    }
  }

  return Array.from(uniqueRows.values());
}

export async function clearAllData(): Promise<void> {
  await db.datasets.clear();
  await db.rows.clear();
}
