import { useState, useEffect, useMemo } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { HiRefresh } from 'react-icons/hi';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Dashboard from './components/Dashboard';
import DataImportSettingsPage from './components/DataImportSettingsPage';
import { computeMonthlySales, computeMonthlySalesFromDailyAndMonthly, computeMonthlyUnitsFromDailyAndMonthly } from './utils/monthlySales';
import {
  initDB,
  saveDailySales,
  saveMonthlyReports,
  savePayoutReports,
  getDailySales,
  getMonthlyReports,
  getPayoutReports,
  clearDailySales,
  clearMonthlyReports,
  clearPayoutReports,
  clearAllData,
  importArchive,
  getKeyEvents,
  saveKeyEvent,
  updateKeyEvent,
  deleteKeyEvent,
  clearKeyEvents,
  importSuggestedKeyEvents,
} from './db/db';
import { fetchAndParseSuggestedKeyEvents } from './utils/suggestedKeyEventsParser';
import { monthlyRowsToDisplay, payoutRowsToDisplay } from './utils/displayHelpers';
import { getCsvDateRange, getPeriodRange } from './utils/sourceStats';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from './types/csv';
import type { KeyEvent } from './types/keyEvents';
import type { ImportResult, SourceStats } from './types/import';
import type { ArchiveExport } from './types/archive';
import './styles/global.css';

export default function App() {
  const location = useLocation();
  const isDataImportPage = location.pathname === '/data-import-settings';

  const [dailySales, setDailySales] = useState<CSVRow[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReportRow[]>([]);
  const [payoutReports, setPayoutReports] = useState<PayoutReportRow[]>([]);
  const [keyEvents, setKeyEvents] = useState<KeyEvent[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult>({
    csv: null,
    monthly: null,
    payout: null,
    keyEvents: null,
  });
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [archiveMessage, setArchiveMessage] = useState<string | null>(null);
  const [privacyMask, setPrivacyMask] = useState(false);

  const hasData = dailySales.length > 0 || monthlyReports.length > 0 || payoutReports.length > 0;

  const monthlyDisplay = useMemo(() => monthlyRowsToDisplay(monthlyReports), [monthlyReports]);
  const payoutDisplay = useMemo(() => payoutRowsToDisplay(payoutReports), [payoutReports]);
  const importedMonthlyPeriods = useMemo(
    () => new Set(monthlyReports.map((r) => r.period)),
    [monthlyReports],
  );
  const monthlySalesData = useMemo(
    () => computeMonthlySales(dailySales, monthlyReports, payoutReports),
    [dailySales, monthlyReports, payoutReports],
  );
  const seasonalityMonthlyData = useMemo(
    () => computeMonthlySalesFromDailyAndMonthly(dailySales, monthlyReports),
    [dailySales, monthlyReports],
  );
  const seasonalityMonthlyUnitsData = useMemo(
    () => computeMonthlyUnitsFromDailyAndMonthly(dailySales, monthlyReports),
    [dailySales, monthlyReports],
  );
  const csvStats: SourceStats = useMemo(() => {
    if (dailySales.length === 0) return null;
    const dateRange = getCsvDateRange(dailySales);
    return {
      rows: dailySales.length,
      ...(dateRange ?? {}),
    };
  }, [dailySales]);
  const monthlyStats: SourceStats = useMemo(
    () =>
      monthlyDisplay.length > 0 ? { rows: monthlyDisplay.length } : null,
    [monthlyDisplay.length],
  );
  const payoutStats: SourceStats = useMemo(() => {
    if (payoutReports.length === 0) return null;
    const periodRange = getPeriodRange(payoutReports.map((r) => r.period));
    return {
      rows: payoutDisplay.length,
      ...(periodRange ?? {}),
    };
  }, [payoutReports, payoutDisplay.length]);

  useEffect(() => {
    const load = async () => {
      try {
        await initDB();
        await refreshData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  const refreshData = async () => {
    const [ds, mr, pr, ke] = await Promise.all([
      getDailySales(),
      getMonthlyReports(),
      getPayoutReports(),
      getKeyEvents(),
    ]);
    setDailySales(ds);
    setMonthlyReports(mr);
    setPayoutReports(pr);
    setKeyEvents(ke);
  };

  const handleImportProgress = (current: number, total: number, fileName: string) => {
    setImportProgress({ current, total, fileName });
  };

  const handleCsvImport = async (rows: CSVRow[], _fileNames: string[]) => {
    try {
      setIsLoading(true);
      setImportResult((r) => ({ ...r, csv: null }));
      const result = await saveDailySales(rows);
      await refreshData();
      setImportResult((r) => ({
        ...r,
        csv:
          result.skipped > 0
            ? `Import complete: ${result.added} rows added, ${result.skipped} duplicates skipped`
            : `Import complete: ${result.added} rows added`,
      }));
    } catch (err) {
      setImportResult((r) => ({
        ...r,
        csv: err instanceof Error ? err.message : 'Failed to save CSV data',
      }));
    } finally {
      setIsLoading(false);
      setImportProgress(null);
    }
  };

  const handleMonthlyImport = async (period: string, rows: MonthlyReportRow[]) => {
    try {
      setIsLoading(true);
      setImportResult((r) => ({ ...r, monthly: null }));
      const result = await saveMonthlyReports(period, rows);
      await refreshData();
      setImportResult((r) => ({ ...r, monthly: `Imported ${result.added} rows for ${period}` }));
    } catch (err) {
      setImportResult((r) => ({
        ...r,
        monthly: err instanceof Error ? err.message : 'Failed to save monthly report data',
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handlePayoutImport = async (rows: PayoutReportRow[]) => {
    try {
      setIsLoading(true);
      setImportResult((r) => ({ ...r, payout: null }));
      const result = await savePayoutReports(rows);
      await refreshData();
      setImportResult((r) => ({
        ...r,
        payout: `Import complete: ${result.added} payout row(s) saved (existing same-period rows replaced).`,
      }));
    } catch (err) {
      setImportResult((r) => ({
        ...r,
        payout: err instanceof Error ? err.message : 'Failed to save payout report data',
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearCsv = async () => {
    if (!confirm('Clear all data for this source? This cannot be undone.')) return;
    try {
      setIsLoading(true);
      await clearDailySales();
      await refreshData();
      setImportResult((r) => ({ ...r, csv: null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear CSV data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearMonthly = async () => {
    if (!confirm('Clear all data for this source? This cannot be undone.')) return;
    try {
      setIsLoading(true);
      await clearMonthlyReports();
      await refreshData();
      setImportResult((r) => ({ ...r, monthly: null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear monthly data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearPayout = async () => {
    if (!confirm('Clear all data for this source? This cannot be undone.')) return;
    try {
      setIsLoading(true);
      await clearPayoutReports();
      await refreshData();
      setImportResult((r) => ({ ...r, payout: null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear payout data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddKeyEvent = async (event: Omit<KeyEvent, 'id'>) => {
    try {
      await saveKeyEvent(event);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add key event');
    }
  };

  const handleUpdateKeyEvent = async (
    id: number,
    partial: Partial<Pick<KeyEvent, 'startDate' | 'endDate' | 'name' | 'enabled' | 'visibleOnGraph'>>
  ) => {
    try {
      await updateKeyEvent(id, partial);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update key event');
    }
  };

  const handleDeleteKeyEvent = async (id: number) => {
    try {
      await deleteKeyEvent(id);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete key event');
    }
  };

  const handleImportSuggestedKeyEvents = async () => {
    try {
      setImportResult((r) => ({ ...r, keyEvents: null }));
      const parsed = await fetchAndParseSuggestedKeyEvents();
      const result = await importSuggestedKeyEvents(parsed);
      await refreshData();
      const msg =
        result.skipped > 0
          ? `Added ${result.added} key events. ${result.skipped} already present, skipped.`
          : `Added ${result.added} key events.`;
      setImportResult((r) => ({ ...r, keyEvents: msg }));
    } catch (err) {
      setImportResult((r) => ({
        ...r,
        keyEvents: err instanceof Error ? err.message : 'Failed to import suggested key events',
      }));
    }
  };

  const handleClearKeyEvents = async () => {
    if (!confirm('Clear all key events? This cannot be undone.')) return;
    try {
      setIsLoading(true);
      await clearKeyEvents();
      await refreshData();
      setImportResult((r) => ({ ...r, keyEvents: null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear key events');
    } finally {
      setIsLoading(false);
    }
  };

  const handleArchiveExport = () => {
    setArchiveMessage(null);
    const archive: ArchiveExport = {
      version: 1,
      exportedAt: new Date().toISOString(),
      dailySales,
      monthlyReports,
      payoutReports,
      keyEvents: keyEvents.map((e) => ({
        startDate: e.startDate,
        endDate: e.endDate,
        name: e.name,
        enabled: e.enabled,
        visibleOnGraph: e.visibleOnGraph,
      })),
    };
    const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fab-analytics-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleArchiveImport = async (archive: ArchiveExport) => {
    try {
      setIsLoading(true);
      setArchiveMessage(null);
      await importArchive(archive);
      await refreshData();
      const total =
        archive.dailySales.length +
        archive.monthlyReports.length +
        archive.payoutReports.length +
        archive.keyEvents.length;
      setArchiveMessage(`Restore complete: ${total} total records loaded.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to restore backup';
      setArchiveMessage(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAllData = async () => {
    try {
      setIsLoading(true);
      setArchiveMessage(null);
      await clearAllData();
      await refreshData();
      setImportResult({
        csv: null,
        monthly: null,
        payout: null,
        keyEvents: null,
      });
      setArchiveMessage('All data has been permanently deleted.');
    } catch (err) {
      setArchiveMessage(err instanceof Error ? err.message : 'Failed to delete data');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading && !hasData) {
    return (
      <div className="app">
        <Navbar privacyMask={privacyMask} onPrivacyMaskChange={setPrivacyMask} hideAmountSwitch={isDataImportPage} />
        <main className="app-main">
          <div className="loading-message">
            <HiRefresh
              style={{
                fontSize: '2rem',
                marginBottom: 'var(--spacing-md)',
                color: 'var(--color-primary)',
                animation: 'spin 1s linear infinite',
              }}
            />
            <div>Loading your data...</div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="app">
      <Navbar privacyMask={privacyMask} onPrivacyMaskChange={setPrivacyMask} hideAmountSwitch={isDataImportPage} />

      <main className="app-main">
        {error && (
          <div className="error-message" style={{ marginBottom: 'var(--spacing-lg)' }}>
            {error}
          </div>
        )}

        <Routes>
        <Route
          path="/"
          element={
            <Dashboard
              monthlySalesData={monthlySalesData}
              seasonalityMonthlyData={seasonalityMonthlyData}
              seasonalityMonthlyUnitsData={seasonalityMonthlyUnitsData}
              hasData={hasData}
              dailySales={dailySales}
              monthlyReports={monthlyReports}
              keyEvents={keyEvents}
              privacyMask={privacyMask}
            />
          }
        />
        <Route path="/raw-data" element={<Navigate to="/data-import-settings" replace />} />
        <Route
          path="/data-import-settings"
          element={
            <DataImportSettingsPage
              onCsvImport={handleCsvImport}
              onMonthlyImport={handleMonthlyImport}
              onPayoutImport={handlePayoutImport}
              onProgress={handleImportProgress}
              importedMonthlyPeriods={importedMonthlyPeriods}
              importResult={importResult}
              onClearCsv={handleClearCsv}
              onClearMonthly={handleClearMonthly}
              onClearPayout={handleClearPayout}
              csvStats={csvStats}
              monthlyStats={monthlyStats}
              payoutStats={payoutStats}
              dailySales={dailySales}
              monthlyDisplay={monthlyDisplay}
              payoutDisplay={payoutDisplay}
              importProgress={importProgress}
              keyEvents={keyEvents}
              onAddKeyEvent={handleAddKeyEvent}
              onUpdateKeyEvent={handleUpdateKeyEvent}
              onDeleteKeyEvent={handleDeleteKeyEvent}
              onImportSuggestedKeyEvents={handleImportSuggestedKeyEvents}
              onClearKeyEvents={handleClearKeyEvents}
              monthlyReports={monthlyReports}
              payoutReports={payoutReports}
              onArchiveExport={handleArchiveExport}
              onArchiveImport={handleArchiveImport}
              onDeleteAllData={handleDeleteAllData}
              archiveMessage={archiveMessage}
              onArchiveError={setArchiveMessage}
            />
          }
        />
      </Routes>
      </main>

      <Footer />
    </div>
  );
}
