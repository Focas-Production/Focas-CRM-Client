import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';

// Authenticator-app setup: QR code + secret → confirm 6-digit code → one-time backup codes
export default function MfaSetup({ onDone, onCancel }) {
  const { toast, user } = useApp();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState(null);

  useEffect(() => {
    api.post('/auth/mfa/setup').then((r) => setSetup(r.data)).catch((e) => setErr(e.message));
  }, []);

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const { data } = await api.post('/auth/mfa/enable', { code: code.replace(/\s/g, '') });
      setCodes(data.backupCodes);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };

  const copyCodes = () => {
    navigator.clipboard.writeText(codes.join('\n'));
    toast('Backup codes copied');
  };
  const downloadCodes = () => {
    const blob = new Blob([`Backup verification codes for ${user?.email || ''}\nEach code can be used once.\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'backup-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (codes) {
    return (
      <div className="mfa-setup">
        <p className="mfa-ok">Two-factor authentication is now on.</p>
        <p>Save these backup verification codes somewhere safe. If you lose your phone, each code lets you sign in once.</p>
        <div className="mfa-codes">{codes.map((c) => <code key={c}>{c}</code>)}</div>
        <div className="row gap">
          <button type="button" className="btn" onClick={copyCodes}><Copy size={14} /> Copy</button>
          <button type="button" className="btn" onClick={downloadCodes}><Download size={14} /> Download</button>
          <span className="grow" />
          <button type="button" className="btn primary" onClick={onDone}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <form className="mfa-setup" onSubmit={verify}>
      <ol className="mfa-steps">
        <li>Install an authenticator app such as Zoho OneAuth, Google Authenticator or Microsoft Authenticator on your phone.</li>
        <li>Scan this QR code with the app.</li>
      </ol>
      {setup ? (
        <div className="mfa-qr-row">
          <img className="mfa-qr" src={setup.qr} alt="QR code for your authenticator app" width={168} height={168} />
          <div className="mfa-secret">
            <span className="muted small">Can't scan? Enter this key in the app:</span>
            <code className="select">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
            <span className="muted small">Time-based, 6 digits</span>
          </div>
        </div>
      ) : !err && <p className="muted">Generating…</p>}
      <ol className="mfa-steps" start={3}>
        <li>Enter the 6-digit code shown in the app.</li>
      </ol>
      <input className="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))} disabled={!setup} />
      {err && <div className="error-text">{err}</div>}
      <div className="row gap">
        <button className="btn primary" disabled={busy || !setup || code.replace(/\s/g, '').length !== 6}>{busy ? 'Verifying…' : 'Verify'}</button>
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
