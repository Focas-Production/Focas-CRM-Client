// Bigin-style activity views: the Activities tab of a record, and the detail page of a task / event / call.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpRight, ArrowDownLeft, TrendingUp, Plus, ChevronDown, Flag, CheckCircle2, Pencil, MoreVertical, Trash2, Phone, Upload, ChevronUp, Download,
} from 'lucide-react';
import { api, downloadUrl } from '../api';
import { MODULE_TO_SLUG, useApp } from '../store/AppContext';
import FieldInput from './FieldInput';
import { Dropdown } from './common';
import { displayValue, fmtDate } from '../utils/format';

const pad = (n) => String(n).padStart(2, '0');
const dt = (v) => {
  if (!v) return '';
  const d = new Date(v);
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
};
const dtComma = (v) => (v ? dt(v).replace(' ', ', ') : '');
const modTime = (v) => {
  if (!v) return '';
  const d = new Date(v);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
};
const shortWhen = (v) => {
  if (!v) return '';
  const d = new Date(v);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}, ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
};
const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
export const UserChip = ({ name }) => (name ? <span className="user-chip"><span className="uc-av">{initials(name)}</span>{name}</span> : null);

// Bigin keeps internal call statuses ("Attended Dialled", "Scheduled Unattended"...) and shows three
export const callStatus = (c) => (/^Scheduled/.test(c.Call_Status || '') ? 'Scheduled' : c.Call_Status === 'Overdue' ? 'Overdue' : 'Completed');
export const callDone = (c) => c.Call_Type === 'Outbound' && callStatus(c) === 'Completed';
export const durationText = (c) => {
  let s = Number(c.Call_Duration_in_seconds);
  if (!Number.isFinite(s) || (!s && c.Call_Duration)) {
    const [m, sec] = String(c.Call_Duration || '').split(':').map(Number);
    s = (m || 0) * 60 + (sec || 0);
  }
  if (!s) return c.Call_Duration ? '0 secs' : '';
  const m = Math.floor(s / 60);
  return m ? `${m} min${m > 1 ? 's' : ''}${s % 60 ? ` ${s % 60} secs` : ''}` : `${s} secs`;
};
const who = (a) => a.Who_Id?.name || a.Related_To?.name || '';

function CallDir({ c }) {
  if (c.Call_Type === 'Inbound') return <ArrowDownLeft size={14} className="dir in" />;
  if (c.Call_Type === 'Missed') return <TrendingUp size={14} className="dir missed" />;
  return <ArrowUpRight size={14} className="dir out" />;
}

// Bigin row hover actions: a pencil (edit) and a ⋮ menu
export function RowActions({ onEdit, items = [] }) {
  return (
    <td className="row-acts" onClick={(e) => e.stopPropagation()}>
      <span className="ra-wrap">
        {onEdit && <button className="ra-btn" title="Edit" onClick={onEdit}><Pencil size={15} /></button>}
        {items.length > 0 && (
          <Dropdown align="right" trigger={<button className="ra-btn" title="More"><MoreVertical size={16} /></button>}>
            {items.map(([label, Icon, fn, danger]) => <div key={label} className={`dd-item${danger ? ' danger' : ''}`} data-close onClick={fn}><Icon size={15} /> {label}</div>)}
          </Dropdown>
        )}
      </span>
    </td>
  );
}

const VIEWS = {
  tasks: [['all', 'All Tasks'], ['open', 'Open Tasks'], ['closed', 'Closed Tasks']],
  events: [['all', 'All Events'], ['upcoming', 'Upcoming Events'], ['past', 'Past Events']],
  calls: [['all', 'All Calls'], ['scheduled', 'Scheduled Calls'], ['completed', 'Completed Calls']],
};

export function ActivitiesTab({ rel, onNew, onEdit, onDelete }) {
  const [tab, setTab] = useState(rel.tasks.length ? 'tasks' : rel.calls.length ? 'calls' : rel.events.length ? 'events' : 'tasks');
  const [view, setView] = useState('all');
  const now = Date.now();
  const pick = (k) => { setTab(k); setView('all'); };
  let rows = rel[tab];
  if (tab === 'tasks' && view !== 'all') rows = rows.filter((t) => (view === 'closed') === (t.Status === 'Completed'));
  if (tab === 'events' && view !== 'all') rows = rows.filter((e) => (view === 'past') === (new Date(e.End_DateTime || e.Start_DateTime) < now));
  if (tab === 'calls' && view !== 'all') rows = rows.filter((c) => (view === 'scheduled') === (callStatus(c) !== 'Completed'));
  const n = (k) => rel[k].length;
  return (
    <div className="deals-tab bigin-card acts-tab">
      <div className="row between">
        <div className="seg-pills">
          {[['tasks', 'Tasks'], ['events', 'Events'], ['calls', 'Calls']].map(([k, l]) => (
            <a key={k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>{l}{n(k) > 0 && <span className="pill-n">{n(k)}</span>}</a>
          ))}
        </div>
        <div className="row gap">
          <button className="btn outline-green round" onClick={() => onNew('Tasks')}><Plus size={14} /> Task</button>
          <button className="btn outline-green round" onClick={() => onNew('Events')}><Plus size={14} /> Event</button>
          <button className="btn outline-green round" onClick={() => onNew('Calls')}><Plus size={14} /> Call</button>
        </div>
      </div>
      <Dropdown trigger={<button className="records-kind" style={{ marginTop: 18 }}>{VIEWS[tab].find((v) => v[0] === view)[1]} <ChevronDown size={14} /></button>}>
        {VIEWS[tab].map(([k, l]) => <div key={k} className={`dd-item${k === view ? ' sel' : ''}`} data-close onClick={() => setView(k)}>{l}</div>)}
      </Dropdown>
      <div className="acts-scroll">
        {tab === 'tasks' && (
          <table className="bigin-table deals-table">
            <thead><tr><th>Task Name</th><th>Task Category</th><th>Due Date</th><th>Status</th><th>Task Owner</th><th>Priority</th><th className="ra-th" /></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td><Link className="deal-name" to={`/tasks/${t.id}`}>{t.Subject}</Link></td>
                  <td>{t.Task_Category}</td><td>{fmtDate(t.Due_Date)}</td><td>{t.Status}</td><td><UserChip name={t.Owner?.name} /></td><td>{t.Priority}</td>
                  <RowActions onEdit={() => onEdit('Tasks', t)} items={[['Delete', Trash2, () => onDelete('Tasks', t)]]} />
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="empty-row">This record doesn't have any tasks.</td></tr>}
            </tbody>
          </table>
        )}
        {tab === 'events' && (
          <table className="bigin-table deals-table">
            <thead><tr><th>Title</th><th>From</th><th>To</th><th>Host</th><th>Location</th><th className="ra-th" /></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}><td><Link className="deal-name" to={`/events/${e.id}`}>{e.Event_Title}</Link></td><td>{dt(e.Start_DateTime)}</td><td>{dt(e.End_DateTime)}</td><td><UserChip name={e.Owner?.name} /></td><td>{e.Venue}</td><RowActions onEdit={() => onEdit('Events', e)} items={[['Delete', Trash2, () => onDelete('Events', e)]]} /></tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="empty-row">This record doesn't have any events.</td></tr>}
            </tbody>
          </table>
        )}
        {tab === 'calls' && (
          <table className="bigin-table deals-table">
            <thead><tr><th>To/From</th><th>Call Type</th><th>Call Start Time</th><th>Modified Time</th><th>Call Owner</th><th>Call Duration</th><th>Description</th><th className="ra-th" /></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="nowrap"><CallDir c={c} /> <Link className={`deal-name${callDone(c) ? ' done' : ''}`} to={`/calls/${c.id}`}>{who(c) || c.Subject}</Link></td>
                  <td>{c.Call_Type}</td><td className="nowrap">{dt(c.Call_Start_Time)}</td><td className="nowrap">{modTime(c.Modified_Time)}</td>
                  <td><UserChip name={c.Owner?.name} /></td><td>{c.Call_Duration || '00:00'}</td><td className="ellip">{c.Description}</td>
                  <RowActions onEdit={() => onEdit('Calls', c)} items={[['Delete', Trash2, () => onDelete('Calls', c)]]} />
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={8} className="empty-row">This record doesn't have any calls.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// One "label  value" line that can be edited in place (Bigin: hover → pencil)
function Line({ label, field, record, module, onSaved, children }) {
  const { can, toast } = useApp();
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(null);
  const editable = field && !field.readOnly && can(module, 'edit');
  const save = async () => {
    try {
      const { data } = await api.patch(`/records/${module}/${record.id}`, { [field.apiName]: val });
      onSaved(data);
      setEdit(false);
    } catch (e) { toast(e.message, 'error'); }
  };
  const v = children ?? (field ? displayValue(field, record[field.apiName]) : '');
  return (
    <div className="ad-line">
      <div className="ad-l">{label}</div>
      {edit ? (
        <div className="df-edit">
          <FieldInput field={field} value={val} values={record} module={module} onChange={setVal} />
          <button className="btn sm" onClick={() => setEdit(false)}>✕</button>
          <button className="btn sm primary" onClick={save}>✓</button>
        </div>
      ) : (
        <div className={`ad-v${editable ? ' ed' : ''}`} onClick={() => editable && (setVal(record[field.apiName]), setEdit(true))}>
          {v === '' || v == null ? '--' : v}
          {editable && <Pencil size={12} className="df-pen" />}
        </div>
      )}
    </div>
  );
}

function NotesBox({ module, id, notes, parentNotes, parent, onChange }) {
  const [text, setText] = useState('');
  const add = async () => {
    if (!text.trim()) return;
    await api.post(`/records/${module}/${id}/notes`, { content: text });
    setText('');
    onChange();
  };
  const all = [...notes.map((n) => ({ ...n, on: null })), ...(parentNotes || []).map((n) => ({ ...n, on: parent }))].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const singular = { Contacts: 'Contact', Accounts: 'Company', Pipelines: 'Pipeline' };
  return (
    <>
      <h4 className="ad-h">Notes</h4>
      <div className="ad-note-box">
        <input placeholder="What's this note about?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        {text && <div className="row end gap" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => setText('')}>Cancel</button><button className="btn sm primary" onClick={add}>Save</button></div>}
      </div>
      {all.map((n) => (
        <div key={n.id} className="ad-note">
          <span className="ad-av">{(n.owner?.name || '?')[0].toUpperCase()}</span>
          <div>
            <div><b>{n.owner?.name}</b> <span className="muted small">• {shortWhen(n.createdAt)}</span></div>
            <div className="ad-note-c">{n.content}</div>
            {n.on && <div className="muted small">{singular[n.on.module] || n.on.module} - {n.on.Full_Name || n.on.Account_Name || n.on.Deal_Name}</div>}
          </div>
        </div>
      ))}
    </>
  );
}

function FilesBox({ module, id, files, onChange }) {
  const { toast } = useApp();
  const up = async (list) => {
    for (const f of list) {
      try { await api.post(`/records/${module}/${id}/files`, f, { params: { name: f.name, mime: f.type || undefined }, headers: { 'Content-Type': 'application/octet-stream' } }); } catch (e) { toast(e.message, 'error'); }
    }
    onChange();
  };
  return (
    <>
      <h4 className="ad-h">Files</h4>
      <label className="ad-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); up([...e.dataTransfer.files]); }}>
        <Upload size={16} /> Drag a file here or <span className="link">Browse</span> for a file to upload
        <input type="file" multiple hidden onChange={(e) => { up([...e.target.files]); e.target.value = ''; }} />
      </label>
      {files.length === 0 ? <div className="ad-empty">This record doesn't have any Files.</div> : files.map((f) => (
        <div key={f.id} className="ad-file"><a className="link" href={downloadUrl(`/files/${f.id}`, { inline: 1 })} target="_blank" rel="noreferrer">{f.name}</a><a href={downloadUrl(`/files/${f.id}`)}><Download size={14} /></a></div>
      ))}
    </>
  );
}

// Detail page of a task, event or call (Bigin layout: details on the left, the related record on the right)
function Recording({ id }) {
  const [err, setErr] = useState('');
  const src = downloadUrl(`/integrations/telecmi/recording/${id}`);
  const onError = async () => {
    const r = await fetch(src).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setErr(j.error || 'Recording could not be loaded');
  };
  return <>
    <audio className="ad-audio" controls preload="metadata" src={src} onError={onError} />
    {err && <div className="ad-rec-err">{err}</div>}
  </>;
}

export function ActivityDetail({ module, rec, rel, setRec, reload, onEdit }) {
  const { meta, can, toast, dial } = useApp();
  const nav = useNavigate();
  const [showMore, setShowMore] = useState(true);
  const fm = Object.fromEntries(meta.fields[module].map((f) => [f.apiName, f]));
  const p = rel.parent;
  const done = module === 'Tasks' ? rec.Status === 'Completed' : module === 'Calls' ? callDone(rec) : rec.End_DateTime && new Date(rec.End_DateTime) < new Date();
  const title = module === 'Tasks' ? rec.Subject : module === 'Events' ? rec.Event_Title : who(rec) || rec.Subject;
  const L = (label, k, children) => <Line key={k} label={label} field={fm[k]} record={rec} module={module} onSaved={setRec}>{children}</Line>;
  const toggleDone = async () => {
    if (module !== 'Tasks') return;
    const { data } = await api.patch(`/records/Tasks/${rec.id}`, { Status: done ? 'In Progress' : 'Completed' });
    setRec(data);
    toast(done ? 'Task reopened' : 'Task completed');
  };
  const del = async () => {
    if (!window.confirm('Delete this record?')) return;
    await api.delete(`/records/${module}/${rec.id}`);
    nav(-1);
  };
  const lastMod = `${rec.Modified_By?.name || rec.Created_By?.name || ''} on ${shortWhen(rec.Modified_Time || rec.Created_Time)}`;
  const ct = rec.Call_Type;
  const dir = ct === 'Inbound' ? 'Incoming' : 'Outgoing';
  const phone = p?.Mobile || p?.Phone;

  return (
    <div className="detail-page bigin act-detail">
      <div className="detail-head">
        <button className="icon-btn" title="Back" onClick={() => nav(-1)}><ArrowLeft size={20} /></button>
        <div className="dh-title">
          <div className="row gap"><h2 className={done && module !== 'Events' ? 'struck' : ''}>{title}</h2><span className="follow-btn">Follow</span></div>
          <div className="dh-owner">👑 {rec.Owner?.name}</div>
        </div>
        <div className="dh-actions">
          {module !== 'Events' && (done
            ? <button className="done-btn" onClick={toggleDone}><CheckCircle2 size={17} /> Completed</button>
            : module === 'Tasks' && <button className="done-btn todo" onClick={toggleDone}><CheckCircle2 size={17} /> Mark as Completed</button>)}
          {can(module, 'edit') && <button className="round-btn green" title="Edit" onClick={onEdit}><Pencil size={15} /></button>}
          <Dropdown align="right" trigger={<button className="round-btn"><MoreVertical size={16} /></button>}>
            {can(module, 'delete') && <div className="dd-item danger" data-close onClick={del}><Trash2 size={14} /> Delete</div>}
          </Dropdown>
        </div>
      </div>
      <div className="ad-body">
        <div className="ad-main">
          {module === 'Tasks' && <>
            <h4 className="ad-h first">Task Details</h4>
            {L('Due Date', 'Due_Date')}
            {L('Priority', 'Priority', rec.Priority ? <span className="prio">{['High', 'Highest'].includes(rec.Priority) && <Flag size={13} className="flag" />}{rec.Priority}</span> : '')}
            {L('Status', 'Status')}
            {L('Reminder', 'Remind_At')}
            {L('Description', 'Description')}
            <Line label="Last Modified">{lastMod}</Line>
          </>}
          {module === 'Events' && <>
            <h4 className="ad-h first">Event Details</h4>
            {L('From', 'Start_DateTime', dtComma(rec.Start_DateTime))}
            {L('To', 'End_DateTime', dtComma(rec.End_DateTime))}
            {L('Host', 'Owner')}
            {L('Location', 'Venue')}
            {L('Participants', 'Participants', Array.isArray(rec.Participants) ? rec.Participants.join(', ') : '')}
            {L('Reminder', 'Remind_At')}
            {L('Description', 'Description')}
            <Line label="Last Modified">{lastMod}</Line>
          </>}
          {module === 'Calls' && <>
            <h4 className="ad-h first">Call Details</h4>
            <Line label={ct === 'Outbound' ? 'Call To' : 'Call From'}>{phone || rec.Dialled_Number || rec.Caller_Number ? <>{rec.Dialled_Number || rec.Caller_Number || phone} <span className="muted">(Phone)</span></> : ''}</Line>
            {L('Call Start Time', 'Call_Start_Time', dtComma(rec.Call_Start_Time))}
            {L('Call Duration', 'Call_Duration', durationText(rec))}
            {L('Call Type', 'Call_Type')}
            {ct === 'Outbound' && <Line label="Outgoing Call Status">{callStatus(rec)}</Line>}
            <Line label="Telephony External ID">{rec.Telephony_External_ID__s || rec.Telecmi_Id || ''}</Line>
            <Line label="Last Modified">{lastMod}</Line>
            {ct !== 'Missed' && <>
              <h4 className="ad-h">Purpose Of {dir} Call</h4>
              {L('Call Purpose', 'Call_Purpose')}
              {L('Call Agenda', 'Call_Agenda')}
              <h4 className="ad-h">Outcome Of {dir} Call</h4>
              {L('Call Result', 'Call_Result')}
              {L('Description', 'Description')}
            </>}
            {ct === 'Missed' && <>{L('Description', 'Description')}</>}
          </>}

          <h4 className="ad-h">Tags</h4>
          <div className="ad-tags">{(rec.Tag || []).map((t) => <span key={t.name} className="tag-chip">{t.name}</span>)}<span className="plus-tag">+ Tag</span></div>

          {module === 'Tasks' && fm.Task_Category && <>
            <h4 className="ad-h">Other Info</h4>
            {L('Task Category', 'Task_Category')}
          </>}

          {module === 'Calls' && (rec.Voice_Recording__s || rec.Recording_File) && <>
            <h4 className="ad-h">Voice Recording</h4>
            <Recording id={rec.id} />
          </>}

          <NotesBox module={module} id={rec.id} notes={rel.notes} parentNotes={rel.parentNotes} parent={p} onChange={reload} />
          <FilesBox module={module} id={rec.id} files={rel.files || []} onChange={reload} />
        </div>

        <aside className="ad-side">
          {p ? <>
            <div className="ad-parent">
              <span className="ad-pav">{(p.Full_Name || p.Account_Name || p.Deal_Name || '?')[0].toUpperCase()}</span>
              <Link className="ad-pname" to={`/${MODULE_TO_SLUG[p.module]}/${p.id}`}>{p.Full_Name || p.Account_Name || p.Deal_Name}</Link>
            </div>
            {phone && <div className="ad-phone" onClick={() => dial(phone, { id: p.id, module: p.module })}><Phone size={15} /> {phone}</div>}
            {showMore && rel.parentDeals?.length > 0 && <>
              <h4 className="ad-h">Pipeline Summary</h4>
              {rel.parentDeals.map((d) => (
                <div key={d.id} className="ad-deal">
                  <div><Link className="deal-name" to={`/pipelines/${d.id}`}>{d.Deal_Name}</Link>{d.Amount ? <b> • ₹{Number(d.Amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</b> : null}</div>
                  <div className="muted small">{d.Stage}</div>
                </div>
              ))}
            </>}
            <button className="ad-toggle" onClick={() => setShowMore(!showMore)}>{showMore ? <>Hide Details <ChevronUp size={15} /></> : <>View Details <ChevronDown size={15} /></>}</button>
          </> : <div className="muted">Not related to any record</div>}
        </aside>
      </div>
    </div>
  );
}

