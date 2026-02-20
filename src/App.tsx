import { useState, useEffect, useMemo } from 'react';
import { Routes, Route } from 'react-router-dom';
import { HiRefresh, HiUpload } from 'react-icons/hi';
import ImportModal from './components/ImportModal';
import Dashboard from './components/Dashboard';
import RawDataPage from './components/RawDataPage';
import { computeMonthlySales } from './utils/monthlySales';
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
} from './db/db';
import { monthlyRowsToDisplay, payoutRowsToDisplay } from './utils/displayHelpers';
import { getCsvDateRange, getPeriodRange } from './utils/sourceStats';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from './types/csv';
import type { ImportResult, SourceStats } from './types/import';
import './styles/global.css';

export default function App() {
  const [dailySales, setDailySales] = useState<CSVRow[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReportRow[]>([]);
  const [payoutReports, setPayoutReports] = useState<PayoutReportRow[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult>({
    csv: null,
    monthly: null,
    payout: null,
  });
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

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
    const [ds, mr, pr] = await Promise.all([
      getDailySales(),
      getMonthlyReports(),
      getPayoutReports(),
    ]);
    setDailySales(ds);
    setMonthlyReports(mr);
    setPayoutReports(pr);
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

  if (isLoading && !hasData) {
    return (
      <div className="app">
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
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Fab Analytics</h1>
        <p
          style={{
            color: 'var(--color-text-secondary)',
            fontSize: 'var(--font-size-base)',
            marginTop: 'var(--spacing-sm)',
            fontWeight: 400,
          }}
        >
          Sales Data Analytics Dashboard
        </p>
      </header>

      {error && (
        <div className="error-message" style={{ marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
      )}

      <div style={{ textAlign: 'center', marginBottom: 'var(--spacing-lg)' }}>
        <button
          className="import-open-btn"
          onClick={() => setIsImportModalOpen(true)}
          disabled={isLoading}
        >
          <HiUpload style={{ marginRight: 'var(--spacing-xs)' }} />
          Import
        </button>
        {importProgress && (
          <div className="import-progress-info" style={{ marginTop: 'var(--spacing-md)' }}>
            Processing {importProgress.current} of {importProgress.total} files...
          </div>
        )}
      </div>

      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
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
        hasData={hasData}
      />

      <Routes>
        <Route
          path="/"
          element={
            <Dashboard
              monthlySalesData={monthlySalesData}
              hasData={hasData}
              dailySales={dailySales}
              monthlyReports={monthlyReports}
            />
          }
        />
        <Route
          path="/raw-data"
          element={
            <RawDataPage
              dailySales={dailySales}
              monthlyDisplay={monthlyDisplay}
              payoutDisplay={payoutDisplay}
            />
          }
        />
      </Routes>
    </div>
  );
}
