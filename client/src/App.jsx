import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ProductSelect from './pages/ProductSelect.jsx';
import ProductHistory from './pages/ProductHistory.jsx';
import NewReport from './pages/NewReport.jsx';
import ReportDetail from './pages/ReportDetail.jsx';
import AgentPerformance from './pages/AgentPerformance.jsx';

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="center muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/products" element={<Protected><ProductSelect /></Protected>} />
      <Route path="/products/:type" element={<Protected><ProductHistory /></Protected>} />
      <Route path="/products/:type/new" element={<Protected><NewReport /></Protected>} />
      <Route path="/reports/:id" element={<Protected><ReportDetail /></Protected>} />
      <Route path="/agents" element={<Protected><AgentPerformance /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
