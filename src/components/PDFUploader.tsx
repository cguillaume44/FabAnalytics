import { useState, useRef, ChangeEvent } from 'react';
import { HiUpload, HiRefresh } from 'react-icons/hi';
import { parsePDF } from '../utils/pdfParser';
import type { CSVRow } from '../types/csv';

interface PDFUploaderProps {
  onImportComplete: (allRows: CSVRow[], fileNames: string[]) => void;
  onProgress?: (current: number, total: number, fileName: string) => void;
}

interface ParsedFile {
  rows: CSVRow[];
  fileName: string;
}

export default function PDFUploader({ onImportComplete, onProgress }: PDFUploaderProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseFile = async (file: File): Promise<ParsedFile> => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      throw new Error(`${file.name} is not a PDF file`);
    }

    try {
      const parsed = await parsePDF(file);
      return {
        rows: parsed.rows,
        fileName: file.name
      };
    } catch (err) {
      throw new Error(`Failed to parse ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);
    setProgress(null);

    const pdfFiles = Array.from(files).filter(file => file.name.toLowerCase().endsWith('.pdf'));
    
    if (pdfFiles.length === 0) {
      setError('Please select at least one PDF file');
      setIsLoading(false);
      return;
    }

    const allRows: CSVRow[] = [];
    const fileNames: string[] = [];
    const errors: string[] = [];

    try {
      for (let i = 0; i < pdfFiles.length; i++) {
        const file = pdfFiles[i];
        setProgress({ current: i + 1, total: pdfFiles.length, fileName: file.name });
        onProgress?.(i + 1, pdfFiles.length, file.name);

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
    <div className="pdf-uploader">
      <label htmlFor="pdf-file-input" className="file-input-label">
        {isLoading ? (
          <>
            <HiRefresh 
              style={{ 
                color: 'var(--color-primary)', 
                fontSize: '1.25rem',
                animation: 'spin 1s linear infinite'
              }} 
            />
            <span>Processing PDF files...</span>
          </>
        ) : (
          <>
            <HiUpload 
              style={{ 
                color: 'var(--color-primary)', 
                fontSize: '1.25rem'
              }} 
            />
            <span>Upload PDF Files (Multiple)</span>
          </>
        )}
      </label>
      <input
        id="pdf-file-input"
        ref={fileInputRef}
        type="file"
        accept=".pdf"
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
