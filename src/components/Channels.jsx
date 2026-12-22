import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, FileText, RefreshCw, ArrowDownLeft, ArrowUpRight, Eye, MousePointerClick } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { Empty, Modal } from './common';
import { fmtDateTime } from '../utils/format';

export function EmailCompose({ module, record, onClose, onSent }) {
  const { toast, meta } = useApp();
  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState({ to: record.Email || '', cc: '', subject: '', body: '', templateId: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/email-templates', { params: { module } }).then((r) => setTemplates(r.data)); }, [module]);
  const pick = (id) => {
    const t = templates.find((x) => x.id === id);
    setForm((f) => ({ ...f, templateId: id, subject: t?.subject || f.subject, body: t?.body || f.body }));
  };
  const send = async () => {
    setBusy(true);
    try {
      await api.post(`/records/${module}/${record.id}/email`, form);
      toast('Email sent');
      onSent?.();
      onClose();
    } catch (e) {
      toast(e.message, 'error', 6000);
    }
    setBusy(false);
  };
  return (
    <Modal title="Send Email" onClose={onClose} width={720}
      footer={<><span className="muted small grow">Merge fields like {'{{First_Name}}'}, {'{{Owner.name}}'}, {'{{user.name}}'} are filled in when sent.</span>
        <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !meta.channels?.email} onClick={send}><Send size={14} /> Send</button></>}>
      {!meta.channels?.email && <p className="warn">Email is not set up yet. An admin can configure it in Settings → Channels → Email.</p>}
      <div className="form-row"><label>Template</label>
        <select value={form.templateId} onChange={(e) => pick(e.target.value)}><option value="">— No template —</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </div>
      <div className="form-grid">
        <div className="form-row"><label>To</label><input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></div>
        <div className="form-row"><label>Cc</label><input value={form.cc} onChange={(e) => setForm({ ...form, cc: e.target.value })} /></div>
      </div>
      <div className="form-row"><label>Subject</label><input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
      <div className="form-row"><label>Message</label><textarea rows={10} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
    </Modal>
  );
}

export function EmailsPanel({ module, record, reloadKey, onCompose }) {
  const [list, setList] = useState(null);
  useEffect(() => { api.get(`/records/${module}/${record.id}/emails`).then((r) => setList(r.data)); }, [module, record.id, reloadKey]);
  if (!list) return null;
  return (
    <>
      <div className="row end"><button className="btn sm primary" onClick={onCompose}><Send size={13} /> Send Email</button></div>
      {list.length === 0 && <Empty title="No emails yet" />}
      {list.map((m) => {
        const incoming = m.direction === 'in';
        const status = m.clickCount ? 'clicked' : m.openCount && m.status === 'sent' ? 'opened' : m.status;
        return (
          <div key={m.id} className={`mail ${incoming ? 'mail-in' : ''}`}>
            <div className="row between">
              <span className="row gap mail-subj">
                <span className={`mail-dir ${incoming ? 'in' : 'out'}`} title={incoming ? 'Incoming' : 'Outgoing'}>{incoming ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}</span>
                <b>{m.subject}</b>
              </span>
              <span className="row gap">
                {m.openCount > 0 && <span className="mail-track" title={`First opened ${fmtDateTime(m.firstOpenedAt)} · last opened ${fmtDateTime(m.lastOpenedAt)}`}><Eye size={13} /> Opened{m.openCount > 1 ? ` (${m.openCount})` : ''}</span>}
                {m.clickCount > 0 && <span className="mail-track" title={`Last clicked ${fmtDateTime(m.lastClickedAt)}${m.clicks?.length ? `\n${[...new Set(m.clicks.map((c) => c.url))].join('\n')}` : ''}`}><MousePointerClick size={13} /> Clicked{m.clickCount > 1 ? ` (${m.clickCount})` : ''}</span>}
                <span className={`pill mail-st-${status}`}>{{ sent: 'Sent', received: 'Received', failed: 'Failed', bounced: 'Bounced', opened: 'Opened', clicked: 'Clicked' }[status] || status}</span>
              </span>
            </div>
            <div className="muted small">
              {incoming ? <>From {m.from}{m.to ? ` · To ${m.to}` : ''}</> : <>To {m.to}{m.cc ? `, cc ${m.cc}` : ''}</>}
              {' · '}{m.user?.name || m.workflow || m.from}{m.source === 'bcc' ? ' · via BCC dropbox' : m.source === 'mailbox' ? ' · synced from mailbox' : ''} · {fmtDateTime(m.at)}
              {!incoming && m.status === 'sent' && m.source === 'crm' && !m.tracked && <span title="Open/click tracking was off when this email was sent"> · not tracked</span>}
            </div>
            {m.error && <div className="error-text small">{m.error}</div>}
            <div className="mail-body" dangerouslySetInnerHTML={{ __html: m.body }} />
          </div>
        );
      })}
    </>
  );
}

export function WhatsAppPanel({ module, record }) {
  const { toast, meta, onLive } = useApp();
  const [msgs, setMsgs] = useState(null);
  const [text, setText] = useState('');
  const [templates, setTemplates] = useState(null);
  const [tpl, setTpl] = useState(null);
  const [params, setParams] = useState({});
  const [busy, setBusy] = useState(false);
  const endRef = useRef();
  const load = useCallback(async () => setMsgs((await api.get(`/records/${module}/${record.id}/messages`)).data), [module, record.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => onLive((kind, d) => kind === 'whatsapp' && d.recordId === record.id && load()), [onLive, record.id, load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }); }, [msgs]);

  if (!meta.channels?.whatsapp) return <Empty title="WhatsApp is not connected">An admin can connect WATI in Settings → Channels → Messages.</Empty>;

  const loadTemplates = async () => {
    try {
      setTemplates((await api.get('/integrations/whatsapp/templates')).data);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const send = async () => {
    setBusy(true);
    try {
      if (tpl) {
        await api.post(`/records/${module}/${record.id}/whatsapp`, { templateName: tpl.name, parameters: tpl.params.map((name) => ({ name, value: params[name] || '' })) });
        setTpl(null);
        setParams({});
      } else {
        if (!text.trim()) return setBusy(false);
        await api.post(`/records/${module}/${record.id}/whatsapp`, { text });
        setText('');
      }
      load();
    } catch (e) {
      toast(e.message, 'error', 7000);
      load();
    }
    setBusy(false);
  };

  return (
    <div className="wa">
      <div className="wa-thread">
        {msgs?.length === 0 && <div className="muted center">No WhatsApp messages with {record.Mobile || record.Phone || 'this record'} yet</div>}
        {msgs?.map((m) => (
          <div key={m.id} className={`wa-msg ${m.direction}`}>
            <div className="wa-bubble">
              {m.templateName && <div className="small muted"><FileText size={11} /> Template: {m.templateName}</div>}
              <div className="wa-text">{m.templateName ? '' : m.text}</div>
              {m.mediaUrl && <a className="link small" href={m.mediaUrl} target="_blank" rel="noreferrer">Open attachment</a>}
              <div className="wa-meta">{m.direction === 'out' ? m.user?.name || 'Automation' : m.senderName} · {fmtDateTime(m.at)} {m.status === 'failed' && <span className="red">· failed: {m.error}</span>}</div>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {tpl ? (
        <div className="wa-tpl card">
          <div className="row between"><b>Template: {tpl.name}</b><button className="btn link" onClick={() => setTpl(null)}>Cancel</button></div>
          <div className="small muted pre">{tpl.body}</div>
          {tpl.params.map((p) => (
            <div key={p} className="form-row"><label>{`{{${p}}}`}</label><input value={params[p] || ''} onChange={(e) => setParams({ ...params, [p]: e.target.value })} /></div>
          ))}
          <button className="btn primary" disabled={busy} onClick={send}><Send size={14} /> Send template</button>
        </div>
      ) : (
        <div className="wa-compose">
          <textarea rows={2} placeholder="Type a message (works within 24h of the customer's last message)" value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <div className="col gap">
            <button className="btn primary" disabled={busy || !text.trim()} onClick={send}><Send size={14} /></button>
            <select className="tpl-select" value="" onFocus={() => !templates && loadTemplates()} onChange={(e) => { const t = templates?.find((x) => x.name === e.target.value); if (t) setTpl(t); }}>
              <option value="">Template…</option>
              {(templates || []).map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
          </div>
          <button className="icon-btn" title="Refresh" onClick={load}><RefreshCw size={14} /></button>
        </div>
      )}
    </div>
  );
}
