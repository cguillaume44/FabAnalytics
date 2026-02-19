import { useState, useEffect } from 'react';
import { HiChevronDown, HiX } from 'react-icons/hi';
import CSVUploader from './CSVUploader';
import PasteImporter from './PasteImporter';
import MonthlyImportGrid from './MonthlyImportGrid';
import { parsePayoutReport } from '../utils/pasteParsers';
import type { CSVRow, MonthlyReportRow, PayoutReportRow } from '../types/csv';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCsvImport: (rows: CSVRow[], fileNames: string[]) => void;
  onMonthlyImport: (period: string, rows: MonthlyReportRow[]) => void;
  onPayoutImport: (rows: PayoutReportRow[]) => void;
  onProgress?: (current: number, total: number, fileName: string) => void;
  importedMonthlyPeriods: Set<string>;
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

export default function ImportModal({
  isOpen,
  onClose,
  onCsvImport,
  onMonthlyImport,
  onPayoutImport,
  onProgress,
  importedMonthlyPeriods,
}: ImportModalProps) {
  const [openSection, setOpenSection] = useState<string | null>(null);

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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Import Data</h2>
          <button className="modal-close-btn" onClick={onClose} type="button">
            <HiX />
          </button>
        </div>

        <div className="modal-body">
          <AccordionSection
            title="2025 — Today"
            subtitle="CSV import"
            expanded={openSection === 'csv'}
            onToggle={() => toggle('csv')}
          >
            <CSVUploader onImportComplete={handleCsvAndClose} onProgress={onProgress} />
          </AccordionSection>

          <AccordionSection
            title="March 2023 — December 2024"
            subtitle="Paste import (Detailed Monthly Report)"
            expanded={openSection === 'monthly'}
            onToggle={() => toggle('monthly')}
          >
            <MonthlyImportGrid
              importedPeriods={importedMonthlyPeriods}
              onImport={onMonthlyImport}
            />
          </AccordionSection>

          <AccordionSection
            title="Before March 2023 (excluded)"
            subtitle="Paste import (Payout Report)"
            expanded={openSection === 'payout'}
            onToggle={() => toggle('payout')}
          >
            <PasteImporter
              label="payout"
              parse={parsePayoutReport}
              onImportComplete={handlePayoutAndClose}
            />
          </AccordionSection>
        </div>
      </div>
    </div>
  );
}
