import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  HiArrowLeft,
  HiChevronDown,
  HiViewGrid,
  HiExternalLink,
  HiCalendar,
  HiPencil,
  HiTrash,
  HiChartBar,
  HiEye,
  HiEyeOff,
} from 'react-icons/hi';
import CSVUploader from './CSVUploader';
import PasteImporter from './PasteImporter';
import MonthlyImportGrid from './MonthlyImportGrid';
import DataTable from './DataTable';
import { parsePayoutReport } from '../utils/pasteParsers';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';
import type { SourceStats, ImportResult } from '../types/import';
import { formatPeriod } from '../utils/displayHelpers';

interface AccordionSectionProps {
  title: string;
  subtitle: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function AccordionSection({ title, subtitle, expanded, onToggle, children }: AccordionSectionProps) {
  return (
    <div className={`accordion-section ${expanded ? 'accordion-section--expanded' : ''}`}>
      <button className="accordion-header" onClick={onToggle} type="button">
        <div className="accordion-header-text">
          <span className="accordion-title">{title}</span>
          <span className="accordion-subtitle">{subtitle}</span>
        </div>
        <HiChevronDown className={`accordion-chevron ${expanded ? 'accordion-chevron--open' : ''}`} />
      </button>
      {expanded && <div className="accordion-content">{children}</div>}
    </div>
  );
}

function isErrorMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return lower.includes('fail') || lower.includes('error') || lower.includes('could not');
}

export interface DataImportSettingsPageProps {
  onCsvImport: (rows: CSVRow[], fileNames: string[]) => void;
  onMonthlyImport: (period: string, rows: MonthlyReportRow[]) => void;
  onPayoutImport: (rows: PayoutReportRow[]) => void;
  onProgress?: (current: number, total: number, fileName: string) => void;
  importedMonthlyPeriods: Set<string>;
  importResult: ImportResult;
  onClearCsv: () => void;
  onClearMonthly: () => void;
  onClearPayout: () => void;
  csvStats: SourceStats;
  monthlyStats: SourceStats;
  payoutStats: SourceStats;
  dailySales: CSVRow[];
  monthlyDisplay: CSVRow[];
  payoutDisplay: CSVRow[];
  importProgress: { current: number; total: number; fileName: string } | null;
  keyEvents: KeyEvent[];
  onAddKeyEvent: (event: Omit<KeyEvent, 'id'>) => void;
  onUpdateKeyEvent: (
    id: number,
    partial: Partial<Pick<KeyEvent, 'startDate' | 'endDate' | 'name' | 'enabled' | 'visibleOnGraph'>>
  ) => void;
  onDeleteKeyEvent: (id: number) => void;
  onImportSuggestedKeyEvents: () => void;
  onClearKeyEvents: () => void;
}

export default function DataImportSettingsPage({
  onCsvImport,
  onMonthlyImport,
  onPayoutImport,
  onProgress,
  importedMonthlyPeriods,
  importResult,
  onClearCsv,
  onClearMonthly,
  onClearPayout,
  csvStats,
  monthlyStats,
  payoutStats,
  dailySales,
  monthlyDisplay,
  payoutDisplay,
  importProgress,
  keyEvents,
  onAddKeyEvent,
  onUpdateKeyEvent,
  onDeleteKeyEvent,
  onImportSuggestedKeyEvents,
  onClearKeyEvents,
}: DataImportSettingsPageProps) {
  const [openSection, setOpenSection] = useState<string | null>('csv');
  const toggle = (id: string) => setOpenSection((prev) => (prev === id ? null : id));

  const [keyEventForm, setKeyEventForm] = useState({ startDate: '', endDate: '', name: '' });
  const [editingKeyEventId, setEditingKeyEventId] = useState<number | null>(null);
  const [editKeyEventForm, setEditKeyEventForm] = useState({ startDate: '', endDate: '', name: '' });
  const [keyEventsImporting, setKeyEventsImporting] = useState(false);

  const handleAddKeyEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyEventForm.startDate.trim() || !keyEventForm.name.trim()) return;
    onAddKeyEvent({
      startDate: keyEventForm.startDate.trim(),
      endDate: keyEventForm.endDate.trim() || undefined,
      name: keyEventForm.name.trim(),
      enabled: true,
    });
    setKeyEventForm({ startDate: '', endDate: '', name: '' });
  };

  const startEdit = (ev: KeyEvent) => {
    if (ev.id == null) return;
    setEditingKeyEventId(ev.id);
    setEditKeyEventForm({
      startDate: ev.startDate,
      endDate: ev.endDate ?? '',
      name: ev.name,
    });
  };

  const saveEdit = () => {
    if (editingKeyEventId == null) return;
    if (!editKeyEventForm.startDate.trim() || !editKeyEventForm.name.trim()) return;
    onUpdateKeyEvent(editingKeyEventId, {
      startDate: editKeyEventForm.startDate.trim(),
      endDate: editKeyEventForm.endDate.trim() || undefined,
      name: editKeyEventForm.name.trim(),
    });
    setEditingKeyEventId(null);
  };

  const cancelEdit = () => setEditingKeyEventId(null);

  const handleImportSuggested = async () => {
    setKeyEventsImporting(true);
    try {
      await onImportSuggestedKeyEvents();
    } finally {
      setKeyEventsImporting(false);
    }
  };

  const sortedKeyEvents = [...keyEvents].sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );

  const keyEventsByYear = useMemo(() => {
    const map = new Map<number, KeyEvent[]>();
    for (const ev of sortedKeyEvents) {
      const year = new Date(ev.startDate).getFullYear();
      if (!map.has(year)) map.set(year, []);
      map.get(year)!.push(ev);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a - b);
  }, [sortedKeyEvents]);

  return (
    <div className="data-import-settings-page">
      <div className="data-import-settings-nav">
        <Link
          to="/"
          className="data-import-settings-back-link"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--spacing-xs)',
            color: 'var(--color-primary)',
            textDecoration: 'none',
            fontWeight: 500,
          }}
        >
          <HiArrowLeft />
          Back to dashboard
        </Link>
      </div>

      <header className="data-import-settings-header">
        <h2 className="data-import-settings-title">Data Import &amp; Settings</h2>
        <p className="data-import-settings-note">
          Data are stored locally in your browser and are not uploaded anywhere.
        </p>
      </header>

      {importProgress && (
        <div className="import-progress-info" style={{ marginBottom: 'var(--spacing-lg)' }}>
          Processing {importProgress.current} of {importProgress.total} files...
        </div>
      )}

      <section className="data-import-settings-import card">
        <h3 className="data-import-settings-section-title">Import sources</h3>
        <div className="data-import-settings-accordions">
          <AccordionSection
            title="October 2024 - Today"
            subtitle="CSV import"
            expanded={openSection === 'csv'}
            onToggle={() => toggle('csv')}
          >
            <div className="accordion-source-hint">
              <p className="accordion-source-text">
                Export the Sales report as CSV from the Fab analytics portal, then upload the file(s) below.
              </p>
              <a
                className="accordion-source-link"
                href="https://www.fab.com/portal/analytics/reports/sales"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Sales report
                <HiExternalLink />
              </a>
            </div>
            {csvStats && (
              <div className="accordion-stats">
                <div className="accordion-stats-inner">
                  <span className="accordion-stats-line">
                    <HiViewGrid style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
                    Rows: {csvStats.rows.toLocaleString()}
                  </span>
                  {csvStats.firstDate != null && csvStats.lastDate != null && (
                    <span className="accordion-stats-line">
                      <HiCalendar style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
                      First date: {csvStats.firstDate} · Last date: {csvStats.lastDate}
                    </span>
                  )}
                </div>
                <button type="button" className="accordion-clear-btn" onClick={onClearCsv}>
                  Clear data
                </button>
              </div>
            )}
            <CSVUploader onImportComplete={onCsvImport} onProgress={onProgress} />
            {importResult.csv && (
              <div
                className={
                  isErrorMessage(importResult.csv)
                    ? 'import-notification import-notification--error'
                    : 'import-notification import-notification--success'
                }
              >
                {importResult.csv}
              </div>
            )}
          </AccordionSection>

          <AccordionSection
            title="March 2023 — December 2024"
            subtitle="Paste import (Detailed Monthly Report)"
            expanded={openSection === 'monthly'}
            onToggle={() => toggle('monthly')}
          >
            <div className="accordion-source-hint">
              <p className="accordion-source-text">
                Copy the full table from the Detailed Monthly Report for each month, then paste into the matching month
                card below.
              </p>
              <a
                className="accordion-source-link"
                href="https://www.fab.com/portal/analytics/reports/monthly"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Monthly report
                <HiExternalLink />
              </a>
            </div>
            {monthlyStats && (
              <div className="accordion-stats">
                <div className="accordion-stats-inner">
                  <span className="accordion-stats-line">
                    <HiViewGrid style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
                    Rows: {monthlyStats.rows.toLocaleString()}
                  </span>
                </div>
                <button type="button" className="accordion-clear-btn" onClick={onClearMonthly}>
                  Clear data
                </button>
              </div>
            )}
            <MonthlyImportGrid importedPeriods={importedMonthlyPeriods} onImport={onMonthlyImport} />
            {importResult.monthly && (
              <div
                className={
                  isErrorMessage(importResult.monthly)
                    ? 'import-notification import-notification--error'
                    : 'import-notification import-notification--success'
                }
              >
                {importResult.monthly}
              </div>
            )}
          </AccordionSection>

          <AccordionSection
            title="Monthly Payout report"
            subtitle="Used for: Monthly sales data analysis."
            expanded={openSection === 'payout'}
            onToggle={() => toggle('payout')}
          >
            <div className="accordion-source-hint">
              <p className="accordion-source-text">
                Copy the full payout table from the Fab analytics portal, then paste into the area below.
              </p>
              <a
                className="accordion-source-link"
                href="https://www.fab.com/portal/analytics/reports/payouts"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open Payouts report
                <HiExternalLink />
              </a>
            </div>
            {payoutStats && (
              <div className="accordion-stats">
                <div className="accordion-stats-inner">
                  <span className="accordion-stats-line">
                    <HiViewGrid style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
                    Rows: {payoutStats.rows.toLocaleString()}
                  </span>
                  {payoutStats.firstMonth != null && payoutStats.lastMonth != null && (
                    <span className="accordion-stats-line">
                      <HiCalendar style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
                      First month: {formatPeriod(payoutStats.firstMonth)} · Last month:{' '}
                      {formatPeriod(payoutStats.lastMonth)}
                    </span>
                  )}
                </div>
                <button type="button" className="accordion-clear-btn" onClick={onClearPayout}>
                  Clear data
                </button>
              </div>
            )}
            <PasteImporter label="payout" parse={parsePayoutReport} onImportComplete={onPayoutImport} />
            {importResult.payout && (
              <div
                className={
                  isErrorMessage(importResult.payout)
                    ? 'import-notification import-notification--error'
                    : 'import-notification import-notification--success'
                }
              >
                {importResult.payout}
              </div>
            )}
          </AccordionSection>
        </div>
      </section>

      <section className="key-events-section card">
        <h3 className="data-import-settings-section-title">Key events</h3>
        <p className="accordion-source-text" style={{ marginBottom: 'var(--spacing-md)' }}>
          Key events are sitewide sales on Fab that may influence sales numbers. You can add custom events or import
          suggested ones. Data are stored locally. Use the <strong>chart</strong> icon to include or exclude an event
          from analysis; use the <strong>eye</strong> icon to show or hide it on graphs.
        </p>

        <div className="key-events-create">
          <h4 className="key-events-subtitle">Create custom event</h4>
          <form className="key-events-form" onSubmit={handleAddKeyEvent}>
            <div className="key-events-form-row">
              <label className="key-events-label">
                Start date
                <input
                  type="date"
                  value={keyEventForm.startDate}
                  onChange={(e) => setKeyEventForm((f) => ({ ...f, startDate: e.target.value }))}
                  required
                  className="key-events-input"
                />
              </label>
              <label className="key-events-label">
                End date <span className="key-events-optional">(optional)</span>
                <input
                  type="date"
                  value={keyEventForm.endDate}
                  onChange={(e) => setKeyEventForm((f) => ({ ...f, endDate: e.target.value }))}
                  className="key-events-input"
                />
              </label>
            </div>
            <div className="key-events-form-row">
              <label className="key-events-label key-events-label--full">
                Name
                <input
                  type="text"
                  value={keyEventForm.name}
                  onChange={(e) => setKeyEventForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Black Friday Sale"
                  required
                  className="key-events-input"
                />
              </label>
            </div>
            <button type="submit" className="key-events-btn key-events-btn--primary">
              Add event
            </button>
          </form>
        </div>

        <div className="key-events-import">
          <h4 className="key-events-subtitle">Import suggested key events</h4>
          <p className="accordion-source-text">
            Add key events from a curated list (merge: only new events are added, no duplicates).
          </p>
          <button
            type="button"
            className="key-events-btn"
            onClick={handleImportSuggested}
            disabled={keyEventsImporting}
          >
            {keyEventsImporting ? 'Importing…' : 'Import suggested key events'}
          </button>
        </div>

        {importResult.keyEvents && (
          <div
            className={
              isErrorMessage(importResult.keyEvents)
                ? 'import-notification import-notification--error'
                : 'import-notification import-notification--success'
            }
          >
            {importResult.keyEvents}
          </div>
        )}

        <div className="key-events-cards-wrap">
          <div className="key-events-list-header">
            <h4 className="key-events-subtitle">Key events</h4>
            {keyEvents.length > 0 && (
              <button type="button" className="accordion-clear-btn" onClick={onClearKeyEvents}>
                Clear all
              </button>
            )}
          </div>
          {sortedKeyEvents.length === 0 ? (
            <p className="key-events-empty">No key events yet. Create one above or import suggested events.</p>
          ) : (
            <div className="key-events-by-year">
              {keyEventsByYear.map(([year, events]) => (
                <div key={year} className="key-events-year-group">
                  <div className="key-events-year">{year}</div>
                  <div className="key-events-grid">
                    {events.map((ev) => (
                      <div
                        key={ev.id}
                        className={`key-event-card ${!ev.enabled ? 'key-event-card--disabled' : ''}`}
                      >
                        {editingKeyEventId === ev.id ? (
                          <div className="key-event-card-edit">
                            <input
                              type="date"
                              value={editKeyEventForm.startDate}
                              onChange={(e) => setEditKeyEventForm((f) => ({ ...f, startDate: e.target.value }))}
                              className="key-events-input key-events-input--sm"
                            />
                            <input
                              type="date"
                              value={editKeyEventForm.endDate}
                              onChange={(e) => setEditKeyEventForm((f) => ({ ...f, endDate: e.target.value }))}
                              className="key-events-input key-events-input--sm"
                            />
                            <input
                              type="text"
                              value={editKeyEventForm.name}
                              onChange={(e) => setEditKeyEventForm((f) => ({ ...f, name: e.target.value }))}
                              className="key-events-input key-events-input--sm"
                            />
                            <div className="key-event-card-actions">
                              <button type="button" className="key-events-btn key-events-btn--sm" onClick={saveEdit}>
                                Save
                              </button>
                              <button type="button" className="key-events-btn key-events-btn--sm" onClick={cancelEdit}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="key-event-card-header">
                              <div className="key-event-card-toggles">
                                <button
                                  type="button"
                                  className={`key-events-icon-btn key-events-icon-btn--toggle ${ev.enabled ? 'key-events-icon-btn--active' : ''}`}
                                  onClick={() => ev.id != null && onUpdateKeyEvent(ev.id, { enabled: !ev.enabled })}
                                  title={ev.enabled ? 'Include in analysis (on)' : 'Exclude from analysis (off)'}
                                >
                                  <HiChartBar />
                                </button>
                                <button
                                  type="button"
                                  className={`key-events-icon-btn key-events-icon-btn--toggle ${ev.visibleOnGraph !== false ? 'key-events-icon-btn--active' : ''}`}
                                  onClick={() =>
                                    ev.id != null &&
                                    onUpdateKeyEvent(ev.id, { visibleOnGraph: ev.visibleOnGraph !== false ? false : true })
                                  }
                                  title={
                                    ev.visibleOnGraph !== false
                                      ? 'Show on graphs (on)'
                                      : 'Hide on graphs (off)'
                                  }
                                >
                                  {ev.visibleOnGraph !== false ? <HiEye /> : <HiEyeOff />}
                                </button>
                              </div>
                              <span className="key-event-card-name">{ev.name}</span>
                              <div className="key-event-card-buttons">
                                <button
                                  type="button"
                                  className="key-events-icon-btn"
                                  onClick={() => startEdit(ev)}
                                  title="Edit"
                                >
                                  <HiPencil />
                                </button>
                                <button
                                  type="button"
                                  className="key-events-icon-btn key-events-icon-btn--danger"
                                  onClick={() =>
                                    ev.id != null && confirm('Delete this key event?') && onDeleteKeyEvent(ev.id)
                                  }
                                  title="Delete"
                                >
                                  <HiTrash />
                                </button>
                              </div>
                            </div>
                            <div className="key-event-card-dates">
                              {ev.startDate}
                              {ev.endDate ? ` – ${ev.endDate}` : ' (Single day)'}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="data-import-settings-raw">
        <h3 className="data-import-settings-section-title">Raw imported data</h3>
        {dailySales.length > 0 && (
          <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
            <DataTable data={dailySales} title="Daily Sales (CSV)" />
          </div>
        )}
        {monthlyDisplay.length > 0 && (
          <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
            <DataTable data={monthlyDisplay} title="Monthly Reports" />
          </div>
        )}
        {payoutDisplay.length > 0 && (
          <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
            <DataTable data={payoutDisplay} title="Payout Reports" />
          </div>
        )}
        {dailySales.length === 0 && monthlyDisplay.length === 0 && payoutDisplay.length === 0 && (
          <div className="card">
            <div className="empty-state">
              <p>No raw data yet. Use the import sections above to add data.</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
