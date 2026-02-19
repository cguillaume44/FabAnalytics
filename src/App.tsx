import { useState, useEffect, useMemo } from 'react';
import { HiRefresh, HiUpload } from 'react-icons/hi';
import ImportModal from './components/ImportModal';
import DataTable from './components/DataTable';
import MonthlySalesChart from './components/MonthlySalesChart';
import KPICards from './components/KPICards';
import { computeMonthlySales } from './utils/monthlySales';
import {
  initDB,
  saveDailySales,
  saveMonthlyReports,
  savePayoutReports,
  getDailySales,
  getMonthlyReports,
  getPayoutReports,
  clearAllData,
} from './db/db';
import { monthlyRowsToDisplay, payoutRowsToDisplay } from './utils/displayHelpers';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from './types/csv';
import './styles/global.css';

export default function App() {
  const [dailySales, setDailySales] = useState<CSVRow[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReportRow[]>([]);
  const [payoutReports, setPayoutReports] = useState<PayoutReportRow[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      setError(null);
      const result = await saveDailySales(rows);
      await refreshData();
      if (result.skipped > 0) {
        setError(`Import complete: ${result.added} rows added, ${result.skipped} duplicates skipped`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save CSV data');
    } finally {
      setIsLoading(false);
      setImportProgress(null);
    }
  };

  const handleMonthlyImport = async (period: string, rows: MonthlyReportRow[]) => {
    try {
      setIsLoading(true);
      setError(null);
      const result = await saveMonthlyReports(period, rows);
      await refreshData();
      setError(`Imported ${result.added} rows for ${period}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save monthly report data');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePayoutImport = async (rows: PayoutReportRow[]) => {
    try {
      setIsLoading(true);
      setError(null);
      const result = await savePayoutReports(rows);
      await refreshData();
      setError(`Import complete: ${result.added} payout row(s) saved (existing same-period rows replaced).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save payout report data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearData = async () => {
    if (!confirm('Are you sure you want to clear all data? This cannot be undone.')) return;
    try {
      setIsLoading(true);
      await clearAllData();
      setDailySales([]);
      setMonthlyReports([]);
      setPayoutReports([]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear data');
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
      />

      {hasData ? (
        <>
          {monthlySalesData.length > 0 && (
            <div className="card">
              <MonthlySalesChart data={monthlySalesData} />
              <KPICards data={monthlySalesData} />
            </div>
          )}

          {dailySales.length > 0 && (
            <div className="card">
              <DataTable data={dailySales} title="Daily Sales (CSV)" />
            </div>
          )}

          {monthlyReports.length > 0 && (
            <div className="card">
              <DataTable data={monthlyDisplay} title="Monthly Reports" />
            </div>
          )}

          {payoutReports.length > 0 && (
            <div className="card">
              <DataTable data={payoutDisplay} title="Payout Reports" />
            </div>
          )}

          <div
            style={{
              textAlign: 'center',
              display: 'flex',
              gap: 'var(--spacing-md)',
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <button className="clear-data-button" onClick={handleClearData} disabled={isLoading}>
              Clear All Data
            </button>
          </div>
        </>
      ) : (
        <div className="card">
          <div className="empty-state">
            <h2>No Dataset Loaded</h2>
            <p>Import your sales data to get started with analytics</p>
          </div>
        </div>
      )}
    </div>
  );
}
