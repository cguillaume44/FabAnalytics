import { useMemo, useState } from 'react';
import { HiClipboard, HiUpload } from 'react-icons/hi';
import type { CSVRow } from '../types/csv';

interface ClipboardImporterProps {
  onImportComplete: (allRows: CSVRow[], sourceNames: string[]) => void;
  disabled?: boolean;
}

function splitRow(line: string): string[] {
  // Prefer TSV (what you get when copying from spreadsheets/tables)
  if (line.includes('\t')) return line.split('\t');
  // Fallback: 2+ spaces separation
  return line.split(/\s{2,}/g);
}

function normalizeHeader(h: string): string {
  const v = h.trim();
  if (!v) return v;
  // Map some common variants we already use elsewhere
  const lc = v.toLowerCase();
  if (lc === 'licence') return 'License';
  if (lc === 'net units') return 'Net Unit Sold';
  if (lc === 'price') return 'Base Price (USD)';
  if (lc === 'gross revenue') return 'Gross Epic Marketplace Revenue (USD)';
  if (lc === 'revenue share') return 'Revenue Share %';
  if (lc === 'earned revenue') return 'Revenue Earned This Period (USD)';
  if (lc === 'earned revenue ytd') return 'Revenue Earned Year To Date (USD)';
  if (lc === 'listing title') return 'Product Title';
  return v;
}

export default function ClipboardImporter({ onImportComplete, disabled }: ClipboardImporterProps) {
  const [raw, setRaw] = useState('');
  const [datasetName, setDatasetName] = useState(`Clipboard import ${new Date().toISOString().slice(0, 10)}`);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const text = raw.trim();
    if (!text) return { rowCount: 0, columns: [] as string[] };
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return { rowCount: 0, columns: [] as string[] };
    const headers = splitRow(lines[0]).map(normalizeHeader).filter(Boolean);
    return { rowCount: Math.max(0, lines.length - 1), columns: headers };
  }, [raw]);

  const handleImport = () => {
    try {
      setError(null);
      const text = raw.trim();
      if (!text) {
        setError('Paste a table (with header row) first.');
        return;
      }

      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        setError('Need at least a header row + one data row.');
        return;
      }

      const headersRaw = splitRow(lines[0]);
      const headers = headersRaw.map(normalizeHeader);
      const validHeaders = headers.filter((h) => h.trim().length > 0);
      if (validHeaders.length === 0) {
        setError('Header row is empty or could not be parsed.');
        return;
      }

      const rows: CSVRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const values = splitRow(lines[i]);
        const row: CSVRow = {};

        for (let c = 0; c < headers.length; c++) {
          const key = headers[c]?.trim();
          if (!key) continue;
          row[key] = (values[c] ?? '').trim();
        }

        // Skip fully empty rows
        const hasAnyValue = Object.values(row).some((v) => v.trim().length > 0);
        if (hasAnyValue) rows.push(row);
      }

      if (rows.length === 0) {
        setError('No usable rows found. Check delimiter (TSV) and that rows contain values.');
        return;
      }

      onImportComplete(rows, [datasetName || 'Clipboard import']);
      setRaw('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to import clipboard data');
    }
  };

  return (
    <div className="clipboard-importer">
      <div className="clipboard-importer-header">
        <div className="clipboard-importer-title">
          <HiClipboard />
          <span>Paste from clipboard</span>
        </div>
        <div className="clipboard-importer-meta">
          {preview.rowCount > 0 ? (
            <span>
              {preview.rowCount} rows • {preview.columns.length} columns
            </span>
          ) : (
            <span>TSV recommended (copy from spreadsheet/table)</span>
          )}
        </div>
      </div>

      <div className="clipboard-importer-controls">
        <input
          className="clipboard-importer-name"
          value={datasetName}
          onChange={(e) => setDatasetName(e.target.value)}
          placeholder="Dataset name"
          disabled={disabled}
        />
        <button className="clipboard-importer-button" onClick={handleImport} disabled={disabled}>
          <HiUpload style={{ marginRight: 'var(--spacing-xs)' }} />
          Import pasted data
        </button>
      </div>

      <textarea
        className="clipboard-importer-textarea"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder="Paste your table here (first row = headers)."
        rows={8}
        disabled={disabled}
      />

      {error && <div className="error-message">{error}</div>}
    </div>
  );
}
