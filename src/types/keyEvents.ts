/** Key event: sitewide sale (single date or range). Used later in analysis. */
export interface KeyEvent {
  id?: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD; absent = single-date event
  name: string;
  /** Include in analysis (e.g. when computing impact). */
  enabled: boolean;
  /** Show this event on charts/graphs. Default true when undefined. */
  visibleOnGraph?: boolean;
}

/** Parsed row from suggested key events CSV (before DB insert). */
export interface ParsedKeyEvent {
  startDate: string;
  endDate?: string;
  name: string;
}
