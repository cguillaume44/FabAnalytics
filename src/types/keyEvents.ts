/** Key event: sitewide sale (single date or range). Used later in analysis. */
export interface KeyEvent {
  id?: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD; absent = single-date event
  name: string;
  enabled: boolean;
}

/** Parsed row from suggested key events CSV (before DB insert). */
export interface ParsedKeyEvent {
  startDate: string;
  endDate?: string;
  name: string;
}
