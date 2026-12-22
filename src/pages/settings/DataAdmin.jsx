import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Upload, Filter as FilterIcon, X } from 'lucide-react';
import { api, downloadUrl } from '../../api';
import { useApp, MODULE_TO_SLUG } from '../../store/AppContext';
import { confirmAsk, Modal, Avatar } from '../../components/common';
import ImportWizard from '../../components/ImportWizard';
import TagsSettings from './TagsSettings';
import MigrationSettings from './MigrationSettings';
import { fmtDateTime } from '../../utils/format';

const MODS = ['Contacts', 'Accounts', 'Pipelines', 'Products', 'Tasks', 'Events', 'Calls'];
const when = fmtDateTime;
const size = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b > 1024 ? `${Math.round(b / 1024)} KB` : `${b || 0} B`);
const By = ({ u, at }) => <span className="row gap" style={{ gap: 8 }}><Avatar name={u?.name || '?'} size={22} /> {when(at)}</span>;

export default function DataAdmin() {
  const tabs = [['import', 'Import'], ['export', 'Export'], ['data-backup', 'Data Backup'], ['recycle-bin', 'Recycle Bin'], ['audit-log', 'Audit Log'], ['storage', 'Storage'], ['tags', 'Tags'], ['migrate', 'Migrate from Bigin']];
  return (
    <div className="settings-page">
      <div className="page-tabs">
        {tabs.map(([k, l]) => <NavLink key={k} to={k} className={({ isActive }) => (isActive ? 'on' : '')}>{l}</NavLink>)}
      </div>
      <Routes>
        <Route index element={<Navigate to="import" replace />} />
        <Route path="import" element={<ImportTab />} />
        <Route path="export" element={<ExportTab />} />
        <Route path="data-backup" element={<BackupTab />} />
        <Route path="recycle-bin" element={<RecycleBinTab />} />
        <Route path="audit-log" element={<AuditTab />} />
        <Route path="storage" element={<StorageTab />} />
        <Route path="tags" element={<TagsSettings />} />
        <Route path="migrate" element={<MigrationSettings />} />
      </Routes>
    </div>
  );
}

function ImportTab() {
  const { meta, refreshMeta } = useApp();
  const [mod, setMod] = useState(null);
  const [jobs, setJobs] = useState([]);
  const load = useCallback(() => api.get('/data-jobs', { params: { kind: 'import' } }).then((r) => setJobs(r.data)), []);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <h4 className="da-h">Import from file</h4>
      <p className="muted small">Import records from a CSV or Excel file. Columns are matched to fields automatically and duplicates can be skipped or updated.</p>
      <div className="import-cards">
        {MODS.map((m) => <button key={m} className="import-card" onClick={() => setMod(m)}><Upload size={22} /><span>{meta.modules[m]?.plural || m}</span></button>)}
      </div>
      <h4 className="da-h" style={{ marginTop: 28 }}>Import History</h4>
      {jobs.length ? (
        <table className="bigin-table">
          <thead><tr><th>Module</th><th>File</th><th>Added</th><th>Updated</th><th>Skipped</th><th>Done By</th></tr></thead>
          <tbody>{jobs.map((j) => <tr key={j.id}><td>{meta.modules[j.module]?.plural}</td><td>{j.name}</td><td>{j.counts?.created || 0}</td><td>{j.counts?.updated || 0}</td><td>{j.counts?.skipped || 0}</td><td><By u={j.user} at={j.at} /></td></tr>)}</tbody>
        </table>
      ) : <div className="da-empty">You haven't imported anything yet.</div>}
      {mod && <ImportWizard module={mod} onClose={() => { setMod(null); refreshMeta(); load(); }} />}
    </>
  );
}

function ExportTab() {
  const { meta, toast } = useApp();
  const [jobs, setJobs] = useState([]);
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/data-jobs', { params: { kind: 'export' } }).then((r) => setJobs(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const start = async () => {
    setBusy(true);
    try { await api.post('/data-jobs/export', { module: pick }); toast('Export is ready to download'); setPick(null); load(); } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <>
      <div className="row between">
        <div><h4 className="da-h">Export</h4><p className="muted small">You can export all records of a module as a CSV file. Download links stay available for 7 days.</p></div>
        <button className="btn primary pill" onClick={() => setPick('Contacts')}>Start an export</button>
      </div>
      <table className="bigin-table">
        <thead><tr><th>Exported Module</th><th>Done By</th><th>Link To Download</th></tr></thead>
        <tbody>
          {jobs.map((j) => <tr key={j.id}><td>{meta.modules[j.module]?.plural}{j.counts ? <span className="muted small"> · {j.counts.records} records</span> : null}</td><td><By u={j.user} at={j.at} /></td><td>{j.expired ? 'Expired' : <a className="link" href={downloadUrl(`/data-jobs/${j.id}/download`)}>Download</a>}</td></tr>)}
          {!jobs.length && <tr><td colSpan={3} className="empty-row">You haven't exported anything yet.</td></tr>}
        </tbody>
      </table>
      {pick && (
        <Modal title="Start an export" onClose={() => setPick(null)} width={460}
          footer={<><button className="btn" onClick={() => setPick(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={start}>{busy ? 'Exporting…' : 'Export'}</button></>}>
          <div className="form-row"><label>Module</label><select value={pick} onChange={(e) => setPick(e.target.value)}>{MODS.map((m) => <option key={m} value={m}>{meta.modules[m]?.plural}</option>)}</select></div>
        </Modal>
      )}
    </>
  );
}

function BackupTab() {
  const { toast } = useApp();
  const [jobs, setJobs] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/data-jobs', { params: { kind: 'backup' } }).then((r) => setJobs(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const start = async () => {
    setBusy(true);
    try { await api.post('/data-jobs/backup'); toast('Backup is ready'); load(); } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <>
      <div className="row between">
        <div><h4 className="da-h">Data Backup</h4><p className="muted small">Create a complete backup of your CRM data: records, notes, fields, pipelines, users (without passwords), workflows, forms, templates, messages and history.</p></div>
        <button className="btn primary pill" disabled={busy} onClick={start}>{busy ? 'Backing up…' : 'Initiate Backup'}</button>
      </div>
      {jobs.length ? (
        <table className="bigin-table">
          <thead><tr><th>Backup</th><th>Size</th><th>Done By</th><th>Link To Download</th><th style={{ width: 60 }} /></tr></thead>
          <tbody>{jobs.map((j) => (
            <tr key={j.id}>
              <td>{j.name}</td><td>{size(j.size)}</td><td><By u={j.user} at={j.at} /></td>
              <td>{j.expired ? 'Expired' : <a className="link" href={downloadUrl(`/data-jobs/${j.id}/download`)}>Download</a>}</td>
              <td><a className="link" onClick={async () => { if (await confirmAsk('Delete this backup file?')) { await api.delete(`/data-jobs/${j.id}`); load(); } }}>Delete</a></td>
            </tr>
          ))}</tbody>
        </table>
      ) : <div className="da-empty">You haven't taken any backups yet.</div>}
    </>
  );
}

function RecycleBinTab() {
  const { meta, toast, isAdmin } = useApp();
  const [data, setData] = useState({ total: 0, items: [] });
  const [sel, setSel] = useState([]);
  const load = useCallback(async () => { setData((await api.get('/recycle-bin')).data); setSel([]); }, []);
  useEffect(() => { load(); }, [load]);
  const restore = async () => { const { data: r } = await api.post('/recycle-bin/restore', { ids: sel }); toast(`${r.restored} record(s) restored`); load(); };
  const purge = async (all) => {
    if (!(await confirmAsk(all ? 'Permanently delete everything in the Recycle Bin?' : `Permanently delete ${sel.length} record(s)?`))) return;
    const { data: r } = await api.post('/recycle-bin/purge', all ? { all: true } : { ids: sel });
    toast(`${r.purged} record(s) deleted permanently`);
    load();
  };
  const allOn = data.items.length > 0 && sel.length === data.items.length;
  return (
    <>
      <h4 className="da-h">Recycle Bin</h4>
      <p className="muted small" style={{ marginTop: 0 }}>Deleted records you can access appear in the Recycle Bin.</p>
      <ul className="rb-info">
        <li>Once a record is deleted, it will be stored in the Recycle Bin for 60 days. After that, they will be permanently deleted.</li>
        <li>Only users with an Administrator profile can delete records in the Recycle Bin.</li>
        <li>Users who don't have an Administrator profile can restore records from the Recycle Bin.</li>
      </ul>
      <div className="row between" style={{ margin: '14px 0 10px' }}>
        <div className="row gap">
          <button className="btn primary pill" disabled={!sel.length} onClick={restore}>Restore</button>
          {isAdmin && <button className="btn outline-red pill" disabled={!sel.length} onClick={() => purge(false)}>Delete</button>}
        </div>
        {isAdmin && <button className="btn outline-red pill" disabled={!data.total} onClick={() => purge(true)}>Empty Recycle Bin</button>}
      </div>
      <table className="bigin-table">
        <thead><tr><th style={{ width: 32 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : data.items.map((i) => i.id))} /></th><th>Record</th><th>Type</th><th>Deleted By</th></tr></thead>
        <tbody>
          {data.items.map((i) => (
            <tr key={i.id}>
              <td><input type="checkbox" checked={sel.includes(i.id)} onChange={() => setSel(sel.includes(i.id) ? sel.filter((x) => x !== i.id) : [...sel, i.id])} /></td>
              <td><b>{i.name || '(no name)'}</b></td><td>{meta.modules[i.module]?.plural || i.module}</td><td><By u={i.deletedBy} at={i.deletedAt} /></td>
            </tr>
          ))}
          {!data.items.length && <tr><td colSpan={4} className="empty-row">Recycle Bin is empty</td></tr>}
        </tbody>
      </table>
    </>
  );
}

// One line of Bigin's Audit Log, e.g. "Nithish Gv added a Task Cb-2" / "veera veera added tags NR to Contact Divya"
function auditText(meta, i) {
  const sing = (m) => (m === 'Pipelines' ? `${i.pipeline ? `${i.pipeline} ` : ''}Deal` : meta.modules[m]?.singular || m);
  const link = i.exists && i.module ? <Link className="link" to={`/${MODULE_TO_SLUG[i.module]}/${i.recordId}`}>{i.recordName}</Link> : <span>{i.recordName}</span>;
  const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  switch (i.action) {
    case 'created': return <>added a {sing(i.module)} {link}</>;
    case 'deleted': return <>deleted a {sing(i.module)} {link}</>;
    case 'restored': return <>restored a {sing(i.module)} {link}</>;
    case 'merged': return <>merged {sing(i.module)} {link}</>;
    case 'note_added': return <>added a Note to {sing(i.module)} {link}</>;
    case 'setup': return <>{String(i.setup || '').replace(/_/g, ' ')}{i.detail ? <> · <span className="muted">{i.detail}</span></> : null}</>;
    default: {
      const ch = i.changes || [];
      if (ch.length === 1 && ch[0].field === 'Tag') {
        const from = list(ch[0].from); const to = list(ch[0].to);
        const add = to.filter((t) => !from.includes(t)); const rem = from.filter((t) => !to.includes(t));
        if (add.length && !rem.length) return <>added tags <b>{add.join(', ')}</b> to {sing(i.module)} {link}</>;
        if (rem.length && !add.length) return <>removed tags <b>{rem.join(', ')}</b> from {sing(i.module)} {link}</>;
      }
      return <>updated a {sing(i.module)} {link}{i.via ? <span className="muted"> via {i.via}</span> : null}</>;
    }
  }
}
const dayKey = (d) => new Date(d).toDateString();
const dayLabel = (d) => {
  const t = new Date(); const y = new Date(Date.now() - 864e5);
  if (dayKey(d) === t.toDateString()) return 'TODAY';
  if (dayKey(d) === y.toDateString()) return 'YESTERDAY';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).toUpperCase();
};
const timeOf = (d) => new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

function AuditTab() {
  const { meta } = useApp();
  const [f, setF] = useState({});
  const [showF, setShowF] = useState(false);
  const [draft, setDraft] = useState({});
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const params = (p) => ({ type: 'activity', page: p, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
  useEffect(() => { api.get('/audit-log', { params: params(1) }).then((r) => { setItems(r.data.items); setTotal(r.data.total); setPage(1); }); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const more = async () => { const r = await api.get('/audit-log', { params: params(page + 1) }); setItems([...items, ...r.data.items]); setPage(page + 1); };
  const exportCsv = async () => {
    let all = []; let p = 1;
    for (; p <= 20; p++) { const r = await api.get('/audit-log', { params: params(p) }); all = all.concat(r.data.items); if (all.length >= r.data.total || !r.data.items.length) break; }
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = all.map((i) => [new Date(i.at).toISOString(), i.user?.name, i.action === 'setup' ? i.setup : i.action, meta.modules[i.module]?.singular || '', i.recordName || i.detail || '', (i.changes || []).map((c) => `${c.label}: ${c.from} -> ${c.to}`).join('; ')].map(esc).join(','));
    const blob = new Blob(['\uFEFF' + ['Time,User,Action,Module,Record,Details', ...rows].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  let last = '';
  const nFilters = Object.values(f).filter(Boolean).length;
  return (
    <>
      <div className="row between">
        <div><h4 className="da-h">Audit Log</h4><p className="muted small" style={{ marginTop: 0 }}>The Audit Log lists actions performed by users in this CRM in chronological order.</p></div>
        <button className="btn outline-green pill" onClick={exportCsv}>Export Audit Log</button>
      </div>
      <div className="row gap" style={{ margin: '10px 0 6px' }}>
        <b>Activity History</b>
        <a className="link row gap" style={{ gap: 4 }} onClick={() => { setDraft(f); setShowF(!showF); }}><FilterIcon size={14} /> Filter{nFilters ? ` (${nFilters})` : ''}</a>
        {nFilters > 0 && <a className="link row gap" style={{ gap: 2 }} onClick={() => setF({})}><X size={13} /> Clear</a>}
      </div>
      {showF && (
        <div className="card audit-filter">
          <div className="form-grid">
            <div className="form-row"><label>User</label><select value={draft.userId || ''} onChange={(e) => setDraft({ ...draft, userId: e.target.value })}><option value="">All users</option>{meta.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
            <div className="form-row"><label>Module</label><select value={draft.module || ''} onChange={(e) => setDraft({ ...draft, module: e.target.value })}><option value="">All modules</option>{MODS.map((m) => <option key={m} value={m}>{meta.modules[m]?.plural}</option>)}</select></div>
            <div className="form-row"><label>From</label><input type="date" value={draft.from || ''} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
            <div className="form-row"><label>To</label><input type="date" value={draft.to || ''} onChange={(e) => setDraft({ ...draft, to: e.target.value ? `${e.target.value}T23:59:59` : '' })} /></div>
          </div>
          <div className="row gap"><button className="btn primary sm" onClick={() => { setF(draft); setShowF(false); }}>Apply</button><button className="btn sm" onClick={() => setShowF(false)}>Cancel</button></div>
        </div>
      )}
      <div className="audit-tl">
        {items.map((i) => {
          const k = dayKey(i.at); const head = k !== last; last = k;
          return (
            <div key={i.id}>
              {head && <div className="atl-day"><span className="atl-dot day" /> {dayLabel(i.at)}</div>}
              <div className="atl-row"><span className="atl-time">{timeOf(i.at)}</span><span className="atl-dot" /><span><b>{i.user?.name || 'System'}</b> {auditText(meta, i)}</span></div>
            </div>
          );
        })}
        {!items.length && <div className="da-empty">No activity</div>}
      </div>
      {items.length < total && <button className="btn" style={{ margin: '10px 0 0 96px' }} onClick={more}>Show more</button>}
    </>
  );
}

function StorageTab() {
  const { meta } = useApp();
  const [s, setS] = useState(null);
  const [sub, setSub] = useState('records');
  useEffect(() => { api.get('/storage').then((r) => setS(r.data)); }, []);
  if (!s) return null;
  const rows = [...MODS.map((m) => [meta.modules[m]?.plural || m, s.modules[m] || 0]), ['Notes', s.notes]].sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((n, r) => n + r[1], 0);
  const pct = (n, t) => (t ? (n * 100) / t : 0);
  return (
    <>
      <div className="seg-pills" style={{ marginBottom: 14 }}>
        <a className={sub === 'records' ? 'on' : ''} onClick={() => setSub('records')}>Record Storage</a>
        <a className={sub === 'files' ? 'on' : ''} onClick={() => setSub('files')}>File Storage</a>
      </div>
      {sub === 'records' ? (
        <>
          <h4 className="da-h">Records Consumption</h4>
          <p className="muted small" style={{ marginTop: 0 }}>This section displays the total records stored by your organisation.</p>
          <div className="storage-card">
            <div className="donut" style={{ '--p': 100 }}><span>{total.toLocaleString('en-IN')}</span></div>
            <div>
              <div className="row gap"><b>Total Records {total.toLocaleString('en-IN')}</b></div>
              <div className="row gap" style={{ gap: 30, marginTop: 10 }}>
                <div><span className="dot-g" /> Used Storage<div className="big">{total.toLocaleString('en-IN')} Records</div></div>
                <div><span className="dot-l" /> Database<div className="big">{s.dataSizeMB} MB</div></div>
                <div><span className="dot-l" /> In Recycle Bin<div className="big">{s.recycleBin} Records</div></div>
              </div>
              <div className="muted small" style={{ marginTop: 10 }}>Updated On {when(new Date())}</div>
            </div>
          </div>
          <h4 className="da-h" style={{ marginTop: 26 }}>Usage Details by Modules</h4>
          <table className="bigin-table">
            <thead><tr><th>Module Name</th><th>Record Count</th></tr></thead>
            <tbody>{rows.map(([n, c]) => <tr key={n}><td><b>{n}</b></td><td><span className="row gap" style={{ gap: 14 }}><span style={{ width: 60, textAlign: 'right' }}>{c}</span><span className="usage-bar"><span style={{ width: `${pct(c, total)}%` }} /></span><span>{pct(c, total).toFixed(1)}%</span></span></td></tr>)}</tbody>
          </table>
        </>
      ) : (
        <>
          <h4 className="da-h">File Storage</h4>
          <p className="muted small" style={{ marginTop: 0 }}>Files attached to records.</p>
          <div className="storage-card">
            <div className="donut" style={{ '--p': 100 }}><span>{size(s.fileBytes)}</span></div>
            <div><b>{s.files} file(s)</b><div className="muted small" style={{ marginTop: 6 }}>Total size {size(s.fileBytes)}</div></div>
          </div>
          <table className="bigin-table" style={{ marginTop: 20 }}>
            <thead><tr><th>Module Name</th><th>Files</th><th>Size</th></tr></thead>
            <tbody>{Object.entries(s.filesByModule || {}).map(([m, v]) => <tr key={m}><td><b>{meta.modules[m]?.plural || m}</b></td><td>{v.count}</td><td>{size(v.bytes)}</td></tr>)}
              {!Object.keys(s.filesByModule || {}).length && <tr><td colSpan={3} className="empty-row">No files yet</td></tr>}</tbody>
          </table>
        </>
      )}
    </>
  );
}
