import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Service Operations</div>
        <nav>
          {user.role !== 'warehouse' && <NavLink to="/" end>Dashboard</NavLink>}
          {user.role !== 'warehouse' && <NavLink to="/products">Products</NavLink>}
          {['warehouse', 'admin'].includes(user.role) && <NavLink to="/warehouse">Warehouse</NavLink>}
          {user.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
          {user.role === 'admin' && <NavLink to="/agents">Agent performance</NavLink>}
          {user.role === 'admin' && <NavLink to="/users">Users</NavLink>}
        </nav>
        <div className="user">
          <span>{user.name} <small className="muted">({user.role})</small></span>
          <NavLink className="btn ghost small" to="/account/password">Change password</NavLink>
          <button className="btn ghost small" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
