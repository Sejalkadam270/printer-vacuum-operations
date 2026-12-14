import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [appConfig, setAppConfig] = useState(null);
  const [agents, setAgents] = useState([]);

  const loadSession = useCallback(async () => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    try {
      const { user: me } = await api.me();
      // After an admin password reset only the "choose a new password" screen is available.
      if (!me.mustChangePassword) {
        const [cfg, agentList] = await Promise.all([api.config(), api.agents()]);
        setAppConfig(cfg);
        setAgents(agentList);
      }
      setUser(me);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    loadSession();
    const onLogout = () => setUser(null);
    const onPasswordChange = () => setUser((u) => (u ? { ...u, mustChangePassword: true } : u));
    window.addEventListener('ops:logout', onLogout);
    window.addEventListener('ops:password-change', onPasswordChange);
    return () => {
      window.removeEventListener('ops:logout', onLogout);
      window.removeEventListener('ops:password-change', onPasswordChange);
    };
  }, [loadSession]);

  // After the user picks a new password: refresh the session (loads the rest of the app).
  const changePassword = async (currentPassword, newPassword) => {
    await api.changePassword(currentPassword, newPassword);
    await loadSession();
  };

  const login = async (username, password) => {
    const { token } = await api.login(username, password);
    setToken(token);
    await loadSession();
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  // Reloads the user list (after an admin adds or changes a login).
  const refreshUsers = useCallback(() => api.agents().then(setAgents).catch(() => {}), []);

  const agentName = (id) => (id === 'self' ? 'Self' : agents.find((a) => a.id === id)?.name || id || '—');
  const activeAgents = agents.filter((a) => a.role === 'agent' && a.active);

  return (
    <AuthContext.Provider value={{ user, ready, login, logout, changePassword, appConfig, agentName, activeAgents, refreshUsers }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
