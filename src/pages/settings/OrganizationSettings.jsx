import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Link } from 'react-router-dom';

export function useSetting(key) {
  const { toast } = useApp();
  const [v, setV] = useState(null);
  useEffect(() => { api.get(`/settings/${key}`).then((r) => setV(r.data)); }, [key]);
  const save = async (patch) => {
    try {
      const { data } = await api.put(`/settings/${key}`, patch || v);
      setV(data);
      toast('Saved');
      return data;
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return [v, setV, save];
}

export default function OrganizationSettings() {
  const { meta, refreshMeta } = useApp();
  const [org, setOrg, save] = useSetting('org');
  if (!org) return null;
  const f = (k, label, props = {}) => (
    <div className="form-row"><label>{label}</label><input value={org[k] ?? ''} onChange={(e) => setOrg({ ...org, [k]: e.target.value })} {...props} /></div>
  );
  return (
    <div className="settings-page">
      <h2 className="page-title">Organization</h2>
      <div className="card narrow-wide">
        <h4>Company details</h4>
        <div className="form-grid">
          {f('companyName', 'Company name')}
          {f('phone', 'Phone')}
          {f('website', 'Website')}
          {f('address', 'Address')}
        </div>
        <h4 className="sub">Locale</h4>
        <div className="form-grid">
          <div className="form-row"><label>Time zone</label>
            <select value={org.timezone} onChange={(e) => setOrg({ ...org, timezone: e.target.value })}>
              {['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC'].map((z) => <option key={z}>{z}</option>)}
            </select>
          </div>
          {f('currencySymbol', 'Currency symbol')}
          {f('currency', 'Currency code')}
          {f('countryCode', 'Default country calling code (for WhatsApp / calls)')}
        </div>
        <h4 className="sub">Records created by integrations</h4>
        <div className="form-row"><label>Default owner for web forms, calls, WhatsApp and Meta leads</label>
          <select value={org.defaultOwnerId || ''} onChange={(e) => setOrg({ ...org, defaultOwnerId: e.target.value })}>
            <option value="">First administrator</option>
            {meta.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <p className="muted small">The time zone is applied by the server's TZ setting (server/.env); change both together.</p>
        <button className="btn primary" onClick={async () => { await save(); refreshMeta(); }}>Save</button>
      </div>
      <SecurityCard org={org} setOrg={setOrg} />
    </div>
  );
}

// Org policy: require two-factor authentication for every user
function SecurityCard({ org, setOrg }) {
  const { user, toast, refreshMeta } = useApp();
  const [busy, setBusy] = useState(false);
  const on = !!org.requireMfa;
  const toggle = async () => {
    if (!on && !window.confirm('Require two-factor authentication for all users? Users who have not set it up will be asked to do so before they can use the CRM.')) return;
    setBusy(true);
    try {
      const { data } = await api.put('/auth/mfa/policy', { requireMfa: !on });
      setOrg({ ...org, requireMfa: data.requireMfa });
      toast(data.requireMfa ? 'Two-factor authentication is now required' : 'Two-factor authentication is now optional');
      refreshMeta();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };
  const blocked = !on && !user.mfaEnabled;
  return (
    <div className="card narrow-wide">
      <h4>Security</h4>
      <label className={`switch-row${busy || blocked ? ' disabled' : ''}`}>
        <span className={`switch ${on ? 'on' : ''}`} onClick={() => !busy && !blocked && toggle()}><span /></span>
        Require two-factor authentication for all users
      </label>
      <p className="muted small">Users sign in with their password and a 6-digit code from an authenticator app. Anyone who hasn't set it up is taken to the setup screen after signing in.</p>
      {blocked && <p className="muted small">Turn on two-factor authentication for your own account first in <Link to="/settings/profile" className="link">My Account</Link>.</p>}
    </div>
  );
}
