import { useState, useMemo, useRef } from 'react';
import {
  HiViewGrid,
  HiExternalLink,
  HiCalendar,
  HiPencil,
  HiTrash,
  HiChartBar,
  HiEye,
  HiEyeOff,
  HiDownload,
  HiUpload as HiUploadIcon,
  HiExclamation,
} from 'react-icons/hi';
import CSVUploader from './CSVUploader';
import PasteImporter from './PasteImporter';
import MonthlyImportGrid from './MonthlyImportGrid';
import DataTable from './DataTable';
import { parsePayoutReport } from '../utils/pasteParsers';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';
import type { KeyEvent } from '../types/keyEvents';
import type { ArchiveExport } from '../types/archive';
import type { SourceStats, ImportResult } from '../types/import';
import { formatPeriod } from '../utils/displayHelpers';

const DATA_IMPORT_TABS = ['daily-sales', 'monthly-report', 'payout-report', 'key-events', 'archive'] as const;
type DataImportTab = (typeof DATA_IMPORT_TABS)[number];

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
  monthlyReports: MonthlyReportRow[];
  payoutReports: PayoutReportRow[];
  onArchiveExport: () => void;
  onArchiveImport: (archive: ArchiveExport) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  archiveMessage: string | null;
  onArchiveError: (message: string | null) => void;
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
  monthlyReports: _monthlyReports,
  payoutReports: _payoutReports,
  onArchiveExport,
  onArchiveImport,
  onDeleteAllData,
  archiveMessage,
  onArchiveError,
}: DataImportSettingsPageProps) {
  const [activeTab, setActiveTab] = useState<DataImportTab>('daily-sales');
  const [archiveFileInputKey, setArchiveFileInputKey] = useState(0);
  const archiveFileInputRef = useRef<HTMLInputElement>(null);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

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
      <header className="data-import-settings-header">
        <h2 className="data-import-settings-title">Data Import &amp; Settings</h2>
        <p className="data-import-settings-note">
          Data are stored locally in your browser and are not uploaded anywhere.
        </p>
      </header>

      <div className="data-import-tabs" role="tablist" aria-label="Data import sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'daily-sales'}
          aria-controls="panel-daily-sales"
          id="tab-daily-sales"
          className={`data-import-tab ${activeTab === 'daily-sales' ? 'data-import-tab--active' : ''}`}
          onClick={() => setActiveTab('daily-sales')}
        >
          Daily sales
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'monthly-report'}
          aria-controls="panel-monthly-report"
          id="tab-monthly-report"
          className={`data-import-tab ${activeTab === 'monthly-report' ? 'data-import-tab--active' : ''}`}
          onClick={() => setActiveTab('monthly-report')}
        >
          Monthly report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'payout-report'}
          aria-controls="panel-payout-report"
          id="tab-payout-report"
          className={`data-import-tab ${activeTab === 'payout-report' ? 'data-import-tab--active' : ''}`}
          onClick={() => setActiveTab('payout-report')}
        >
          Payout report
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'key-events'}
          aria-controls="panel-key-events"
          id="tab-key-events"
          className={`data-import-tab ${activeTab === 'key-events' ? 'data-import-tab--active' : ''}`}
          onClick={() => setActiveTab('key-events')}
        >
          Key events
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'archive'}
          aria-controls="panel-archive"
          id="tab-archive"
          className={`data-import-tab ${activeTab === 'archive' ? 'data-import-tab--active' : ''}`}
          onClick={() => setActiveTab('archive')}
        >
          Archive
        </button>
      </div>

      {importProgress && (
        <div className="import-progress-info" style={{ marginBottom: 'var(--spacing-lg)' }}>
          Processing {importProgress.current} of {importProgress.total} files...
        </div>
      )}

      {activeTab === 'daily-sales' && (
        <div
          id="panel-daily-sales"
          role="tabpanel"
          aria-labelledby="tab-daily-sales"
          className="data-import-tab-panel card"
        >
          <h3 className="data-import-settings-section-title">CSV import</h3>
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
          {dailySales.length > 0 && (
            <div style={{ marginTop: 'var(--spacing-xl)' }}>
              <DataTable data={dailySales} title="Daily Sales" />
            </div>
          )}
        </div>
      )}

      {activeTab === 'monthly-report' && (
        <div
          id="panel-monthly-report"
          role="tabpanel"
          aria-labelledby="tab-monthly-report"
          className="data-import-tab-panel card"
        >
          <h3 className="data-import-settings-section-title">Clipboard import (Detailed Monthly Report)</h3>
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
          {monthlyDisplay.length > 0 && (
            <div style={{ marginTop: 'var(--spacing-xl)' }}>
              <DataTable data={monthlyDisplay} title="Monthly Reports" />
            </div>
          )}
        </div>
      )}

      {activeTab === 'payout-report' && (
        <div
          id="panel-payout-report"
          role="tabpanel"
          aria-labelledby="tab-payout-report"
          className="data-import-tab-panel card"
        >
          <h3 className="data-import-settings-section-title">Clipboard import (Payout report)</h3>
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
          {payoutDisplay.length > 0 && (
            <div style={{ marginTop: 'var(--spacing-xl)' }}>
              <DataTable data={payoutDisplay} title="Payout Reports" />
            </div>
          )}
        </div>
      )}

      {activeTab === 'key-events' && (
        <div
          id="panel-key-events"
          role="tabpanel"
          aria-labelledby="tab-key-events"
          className="key-events-section card"
        >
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
        </div>
      )}

      {activeTab === 'archive' && (
        <div
          id="panel-archive"
          role="tabpanel"
          aria-labelledby="tab-archive"
          className="data-import-tab-panel card"
        >
          <h3 className="data-import-settings-section-title">Backup &amp; restore</h3>
          <p className="accordion-source-text" style={{ marginBottom: 'var(--spacing-lg)' }}>
            All data is stored locally in your browser. Use this section to download a backup (JSON) or restore from a
            previous backup. You can also permanently delete all data.
          </p>

          <div className="archive-actions">
            <div className="archive-action-block">
              <h4 className="key-events-subtitle">Export backup</h4>
              <p className="accordion-source-text" style={{ marginBottom: 'var(--spacing-sm)' }}>
                Download a single JSON file containing daily sales, monthly reports, payout reports, and key events.
              </p>
              <button type="button" className="key-events-btn key-events-btn--primary" onClick={onArchiveExport}>
                <HiDownload style={{ marginRight: 'var(--spacing-xs)' }} />
                Download backup (JSON)
              </button>
            </div>

            <div className="archive-action-block">
              <h4 className="key-events-subtitle">Import backup</h4>
              <p className="accordion-source-text" style={{ marginBottom: 'var(--spacing-sm)' }}>
                Restore from a previously exported JSON file. This will replace all current data.
              </p>
              <input
                key={archiveFileInputKey}
                ref={archiveFileInputRef}
                type="file"
                accept=".json,application/json"
                className="archive-file-input"
                aria-hidden
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  onArchiveError(null);
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const raw = reader.result as string;
                      const data = JSON.parse(raw) as unknown;
                      if (
                        data &&
                        typeof data === 'object' &&
                        'version' in data &&
                        (data as ArchiveExport).version === 1
                      ) {
                        const archive = data as ArchiveExport;
                        if (
                          Array.isArray(archive.dailySales) &&
                          Array.isArray(archive.monthlyReports) &&
                          Array.isArray(archive.payoutReports) &&
                          Array.isArray(archive.keyEvents)
                        ) {
                          onArchiveImport(archive)
                            .then(() => setArchiveFileInputKey((k) => k + 1))
                            .catch((err) => onArchiveError(err instanceof Error ? err.message : 'Restore failed'));
                          return;
                        }
                      }
                      onArchiveError('Invalid backup file: missing or invalid data.');
                    } catch {
                      onArchiveError('Invalid backup file: not valid JSON.');
                    }
                    setArchiveFileInputKey((k) => k + 1);
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="key-events-btn"
                onClick={() => archiveFileInputRef.current?.click()}
              >
                <HiUploadIcon style={{ marginRight: 'var(--spacing-xs)' }} />
                Choose file to restore
              </button>
            </div>

            <div className="archive-action-block archive-action-block--danger">
              <h4 className="key-events-subtitle">Delete all data</h4>
              <p className="accordion-source-text" style={{ marginBottom: 'var(--spacing-sm)' }}>
                Permanently remove all daily sales, monthly reports, payout reports, and key events from this device. This
                cannot be undone.
              </p>
              {!showDeleteAllConfirm ? (
                <button
                  type="button"
                  className="key-events-btn key-events-btn--danger"
                  onClick={() => setShowDeleteAllConfirm(true)}
                >
                  <HiExclamation style={{ marginRight: 'var(--spacing-xs)' }} />
                  Delete all data
                </button>
              ) : (
                <div className="archive-delete-confirm">
                  <p className="archive-delete-warning">
                    Type <strong>DELETE</strong> below to confirm. All data will be permanently removed.
                  </p>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE"
                    className="archive-delete-input"
                    aria-label="Type DELETE to confirm"
                  />
                  <div className="archive-delete-buttons">
                    <button
                      type="button"
                      className="key-events-btn key-events-btn--danger"
                      disabled={deleteConfirmText !== 'DELETE'}
                      onClick={async () => {
                        if (deleteConfirmText !== 'DELETE') return;
                        await onDeleteAllData();
                        setShowDeleteAllConfirm(false);
                        setDeleteConfirmText('');
                      }}
                    >
                      Permanently delete all data
                    </button>
                    <button
                      type="button"
                      className="key-events-btn"
                      onClick={() => {
                        setShowDeleteAllConfirm(false);
                        setDeleteConfirmText('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {archiveMessage && (
            <div
              className={
                isErrorMessage(archiveMessage)
                  ? 'import-notification import-notification--error'
                  : 'import-notification import-notification--success'
              }
              style={{ marginTop: 'var(--spacing-lg)' }}
            >
              {archiveMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
