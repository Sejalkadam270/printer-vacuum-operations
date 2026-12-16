import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import Settings from './pages/Settings.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ProductSelect from './pages/ProductSelect.jsx';
import ProductHistory from './pages/ProductHistory.jsx';
import NewReport from './pages/NewReport.jsx';
import ReportDetail from './pages/ReportDetail.jsx';
import AgentPerformance from './pages/AgentPerformance.jsx';
import Admin from './pages/Admin.jsx';
import Reports from './pages/Reports.jsx';
import Users from './pages/Users.jsx';
import Warehouse from './pages/Warehouse.jsx';
import WarehouseCheck from './pages/WarehouseCheck.jsx';
import WarehouseNew from './pages/WarehouseNew.jsx';
import WarehouseTracking from './pages/WarehouseTracking.jsx';
import OpenAwb from './pages/OpenAwb.jsx';

// Each role's start page. Warehouse staff only use the warehouse pages.
const HOME = { warehouse: '/warehouse' };
const STAFF = ['admin', 'agent'];
const EVERYONE = ['admin', 'agent', 'warehouse'];

function Protected({ children, roles = STAFF }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="center muted">Loading…</div>;
  // Remember where the person was going (e.g. a scanned label), so login can send them back.
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  // After an admin password reset nothing else is available until a new password is chosen.
  if (user.mustChangePassword) return <ChangePassword forced />;
  if (!roles.includes(user.role)) return <Navigate to={HOME[user.role] || '/'} replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/account/password" element={<Navigate to="/settings" replace />} />
      <Route path="/settings" element={<Protected roles={EVERYONE}><Settings /></Protected>} />
      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/products" element={<Protected><ProductSelect /></Protected>} />
      <Route path="/products/:type" element={<Protected><ProductHistory /></Protected>} />
      <Route path="/products/:type/new" element={<Protected><NewReport /></Protected>} />
      <Route path="/reports" element={<Protected><Reports /></Protected>} />
      <Route path="/reports/:id" element={<Protected roles={[...STAFF, 'warehouse']}><ReportDetail /></Protected>} />
      <Route path="/awb/:awb" element={<Protected roles={EVERYONE}><OpenAwb /></Protected>} />
      <Route path="/agents" element={<Protected><AgentPerformance /></Protected>} />
      <Route path="/admin" element={<Protected><Admin /></Protected>} />
      <Route path="/users" element={<Protected><Users /></Protected>} />
      <Route path="/warehouse" element={<Protected roles={['warehouse', 'admin']}><Warehouse /></Protected>} />
      <Route path="/warehouse-tracking" element={<Protected roles={['warehouse', 'admin']}><WarehouseTracking /></Protected>} />
      <Route path="/warehouse/new/:type" element={<Protected roles={['warehouse', 'admin']}><WarehouseNew /></Protected>} />
      <Route path="/warehouse/:id" element={<Protected roles={['warehouse', 'admin']}><WarehouseCheck /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
