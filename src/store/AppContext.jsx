import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, API_BASE } from '../api';

const Ctx = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState({ unread: 0, unreadSignals: 0, unreadReminders: 0, items: [] });
  const [call, setCall] = useState(null); // live call pop-up
  const listeners = useRef(new Set());

  const toast = useCallback((msg, type = 'success', ms = 3500) => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);

  const refreshMeta = useCallback(async () => {
    const { data } = await api.get('/meta/bootstrap');
    setMeta(data);
    return data;
  }, []);

  const loadNotifications = useCallback(async () => {
    const { data } = await api.get('/notifications');
    setNotifications(data);
  }, []);

  const loadMe = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setUser(data);
    return data;
  }, []);

  useEffect(() => {
    (async () => {
      if (!localStorage.getItem('crm_token')) return setLoading(false);
      try {
        const me = await loadMe();
        if (!me.mfaSetupRequired) {
          await refreshMeta();
          loadNotifications();
        }
      } catch {
        localStorage.removeItem('crm_token');
      }
      setLoading(false);
    })();
  }, [refreshMeta, loadMe, loadNotifications]);

  // Live events: notifications, incoming call pop-ups, call ended, whatsapp
  useEffect(() => {
    if (!user || user.mfaSetupRequired) return;
    const es = new EventSource(`${API_BASE}/stream?token=${encodeURIComponent(localStorage.getItem('crm_token') || '')}`);
    es.addEventListener('notification', (e) => {
      const n = JSON.parse(e.data);
      const rem = n.kind === 'taskDue';
      setNotifications((s) => ({ ...s, unread: s.unread + 1, unreadSignals: s.unreadSignals + (rem ? 0 : 1), unreadReminders: s.unreadReminders + (rem ? 1 : 0), items: [n, ...s.items].slice(0, 100) }));
      toast(n.title, 'info');
    });
    es.addEventListener('call', (e) => {
      const c = JSON.parse(e.data);
      if (c.status === 'ringing') setCall(c);
      else if (c.status === 'ended') setCall((cur) => (cur?.direction === 'out' && cur.callId === c.callId ? { ...cur, status: 'ended', endedAt: Date.now() } : { ...c, status: 'ended' }));
      else setCall((cur) => (cur && cur.status === 'ringing' && cur.direction !== 'out' ? null : cur));
    });
    es.addEventListener('whatsapp', (e) => listeners.current.forEach((fn) => fn('whatsapp', JSON.parse(e.data))));
    const close = () => es.close();
    window.addEventListener('pagehide', close);
    return () => { window.removeEventListener('pagehide', close); es.close(); };
  }, [user, toast]);

  const onLive = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  // After a session token is issued; if the org requires 2FA and it's not set up, the setup screen comes first
  const startSession = async (token) => {
    localStorage.setItem('crm_token', token);
    const me = await loadMe();
    if (me.mfaSetupRequired) return me;
    await refreshMeta();
    loadNotifications();
    return me;
  };
  // returns { mfaRequired, mfaToken } when a second step is needed
  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    if (data.mfaRequired) return data;
    await startSession(data.token);
    return data;
  };
  const loginMfa = async (mfaToken, code) => {
    const { data } = await api.post('/auth/login/mfa', { mfaToken, code });
    await startSession(data.token);
    return data;
  };
  const acceptToken = async (token) => {
    await startSession(token);
  };
  // 2FA setup finished from the forced setup screen
  const completeMfaSetup = async () => {
    const me = await loadMe();
    if (!me.mfaSetupRequired) {
      await refreshMeta();
      loadNotifications();
    }
  };
  const logout = () => {
    localStorage.removeItem('crm_token');
    setUser(null);
    setMeta(null);
  };

  const savePref = useCallback(async (key, value) => {
    setMeta((m) => (m ? { ...m, prefs: { ...m.prefs, [key]: value } } : m));
    await api.put(`/prefs/${key}`, { value }).catch(() => {});
  }, []);

  // Permissions from the user's profile
  const can = useCallback(
    (module, action = 'view') => {
      if (!user) return false;
      if (user.superAdmin) return true;
      return !!user.perms?.modules?.[module]?.[action];
    },
    [user]
  );
  const perm = useCallback((key) => !!(user?.superAdmin || user?.perms?.[key]), [user]);

  // Click-to-call through TeleCMI
  const dialing = useRef(0);
  const dial = useCallback(
    async (phone, ref = {}) => {
      if (!meta?.channels?.telecmi) return (window.location.href = `tel:${phone}`);
      if (Date.now() - dialing.current < 15000) return toast('A call is already being placed. Wait a few seconds before trying again.', 'info', 4000);
      dialing.current = Date.now();
      try {
        const { data } = await api.post('/integrations/telecmi/call', { phone, recordId: ref.id, module: ref.module });
        setCall({ direction: 'out', status: 'dialing', callId: data.callId, number: data.number || phone, contact: data.related, startedAt: Date.now() });
      } catch (e) {
        dialing.current = 0;
        toast(e.message, 'error', 6000);
      }
    },
    [meta, toast]
  );

  const value = useMemo(
    () => ({
      user, setUser, meta, setMeta, refreshMeta, login, loginMfa, completeMfaSetup, logout, acceptToken, loading, toast, toasts, savePref, loadMe,
      can, perm, isAdmin: !!user?.isAdmin, notifications, setNotifications, loadNotifications, call, setCall, dial, onLive,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, meta, loading, toasts, toast, refreshMeta, savePref, can, perm, notifications, call, dial, onLive]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);

export const SLUG_TO_MODULE = { contacts: 'Contacts', companies: 'Accounts', pipelines: 'Pipelines', products: 'Products', tasks: 'Tasks', events: 'Events', calls: 'Calls' };
export const MODULE_TO_SLUG = Object.fromEntries(Object.entries(SLUG_TO_MODULE).map(([k, v]) => [v, k]));
