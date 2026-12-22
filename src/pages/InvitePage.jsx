import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Triangle } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';

export default function InvitePage() {
  const { token } = useParams();
  const { acceptToken, logout } = useApp();
  const nav = useNavigate();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/auth/invite/${token}`).then((r) => setInfo(r.data)).catch((e) => setErr(e.message));
  }, [token]);
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== pw2) return setErr('Passwords do not match');
    setBusy(true);
    setErr('');
    try {
      const { data } = await api.post(`/auth/invite/${token}`, { password: pw });
      logout();
      await acceptToken(data.token);
      nav('/contacts');
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand"><Triangle size={28} /> {info?.company || 'FOCAS CRM'}</div>
        {!info ? (err ? <div className="error-text">{err}</div> : <p className="muted">Loading invitation…</p>) : (
          <>
            <h3>Welcome, {info.name}</h3>
            <p className="muted small">Set a password for {info.email} to join {info.company}.</p>
            <label>Password</label>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} autoFocus required />
            <label>Confirm password</label>
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
            {err && <div className="error-text">{err}</div>}
            <button className="btn primary block" disabled={busy}>{busy ? 'Joining…' : 'Accept invitation'}</button>
          </>
        )}
      </form>
    </div>
  );
}
