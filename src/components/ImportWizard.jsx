import { useState } from 'react';
import Papa from 'papaparse';
import { Upload } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { Modal } from './common';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Common Bigin export header aliases
const ALIASES = { contactowner: 'Owner', owner: 'Owner', tags: 'Tag', tag: 'Tag', companyname: 'Account_Name', accountname: 'Account_Name', contactname: 'Contact_Name', dealname: 'Deal_Name', pipelinename: 'Pipeline', layout: 'Pipeline', subpipeline: 'Sub_Pipeline' };

export default function ImportWizard({ module, onClose, onDone }) {
  const { meta, user, toast } = useApp();
  const fields = meta.fields[module].filter((f) => !['Full_Name', 'Modified_By', 'Modified_Time', 'Last_Activity_Time', 'Created_By'].includes(f.apiName));
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({});
  const [dedupeField, setDedupeField] = useState(module === 'Contacts' ? 'Phone' : '');
  const [dedupeAction, setDedupeAction] = useState('skip');
  const [owner, setOwner] = useState(user.id);
  const [progress, setProgress] = useState(null);

  const parse = (f) => {
    setFile(f);
    Papa.parse(f, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const hs = res.meta.fields || [];
        setHeaders(hs);
        setRows(res.data);
        const m = {};
        for (const h of hs) {
          const n = norm(h);
          const fd = fields.find((x) => norm(x.label) === n || norm(x.apiName) === n) || fields.find((x) => x.apiName === ALIASES[n]);
          if (fd) m[h] = fd.apiName;
        }
        setMapping(m);
        setStep(2);
      },
    });
  };

  const run = async () => {
    setStep(3);
    const total = { created: 0, updated: 0, skipped: 0, errors: [] };
    const ownerU = meta.users.find((u) => u.id === owner);
    const mapped = rows.map((r) => {
      const o = {};
      for (const [h, api] of Object.entries(mapping)) if (api && r[h] !== undefined && r[h] !== '') o[api] = r[h];
      return o;
    });
    const B = 500;
    for (let i = 0; i < mapped.length; i += B) {
      setProgress({ done: i, total: mapped.length, ...total });
      try {
        const { data } = await api.post(`/records/${module}/import`, {
          rows: mapped.slice(i, i + B), dedupeField: dedupeField || null, dedupeAction,
          defaults: { Owner: ownerU ? { id: ownerU.id, name: ownerU.name } : undefined },
        });
        total.created += data.created;
        total.updated += data.updated;
        total.skipped += data.skipped;
        total.errors.push(...data.errors.map((e) => ({ ...e, row: e.row + i })));
      } catch (e) {
        total.errors.push({ row: `${i + 1}-${i + B}`, error: e.message });
      }
    }
    setProgress({ done: mapped.length, total: mapped.length, ...total, finished: true });
    api.post('/data-jobs/import', { module, name: file?.name || 'Import', counts: { created: total.created, updated: total.updated, skipped: total.skipped, errors: total.errors.length } }).catch(() => {});
    toast(`Import finished: ${total.created} created`);
    onDone?.();
  };

  return (
    <Modal title={`Import ${meta.modules[module].plural}`} onClose={onClose} width={760}
      footer={step === 2 ? <><button className="btn" onClick={() => setStep(1)}>Back</button><button className="btn primary" onClick={run}>Import {rows.length} rows</button></> : <button className="btn" onClick={onClose}>Close</button>}>
      {step === 1 && (
        <label className="dropzone">
          <Upload size={32} />
          <b>Choose a CSV file</b>
          <span className="muted">Export from Bigin (Settings → Data Administration → Export) works directly. First row must be headers.</span>
          <input type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files[0] && parse(e.target.files[0])} />
        </label>
      )}
      {step === 2 && (
        <>
          <p className="muted">{file?.name}: {rows.length} rows. Map the columns in your file to CRM fields.</p>
          <div className="row gap">
            <div className="form-row"><label>Find duplicates by</label>
              <select value={dedupeField} onChange={(e) => setDedupeField(e.target.value)}>
                <option value="">Don't check</option>
                {fields.filter((f) => ['text', 'email', 'phone'].includes(f.type)).map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}
              </select>
            </div>
            <div className="form-row"><label>When duplicate found</label>
              <select value={dedupeAction} onChange={(e) => setDedupeAction(e.target.value)}><option value="skip">Skip</option><option value="update">Update existing</option></select>
            </div>
            <div className="form-row"><label>Default owner</label>
              <select value={owner} onChange={(e) => setOwner(e.target.value)}>{meta.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            </div>
          </div>
          <table className="map-table">
            <thead><tr><th>Column in file</th><th>Sample</th><th>CRM field</th></tr></thead>
            <tbody>
              {headers.map((h) => (
                <tr key={h}>
                  <td>{h}</td>
                  <td className="muted ellipsis">{rows[0]?.[h]}</td>
                  <td>
                    <select value={mapping[h] || ''} onChange={(e) => setMapping({ ...mapping, [h]: e.target.value })}>
                      <option value="">— Don't import —</option>
                      {fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {step === 3 && progress && (
        <div>
          <div className="progress"><div style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }} /></div>
          <p>{progress.done} / {progress.total} processed {progress.finished ? '— done' : '…'}</p>
          <p>Created: <b>{progress.created}</b> · Updated: <b>{progress.updated}</b> · Skipped duplicates: <b>{progress.skipped}</b> · Errors: <b>{progress.errors.length}</b></p>
          {progress.errors.length > 0 && (
            <div className="errors-box">{progress.errors.slice(0, 200).map((e, i) => <div key={i}>Row {e.row}: {e.error}</div>)}</div>
          )}
        </div>
      )}
    </Modal>
  );
}
