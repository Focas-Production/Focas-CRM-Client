import { useEffect, useMemo, useState } from 'react';
import { Copy, Users } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { Modal, Spinner } from './common';
import { displayValue, fmtDateTime } from '../utils/format';

const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Bigin "Merge": pick the master record and, field by field, which value to keep
export function MergeModal({ module, ids, onClose, onMerged }) {
  const { meta, toast } = useApp();
  const mod = meta.modules[module];
  const [recs, setRecs] = useState(null);
  const [master, setMaster] = useState(null);
  const [pick, setPick] = useState({}); // field -> record id
  const [busy, setBusy] = useState(false);
  const fields = useMemo(() => meta.fields[module].filter((f) => !f.readOnly && !['tags', 'pipeline', 'stage'].includes(f.type) && f.apiName !== 'Tag'), [meta, module]);

  useEffect(() => {
    Promise.all(ids.map((id) => api.get(`/records/${module}/${id}`).then((r) => r.data))).then((list) => {
      setRecs(list);
      setMaster(list[0].id);
    }).catch((e) => toast(e.message, 'error'));
  }, [ids, module, toast]);

  if (!recs) return <Modal title={`Merge ${mod.plural}`} onClose={onClose}><Spinner /></Modal>;
  const rows = fields.filter((f) => recs.some((r) => !isEmpty(r[f.apiName])));
  const differing = rows.filter((f) => !recs.every((r) => same(r[f.apiName], recs[0][f.apiName])));
  const chosen = (f) => {
    const id = pick[f.apiName];
    if (id) return id;
    const m = recs.find((r) => r.id === master);
    return isEmpty(m[f.apiName]) ? recs.find((r) => !isEmpty(r[f.apiName]))?.id : master;
  };
  const merge = async () => {
    setBusy(true);
    try {
      const values = {};
      for (const f of differing) {
        const src = recs.find((r) => r.id === chosen(f));
        values[f.apiName] = src[f.apiName] ?? null;
      }
      const { data } = await api.post(`/records/${module}/merge`, { masterId: master, ids: recs.map((r) => r.id), values });
      toast(`${mod.plural} merged`, 'success');
      onMerged?.(data);
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };
  return (
    <Modal title={`Merge ${mod.plural}`} onClose={onClose} width={Math.min(1100, 260 + recs.length * 280)}
      footer={<><span className="muted small grow">Notes, activities, pipelines, files, emails and WhatsApp messages of all records move to the master record. The other records go to the Recycle Bin.</span>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={busy} onClick={merge}>{busy ? 'Merging…' : 'Merge'}</button></>}>
      <table className="merge-table">
        <thead>
          <tr>
            <th>Master Record</th>
            {recs.map((r) => (
              <th key={r.id}><label className="merge-pick"><input type="radio" name="master" checked={master === r.id} onChange={() => { setMaster(r.id); setPick({}); }} /> {String(r.Full_Name || r[mod.nameField] || '')}</label></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => {
            const diff = differing.includes(f);
            return (
              <tr key={f.apiName} className={diff ? 'diff' : ''}>
                <td className="merge-label">{f.label}</td>
                {recs.map((r) => (
                  <td key={r.id}>
                    {diff ? (
                      <label className="merge-pick">
                        <input type="radio" name={f.apiName} disabled={isEmpty(r[f.apiName])} checked={chosen(f) === r.id} onChange={() => setPick({ ...pick, [f.apiName]: r.id })} />
                        <span>{isEmpty(r[f.apiName]) ? <span className="muted">—</span> : displayValue(f, r[f.apiName])}</span>
                      </label>
                    ) : <span className="merge-same">{isEmpty(r[f.apiName]) ? '—' : displayValue(f, r[f.apiName])}</span>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Modal>
  );
}

// Bigin "Find and Merge Duplicates"
export function DuplicatesModal({ module, onClose, onMerged }) {
  const { meta } = useApp();
  const mod = meta.modules[module];
  const [by, setBy] = useState('any');
  const [data, setData] = useState(null);
  const [sel, setSel] = useState({}); // group index -> Set(ids)
  const [merging, setMerging] = useState(null);
  const load = () => { setData(null); api.get(`/records/${module}/duplicates`, { params: { by } }).then((r) => setData(r.data)); };
  useEffect(load, [module, by]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (gi, id) => {
    const cur = new Set(sel[gi] || []);
    if (cur.has(id)) cur.delete(id); else if (cur.size < 3) cur.add(id);
    setSel({ ...sel, [gi]: cur });
  };
  const opts = module === 'Contacts' ? [['any', 'Email or Phone'], ['email', 'Email'], ['phone', 'Phone']] : module === 'Accounts' ? [['any', 'Name or Phone'], ['name', 'Company Name'], ['phone', 'Phone']] : [['any', 'Name']];
  return (
    <Modal title={`Find and Merge Duplicate ${mod.plural}`} onClose={onClose} width={900}>
      <div className="row gap dup-bar">
        <span>Find duplicates by</span>
        <select value={by} onChange={(e) => setBy(e.target.value)}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {data && <span className="muted">{data.total.toLocaleString('en-IN')} duplicate sets found{data.total > data.groups.length ? ` (showing ${data.groups.length})` : ''}</span>}
      </div>
      {!data ? <Spinner /> : !data.groups.length ? <div className="empty">No duplicate {mod.plural.toLowerCase()} found.</div> : (
        <div className="dup-groups">
          {data.groups.map((g, gi) => {
            const s = sel[gi] || new Set(g.records.slice(0, Math.min(3, g.records.length)).map((r) => r.id));
            return (
              <div key={g.records[0].id} className="dup-group">
                <div className="dup-head">
                  <Users size={14} /> <b>{g.records.length} {mod.plural}</b> <span className="muted">matched on {g.matchedOn.join(', ')}</span>
                  <button className="btn sm primary" disabled={s.size < 2} onClick={() => setMerging([...s])}><Copy size={13} /> Merge {s.size}</button>
                </div>
                <table className="simple-table">
                  <tbody>
                    {g.records.map((r) => (
                      <tr key={r.id}>
                        <td style={{ width: 28 }}><input type="checkbox" checked={s.has(r.id)} onChange={() => { if (!sel[gi]) setSel({ ...sel, [gi]: new Set(s) }); toggle(gi, r.id); }} /></td>
                        <td><a href={`/${module === 'Accounts' ? 'companies' : module.toLowerCase()}/${r.id}`} target="_blank" rel="noreferrer">{r.name}</a></td>
                        <td>{r.email}</td><td>{r.phone}</td><td>{r.owner}</td><td className="muted small">{fmtDateTime(r.created)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
      {merging && <MergeModal module={module} ids={merging} onClose={() => setMerging(null)} onMerged={() => { setSel({}); load(); onMerged?.(); }} />}
    </Modal>
  );
}

// Warning shown in the create form when the record may already exist
export function DuplicateWarning({ module, matches, onIgnore, onCancel }) {
  const { meta } = useApp();
  const mod = meta.modules[module];
  return (
    <div className="dup-warn">
      <b>Possible duplicate {mod.singular.toLowerCase()}{matches.length > 1 ? 's' : ''} found</b>
      <ul>
        {matches.map((m) => (
          <li key={m.id}>
            <a href={`/${module === 'Accounts' ? 'companies' : module.toLowerCase()}/${m.id}`} target="_blank" rel="noreferrer">{m.name}</a>
            <span className="muted"> · {[m.email, m.phone, m.owner && `Owner: ${m.owner}`].filter(Boolean).join(' · ')} · same {m.matchedOn.join(' and ').toLowerCase()}</span>
          </li>
        ))}
      </ul>
      <div className="row gap">
        <button className="btn sm" onClick={onCancel}>Cancel</button>
        <button className="btn sm primary" onClick={onIgnore}>Save anyway</button>
      </div>
    </div>
  );
}
