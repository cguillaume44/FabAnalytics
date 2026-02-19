import { Link } from 'react-router-dom';
import { HiArrowLeft } from 'react-icons/hi';
import DataTable from './DataTable';
import type { CSVRow } from '../types/csv';

interface RawDataPageProps {
  dailySales: CSVRow[];
  monthlyDisplay: CSVRow[];
  payoutDisplay: CSVRow[];
}

export default function RawDataPage({ dailySales, monthlyDisplay, payoutDisplay }: RawDataPageProps) {
  return (
    <div className="raw-data-page">
      <div style={{ marginBottom: 'var(--spacing-lg)' }}>
        <Link
          to="/"
          className="raw-data-back-link"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--spacing-xs)',
            color: 'var(--color-primary)',
            textDecoration: 'none',
            fontWeight: 500,
          }}
        >
          <HiArrowLeft />
          Back to dashboard
        </Link>
      </div>
      <h2 style={{ marginBottom: 'var(--spacing-xl)', fontSize: 'var(--font-size-2xl)' }}>
        Raw imported Data
      </h2>
      {dailySales.length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
          <DataTable data={dailySales} title="Daily Sales (CSV)" />
        </div>
      )}
      {monthlyDisplay.length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
          <DataTable data={monthlyDisplay} title="Monthly Reports" />
        </div>
      )}
      {payoutDisplay.length > 0 && (
        <div className="card" style={{ marginBottom: 'var(--spacing-lg)' }}>
          <DataTable data={payoutDisplay} title="Payout Reports" />
        </div>
      )}
      {dailySales.length === 0 && monthlyDisplay.length === 0 && payoutDisplay.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <p>No raw data imported yet. Use the Import modal to add data.</p>
          </div>
        </div>
      )}
    </div>
  );
}
