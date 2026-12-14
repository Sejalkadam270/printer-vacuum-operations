import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ScanAwb } from './Warehouse.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

// "New report" for the warehouse, per product: scan the AWB of a product that arrived
// and go straight to its warehouse check. AWBs of the other product are refused.
export default function WarehouseNew() {
  const { type } = useParams();
  const { appConfig } = useAuth();
  if (!PRODUCT_LABELS[type]) return <Navigate to="/warehouse" replace />;
  const models = appConfig?.productModels?.[type] || [];

  return (
    <>
      <p><Link to="/warehouse">← Back to warehouse</Link></p>
      <h1>New report: {PRODUCT_LABELS[type]}</h1>
      {models.length > 0 && <p className="muted small">Products: {models.join(', ')}</p>}
      <ScanAwb awbPattern={appConfig?.awbPattern} productType={type} title="1. Scan AWB" />
    </>
  );
}
