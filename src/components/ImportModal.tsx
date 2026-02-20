import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { HiChevronDown, HiX, HiViewGrid, HiExternalLink, HiCalendar } from 'react-icons/hi';
import CSVUploader from './CSVUploader';
import PasteImporter from './PasteImporter';
import MonthlyImportGrid from './MonthlyImportGrid';
import { parsePayoutReport } from '../utils/pasteParsers';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';
import type { SourceStats, ImportResult } from '../types/import';
import { formatPeriod } from '../utils/displayHelpers';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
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
  hasData: boolean;
}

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

export default function ImportModal({
  isOpen,
  onClose,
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
  hasData,
}: ImportModalProps) {
  const [openSection, setOpenSection] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) setOpenSection(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggle = (id: string) => setOpenSection((prev) => (prev === id ? null : id));

  const handleCsvAndClose = (rows: CSVRow[], fileNames: string[]) => {
    onCsvImport(rows, fileNames);
    onClose();
  };

  const handlePayoutAndClose = (rows: PayoutReportRow[]) => {
    onPayoutImport(rows);
    onClose();
  };

  const goToRawData = () => {
    onClose();
    navigate('/raw-data');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header-inner">
            <h2>Import Data</h2>
            <p className="modal-header-note">
              Data are stored locally in your browser and are not uploaded anywhere.
            </p>
          </div>
          <button className="modal-close-btn" onClick={onClose} type="button">
            <HiX />
          </button>
        </div>

        <div className="modal-body">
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
                <button
                  type="button"
                  className="accordion-clear-btn"
                  onClick={onClearCsv}
                >
                  Clear data
                </button>
              </div>
            )}
            <CSVUploader onImportComplete={handleCsvAndClose} onProgress={onProgress} />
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
                Copy the full table from the Detailed Monthly Report for each month, then paste into the matching month card below.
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
                <button
                  type="button"
                  className="accordion-clear-btn"
                  onClick={onClearMonthly}
                >
                  Clear data
                </button>
              </div>
            )}
            <MonthlyImportGrid
              importedPeriods={importedMonthlyPeriods}
              onImport={onMonthlyImport}
            />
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
                      First month: {formatPeriod(payoutStats.firstMonth)} · Last month: {formatPeriod(payoutStats.lastMonth)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="accordion-clear-btn"
                  onClick={onClearPayout}
                >
                  Clear data
                </button>
              </div>
            )}
            <PasteImporter
              label="payout"
              parse={parsePayoutReport}
              onImportComplete={handlePayoutAndClose}
            />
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

          <div className="modal-footer-actions">
            <button
              type="button"
              className="raw-data-link-btn"
              onClick={goToRawData}
              disabled={!hasData}
            >
              Raw imported Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
