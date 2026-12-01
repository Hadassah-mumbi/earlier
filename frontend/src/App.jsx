import { useCallback, useEffect, useState } from 'react';
import Dashboard from './Dashboard.jsx';
import { fetchMe, getToken, setToken } from './api.js';
import { navigate } from './router.js';
import './dashboard.css';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.body.classList.add('dashboard-active');
    document.title = 'EARLIER · Dashboard';
    if (!getToken()) {
      navigate('/');
      return () => document.body.classList.remove('dashboard-active');
    }
    let active = true;
    fetchMe()
      .then((profile) => { if (active) setUser(profile); })
      .catch(() => {
        setToken(null);
        navigate('/');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      document.body.classList.remove('dashboard-active');
    };
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    navigate('/');
  }, []);

  if (loading || !user) {
    return <main className="dashboard-loading" role="status">Opening your EARLIER workspace…</main>;
  }
  return <Dashboard user={user} onLogout={logout} />;
}
