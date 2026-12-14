import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

function initials(name = '') {
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

const NAV = (role) => [
  ...(role !== 'warehouse' ? [
    { to: '/',        end: true,  icon: '📊', label: 'Dashboard' },
    { to: '/products',            icon: '📦', label: 'Products' },
    { to: '/reports',             icon: '📋', label: 'Reports' },
  ] : []),
  ...(['warehouse','admin'].includes(role) ? [
    { to: '/warehouse',           icon: '🏭', label: 'Warehouse' },
  ] : []),
  ...(role === 'admin' ? [
    { to: '/admin',               icon: '⚙️', label: 'Admin' },
    { to: '/agents',              icon: '👤', label: 'Agent performance' },
    { to: '/users',               icon: '👥', label: 'Users' },
  ] : []),
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef(null);
  const location = useLocation();

  // Close drawer on route change
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  // Close drawer on outside click
  useEffect(() => {
    if (!drawerOpen) return;
    const handler = (e) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target)) setDrawerOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [drawerOpen]);

  const navItems = NAV(user.role);

  return (
    <div className="app">

      {/* ── Mobile/Tablet drawer backdrop ── */}
      {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}

      {/* ── Sidebar: full on desktop, icon-rail on tablet, drawer on mobile ── */}
      <nav className={`sidebar${drawerOpen ? ' drawer-open' : ''}`} ref={drawerRef}>

        {/* Brand */}
        <div className="sidebar-brand">
          <div className="brand-logo">
            <div className="brand-icon">🖨️</div>
            <div className="brand-text">
              <div className="brand-name">Service Ops</div>
              <div className="brand-sub">Printers &amp; Vacuums</div>
            </div>
          </div>
        </div>

        {/* Nav items */}
        <div className="sidebar-nav">
          {navItems.map(({ to, end, icon, label }) => (
            <NavLink key={to} to={to} end={end} title={label}>
              <span className="nav-icon">{icon}</span>
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </div>

        {/* Footer — full sidebar: avatar + name; icon rail: just avatar */}
        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="avatar" title={`${user.name} (${user.role})`}>{initials(user.name)}</div>
            <div className="user-info">
              <div className="name">{user.name}</div>
              <div className="role" style={{ textTransform: 'capitalize' }}>{user.role}</div>
            </div>
          </div>

          {/* Change password + logout only appear in mobile drawer footer */}
          <div className="drawer-footer-actions">
            <NavLink className="btn ghost small" to="/account/password" style={{ width: '100%', justifyContent: 'center' }}>
              🔑 Change password
            </NavLink>
            <button className="btn ghost small" onClick={logout} style={{ width: '100%', justifyContent: 'center' }}>
              🚪 Log out
            </button>
          </div>
        </div>
      </nav>

      {/* ── Main area ── */}
      <div className="main-wrap">
        <header className="topbar">
          {/* Hamburger — shown on tablet & mobile */}
          <button
            className="menu-toggle"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(o => !o)}
          >
            ☰
          </button>

          {/* Brand shown in topbar on mobile only */}
          <div className="topbar-brand">
            <div className="brand-icon" style={{ width: 28, height: 28, fontSize: 14, borderRadius: 7 }}>🖨️</div>
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>Service Ops</span>
          </div>

          <div style={{ flex: 1 }} />

          {/* Desktop/tablet right side */}
          <div className="topbar-right">
            <span className="topbar-username">{user.name}</span>
            <NavLink className="btn ghost small topbar-pw-btn" to="/account/password">
              Change password
            </NavLink>
            <button className="btn ghost small" onClick={logout}>Log out</button>
          </div>
        </header>

        <main className="content">{children}</main>
      </div>

    </div>
  );
}
