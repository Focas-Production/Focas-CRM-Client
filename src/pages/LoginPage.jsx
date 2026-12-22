import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Triangle, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import MfaSetup from '../components/MfaSetup';

export default function LoginPage() {
  const { login, loginMfa, user, toast } = useApp();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mfaToken, setMfaToken] = useState(null); // second step
  const [code, setCode] = useState('');
  const [backup, setBackup] = useState(false);
  if (user) return <Navigate to="/contacts" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await login(email, password);
      if (r.mfaRequired) {
        setMfaToken(r.mfaToken);
        setCode('');
        setBackup(false);
      } else nav('/contacts');
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };

  const submitCode = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await loginMfa(mfaToken, code.trim());
      if (r.backupCodesLeft !== undefined) toast(`You signed in with a backup code. ${r.backupCodesLeft} backup code(s) left.`, 'info', 6000);
      nav('/contacts');
    } catch (e2) {
      if (e2.response?.data?.restart) {
        setMfaToken(null);
        setPassword('');
      }
      setErr(e2.message);
      setBusy(false);
    }
  };

  const back = () => {
    setMfaToken(null);
    setPassword('');
    setErr('');
  };

  if (mfaToken) {
    return (
      <div className="login-wrap">
        <form className="login-card" onSubmit={submitCode}>
          <div className="login-brand"><Triangle size={28} /> FOCAS CRM</div>
          <h3>Two-factor authentication</h3>
          <p className="login-hint">{backup ? 'Enter one of your backup verification codes.' : 'Enter the 6-digit code from your authenticator app.'}</p>
          <label>{backup ? 'Backup code' : 'Verification code'}</label>
          {backup ? (
            <input key="b" value={code} onChange={(e) => setCode(e.target.value)} placeholder="xxxxx-xxxxx" autoComplete="off" autoFocus required />
          ) : (
            <input key="t" className="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} autoFocus required />
          )}
          {err && <div className="error-text">{err}</div>}
          <button className="btn primary block" disabled={busy || (!backup && code.replace(/\s/g, '').length !== 6)}>{busy ? 'Verifying…' : 'Verify'}</button>
          <div className="login-links">
            <a className="link" onClick={() => { setBackup(!backup); setCode(''); setErr(''); }}>{backup ? 'Use authenticator app' : 'Use a backup code'}</a>
            <a className="link" onClick={back}>Back to sign in</a>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand"><Triangle size={28} /> FOCAS CRM</div>
        <h3>Sign in</h3>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <div className="error-text">{err}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

// Shown instead of the CRM when the organization requires 2FA and this user hasn't set it up
export function MfaSetupGate() {
  const { user, logout, completeMfaSetup } = useApp();
  return (
    <div className="login-wrap">
      <div className="login-card wide">
        <div className="login-brand"><Triangle size={28} /> FOCAS CRM</div>
        <h3><ShieldCheck size={18} className="mfa-shield" /> Set up two-factor authentication</h3>
        <p className="login-hint">Your organization requires two-factor authentication. Set it up for <b>{user.email}</b> to continue.</p>
        <MfaSetup onDone={completeMfaSetup} />
        <div className="login-links"><span /><a className="link" onClick={logout}>Sign out</a></div>
      </div>
    </div>
  );
}
