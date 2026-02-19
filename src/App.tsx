import { useState, useEffect } from 'react';
import Papa from 'papaparse';
import { HiRefresh, HiDownload } from 'react-icons/hi';
import CSVUploader from './components/CSVUploader';
import PDFUploader from './components/PDFUploader';
import ClipboardImporter from './components/ClipboardImporter';
import DataTable from './components/DataTable';
import { initDB, saveDataset, getAllRows, clearAllData } from './db/db';
import type { CSVRow } from './types/csv';
import './styles/global.css';

interface DatasetState {
  data: CSVRow[];
  name: string;
  createdAt: Date;
}

export default function App() {
  const [dataset, setDataset] = useState<DatasetState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        await initDB();
        await refreshDataset();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setIsLoading(false);
      }
    };

    loadInitialData();
  }, []);

  const refreshDataset = async () => {
    try {
      const allRows = await getAllRows();
      if (allRows.length > 0) {
        setDataset({
          data: allRows,
          name: 'All Imported Data',
          createdAt: new Date()
        });
      } else {
        setDataset(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    }
  };

  const handleImportProgress = (current: number, total: number, fileName: string) => {
    setImportProgress({ current, total, fileName });
  };

  const handleImportComplete = async (allRows: CSVRow[], fileNames: string[]) => {
    try {
      setIsLoading(true);
      setError(null);

      const datasetName = fileNames.length === 1 
        ? fileNames[0].replace(/\.(csv|pdf)$/i, '')
        : `Import from ${fileNames.length} files`;
      
      const result = await saveDataset(datasetName, allRows, true);
      
      await refreshDataset();

      if (result.skipped > 0) {
        setError(`Import complete: ${result.added} rows added, ${result.skipped} duplicates skipped`);
      } else {
        setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save dataset');
    } finally {
      setIsLoading(false);
      setImportProgress(null);
    }
  };

  const handleExportData = async () => {
    try {
      setIsLoading(true);
      const allRows = await getAllRows();

      if (allRows.length === 0) {
        setError('No data to export');
        setIsLoading(false);
        return;
      }

      // Get all unique column names from all rows
      const allColumns = new Set<string>();
      allRows.forEach(row => {
        Object.keys(row).forEach(key => allColumns.add(key));
      });
      const columns = Array.from(allColumns).sort();

      // Convert to CSV format
      const csv = Papa.unparse({
        fields: columns,
        data: allRows.map(row => columns.map(col => row[col] || ''))
      });

      // Create download link
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      
      link.setAttribute('href', url);
      link.setAttribute('download', `fab-analytics-export-${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearData = async () => {
    if (!confirm('Are you sure you want to clear all data? This cannot be undone.')) {
      return;
    }

    try {
      setIsLoading(true);
      await clearAllData();
      setDataset(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear data');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading && !dataset) {
    return (
      <div className="app">
        <div className="loading-message">
          <HiRefresh 
            style={{ 
              fontSize: '2rem', 
              marginBottom: 'var(--spacing-md)',
              color: 'var(--color-primary)',
              animation: 'spin 1s linear infinite'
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
        <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-base)', marginTop: 'var(--spacing-sm)', fontWeight: 400 }}>
          Sales Data Analytics Dashboard
        </p>
      </header>

      {error && (
        <div className="error-message" style={{ marginBottom: 'var(--spacing-lg)' }}>
          {error}
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
          <CSVUploader 
            onImportComplete={handleImportComplete}
            onProgress={handleImportProgress}
          />
          <div style={{ 
            width: '100%', 
            height: '1px', 
            backgroundColor: 'var(--color-border)', 
            margin: 'var(--spacing-md) 0' 
          }} />
          <PDFUploader 
            onImportComplete={handleImportComplete}
            onProgress={handleImportProgress}
          />
          <div style={{ 
            width: '100%', 
            height: '1px', 
            backgroundColor: 'var(--color-border)', 
            margin: 'var(--spacing-md) 0' 
          }} />
          <ClipboardImporter
            onImportComplete={handleImportComplete}
            disabled={isLoading}
          />
        </div>
        {importProgress && (
          <div className="import-progress-info">
            Processing {importProgress.current} of {importProgress.total} files...
          </div>
        )}
      </div>

      {dataset ? (
        <>
          <div className="card">
            <DataTable
              data={dataset.data}
              datasetName={dataset.name}
              createdAt={dataset.createdAt}
            />
          </div>
          <div style={{ textAlign: 'center', display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="export-data-button" onClick={handleExportData} disabled={isLoading}>
              <HiDownload style={{ marginRight: 'var(--spacing-xs)' }} />
              Export All Data to CSV
            </button>
            <button className="clear-data-button" onClick={handleClearData} disabled={isLoading}>
              Clear All Data
            </button>
          </div>
        </>
      ) : (
        <div className="card">
          <div className="empty-state">
            <h2>No Dataset Loaded</h2>
            <p>Upload CSV or PDF files to get started with your sales analytics</p>
          </div>
        </div>
      )}
    </div>
  );
}
