import type { CSVRow, MonthlyReportRow, PayoutReportRow } from './csv';
import type { KeyEvent } from './keyEvents';

/** Archive format for full backup/restore of local DB (single JSON file). */
export interface ArchiveExport {
  version: 1;
  exportedAt: string; // ISO 8601
  dailySales: CSVRow[];
  monthlyReports: MonthlyReportRow[];
  payoutReports: PayoutReportRow[];
  keyEvents: Omit<KeyEvent, 'id'>[];
}
