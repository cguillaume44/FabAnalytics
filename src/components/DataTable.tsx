import { useMemo } from 'react';
import { HiCalendar, HiChartBar, HiViewGrid } from 'react-icons/hi';
import type { CSVRow } from '../types/csv';

interface DataTableProps {
  data: CSVRow[];
  datasetName: string;
  createdAt: Date;
}

export default function DataTable({ data, datasetName, createdAt }: DataTableProps) {
  const columns = useMemo(() => {
    if (data.length === 0) return [];
    return Object.keys(data[0]);
  }, [data]);

  const rowCount = data.length;
  const columnCount = columns.length;

  const formatDate = (date: Date): string => {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  if (data.length === 0) {
    return (
      <div className="data-table-empty">
        <p>No data to display</p>
      </div>
    );
  }

  return (
    <div className="data-table-container">
      <div className="dataset-info">
        <h3>{datasetName}</h3>
        <div className="dataset-meta">
          <span>
            <HiCalendar style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
            <span>Import Date: {formatDate(createdAt)}</span>
          </span>
          <span>
            <HiChartBar style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
            <span>Rows: {rowCount.toLocaleString()}</span>
          </span>
          <span>
            <HiViewGrid style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
            <span>Columns: {columnCount}</span>
          </span>
        </div>
      </div>
      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column}>{row[column] ?? ''}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
