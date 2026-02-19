import { useMemo } from 'react';
import { HiChartBar, HiViewGrid } from 'react-icons/hi';
import type { CSVRow } from '../types/csv';

interface DataTableProps {
  data: CSVRow[];
  title: string;
}

export default function DataTable({ data, title }: DataTableProps) {
  const columns = useMemo(() => {
    if (data.length === 0) return [];
    return Object.keys(data[0] ?? {});
  }, [data]);

  if (data.length === 0) {
    return null;
  }

  return (
    <div className="data-table-container">
      <div className="dataset-info">
        <h3>{title}</h3>
        <div className="dataset-meta">
          <span>
            <HiChartBar style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
            <span>Rows: {data.length.toLocaleString()}</span>
          </span>
          <span>
            <HiViewGrid style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
            <span>Columns: {columns.length}</span>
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
