import { useCallback, useEffect, useState } from 'react';
import { Copy, Plus, Pencil, Trash2, PhoneCall, MessageCircle, Mail, Facebook, Instagram, ArrowLeft, Search, Triangle, RefreshCw, Inbox } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Modal } from '../../components/common';
import { useSetting } from './OrganizationSettings';

export function CopyField({ label, value }) {
  const { toast } = useApp();
  return (
    <div className="form-row"><label>{label}</label>
      <div className="row gap"><code className="select grow">{value}</code><button className="icon-btn" onClick={() => { navigator.clipboard.writeText(value); toast('Copied'); }}><Copy size={15} /></button></div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="switch-row">
      <span className={`switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}><span /></span> {label}
    </label>
  );
}

function IntegrationCard({ icon, color, name, desc, installed, onDetails, onToggle }) {
  return (
    <div className="integ-card">
      <div className="integ-logo" style={{ color }}>{icon}</div>
      <div className="grow">
        <div className="integ-name">{name}</div>
        <div className="integ-desc">{desc}</div>
        <div className="row gap" style={{ marginTop: 10 }}>
          <button className="btn outline-blue sm" onClick={onDetails}>{installed ? 'Details' : 'Set up'}</button>
          {installed && <button className="btn outline-red sm" onClick={onToggle}>Disable</button>}
        </div>
      </div>
    </div>
  );
}

// ---------------- Phone (TeleCMI) ----------------
export function PhoneSettings() {
  const { meta, toast, refreshMeta } = useApp();
  const [c, setC, save] = useSetting('telecmi');
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState([]);
  const loadUsers = useCallback(async () => setUsers((await api.get('/users')).data.filter((u) => u.status === 'active')), []);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  const [agents, setAgents] = useState(null);
  const [agentErr, setAgentErr] = useState('');
  const loadAgents = useCallback(async () => {
    try { setAgents((await api.get('/integrations/telecmi/agents')).data); setAgentErr(''); } catch (e) { setAgents([]); setAgentErr(e.message); }
  }, []);
  useEffect(() => { if (open) loadAgents(); }, [open, loadAgents]);
  if (!c) return null;
  const test = async () => {
    try {
      if (!(await save())) return; // test what is on screen
      refreshMeta();
      const { data } = await api.post('/integrations/telecmi/test');
      toast(`Connected. Last 24h: ${data.last24h.total ?? 0} calls (${data.last24h.answered ?? 0} answered, ${data.last24h.missed ?? 0} missed)`, 'success', 7000);
    } catch (e) {
      toast(e.message, 'error', 7000);
    }
  };
  if (!open) {
    return (
      <div className="settings-page">
        <div className="page-tabs"><a>Telephony MarketPlace</a><a className="on">Installed</a></div>
        <IntegrationCard icon={<PhoneCall size={40} />} color="#e53935" name="TeleCMI" installed={c.enabled}
          desc="Click-to-call from any phone number, automatic call logs with recordings, and incoming call pop-ups."
          onDetails={() => setOpen(true)} onToggle={async () => { await save({ enabled: false }); refreshMeta(); }} />
      </div>
    );
  }
  return (
    <div className="settings-page">
      <button className="btn link" onClick={() => setOpen(false)}><ArrowLeft size={14} /> Telephony</button>
      <h2 className="page-title">TeleCMI</h2>
      <div className="card narrow-wide">
        <Toggle checked={c.enabled} onChange={(v) => setC({ ...c, enabled: v })} label="Enable TeleCMI calling" />
        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="form-row"><label>App ID</label><input value={c.appId} onChange={(e) => setC({ ...c, appId: e.target.value })} /></div>
          <div className="form-row"><label>App Secret</label><input type="password" value={c.secret} onChange={(e) => setC({ ...c, secret: e.target.value })} /></div>
          <div className="form-row"><label>Click-to-call mode</label>
            <select value={c.mode} onChange={(e) => setC({ ...c, mode: e.target.value })}>
              <option value="agent_ind">Agent — India (rings the TeleCMI app/softphone only; agent must be logged in)</option>
              <option value="agent">Agent — international (rings the TeleCMI app/softphone only)</option>
              <option value="admin">Admin (can ring the agent's normal mobile — follow-me)</option>
            </select>
          </div>
          {c.mode === 'admin' && (
            <div className="form-row"><label>Ring the agent on</label>
              <select value={c.ringOn} onChange={(e) => setC({ ...c, ringOn: e.target.value })}>
                <option value="webrtc">TeleCMI web/app softphone</option>
                <option value="mobile">Agent's mobile (follow-me)</option>
              </select>
            </div>
          )}
          <div className="form-row"><label>Caller ID (optional: your TeleCMI business number with country code, e.g. 9144XXXXXXXX; not an agent id)</label><input value={c.callerId} onChange={(e) => setC({ ...c, callerId: e.target.value })} /></div>
          <div className="form-row"><label>Recording URL template</label><input value={c.recordingUrlTemplate} onChange={(e) => setC({ ...c, recordingUrlTemplate: e.target.value })} /></div>
        </div>
        <Toggle checked={c.autoCreateContact} onChange={(v) => setC({ ...c, autoCreateContact: v })} label="Create a contact automatically for calls from unknown numbers" />
        <Toggle checked={c.logMissedOnly} onChange={(v) => setC({ ...c, logMissedOnly: v })} label="Log only missed calls" />
        <div className="row gap" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={async () => { await save(); refreshMeta(); }}>Save</button>
          <button className="btn" onClick={test}>Test connection</button>
        </div>
      </div>

      <div className="card narrow-wide">
        <h4>Webhooks (call logs & live calls)</h4>
        <p className="muted small">In TeleCMI: Business number → Settings → Webhooks. Add <b>two</b> webhooks with method POST and this URL: one of type <b>Call report (CDR)</b>, one of type <b>Notify (live events)</b>. The URL must be reachable from the internet — set PUBLIC_URL in server/.env once the CRM is deployed.</p>
        <CopyField label="Webhook URL" value={c.webhookUrl} />
      </div>

      <div className="card narrow-wide">
        <h4>Agents</h4>
        <p className="muted small">Pick the TeleCMI agent for each CRM user. Calls they make or answer are logged under their name.</p>
        {agentErr && <p className="error small">Could not load TeleCMI agents: {agentErr}</p>}
        <table className="simple-table">
          <thead><tr><th>User</th><th>TeleCMI agent id</th>{c.mode !== 'admin' && <th>Agent password (optional)</th>}<th /></tr></thead>
          <tbody>
            {users.map((u) => <AgentRow key={u.id} u={u} mode={c.mode} agents={agents} appId={c.appId} onSaved={() => { loadUsers(); refreshMeta(); }} />)}
          </tbody>
        </table>
      </div>
      {meta && null}
    </div>
  );
}

function AgentRow({ u, mode, agents, appId, onSaved }) {
  const { toast } = useApp();
  const ext = (v) => String(v || '').split('_')[0];
  const [id, setId] = useState(ext(u.telecmiUserId));
  const [pw, setPw] = useState('');
  return (
    <tr>
      <td>{u.name}</td>
      <td>
        {agents && agents.length ? (
          <select value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">— Not linked —</option>
            {agents.map((a) => <option key={a.agentId} value={a.extension}>{a.extension} – {a.name || 'No name'}{a.phone ? ` (${a.phone})` : ''}</option>)}
            {id && !agents.some((a) => a.extension === id) && <option value={id}>{id} (not found in TeleCMI)</option>}
          </select>
        ) : <input value={id} onChange={(e) => setId(e.target.value)} placeholder="e.g. 101" />}
      </td>
      {mode !== 'admin' && <td><input type="password" value={pw} placeholder={u.hasTelecmiPassword ? '•••••• saved' : 'fetched from TeleCMI'} onChange={(e) => setPw(e.target.value)} /></td>}
      <td><button className="btn sm" onClick={async () => { await api.patch(`/users/${u.id}`, { telecmiUserId: id, ...(pw ? { telecmiPassword: pw } : {}) }); toast('Saved'); onSaved(); }}>Save</button></td>
    </tr>
  );
}

// ---------------- Messages (WhatsApp via WATI or our FOCAS CRM) ----------------
export function MessagesSettings() {
  const { toast, refreshMeta } = useApp();
  const [c, setC, save] = useSetting('whatsapp');
  if (!c) return null;
  const wacrm = c.provider === 'wacrm';
  const set = (key) => (e) => setC({ ...c, [key]: e.target.value });
  const test = async () => {
    try {
      if (!(await save())) return;
      refreshMeta();
      const { data } = await api.post('/integrations/whatsapp/test');
      toast(`Connected to ${wacrm ? 'FOCAS CRM' : 'WATI'} — ${data.templates} approved template(s)`);
    } catch (e) {
      toast(e.message, 'error', 7000);
    }
  };
  return (
    <div className="settings-page">
      <h2 className="page-title">Messages</h2>
      <IntegrationCard icon={<MessageCircle size={40} />} color="#25d366" name={`WhatsApp (${wacrm ? 'FOCAS CRM' : 'WATI'})`} installed={c.enabled}
        desc="Chat with contacts on WhatsApp from the contact page, send approved templates from workflows, and log incoming messages." onDetails={() => {}} onToggle={async () => { await save({ enabled: false }); refreshMeta(); }} />
      <div className="card narrow-wide">
        <Toggle checked={c.enabled} onChange={(v) => setC({ ...c, enabled: v })} label="Enable WhatsApp" />
        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="form-row"><label>Send and receive through</label>
            <select value={wacrm ? 'wacrm' : 'wati'} onChange={set('provider')}><option value="wati">WATI</option><option value="wacrm">FOCAS CRM (our own)</option></select>
          </div>
          {wacrm ? (
            <>
              <div className="form-row"><label>FOCAS CRM address</label><input value={c.wacrmUrl || ''} placeholder="https://wa.focasedu.online" onChange={set('wacrmUrl')} /></div>
              <div className="form-row"><label>API key (from the workspace of this number, with the messages:send permission)</label><input type="password" autoComplete="new-password" value={c.wacrmApiKey || ''} onChange={set('wacrmApiKey')} /></div>
              <div className="form-row"><label>Webhook secret (shown there when you add the webhook below)</label><input type="password" autoComplete="new-password" value={c.wacrmWebhookSecret || ''} onChange={set('wacrmWebhookSecret')} /></div>
            </>
          ) : (
            <>
              <div className="form-row"><label>WATI API endpoint (WATI → API Docs, e.g. https://live-mt-server.wati.io/123456)</label><input value={c.apiEndpoint} onChange={set('apiEndpoint')} /></div>
              <div className="form-row"><label>Access token</label><input type="password" value={c.token} onChange={set('token')} /></div>
            </>
          )}
        </div>
        <Toggle checked={c.autoCreateContact} onChange={(v) => setC({ ...c, autoCreateContact: v })} label="Create a contact when a new number messages you" />
        <div className="row gap" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={async () => { await save(); refreshMeta(); }}>Save</button>
          <button className="btn" onClick={test}>Test connection</button>
        </div>
      </div>
      <div className="card narrow-wide">
        <h4>Incoming messages webhook</h4>
        <p className="muted small">{wacrm ? 'In the FOCAS CRM: add a webhook with the events message.received and message.status_updated, paste this URL, then copy its secret into the box above.' : 'In WATI: Webhooks → Add webhook → event “Message Received”, paste this URL.'}</p>
        <CopyField label="Webhook URL" value={c.webhookUrl} />
      </div>
    </div>
  );
}

// ---------------- Email ----------------
export function EmailSettings() {
  const { toast, refreshMeta, user } = useApp();
  const [c, setC, save] = useSetting('email');
  const [tab, setTab] = useState('config');
  if (!c) return null;
  return (
    <div className="settings-page">
      <div className="page-tabs">
        <a className={tab === 'config' ? 'on' : ''} onClick={() => setTab('config')}>Email Configuration</a>
        <a className={tab === 'mailbox' ? 'on' : ''} onClick={() => setTab('mailbox')}>Mailbox</a>
        <a className={tab === 'templates' ? 'on' : ''} onClick={() => setTab('templates')}>Email Templates</a>
      </div>
      {tab === 'mailbox' && <MyMailbox />}
      {tab === 'templates' ? <EmailTemplates /> : tab === 'mailbox' ? null : (
        <div className="card narrow-wide">
          <IntegrationCard icon={<Mail size={40} />} color="#1675c3" name="SMTP email" installed={c.enabled} desc="Send emails to contacts from the CRM, from workflows and for user invitations. Works with Gmail/Google Workspace (app password), Zoho Mail, Outlook, or any SMTP server." onDetails={() => {}} onToggle={async () => { await save({ enabled: false }); refreshMeta(); }} />
          <Toggle checked={c.enabled} onChange={(v) => setC({ ...c, enabled: v })} label="Enable email" />
          <div className="form-grid" style={{ marginTop: 12 }}>
            <div className="form-row"><label>SMTP host</label><input value={c.host} placeholder="smtp.gmail.com" onChange={(e) => setC({ ...c, host: e.target.value })} /></div>
            <div className="form-row"><label>Port</label><input type="number" value={c.port} onChange={(e) => setC({ ...c, port: e.target.value })} /></div>
            <div className="form-row"><label>Username</label><input value={c.user} onChange={(e) => setC({ ...c, user: e.target.value })} /></div>
            <div className="form-row"><label>Password / app password</label><input type="password" value={c.pass} onChange={(e) => setC({ ...c, pass: e.target.value })} /></div>
            <div className="form-row"><label>From name</label><input value={c.fromName} onChange={(e) => setC({ ...c, fromName: e.target.value })} /></div>
            <div className="form-row"><label>From email</label><input value={c.fromEmail} onChange={(e) => setC({ ...c, fromEmail: e.target.value })} /></div>
            <div className="form-row wide"><label>Signature</label><textarea rows={3} value={c.signature} onChange={(e) => setC({ ...c, signature: e.target.value })} /></div>
          </div>
          <label className="chk"><input type="checkbox" checked={!!c.secure} onChange={(e) => setC({ ...c, secure: e.target.checked })} /> Use SSL (port 465)</label>
          <div style={{ marginTop: 10 }}>
            <label className="chk"><input type="checkbox" checked={c.track !== false} disabled={!c.trackingAvailable} onChange={(e) => setC({ ...c, track: e.target.checked })} /> Track email opens and link clicks</label>
            {!c.trackingAvailable && <p className="muted small mbx-note">Email tracking is off because this CRM has no public address. Set PUBLIC_URL in the server's .env to the CRM's public HTTPS address to enable it.</p>}
          </div>
          <div className="row gap" style={{ marginTop: 14 }}>
            <button className="btn primary" onClick={async () => { await save(); refreshMeta(); }}>Save</button>
            <button className="btn" onClick={async () => { try { if (!(await save())) return; await api.post('/integrations/email/test', { to: user.email }); toast(`Test email sent to ${user.email}`); } catch (e) { toast(e.message, 'error', 7000); } }}>Send test email</button>
          </div>
        </div>
      )}
      {tab === 'config' && <BccDropbox />}
    </div>
  );
}

// ---------------- Mailbox sync ("Email in") ----------------
const fmtSync = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never');

function MailboxForm({ value, presets, dropbox, onSave, onSync, onRemove }) {
  const blank = { provider: 'gmail', ...presets?.gmail, username: '', password: '', address: '', enabled: true };
  const [f, setF] = useState(value ? { ...value, password: '' } : blank);
  const [busy, setBusy] = useState('');
  useEffect(() => { setF(value ? { ...value, password: '' } : { provider: 'gmail', ...presets?.gmail, username: '', password: '', address: '', enabled: true }); }, [value, presets]);
  const pickProvider = (p) => { const pr = presets?.[p] || {}; setF({ ...f, provider: p, host: pr.host ?? f.host, port: pr.port ?? f.port, secure: pr.secure ?? f.secure }); };
  const run = async (k, fn) => { setBusy(k); try { await fn(); } finally { setBusy(''); } };
  const needsAppPassword = ['gmail', 'outlook', 'zoho'].includes(f.provider);
  return (
    <>
      <div className="mbx-providers">
        {Object.entries(presets || {}).map(([k, p]) => (
          <button key={k} type="button" className={`mbx-provider ${f.provider === k ? 'on' : ''}`} onClick={() => pickProvider(k)}>{p.label}</button>
        ))}
      </div>
      {needsAppPassword && (
        <p className="mbx-hint small">
          {f.provider === 'gmail' && <>Gmail needs IMAP turned on and an <b>app password</b> (Google Account → Security → 2-Step Verification → App passwords). Your normal Google password will not work.</>}
          {f.provider === 'outlook' && <>Outlook / Microsoft 365 needs IMAP enabled for the mailbox and an <b>app password</b> (Microsoft account → Security → Advanced security options → App passwords).</>}
          {f.provider === 'zoho' && <>Zoho Mail needs IMAP access enabled (Settings → Mail Accounts → IMAP) and an <b>app-specific password</b> if two-factor authentication is on.</>}
        </p>
      )}
      <div className="form-grid">
        {dropbox && <div className="form-row wide"><label>Dropbox email address</label><input value={f.address || ''} placeholder="crm-dropbox@yourcompany.com" onChange={(e) => setF({ ...f, address: e.target.value })} /></div>}
        <div className="form-row"><label>IMAP host</label><input value={f.host || ''} placeholder="imap.example.com" onChange={(e) => setF({ ...f, host: e.target.value })} /></div>
        <div className="form-row"><label>Port</label><input type="number" value={f.port || 993} onChange={(e) => setF({ ...f, port: e.target.value })} /></div>
        <div className="form-row"><label>Username (email address)</label><input value={f.username || ''} autoComplete="off" onChange={(e) => setF({ ...f, username: e.target.value })} /></div>
        <div className="form-row"><label>App password</label><input type="password" autoComplete="new-password" value={f.password} placeholder={value?.hasPassword ? '•••••• (saved — leave blank to keep)' : ''} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
      </div>
      <label className="chk"><input type="checkbox" checked={f.secure !== false} onChange={(e) => setF({ ...f, secure: e.target.checked })} /> Use SSL/TLS</label>
      {value && <div style={{ marginTop: 8 }}><Toggle checked={f.enabled !== false} onChange={(v) => setF({ ...f, enabled: v })} label="Sync this mailbox" /></div>}
      {value && (
        <div className="mbx-status small">
          <span>Last synced: <b>{fmtSync(value.lastSyncAt)}</b></span>
          <span>Emails logged: <b>{value.synced || 0}</b></span>
          {value.lastError && <span className="error-text">{value.lastError}</span>}
        </div>
      )}
      <div className="row gap" style={{ marginTop: 14 }}>
        <button className="btn primary" disabled={!!busy} onClick={() => run('save', () => onSave(f))}>{value ? 'Save' : 'Connect'}</button>
        {value && <button className="btn" disabled={!!busy} onClick={() => run('sync', onSync)}><RefreshCw size={14} className={busy === 'sync' ? 'spin' : ''} /> {busy === 'sync' ? 'Syncing…' : 'Sync now'}</button>}
        {value && <button className="btn" disabled={!!busy} onClick={() => run('remove', onRemove)}>Disconnect</button>}
      </div>
    </>
  );
}

function useMailbox(path) {
  const { toast } = useApp();
  const [data, setData] = useState(null);
  const load = useCallback(async () => setData((await api.get(path)).data), [path]);
  useEffect(() => { load(); }, [load]);
  const onSave = async (f) => {
    try { const { data: mb } = await api.put(path, f); setData((d) => ({ ...d, mailbox: mb })); toast('Saved. Emails will sync every few minutes.'); } catch (e) { toast(e.message, 'error', 6000); }
  };
  const onSync = async () => {
    try { const { data: r } = await api.post(`${path}/sync`); setData((d) => ({ ...d, mailbox: r.mailbox || d.mailbox })); toast(r.busy ? 'A sync is already running' : `Sync complete · ${r.stored || 0} new email${r.stored === 1 ? '' : 's'} logged`); } catch (e) { toast(e.message, 'error', 7000); load(); }
  };
  const onRemove = async () => {
    if (!window.confirm('Disconnect this mailbox? Emails already logged on records are kept.')) return;
    await api.delete(path); toast('Mailbox disconnected'); load();
  };
  return { data, onSave, onSync, onRemove };
}

export function MyMailbox() {
  const { data, ...h } = useMailbox('/mailbox');
  if (!data) return null;
  return (
    <div className="card narrow-wide">
      <IntegrationCard icon={<Inbox size={40} />} color="#1675c3" name="Email in (mailbox sync)" installed={!!data.mailbox}
        desc="Connect your mailbox so emails you send to and receive from your contacts and companies appear on their Emails tab automatically. Only emails exchanged with existing contacts/companies are logged; other mail is ignored." onDetails={() => {}} onToggle={h.onRemove} />
      <MailboxForm value={data.mailbox} presets={data.presets} {...h} />
    </div>
  );
}

function BccDropbox() {
  const { data, ...h } = useMailbox('/mailbox/dropbox');
  if (!data) return null;
  const addr = data.mailbox?.address;
  return (
    <div className="card narrow-wide" style={{ marginTop: 16 }}>
      <h3 className="mbx-title">BCC Dropbox</h3>
      <p className="muted small">Add this address in BCC when you email a contact from any email client, and the email is logged on that contact's Emails tab. Use a mailbox your organization owns; the CRM reads it over IMAP.</p>
      {addr && <CopyField label="Your dropbox address" value={addr} />}
      <MailboxForm value={data.mailbox} presets={data.presets} dropbox {...h} />
    </div>
  );
}

export function EmailTemplates() {
  const { meta, toast } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => setList((await api.get('/email-templates')).data), []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (edit.id) await api.put(`/email-templates/${edit.id}`, edit);
    else await api.post('/email-templates', edit);
    toast('Template saved');
    setEdit(null);
    load();
  };
  return (
    <>
      <div className="row between toolbar-lite"><p className="muted">Reusable emails with merge fields like {'{{First_Name}}'}.</p><button className="btn primary pill" onClick={() => setEdit({ name: '', module: 'Contacts', subject: '', body: '' })}><Plus size={16} /> New Template</button></div>
      <table className="bigin-table">
        <thead><tr><th>Name</th><th>Module</th><th>Subject</th><th /></tr></thead>
        <tbody>
          {list.map((t) => (
            <tr key={t.id}><td><b>{t.name}</b></td><td>{meta.modules[t.module]?.plural}</td><td>{t.subject}</td>
              <td className="row gap end"><button className="icon-btn" onClick={() => setEdit({ ...t })}><Pencil size={14} /></button><button className="icon-btn" onClick={async () => { await api.delete(`/email-templates/${t.id}`); load(); }}><Trash2 size={14} /></button></td></tr>
          ))}
          {list.length === 0 && <tr><td colSpan={4} className="empty-row">No templates yet</td></tr>}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? 'Edit template' : 'New template'} onClose={() => setEdit(null)} width={720} footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-grid">
            <div className="form-row"><label>Name</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="form-row"><label>Module</label><select value={edit.module} onChange={(e) => setEdit({ ...edit, module: e.target.value })}>{['Contacts', 'Accounts', 'Pipelines'].map((m) => <option key={m} value={m}>{meta.modules[m].plural}</option>)}</select></div>
          </div>
          <div className="form-row"><label>Subject</label><input value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></div>
          <div className="form-row"><label>Body (plain text or HTML)</label><textarea rows={12} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
          <div className="muted small">Insert field: {meta.fields[edit.module].filter((f) => !['tags'].includes(f.type)).slice(0, 14).map((f) => (
            <button key={f.apiName} className="chip-btn" onClick={() => setEdit({ ...edit, body: `${edit.body}{{${f.apiName}}}` })}>{f.label}</button>
          ))}<button className="chip-btn" onClick={() => setEdit({ ...edit, body: `${edit.body}{{user.name}}` })}>Sender name</button></div>
        </Modal>
      )}
    </>
  );
}

// ---------------- Social: Ads (LeadChain) ----------------
const FbIg = () => <span className="fbig"><Facebook size={15} className="fb" /><Instagram size={12} className="ig" /></span>;
const dmy = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const dmyt = (d) => (d ? `${dmy(d)} ${new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : '-');

export function SocialSettings() {
  const [tab, setTab] = useState('chains');
  const [pages, setPages] = useState([]);
  const [chains, setChains] = useState([]);
  const loadPages = useCallback(async () => setPages((await api.get('/social/pages')).data), []);
  const loadChains = useCallback(async () => setChains((await api.get('/social/chains')).data), []);
  useEffect(() => { loadPages(); loadChains(); }, [loadPages, loadChains]);
  return (
    <div className="settings-page wide">
      <div className="page-tabs"><a className="on">Ads</a></div>
      <div className="lc-bar">
        <span className="lc-title">LeadChain</span>
        {[['chains', 'Chains'], ['integrations', 'Integrations'], ['users', 'Users']].map(([k, l]) => <a key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</a>)}
        <span className="grow" />
        <span className="muted small">{chains.reduce((n, c) => n + (c.leads || 0), 0)} leads synced</span>
      </div>
      {tab === 'chains' && <Chains chains={chains} pages={pages} reload={loadChains} goIntegrations={() => setTab('integrations')} />}
      {tab === 'integrations' && <Integrations pages={pages} reload={loadPages} />}
      {tab === 'users' && <ChainUsers />}
    </div>
  );
}

function Chains({ chains, pages, reload, goIntegrations }) {
  const { meta, toast } = useApp();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState(null);
  const list = chains.filter((c) => (filter === 'all' || (filter === 'active') === c.active) && (!q || `${c.name} ${c.formName}`.toLowerCase().includes(q.toLowerCase())));
  const org = meta.org?.companyName || 'CRM';
  return (
    <>
      <div className="row between toolbar-lite">
        <select className="lc-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All Chains ({chains.length})</option>
          <option value="active">Active Chains ({chains.filter((c) => c.active).length})</option>
          <option value="inactive">Inactive Chains ({chains.filter((c) => !c.active).length})</option>
        </select>
        <div className="row gap">
          <div className="input-icon"><input placeholder="Search chains" value={q} onChange={(e) => setQ(e.target.value)} /><Search size={15} /></div>
          <button className="btn blue" onClick={() => (pages.length ? setEdit({ name: '', module: 'Contacts', mapping: { full_name: 'Last_Name', phone_number: 'Phone', email: 'Email' }, tags: [], active: true }) : goIntegrations())}><Plus size={16} /> Create new chain</button>
        </div>
      </div>
      {pages.length === 0 && <p className="warn">Connect a Facebook page in <a className="link" onClick={goIntegrations}>Integrations</a> first.</p>}
      <div className="lc-table">
        <div className="lc-row head"><span>Created On</span><span>Chain Name</span><span>Source</span><span>Destination</span><span>Leads</span><span>Created By</span><span>Status</span><span>Recent Lead Date</span></div>
        {list.map((c) => (
          <div key={c.id} className="lc-row" onClick={() => setEdit({ ...c })}>
            <span>{dmyt(c.createdAt)}</span>
            <span className="lc-name" title={c.name}>{c.name}</span>
            <span className="lc-src"><FbIg /><span title={`${c.pageName} >> ${c.formName}`}>{c.pageName} &gt;&gt;<br />{c.formName || c.formId}</span></span>
            <span className="lc-src"><Triangle size={18} className="lc-crm" /><span>{org} &gt;&gt;<br />{meta.modules[c.module]?.plural || c.module}</span></span>
            <span>{c.leads || 0}</span>
            <span>{c.createdBy?.name}</span>
            <span onClick={(e) => e.stopPropagation()}>
              <span className={`switch ${c.active ? 'on' : ''}`} onClick={async () => { await api.put(`/social/chains/${c.id}`, { active: !c.active }); toast(c.active ? 'Chain deactivated' : 'Chain activated'); reload(); }}><span /></span>
              <div className="small">{c.active ? 'Active' : 'Inactive'}</div>
            </span>
            <span>{c.lastLeadAt ? dmyt(c.lastLeadAt) : '-'}</span>
          </div>
        ))}
        {list.length === 0 && <div className="empty">No chains yet</div>}
      </div>
      {edit && <ChainEditor chain={edit} pages={pages} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function ChainEditor({ chain, pages, onClose, onSaved }) {
  const { meta, toast } = useApp();
  const [c, setC] = useState({ pageId: pages[0]?.pageId, ...chain });
  const [forms, setForms] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!c.pageId) return;
    setForms(null);
    api.get(`/social/pages/${c.pageId}/forms`).then((r) => setForms(r.data)).catch((e) => { setForms([]); setErr(e.message); });
  }, [c.pageId]);
  const fields = meta.fields[c.module || 'Contacts'].filter((f) => !f.readOnly && ['text', 'email', 'phone', 'picklist', 'textarea', 'date', 'number', 'url'].includes(f.type));
  const mapping = Object.entries(c.mapping || {});
  const setMap = (entries) => setC({ ...c, mapping: Object.fromEntries(entries.filter(([k]) => k)) });
  const save = async () => {
    const page = pages.find((p) => p.pageId === c.pageId);
    const form = forms?.find((f) => f.id === c.formId);
    const body = { ...c, pageName: page?.name, formName: form?.name || c.formName, name: c.name || form?.name || 'New LeadChain' };
    try {
      if (c.id) await api.put(`/social/chains/${c.id}`, body);
      else await api.post('/social/chains', body);
      toast('Chain saved');
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const remove = async () => { if (window.confirm('Delete this chain? Leads already synced stay in the CRM.')) { await api.delete(`/social/chains/${c.id}`); onSaved(); } };
  return (
    <Modal title={c.id ? 'Edit chain' : 'Create new chain'} onClose={onClose} width={760}
      footer={<>{c.id && <button className="btn danger" style={{ marginRight: 'auto' }} onClick={remove}>Delete</button>}<button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <div className="form-row wide"><label>Chain name</label><input value={c.name} placeholder="e.g. Foundation Form x Contacts" onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
        <div className="form-row"><label>Source: Facebook page</label>
          <select value={c.pageId || ''} disabled={!!c.id} onChange={(e) => setC({ ...c, pageId: e.target.value, formId: '' })}>{pages.map((p) => <option key={p.pageId} value={p.pageId}>{p.name}</option>)}</select>
        </div>
        <div className="form-row"><label>Lead form</label>
          {forms === null ? <span className="muted small">Loading forms…</span> : forms.length ? (
            <select value={c.formId || ''} disabled={!!c.id} onChange={(e) => setC({ ...c, formId: e.target.value, name: c.name || forms.find((f) => f.id === e.target.value)?.name || '' })}>
              <option value="">Choose a form</option>
              {forms.map((f) => <option key={f.id} value={f.id}>{f.name}{f.status && f.status !== 'ACTIVE' ? ` (${f.status.toLowerCase()})` : ''}</option>)}
            </select>
          ) : <input placeholder="Form id" value={c.formId || ''} disabled={!!c.id} onChange={(e) => setC({ ...c, formId: e.target.value })} />}
          {err && <span className="small red">{err}</span>}
        </div>
        <div className="form-row"><label>Destination</label>
          <select value={c.module} onChange={(e) => setC({ ...c, module: e.target.value })}><option value="Contacts">{meta.modules.Contacts.plural}</option><option value="Accounts">{meta.modules.Accounts.plural}</option></select>
        </div>
        <div className="form-row"><label>Owner of new leads</label>
          <select value={c.ownerId || ''} onChange={(e) => setC({ ...c, ownerId: e.target.value })}><option value="">Default owner / assignment rules</option>{meta.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </div>
        <div className="form-row wide"><label>Tags</label><input value={(c.tags || []).join(', ')} placeholder="comma separated" onChange={(e) => setC({ ...c, tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></div>
      </div>
      <h4 className="sub">Field mapping</h4>
      <table className="simple-table">
        <thead><tr><th>Form question (key)</th><th>CRM field</th><th /></tr></thead>
        <tbody>
          {mapping.map(([k, v], i) => (
            <tr key={i}>
              <td><input value={k} onChange={(e) => setMap(mapping.map((m, j) => (j === i ? [e.target.value, m[1]] : m)))} /></td>
              <td><select value={v} onChange={(e) => setMap(mapping.map((m, j) => (j === i ? [m[0], e.target.value] : m)))}>{fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select></td>
              <td><button className="icon-btn" onClick={() => setMap(mapping.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn link" onClick={() => setC({ ...c, mapping: { ...c.mapping, [`question_${mapping.length + 1}`]: 'Description' } })}><Plus size={13} /> Add mapping</button>
      <p className="muted small">Answers that are not mapped are saved in a note on the record. Use the question keys shown in Meta's form editor (e.g. full_name, phone_number, email, or your custom question).</p>
      <label className="chk"><input type="checkbox" checked={c.active !== false} onChange={(e) => setC({ ...c, active: e.target.checked })} /> Active</label>
    </Modal>
  );
}

function Integrations({ pages, reload }) {
  const { meta, toast, refreshMeta } = useApp();
  const [c, setC, save] = useSetting('meta');
  const [token, setToken] = useState('');
  const [leadId, setLeadId] = useState('');
  const [busy, setBusy] = useState(false);
  if (!c) return null;
  const org = meta.org?.companyName || 'CRM';
  const connect = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/social/pages', { token });
      toast(data.subscribed ? `Connected ${data.name}` : `Connected ${data.name}, but lead subscription failed: ${data.error}`, data.subscribed ? 'success' : 'error', 8000);
      setToken('');
      reload();
    } catch (e) {
      toast(e.message, 'error', 8000);
    }
    setBusy(false);
  };
  return (
    <>
      <div className="lc-cards">
        <div className="lc-card">
          <div className="lc-card-top"><span className="lc-logo"><Triangle size={22} className="lc-crm" /></span><div><b>{org}</b><div className="muted small">This CRM</div></div></div>
          <div className="lc-card-sec">Number of chains connected - {pages.reduce((n, p) => n + p.chains, 0)}</div>
        </div>
        {pages.map((p) => (
          <div key={p.pageId} className="lc-card">
            <div className="lc-card-top"><span className="lc-logo"><Facebook size={22} className="fb" /></span><div><b>{p.name}</b><div className="muted small">PAGEID: {p.pageId}</div><div className="small">Added by {p.addedBy?.name}</div></div></div>
            <div className="lc-card-sec">{p.subscribed ? 'Receiving leads' : <span className="red">Not subscribed to leads{p.error ? `: ${p.error}` : ''}</span>}</div>
            <div className="lc-card-sec">Number of chains connected - {p.chains}</div>
            <button className="btn block" onClick={async () => { if (window.confirm(`Disconnect ${p.name}?`)) { await api.delete(`/social/pages/${p.pageId}`); reload(); } }}>Disconnect</button>
          </div>
        ))}
        <div className="lc-card add">
          <b>Connect a Facebook page</b>
          <p className="muted small">Paste a long-lived <b>Page access token</b> (permissions leads_retrieval, pages_manage_metadata, pages_show_list, pages_read_engagement). Instagram lead ads arrive through the linked Facebook page.</p>
          <input type="password" placeholder="Page access token" value={token} onChange={(e) => setToken(e.target.value)} />
          <button className="btn primary" style={{ marginTop: 8 }} disabled={!token || busy} onClick={connect}>{busy ? 'Connecting…' : 'Connect'}</button>
        </div>
      </div>

      <div className="card narrow-wide" style={{ marginTop: 18 }}>
        <h4>Webhook (one-time setup in Meta for Developers)</h4>
        <Toggle checked={c.enabled} onChange={(v) => setC({ ...c, enabled: v })} label="Receive Facebook & Instagram leads" />
        <ol className="steps small">
          <li>developers.facebook.com → your app → Webhooks → object <b>Page</b> → subscribe to <b>leadgen</b> with this callback URL and verify token.</li>
          <li>Paste the app's App Secret below so the CRM can verify that leads really come from Meta.</li>
        </ol>
        <CopyField label="Callback URL" value={c.webhookUrl} />
        <CopyField label="Verify token" value={c.verifyToken} />
        <div className="form-row"><label>App secret</label><input type="password" value={c.appSecret} onChange={(e) => setC({ ...c, appSecret: e.target.value })} /></div>
        <button className="btn primary" onClick={async () => { await save(); refreshMeta(); }}>Save</button>
      </div>

      <div className="card narrow-wide">
        <h4>Import a single lead</h4>
        <p className="muted small">Paste a lead id (Meta Leads Center or the Lead Ads Testing Tool) to pull it in now.</p>
        <div className="row gap"><input placeholder="Lead id" value={leadId} onChange={(e) => setLeadId(e.target.value)} />
          <button className="btn" disabled={!leadId} onClick={async () => { try { const { data } = await api.post('/integrations/meta/import', { leadgenId: leadId }); toast(data.recordId ? 'Lead imported' : 'Skipped: its chain is inactive'); setLeadId(''); } catch (e) { toast(e.message, 'error', 7000); } }}>Import</button></div>
      </div>
    </>
  );
}

function ChainUsers() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const { user } = useApp();
  useEffect(() => {
    Promise.all([api.get('/users'), api.get('/profiles'), api.get('/roles')]).then(([u, p, r]) => {
      const P = Object.fromEntries(p.data.map((x) => [x.id, x]));
      const R = Object.fromEntries(r.data.map((x) => [x.id, x]));
      setRows(u.data.filter((x) => x.status === 'active').map((x) => ({ ...x, profile: P[x.profileId], role: R[x.roleId] })));
    });
  }, []);
  if (!rows) return null;
  const list = rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row between toolbar-lite"><span className="muted small">Users whose profile has the Settings permission can manage LeadChain.</span>
        <div className="input-icon"><input placeholder="Enter user name" value={q} onChange={(e) => setQ(e.target.value)} /><Search size={15} /></div></div>
      <div className="lc-table users">
        <div className="lc-row head"><span>Full Name</span><span>Email Address</span><span>Profile</span><span>Role</span><span>User Status</span></div>
        {list.map((r) => {
          const can = r.profile?.superAdmin || r.profile?.permissions?.settings;
          return (
            <div key={r.id} className="lc-row">
              <b>{r.name}</b><a className="link" href={`mailto:${r.email}`}>{r.email}</a><span>{r.profile?.name}</span><span>{r.role?.name || '-'}</span>
              <span>{r.id === user.id ? 'Current account' : can ? 'Active' : 'InActive'}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------------- Signals (notifications) ----------------
const SIGNALS = [
  ['ownerAssigned', 'A record is assigned to me'], ['taskDue', 'My tasks are due / events are starting'], ['missedCall', 'Missed calls (TeleCMI)'],
  ['incomingCall', 'Incoming call pop-up (TeleCMI)'], ['whatsappIn', 'New WhatsApp message'], ['formSubmission', 'New web form submission'], ['metaLead', 'New Facebook / Instagram lead'],
];
export function SignalsSettings() {
  const [c, setC, save] = useSetting('signals');
  if (!c) return null;
  return (
    <div className="settings-page">
      <h2 className="page-title">Signals</h2>
      <p className="muted">Real-time notifications shown in the bell menu and as pop-ups for everyone in the organization.</p>
      <div className="card narrow-wide">
        {SIGNALS.map(([k, l]) => <Toggle key={k} checked={c[k] !== false} onChange={(v) => setC({ ...c, [k]: v })} label={l} />)}
        <button className="btn primary" style={{ marginTop: 12 }} onClick={() => save()}>Save</button>
      </div>
    </div>
  );
}
