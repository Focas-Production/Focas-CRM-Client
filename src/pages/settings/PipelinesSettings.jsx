import { useState } from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown, Star } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';

export default function PipelinesSettings() {
  const { meta, refreshMeta, toast } = useApp();
  const [selId, setSelId] = useState(meta.pipelines[0]?.id);
  const p = meta.pipelines.find((x) => x.id === selId) || meta.pipelines[0];
  const [draft, setDraft] = useState(null);
  const d = draft && draft.id === p?.id ? draft : p && { id: p.id, name: p.name, subPipelines: p.subPipelines.map((sp) => ({ name: sp.name, stages: sp.stages.map((s) => ({ ...s, _orig: s.name })) })) };

  const upd = (fn) => {
    const n = JSON.parse(JSON.stringify(d));
    fn(n);
    setDraft(n);
  };
  const save = async () => {
    const renames = d.subPipelines.flatMap((sp) => sp.stages.filter((s) => s._orig && s._orig !== s.name).map((s) => ({ from: s._orig, to: s.name })));
    try {
      await api.put(`/pipelines/${p.id}`, { name: d.name, subPipelines: d.subPipelines.map((sp) => ({ name: sp.name, stages: sp.stages.map(({ _orig, ...s }) => s) })), renames });
      await refreshMeta();
      setDraft(null);
      toast('Pipeline saved');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const create = async () => {
    const name = window.prompt('New pipeline name');
    if (!name) return;
    const { data } = await api.post('/pipelines', { name });
    await refreshMeta();
    setSelId(data.id);
  };
  const remove = async () => {
    if (!window.confirm(`Delete pipeline "${p.name}"?`)) return;
    try {
      await api.delete(`/pipelines/${p.id}`);
      await refreshMeta();
      setSelId(null);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (!d) return null;
  return (
    <div>
      <div className="row between">
        <h2 className="page-title">Pipelines &amp; Stages</h2>
        <button className="btn primary" onClick={create}><Plus size={14} /> New Pipeline</button>
      </div>
      <div className="act-tabs">
        {meta.pipelines.map((x) => <button key={x.id} className={x.id === p.id ? 'on' : ''} onClick={() => { setSelId(x.id); setDraft(null); }}>{x.isDefault && <Star size={12} />} {x.name}</button>)}
      </div>
      <div className="card">
        <div className="row gap">
          <div className="form-row grow"><label>Pipeline name</label><input value={d.name} onChange={(e) => upd((n) => { n.name = e.target.value; })} /></div>
          <button className="btn" onClick={async () => { await api.put(`/pipelines/${p.id}`, { isDefault: true }); refreshMeta(); }}>Make default</button>
          <button className="btn danger" onClick={remove}><Trash2 size={14} /> Delete</button>
        </div>
        {d.subPipelines.map((sp, si) => (
          <div key={si} className="subpipe">
            <div className="row gap">
              <div className="form-row grow"><label>Sub-pipeline</label><input value={sp.name} onChange={(e) => upd((n) => { n.subPipelines[si].name = e.target.value; })} /></div>
              {d.subPipelines.length > 1 && <button className="icon-btn" onClick={() => upd((n) => { n.subPipelines.splice(si, 1); })}><Trash2 size={14} /></button>}
            </div>
            <table className="simple-table">
              <thead><tr><th /><th>Stage</th><th>Type</th><th>Probability %</th><th /></tr></thead>
              <tbody>
                {sp.stages.map((s, i) => (
                  <tr key={i}>
                    <td>
                      <button className="icon-btn" onClick={() => upd((n) => { const a = n.subPipelines[si].stages; if (i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]]; })}><ArrowUp size={12} /></button>
                      <button className="icon-btn" onClick={() => upd((n) => { const a = n.subPipelines[si].stages; if (i < a.length - 1) [a[i + 1], a[i]] = [a[i], a[i + 1]]; })}><ArrowDown size={12} /></button>
                    </td>
                    <td><input value={s.name} onChange={(e) => upd((n) => { n.subPipelines[si].stages[i].name = e.target.value; })} /></td>
                    <td>
                      <select value={s.type} onChange={(e) => upd((n) => { n.subPipelines[si].stages[i].type = e.target.value; })}>
                        <option value="open">Open</option><option value="won">Closed Won</option><option value="lost">Closed Lost</option>
                      </select>
                    </td>
                    <td><input type="number" value={s.probability ?? ''} onChange={(e) => upd((n) => { n.subPipelines[si].stages[i].probability = Number(e.target.value); })} style={{ width: 80 }} /></td>
                    <td><button className="icon-btn" onClick={() => upd((n) => { n.subPipelines[si].stages.splice(i, 1); })}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn link" onClick={() => upd((n) => { n.subPipelines[si].stages.push({ name: 'New Stage', type: 'open', probability: 50 }); })}><Plus size={13} /> Add stage</button>
          </div>
        ))}
        <div className="row between" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => upd((n) => { n.subPipelines.push({ name: 'New Sub-pipeline', stages: [{ name: 'New', type: 'open' }, { name: 'Closed Won', type: 'won' }, { name: 'Closed Lost', type: 'lost' }] }); })}><Plus size={13} /> Add sub-pipeline</button>
          <button className="btn primary" onClick={save}>Save changes</button>
        </div>
      </div>
    </div>
  );
}
