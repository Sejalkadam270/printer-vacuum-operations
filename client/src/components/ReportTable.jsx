import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

export default function ReportTable({ reports, showProduct = false }) {
  const { agentName } = useAuth();
  if (!reports.length) return <p className="muted">No reports yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Created</th>
            <th>AWB</th>
            {showProduct && <th>Type</th>}
            <th>Customer</th>
            <th>Product</th>
            <th>Issue</th>
            <th>Status</th>
            <th>Agent</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.ReportID}>
              <td>{formatDateTime(r.CreatedAt)}</td>
              <td><Link to={`/reports/${r.ReportID}`}>{r.AWB}</Link></td>
              {showProduct && <td>{r.ProductType === 'printer' ? 'Printer' : 'Vacuum'}</td>}
              <td>{r.CustomerName}</td>
              <td>{r.ProductName}</td>
              <td>{r.IssueFound === 'Yes' ? r.IssueCategory : r.IssueFound === 'No' ? 'No issue' : <span className="muted">Not recorded</span>}</td>
              <td><StatusBadge status={r.HandlingStatus} /></td>
              <td>{agentName(r.AssignedAgent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
