import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

// Where the QR code on a printed label leads: /awb/<AWB> opens that product's report
// (the newest one if the AWB has several). Warehouse staff go to their check page.
export default function OpenAwb() {
  const { awb } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    api.lookupAwb(String(awb).toUpperCase())
      .then((res) => {
        if (!alive) return;
        const rows = [...res.existingReports].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (!rows.length) return setMessage(`No report found for AWB ${String(awb).toUpperCase()}.`);
        const id = encodeURIComponent(rows[0].id);
        navigate(user.role === 'warehouse' ? `/warehouse/${id}` : `/reports/${id}`, { replace: true });
      })
      .catch((e) => alive && setMessage(e.message));
    return () => { alive = false; };
  }, [awb]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!message) return <p className="muted">Opening report…</p>;
  return (
    <>
      <div className="alert error">{message}</div>
      <p><Link to="/">← Back to dashboard</Link></p>
    </>
  );
}
