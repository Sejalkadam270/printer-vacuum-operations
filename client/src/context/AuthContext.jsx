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
      const [{ user: me }, cfg, agentList] = await Promise.all([api.me(), api.config(), api.agents()]);
      setUser(me);
      setAppConfig(cfg);
      setAgents(agentList);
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
    window.addEventListener('ops:logout', onLogout);
    return () => window.removeEventListener('ops:logout', onLogout);
  }, [loadSession]);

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
    <AuthContext.Provider value={{ user, ready, login, logout, appConfig, agentName, activeAgents, refreshUsers }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
