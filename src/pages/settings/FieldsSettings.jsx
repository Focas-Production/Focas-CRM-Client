import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Modal } from '../../components/common';

const TYPES = [
  ['text', 'Single Line'], ['textarea', 'Multi Line'], ['email', 'Email'], ['phone', 'Phone'], ['url', 'URL'],
  ['number', 'Number'], ['currency', 'Currency'], ['percent', 'Percent'], ['date', 'Date'], ['datetime', 'Date/Time'],
  ['picklist', 'Pick List'], ['multiselect', 'Multi-Select'], ['checkbox', 'Checkbox'], ['lookup', 'Lookup'], ['user', 'User'],
];
const TYPE_LABEL = Object.fromEntries([...TYPES, ['owner', 'Owner'], ['tags', 'Tags'], ['related', 'Related To'], ['pipeline', 'Pipeline'], ['stage', 'Stage']]);

export default function FieldsSettings() {
  const { meta, refreshMeta, toast } = useApp();
  const [sp, setSp] = useSearchParams();
  const module = sp.get('module') || 'Contacts';
  const fields = meta.fields[module];
  const [edit, setEdit] = useState(null);

  const save = async () => {
    try {
      const body = { ...edit, options: typeof edit.optionsText === 'string' ? edit.optionsText.split('\n').map((s) => s.trim()).filter(Boolean) : edit.options };
      if (edit.id) await api.patch(`/fields/${module}/${edit.id}`, body);
      else await api.post(`/fields/${module}`, body);
      await refreshMeta();
      setEdit(null);
      toast('Field saved');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const del = async (f) => {
    if (!window.confirm(`Delete field "${f.label}"? Data stays in records unless you also choose to purge.`)) return;
    const purge = window.confirm('Also erase this field\'s data from all records? (OK = erase, Cancel = keep data)');
    await api.delete(`/fields/${module}/${f.id}?purge=${purge}`);
    await refreshMeta();
  };
  const move = async (i, d) => {
    const list = [...fields];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await api.patch(`/fields/${module}/reorder`, { order: list.map((f, k) => ({ id: f.id, order: k })) });
    await refreshMeta();
  };
  const toggle = async (f, key) => {
    await api.patch(`/fields/${module}/${f.id}`, { [key]: !f[key] });
    await refreshMeta();
  };

  return (
    <div>
      <div className="row between">
        <h2 className="page-title">Fields &amp; Layouts</h2>
        <button className="btn primary" onClick={() => setEdit({ label: '', type: 'text', section: 'Information', optionsText: '' })}><Plus size={14} /> New Field</button>
      </div>
      <div className="act-tabs">
        {Object.values(meta.modules).map((m) => (
          <button key={m.apiName} className={module === m.apiName ? 'on' : ''} onClick={() => setSp({ module: m.apiName })}>{m.plural}</button>
        ))}
      </div>
      <table className="simple-table card">
        <thead><tr><th>Order</th><th>Label</th><th>API name</th><th>Type</th><th>Section</th><th>Required</th><th>Default column</th><th /></tr></thead>
        <tbody>
          {fields.map((f, i) => (
            <tr key={f.id}>
              <td><button className="icon-btn" onClick={() => move(i, -1)}><ArrowUp size={12} /></button><button className="icon-btn" onClick={() => move(i, 1)}><ArrowDown size={12} /></button></td>
              <td><b>{f.label}</b> {f.custom && <span className="pill">custom</span>}</td>
              <td className="muted mono">{f.apiName}{f.zohoApiName && f.zohoApiName !== f.apiName ? ` ← ${f.zohoApiName}` : ''}</td>
              <td>{TYPE_LABEL[f.type] || f.type}{f.lookupModule ? ` (${meta.modules[f.lookupModule]?.plural})` : ''}</td>
              <td>{f.section}</td>
              <td><input type="checkbox" checked={!!f.required} disabled={f.readOnly} onChange={() => toggle(f, 'required')} /></td>
              <td><input type="checkbox" checked={!!f.inList} onChange={() => toggle(f, 'inList')} /></td>
              <td className="row gap">
                <button className="icon-btn" onClick={() => setEdit({ ...f, optionsText: (f.options || []).join('\n') })}><Pencil size={14} /></button>
                {!f.system && <button className="icon-btn" onClick={() => del(f)}><Trash2 size={14} /></button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? `Edit field — ${edit.label}` : 'New Field'} onClose={() => setEdit(null)} width={520}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-row"><label>Label</label><input value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></div>
          {!edit.id && (
            <div className="form-row"><label>Type</label>
              <select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
          )}
          {edit.type === 'lookup' && !edit.id && (
            <div className="form-row"><label>Lookup module</label>
              <select value={edit.lookupModule || ''} onChange={(e) => setEdit({ ...edit, lookupModule: e.target.value })}>
                <option value="">Select</option>
                {Object.values(meta.modules).filter((m) => !m.activity).map((m) => <option key={m.apiName} value={m.apiName}>{m.plural}</option>)}
              </select>
            </div>
          )}
          {['picklist', 'multiselect'].includes(edit.type) && (
            <div className="form-row"><label>Options (one per line)</label><textarea rows={8} value={edit.optionsText} onChange={(e) => setEdit({ ...edit, optionsText: e.target.value })} /></div>
          )}
          <div className="form-row"><label>Section</label>
            <input list="sections" value={edit.section || ''} onChange={(e) => setEdit({ ...edit, section: e.target.value })} />
            <datalist id="sections">{[...new Set(fields.map((f) => f.section))].map((s) => <option key={s} value={s} />)}</datalist>
          </div>
          <label className="chk"><input type="checkbox" checked={!!edit.required} onChange={(e) => setEdit({ ...edit, required: e.target.checked })} /> Required</label>
          <label className="chk"><input type="checkbox" checked={!!edit.inList} onChange={(e) => setEdit({ ...edit, inList: e.target.checked })} /> Show as a list column by default</label>
        </Modal>
      )}
    </div>
  );
}
