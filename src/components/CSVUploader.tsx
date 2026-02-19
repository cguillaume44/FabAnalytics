import { useState, useRef, ChangeEvent } from 'react';
import Papa from 'papaparse';
import { HiUpload, HiRefresh } from 'react-icons/hi';
import type { CSVRow } from '../types/csv';

interface CSVUploaderProps {
  onImportComplete: (allRows: CSVRow[], fileNames: string[]) => void;
  onProgress?: (current: number, total: number, fileName: string) => void;
}

interface ParsedFile {
  rows: CSVRow[];
  fileName: string;
}

export default function CSVUploader({ onImportComplete, onProgress }: CSVUploaderProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseFile = (file: File): Promise<ParsedFile> => {
    return new Promise((resolve, reject) => {
      if (!file.name.endsWith('.csv')) {
        reject(new Error(`${file.name} is not a CSV file`));
        return;
      }

      file.text().then((text) => {
        Papa.parse<CSVRow>(text, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            if (results.errors.length > 0) {
              reject(new Error(`Parse errors in ${file.name}: ${results.errors.map((e) => e.message).join(', ')}`));
              return;
            }

            if (results.data.length === 0) {
              reject(new Error(`${file.name} is empty or has no valid data`));
              return;
            }

            resolve({
              rows: results.data,
              fileName: file.name
            });
          },
          error: (err: Error) => {
            reject(new Error(`Failed to parse ${file.name}: ${err.message}`));
          }
        });
      }).catch((err) => {
        reject(new Error(`Failed to read ${file.name}: ${err.message}`));
      });
    });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);
    setProgress(null);

    const csvFiles = Array.from(files).filter(file => file.name.endsWith('.csv'));
    
    if (csvFiles.length === 0) {
      setError('Please select at least one CSV file');
      setIsLoading(false);
      return;
    }

    const allRows: CSVRow[] = [];
    const fileNames: string[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < csvFiles.length; i++) {
        const file = csvFiles[i];
        if (!file) continue;
        setProgress({ current: i + 1, total: csvFiles.length, fileName: file.name });
        onProgress?.(i + 1, csvFiles.length, file.name);

        try {
          const parsed = await parseFile(file);
          allRows.push(...parsed.rows);
          fileNames.push(parsed.fileName);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Failed to process ${file.name}`);
        }
      }

      if (errors.length > 0 && allRows.length === 0) {
        setError(`All files failed to process:\n${errors.join('\n')}`);
        setIsLoading(false);
        setProgress(null);
        return;
      }

      if (errors.length > 0) {
        setError(`Some files had errors:\n${errors.join('\n')}`);
      }

      if (allRows.length > 0) {
        onImportComplete(allRows, fileNames);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process files');
    } finally {
      setIsLoading(false);
      setProgress(null);
      
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="csv-uploader">
      <label htmlFor="csv-file-input" className="file-input-label">
        {isLoading ? (
          <>
            <HiRefresh 
              style={{ 
                color: 'var(--color-primary)', 
                fontSize: '1.25rem',
                animation: 'spin 1s linear infinite'
              }} 
            />
            <span>Processing CSV files...</span>
          </>
        ) : (
          <>
            <HiUpload 
              style={{ 
                color: 'var(--color-primary)', 
                fontSize: '1.25rem'
              }} 
            />
            <span>Upload CSV Files (Multiple)</span>
          </>
        )}
      </label>
      <input
        id="csv-file-input"
        ref={fileInputRef}
        type="file"
        accept=".csv"
        multiple
        onChange={handleFileChange}
        disabled={isLoading}
        className="file-input"
      />
      {progress && (
        <div className="progress-container">
          <div className="progress-bar">
            <div 
              className="progress-bar-fill" 
              style={{ width: `${(progress.current / progress.total) * 100}%` }}
            />
          </div>
          <div className="progress-text">
            Processing {progress.current} of {progress.total}: {progress.fileName}
          </div>
        </div>
      )}
      {error && <div className="error-message">{error}</div>}
    </div>
  );
}
