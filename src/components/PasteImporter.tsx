import { useState } from 'react';
import { HiClipboard } from 'react-icons/hi';

interface PasteImporterProps<T> {
  label: string;
  parse: (text: string) => T[];
  onImportComplete: (rows: T[]) => void;
}

export default function PasteImporter<T>({ label, parse, onImportComplete }: PasteImporterProps<T>) {
  const [preview, setPreview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [rowCount, setRowCount] = useState(0);

  const updatePreview = (text: string) => {
    setPreview(text);
    setRowCount(parse(text).length);
  };

  const handlePaste = async () => {
    try {
      setError(null);
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError('Clipboard is empty.');
        return;
      }
      updatePreview(text);
      if (parse(text).length === 0) {
        setError('No usable rows found. Check the data format.');
      }
    } catch {
      setError('Could not read clipboard. Make sure you have granted clipboard permissions.');
    }
  };

  const handleImport = () => {
    if (!preview.trim()) {
      setError('Paste data first.');
      return;
    }
    setError(null);
    const rows = parse(preview);
    if (rows.length === 0) {
      setError('No usable rows found. Check the data format.');
      return;
    }
    onImportComplete(rows);
    setPreview('');
    setRowCount(0);
  };

  return (
    <div className="paste-importer">
      <div className="paste-importer-actions">
        <button className="paste-importer-btn" onClick={handlePaste} type="button">
          <HiClipboard />
          Paste from clipboard
        </button>
        {rowCount > 0 && (
          <span className="paste-importer-count">{rowCount} rows detected</span>
        )}
      </div>

      {preview && (
        <textarea
          className="paste-importer-preview"
          value={preview}
          onChange={(e) => updatePreview(e.target.value)}
          rows={6}
        />
      )}

      {preview && rowCount > 0 && (
        <button className="paste-importer-import-btn" onClick={handleImport} type="button">
          Import {rowCount} {label} rows
        </button>
      )}

      {error && <div className="error-message">{error}</div>}
    </div>
  );
}
