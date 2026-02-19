import { useState } from 'react';
import { HiClipboard, HiCheck } from 'react-icons/hi';
import { parseDetailedMonthlyReport } from '../utils/pasteParsers';
import type { MonthlyReportRow } from '../types/csv';

const MONTH_NAMES = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface MonthEntry {
  period: string;
  label: string;
  year: number;
  month: number;
}

function buildMonthList(): { year: number; months: MonthEntry[] }[] {
  const groups: { year: number; months: MonthEntry[] }[] = [];

  const entries2023: MonthEntry[] = [];
  for (let m = 3; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    entries2023.push({ period: `2023-${mm}`, label: MONTH_NAMES[m] ?? '', year: 2023, month: m });
  }
  groups.push({ year: 2023, months: entries2023 });

  const entries2024: MonthEntry[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0');
    entries2024.push({ period: `2024-${mm}`, label: MONTH_NAMES[m] ?? '', year: 2024, month: m });
  }
  groups.push({ year: 2024, months: entries2024 });

  return groups;
}

const MONTH_GROUPS = buildMonthList();

interface MonthlyImportGridProps {
  importedPeriods: Set<string>;
  onImport: (period: string, rows: MonthlyReportRow[]) => void;
}

export default function MonthlyImportGrid({ importedPeriods, onImport }: MonthlyImportGridProps) {
  const [error, setError] = useState<string | null>(null);
  const [lastImported, setLastImported] = useState<string | null>(null);

  const handlePaste = async (entry: MonthEntry) => {
    try {
      setError(null);
      setLastImported(null);
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError('Clipboard is empty.');
        return;
      }

      const rows = parseDetailedMonthlyReport(text);
      if (rows.length === 0) {
        setError('No usable rows found. Check the data format.');
        return;
      }

      const tagged = rows.map((r) => ({ ...r, period: entry.period }));
      onImport(entry.period, tagged);
      setLastImported(entry.period);
    } catch {
      setError('Could not read clipboard. Make sure you have granted clipboard permissions.');
    }
  };

  return (
    <div className="monthly-import-grid">
      {MONTH_GROUPS.map((group) => (
        <div key={group.year}>
          <div className="month-grid-year">{group.year}</div>
          <div className="month-grid">
            {group.months.map((entry) => {
              const imported = importedPeriods.has(entry.period);
              return (
                <div
                  key={entry.period}
                  className={`month-card ${imported ? 'month-card--imported' : ''} ${lastImported === entry.period ? 'month-card--just-imported' : ''}`}
                >
                  <span className="month-card-name">{entry.label}</span>
                  <button
                    className="month-card-paste"
                    onClick={() => handlePaste(entry)}
                    type="button"
                    title={imported ? `Re-import ${entry.label} ${entry.year}` : `Paste ${entry.label} ${entry.year}`}
                  >
                    <HiClipboard />
                  </button>
                  {imported && <HiCheck className="month-card-check" />}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {error && <div className="error-message">{error}</div>}
    </div>
  );
}
