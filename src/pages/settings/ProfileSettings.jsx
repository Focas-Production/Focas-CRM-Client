import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import MfaSetup from '../../components/MfaSetup';
import { fmtDateTime } from '../../utils/format';

export default function ProfileSettings() {
  const { user, toast } = useApp();
  const [cur, setCur] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (p1 !== p2) return toast('Passwords do not match', 'error');
    try {
      await api.post('/auth/change-password', { currentPassword: cur, newPassword: p1 });
      toast('Password changed');
      setCur(''); setP1(''); setP2('');
    } catch (e2) {
      toast(e2.message, 'error');
    }
  };
  return (
    <div>
      <h2 className="page-title">My Profile</h2>
      <div className="card narrow">
        <p><b>{user.name}</b></p>
        <p className="muted">{user.email} · {user.profile?.name || ""}</p>
        {user.mustChangePassword && <p className="warn">Please change your temporary password.</p>}
      </div>
      <CalendarSync />
      <form className="card narrow" onSubmit={submit}>
        <h4>Change password</h4>
        <div className="form-row"><label>Current password</label><input type="password" value={cur} onChange={(e) => setCur(e.target.value)} /></div>
        <div className="form-row"><label>New password</label><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} /></div>
        <div className="form-row"><label>Confirm new password</label><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
        <button className="btn primary">Update password</button>
      </form>
      <TwoFactorCard />
    </div>
  );
}

function TwoFactorCard() {
  const { user, meta, toast, loadMe } = useApp();
  const [mode, setMode] = useState(null); // 'setup' | 'disable'
  const [useCode, setUseCode] = useState(true);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const required = !!meta?.org?.requireMfa;

  const disable = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/mfa/disable', useCode ? { code: val.trim() } : { password: val });
      toast('Two-factor authentication turned off');
      setMode(null);
      setVal('');
      await loadMe();
    } catch (e2) {
      toast(e2.message, 'error');
    }
    setBusy(false);
  };

  return (
    <div className="card narrow">
      <h4>Two-factor authentication</h4>
      <div className="mfa-status">
        <ShieldCheck size={20} className={user.mfaEnabled ? 'on' : ''} />
        <div className="grow">
          {user.mfaEnabled ? (
            <><b>On</b> <span className="muted small">— authenticator app{user.mfaEnabledAt ? `, since ${fmtDateTime(user.mfaEnabledAt)}` : ''}</span></>
          ) : (
            <><b>Off</b> <span className="muted small">— add a second step to sign in with a code from an authenticator app</span></>
          )}
        </div>
        {!mode && !user.mfaEnabled && <button className="btn primary" onClick={() => setMode('setup')}>Set up</button>}
        {!mode && user.mfaEnabled && !required && <button className="btn" onClick={() => { setMode('disable'); setVal(''); setUseCode(true); }}>Turn off</button>}
      </div>
      {user.mfaEnabled && required && <p className="muted small">Your organization requires two-factor authentication. Ask an administrator if you need to reset it.</p>}
      {mode === 'setup' && (
        <MfaSetup onCancel={() => setMode(null)} onDone={async () => { setMode(null); await loadMe(); toast('Two-factor authentication turned on'); }} />
      )}
      {mode === 'disable' && (
        <form onSubmit={disable} className="mfa-disable">
          <div className="form-row">
            <label>{useCode ? 'Code from your authenticator app (or a backup code)' : 'Your password'}</label>
            <input type={useCode ? 'text' : 'password'} value={val} onChange={(e) => setVal(e.target.value)} autoFocus autoComplete={useCode ? 'one-time-code' : 'current-password'} />
          </div>
          <div className="row gap">
            <button className="btn danger" disabled={busy || !val}>Turn off</button>
            <button type="button" className="btn" onClick={() => setMode(null)}>Cancel</button>
            <span className="grow" />
            <a className="link" onClick={() => { setUseCode(!useCode); setVal(''); }}>{useCode ? 'Use password instead' : 'Use a code instead'}</a>
          </div>
        </form>
      )}
    </div>
  );
}

// Calendar Sync: private feed link for Google Calendar / Outlook
function CalendarSync() {
  const { toast } = useApp();
  const [d, setD] = useState(null);
  const load = (regenerate) => api.get('/calendar-sync', { params: regenerate ? { regenerate: 1 } : {} }).then((r) => setD(r.data));
  useEffect(() => { load(); }, []);
  if (!d) return null;
  const copy = () => { navigator.clipboard.writeText(d.url); toast('Link copied'); };
  return (
    <div className="card narrow">
      <h4>Calendar Sync</h4>
      <p className="muted small">See your CRM events and open tasks in Google Calendar or Outlook. They update automatically (Google refreshes subscribed calendars every few hours).</p>
      {d.publicUrlSet ? (
        <>
          <div className="row gap">
            <input readOnly value={d.url} onFocus={(e) => e.target.select()} className="grow" />
            <button className="btn" onClick={copy}>Copy</button>
          </div>
          <ul className="muted small cal-steps">
            <li><b>Google Calendar:</b> Other calendars → <b>+</b> → From URL → paste the link → Add calendar.</li>
            <li><b>Outlook:</b> Add calendar → Subscribe from web → paste the link → Import.</li>
          </ul>
          <button className="btn link" onClick={() => { if (window.confirm('Create a new link? The old link will stop working.')) load(true).then(() => toast('New link created')); }}>Create a new link</button>
        </>
      ) : (
        <p className="warn small">Calendar Sync needs the CRM to be reachable from the internet. Ask your admin to set PUBLIC_URL in server/.env after the CRM is deployed.</p>
      )}
    </div>
  );
}
