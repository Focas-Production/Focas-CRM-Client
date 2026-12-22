import { useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { opsFor } from '../utils/format';
import { Modal } from './common';
import { ConditionValue, defaultOp } from './FilterPanel';

export default function ViewEditor({ module, view, columns, onClose, onSaved }) {
  const { meta, toast, refreshMeta } = useApp();
  const fields = meta.fields[module];
  const [name, setName] = useState(view?.name || '');
  const [match, setMatch] = useState(view?.criteria?.match || 'all');
  const [conds, setConds] = useState(view?.criteria?.conditions?.length ? view.criteria.conditions : []);
  const [cols, setCols] = useState(view?.columns?.length ? view.columns : columns);
  const [visibility, setVisibility] = useState(view?.visibility || 'me');
  const [sortBy, setSortBy] = useState(view?.sortBy || 'Created_Time');
  const [sortOrder, setSortOrder] = useState(view?.sortOrder || 'desc');

  const save = async () => {
    if (!name.trim()) return toast('View name is required', 'error');
    const body = { name, criteria: { match, conditions: conds.filter((c) => c.field) }, columns: cols, visibility, sortBy, sortOrder };
    try {
      const { data } = view?.id ? await api.put(`/views/${module}/${view.id}`, body) : await api.post(`/views/${module}`, body);
      await refreshMeta();
      toast('View saved');
      onSaved(data);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <Modal title={view?.id ? 'Edit View' : 'Create View'} onClose={onClose} width={760}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      <div className="form-row"><label>View Name</label><input value={name} onChange={(e) => setName(e.target.value)} /></div>
      <h4 className="sub">Specify Criteria</h4>
      <div className="row gap">
        <label className="chk"><input type="radio" checked={match === 'all'} onChange={() => setMatch('all')} /> Match all conditions (AND)</label>
        <label className="chk"><input type="radio" checked={match === 'any'} onChange={() => setMatch('any')} /> Match any condition (OR)</label>
      </div>
      {conds.map((c, i) => {
        const f = fields.find((x) => x.apiName === c.field);
        const upd = (nc) => setConds(conds.map((x, j) => (j === i ? nc : x)));
        return (
          <div key={i} className="cond-row">
            <span className="cond-n">{i + 1}</span>
            <select value={c.field} onChange={(e) => { const nf = fields.find((x) => x.apiName === e.target.value); upd({ field: nf.apiName, op: defaultOp(nf), value: '' }); }}>
              {fields.map((x) => <option key={x.apiName} value={x.apiName}>{x.label}</option>)}
            </select>
            {f && (
              <select value={c.op} onChange={(e) => upd({ ...c, op: e.target.value })}>
                {opsFor(f.type).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
            <div className="grow">{f && <ConditionValue field={f} cond={c} module={module} onChange={upd} />}</div>
            <button className="icon-btn" onClick={() => setConds(conds.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
          </div>
        );
      })}
      <button className="btn link" onClick={() => setConds([...conds, { field: fields[0].apiName, op: defaultOp(fields[0]), value: '' }])}><Plus size={14} /> Add condition</button>

      <h4 className="sub">Columns</h4>
      <div className="col-grid">
        {fields.map((f) => (
          <label key={f.apiName} className="chk">
            <input type="checkbox" checked={cols.includes(f.apiName)} onChange={(e) => setCols(e.target.checked ? [...cols, f.apiName] : cols.filter((x) => x !== f.apiName))} /> {f.label}
          </label>
        ))}
      </div>
      <div className="row gap" style={{ marginTop: 12 }}>
        <div className="form-row"><label>Sort by</label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>{fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>
        </div>
        <div className="form-row"><label>Order</label>
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}><option value="asc">Ascending</option><option value="desc">Descending</option></select>
        </div>
        <div className="form-row"><label>Who can see this view</label>
          <select value={visibility} onChange={(e) => setVisibility(e.target.value)}><option value="me">Only me</option><option value="all">All users</option></select>
        </div>
      </div>
    </Modal>
  );
}
