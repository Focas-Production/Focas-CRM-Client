import { useEffect, useRef, useState } from 'react';
import { Play, PlugZap, RefreshCw } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';

const MODULES = [['Accounts', 'Companies'], ['Contacts', 'Contacts'], ['Products', 'Products'], ['Pipelines', 'Pipelines (Deals)'], ['Tasks', 'Tasks'], ['Events', 'Events'], ['Calls', 'Calls']];

export default function MigrationSettings() {
  const { toast, refreshMeta } = useApp();
  const [st, setSt] = useState(null);
  const [mods, setMods] = useState(MODULES.map((m) => m[0]));
  const [notes, setNotes] = useState(true);
  const [files, setFiles] = useState(false);
  const [tok, setTok] = useState({ clientId: '', clientSecret: '', code: '' });
  const [refreshToken, setRefreshToken] = useState('');
  const logRef = useRef();

  const poll = async () => {
    const { data } = await api.get('/migration/bigin/status');
    setSt(data);
    return data;
  };
  useEffect(() => {
    poll();
    const t = setInterval(async () => {
      const s = await poll();
      if (!s.running) clearInterval(t);
    }, 2000);
    return () => clearInterval(t);
  }, [st?.running]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, [st?.logs?.length]);
  useEffect(() => { if (st && !st.running && st.step === 'Done') refreshMeta(); }, [st?.running]); // eslint-disable-line react-hooks/exhaustive-deps

  const exchange = async () => {
    try {
      const { data } = await api.post('/migration/bigin/token', tok);
      setRefreshToken(data.refreshToken);
      toast('Connected. Refresh token generated.');
      poll();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const [testing, setTesting] = useState(false);
  const test = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const { data } = await api.post('/migration/bigin/test');
      toast(`Connection OK${data.org ? ` — ${data.org}` : ''}`);
    } catch (e) {
      toast(e.message, 'error', 8000);
    }
    setTesting(false);
  };
  const start = async () => {
    if (!window.confirm('Start copying data from Bigin? Existing migrated records are updated, not duplicated.')) return;
    try {
      await api.post('/migration/bigin/start', { modules: mods, includeNotes: notes, includeAttachments: files });
      setTimeout(poll, 500);
      setSt((s) => ({ ...s, running: true }));
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (!st) return null;
  return (
    <div>
      <h2 className="page-title">Migrate from Bigin</h2>
      <div className="card">
        <h4>1. Connect your Bigin account {st.configured && <span className="pill won">Connected</span>}</h4>
        <ol className="steps">
          <li>Open <a className="link" href="https://api-console.zoho.in" target="_blank" rel="noreferrer">api-console.zoho.in</a> → <b>Add Client</b> → <b>Self Client</b>.</li>
          <li>Copy the <b>Client ID</b> and <b>Client Secret</b>.</li>
          <li>In <b>Generate Code</b>, enter scope <code>ZohoBigin.modules.ALL,ZohoBigin.settings.ALL,ZohoBigin.users.READ,ZohoBigin.org.READ,PhoneBridge.call.log</code>, duration 10 minutes, and copy the code.</li>
          <li>Paste all three below and click Connect. Then put the refresh token in <code>server/.env</code> as <code>ZOHO_REFRESH_TOKEN</code> so it survives a restart.</li>
        </ol>
        <div className="row gap wrap">
          <input placeholder="Client ID" value={tok.clientId} onChange={(e) => setTok({ ...tok, clientId: e.target.value })} />
          <input placeholder="Client Secret" value={tok.clientSecret} onChange={(e) => setTok({ ...tok, clientSecret: e.target.value })} />
          <input placeholder="Grant code" value={tok.code} onChange={(e) => setTok({ ...tok, code: e.target.value })} />
          <button className="btn primary" onClick={exchange}><PlugZap size={14} /> Connect</button>
          {st.configured && <button className="btn" disabled={testing} onClick={test}>{testing ? 'Testing…' : 'Test connection'}</button>}
        </div>
        {refreshToken && <p className="warn">Refresh token: <code className="select">{refreshToken}</code></p>}
      </div>

      <div className="card">
        <h4>2. Choose what to copy</h4>
        <div className="row gap wrap">
          {MODULES.map(([m, l]) => (
            <label key={m} className="chk"><input type="checkbox" checked={mods.includes(m)} onChange={(e) => setMods(e.target.checked ? [...mods, m] : mods.filter((x) => x !== m))} /> {l}</label>
          ))}
          <label className="chk"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} /> Notes</label>
          <label className="chk" title="Bigin lists files one record at a time: uses one API call per contact/company/deal. Re-run to continue if the daily API limit is reached."><input type="checkbox" checked={files} onChange={(e) => setFiles(e.target.checked)} /> File attachments (slow, uses many API calls)</label>
        </div>
        <p className="muted small">Users, custom fields, picklist values, tags (with colours), pipelines/stages, owners, created/modified times and links between records are copied too. Running it again updates records that were already copied instead of duplicating them.</p>
        <button className="btn primary" disabled={!st.configured || st.running} onClick={start}><Play size={14} /> {st.running ? 'Running…' : 'Start migration'}</button>
      </div>

      {(st.logs?.length > 0 || st.running) && (
        <div className="card">
          <div className="row between">
            <h4>Progress — {st.step} {st.running && <RefreshCw size={14} className="spin" />}</h4>
            <div className="muted small">{Object.entries(st.counts || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>
          </div>
          {st.error && <p className="error-text">{st.error}</p>}
          <pre className="log" ref={logRef}>{st.logs.join('\n')}</pre>
        </div>
      )}
      <div className="card">
        <h4>Alternative: import CSV exports</h4>
        <p className="muted">In Bigin go to Settings → Data Administration → Export, download each module as CSV, then use <b>Import</b> from the module's “+” button menu here. Columns with matching labels are mapped automatically.</p>
      </div>
    </div>
  );
}
