import { useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Funnel, FunnelChart, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BarChart3, ChartColumn, ChartLine, ChartPie, CircleDot, Filter as FunnelIcon, Gauge, Hash, MoreVertical, Pencil, Plus, Table2, Trash2, X } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { Dropdown, Modal, Spinner } from './common';
import { Pick, ConditionValue, defaultOp } from './FilterPanel';
import { fmtMoney, opsFor } from '../utils/format';

const PALETTE = ['#22b073', '#1675c3', '#f4a261', '#e76f51', '#8e7dbe', '#2a9d8f', '#f9c74f', '#577590', '#ef476f', '#90be6d', '#277da1', '#b5838d'];
export const COMPONENT_TYPES = [
  ['kpi', 'KPI', Hash], ['target', 'Target Meter', Gauge], ['column', 'Column Chart', ChartColumn], ['bar', 'Bar Chart', BarChart3],
  ['line', 'Line Chart', ChartLine], ['pie', 'Pie Chart', ChartPie], ['donut', 'Donut Chart', CircleDot], ['funnel', 'Funnel', FunnelIcon], ['table', 'Table', Table2],
];
const PERIODS = [['', 'All time'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['this_week', 'Current Week'], ['last_week', 'Last Week'], ['this_month', 'Current Month'], ['last_month', 'Last Month'], ['last_7_days', 'Last 7 Days'], ['last_30_days', 'Last 30 Days'], ['this_year', 'Current Year']];
const NUM = ['number', 'currency', 'percent'];
const GROUPABLE = ['picklist', 'multiselect', 'tags', 'stage', 'pipeline', 'owner', 'user', 'lookup', 'text', 'checkbox', 'date', 'datetime'];

const fmtVal = (v, money) => (money ? fmtMoney(v) : Number(v || 0).toLocaleString('en-IN'));

export function ChartView({ c, data, height = 250 }) {
  const { meta } = useApp();
  if (!data) return <div className="center pad"><Spinner /></div>;
  if (data.error) return <div className="muted center pad">{data.error}</div>;
  const money = c.aggFn !== 'count' && ['currency'].includes(meta.fields[c.module]?.find((f) => f.apiName === c.aggField)?.type);
  if (c.type === 'kpi') return <div className="dc-kpi">{fmtVal(data.value, money)}</div>;
  if (c.type === 'target') {
    const pct = data.target ? Math.min(100, Math.round((data.value / data.target) * 100)) : 0;
    return (
      <div className="dc-target">
        <div className="dc-kpi">{fmtVal(data.value, money)}</div>
        <div className="dc-meter"><span style={{ width: `${pct}%` }} /></div>
        <div className="muted small">{pct}% of target {fmtVal(data.target, money)}</div>
      </div>
    );
  }
  let rows = data.data || [];
  if (c.type === 'funnel') rows = rows.filter((r) => r.value > 0);
  if (['column', 'bar', 'pie', 'donut'].includes(c.type) && rows.length > 12 && !['date', 'datetime'].includes(meta.fields[c.module]?.find((f) => f.apiName === c.groupBy)?.type)) {
    const top = [...rows].sort((a, b) => b.value - a.value);
    rows = [...top.slice(0, 11), { name: 'Others', value: Math.round(top.slice(11).reduce((a, r) => a + r.value, 0) * 100) / 100 }];
  }
  if (!rows.length) return <div className="muted center pad">No data for this component</div>;
  const tip = <Tooltip formatter={(v) => fmtVal(v, money)} />;
  if (c.type === 'table') {
    return (
      <div className="dc-table"><table className="bigin-table"><tbody>
        {rows.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{fmtVal(r.value, money)}</td></tr>)}
      </tbody></table></div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      {c.type === 'pie' || c.type === 'donut' ? (
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={c.type === 'donut' ? '55%' : 0} outerRadius="80%" paddingAngle={c.type === 'donut' ? 2 : 0} label={({ name, percent }) => (percent > 0.04 ? `${name} (${Math.round(percent * 100)}%)` : '')} fontSize={11}>
            {rows.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>{tip}
        </PieChart>
      ) : c.type === 'funnel' ? (
        <FunnelChart>
          {tip}
          <Funnel dataKey="value" nameKey="name" data={rows} isAnimationActive={false}>
            {rows.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            <LabelList position="right" fill="#212452" stroke="none" dataKey="name" fontSize={11} />
          </Funnel>
        </FunnelChart>
      ) : c.type === 'line' ? (
        <AreaChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
          <XAxis dataKey="name" fontSize={11} /><YAxis fontSize={11} width={48} />{tip}
          <Area dataKey="value" stroke="#22b073" fill="#22b07333" strokeWidth={2} />
        </AreaChart>
      ) : c.type === 'bar' ? (
        <BarChart data={rows} layout="vertical" margin={{ left: 10 }}>
          <XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="name" width={130} fontSize={11} />{tip}
          <Bar dataKey="value" fill="#1675c3" radius={[0, 4, 4, 0]} />
        </BarChart>
      ) : (
        <BarChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
          <XAxis dataKey="name" fontSize={10} interval={0} angle={rows.length > 6 ? -20 : 0} textAnchor={rows.length > 6 ? 'end' : 'middle'} height={rows.length > 6 ? 60 : 30} />
          <YAxis fontSize={11} width={48} />{tip}
          <Bar dataKey="value" fill="#22b073" radius={[4, 4, 0, 0]} />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

function useComponentData(c, key) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    setData(null);
    api.post('/dashboards/component-data', { component: c }).then((r) => live && setData(r.data)).catch((e) => live && setData({ error: e.message }));
    return () => { live = false; };
  }, [JSON.stringify(c), key]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

function ComponentCard({ c, canEdit, onEdit, onDelete, reloadKey }) {
  const { meta } = useApp();
  const data = useComponentData(c, reloadKey);
  return (
    <div className={`card chart-card dc-card${c.size === 'wide' ? ' wide' : ''}${['kpi', 'target'].includes(c.type) ? ' small' : ''}`}>
      <div className="dc-head">
        <h4>{c.title || autoTitle(c, meta)}</h4>
        {canEdit && (
          <Dropdown align="right" trigger={<button className="icon-btn"><MoreVertical size={15} /></button>}>
            <div className="dd-item" data-close onClick={onEdit}><Pencil size={14} /> Edit</div>
            <div className="dd-item danger" data-close onClick={onDelete}><Trash2 size={14} /> Delete</div>
          </Dropdown>
        )}
      </div>
      <ChartView c={c} data={data} />
    </div>
  );
}

function ComponentEditor({ initial, onClose, onSave }) {
  const { meta, can } = useApp();
  const modules = Object.keys(meta.modules).filter((m) => can(m, 'view'));
  const [c, setC] = useState(initial || { type: 'column', module: 'Contacts', title: '', groupBy: '', aggFn: 'count', aggField: '', dateField: '', period: '', conditions: [], target: 0, size: 'normal' });
  const fields = meta.fields[c.module] || [];
  const groupFields = fields.filter((f) => GROUPABLE.includes(f.type));
  const numFields = fields.filter((f) => NUM.includes(f.type));
  const dateFields = fields.filter((f) => ['date', 'datetime'].includes(f.type));
  const set = (patch) => setC({ ...c, ...patch });
  const needsGroup = !['kpi', 'target'].includes(c.type);
  const preview = useMemo(() => c, [c]);
  const data = useComponentData(preview, 0);
  const valid = c.module && (!needsGroup || c.groupBy) && (c.aggFn === 'count' || c.aggField);
  const updCond = (i, nc) => set({ conditions: c.conditions.map((x, j) => (j === i ? nc : x)) });
  return (
    <Modal title={initial ? 'Edit Component' : 'Add Component'} onClose={onClose} width={980}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!valid} onClick={() => onSave({ ...c, title: c.title || autoTitle(c, meta) })}>Save</button></>}>
      <div className="dc-editor">
        <div className="dc-form">
          <div className="dc-types">
            {COMPONENT_TYPES.map(([v, l, Icon]) => <button key={v} type="button" className={c.type === v ? 'on' : ''} onClick={() => set({ type: v })}><Icon size={18} /><span>{l}</span></button>)}
          </div>
          <div className="form-row"><label>Component Name</label><input value={c.title} placeholder={autoTitle(c, meta)} onChange={(e) => set({ title: e.target.value })} /></div>
          <div className="form-row"><label>Module</label>
            <select value={c.module} onChange={(e) => set({ module: e.target.value, groupBy: '', aggField: '', dateField: '', conditions: [] })}>{modules.map((m) => <option key={m} value={m}>{meta.modules[m].plural}</option>)}</select>
          </div>
          {needsGroup && (
            <div className="form-row"><label>Grouping</label>
              <select value={c.groupBy} onChange={(e) => set({ groupBy: e.target.value })}>
                <option value="">Select field</option>
                {groupFields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}
              </select>
            </div>
          )}
          <div className="form-row"><label>Measure</label>
            <div className="row gap">
              <select value={c.aggFn} onChange={(e) => set({ aggFn: e.target.value })}>
                <option value="count">Record Count</option>
                {numFields.length > 0 && <><option value="sum">Sum of</option><option value="avg">Average of</option><option value="min">Minimum of</option><option value="max">Maximum of</option></>}
              </select>
              {c.aggFn !== 'count' && <select value={c.aggField} onChange={(e) => set({ aggField: e.target.value })}><option value="">Select field</option>{numFields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>}
            </div>
          </div>
          {c.type === 'target' && <div className="form-row"><label>Target</label><input type="number" value={c.target || ''} onChange={(e) => set({ target: e.target.value })} /></div>}
          <div className="form-row"><label>Duration</label>
            <div className="row gap">
              <select value={c.dateField} onChange={(e) => set({ dateField: e.target.value, period: e.target.value ? c.period || 'this_month' : '' })}>
                <option value="">No date filter</option>
                {dateFields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}
              </select>
              {c.dateField && <select value={c.period} onChange={(e) => set({ period: e.target.value })}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
            </div>
          </div>
          <div className="form-row"><label>Criteria</label>
            <div className="dc-conds">
              {c.conditions.map((cond, i) => {
                const f = fields.find((x) => x.apiName === cond.field);
                return (
                  <div key={i} className="dc-cond">
                    <select value={cond.field} onChange={(e) => { const nf = fields.find((x) => x.apiName === e.target.value); updCond(i, { field: nf.apiName, op: defaultOp(nf), value: '' }); }}>
                      {fields.map((x) => <option key={x.apiName} value={x.apiName}>{x.label}</option>)}
                    </select>
                    {f && <Pick compact value={cond.op} options={opsFor(f.type).map(([v, l]) => ({ value: v, label: l }))} onChange={(op) => updCond(i, { ...cond, op })} />}
                    {f && <div className="grow"><ConditionValue field={f} cond={cond} module={c.module} onChange={(nc) => updCond(i, nc)} /></div>}
                    <button className="icon-btn" onClick={() => set({ conditions: c.conditions.filter((_, j) => j !== i) })}><X size={14} /></button>
                  </div>
                );
              })}
              <button type="button" className="btn link" onClick={() => fields[0] && set({ conditions: [...c.conditions, { field: fields[0].apiName, op: defaultOp(fields[0]), value: '' }] })}><Plus size={13} /> Add criteria</button>
            </div>
          </div>
          {needsGroup && <label className="chk"><input type="checkbox" checked={c.size === 'wide'} onChange={(e) => set({ size: e.target.checked ? 'wide' : 'normal' })} /> Show at full width</label>}
        </div>
        <div className="dc-preview">
          <div className="muted small">Preview</div>
          <h4>{c.title || autoTitle(c, meta)}</h4>
          {valid ? <ChartView c={c} data={data} height={300} /> : <div className="muted center pad">Choose {needsGroup && !c.groupBy ? 'a grouping field' : 'a measure field'} to see the preview</div>}
        </div>
      </div>
    </Modal>
  );
}

function autoTitle(c, meta) {
  const mod = meta.modules[c.module]?.plural || '';
  const fl = (k) => meta.fields[c.module]?.find((f) => f.apiName === k)?.label || '';
  const measure = c.aggFn === 'count' ? mod : `${{ sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum' }[c.aggFn]} of ${fl(c.aggField)}`;
  return c.groupBy && !['kpi', 'target'].includes(c.type) ? `${measure} by ${fl(c.groupBy) || c.groupBy}` : measure || 'Untitled';
}

export default function CustomDashboard({ dash, onChange, onDelete }) {
  const { user, isAdmin, toast } = useApp();
  const canEdit = dash.owner?.id === user.id || isAdmin;
  const [editor, setEditor] = useState(null); // {index} | {}
  const [reloadKey, setReloadKey] = useState(0);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(dash.name);
  useEffect(() => setName(dash.name), [dash.name]);
  const save = async (patch) => {
    try {
      const { data } = await api.put(`/dashboards/${dash.id}`, patch);
      onChange(data);
    } catch (e) { toast(e.message, 'error'); }
  };
  const comps = dash.components || [];
  return (
    <div className="dash-body">
      <div className="row between dc-bar">
        <div className="row gap">
          {renaming ? (
            <input autoFocus className="dc-rename" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { setRenaming(false); if (name.trim() && name !== dash.name) save({ name: name.trim() }); }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          ) : <h3 className="dc-title">{dash.name}</h3>}
          <span className="muted small">{dash.shared === 'all' ? 'Shared with everyone' : 'Only you'} · by {dash.owner?.name}</span>
        </div>
        <div className="row gap">
          <button className="btn" onClick={() => setReloadKey((k) => k + 1)}>Refresh</button>
          {canEdit && <button className="btn primary" onClick={() => setEditor({})}><Plus size={14} /> Add Component</button>}
          {canEdit && (
            <Dropdown align="right" trigger={<button className="round-btn"><MoreVertical size={16} /></button>}>
              <div className="dd-item" data-close onClick={() => setRenaming(true)}><Pencil size={14} /> Rename</div>
              <div className="dd-item" data-close onClick={() => save({ shared: dash.shared === 'all' ? 'private' : 'all' })}>{dash.shared === 'all' ? 'Make private' : 'Share with everyone'}</div>
              <div className="dd-item danger" data-close onClick={onDelete}><Trash2 size={14} /> Delete Dashboard</div>
            </Dropdown>
          )}
        </div>
      </div>
      {comps.length === 0 ? (
        <div className="card dc-empty">
          <BarChart3 size={40} />
          <h4>This dashboard has no components yet</h4>
          <p className="muted">Add KPIs, charts, funnels and tables built from your records.</p>
          {canEdit && <button className="btn primary" onClick={() => setEditor({})}><Plus size={14} /> Add Component</button>}
        </div>
      ) : (
        <div className="charts dc-grid">
          {comps.map((c, i) => (
            <ComponentCard key={c.id} c={c} canEdit={canEdit} reloadKey={reloadKey} onEdit={() => setEditor({ index: i })}
              onDelete={() => save({ components: comps.filter((_, j) => j !== i) })} />
          ))}
        </div>
      )}
      {editor && (
        <ComponentEditor initial={editor.index != null ? comps[editor.index] : null} onClose={() => setEditor(null)}
          onSave={(c) => { save({ components: editor.index != null ? comps.map((x, j) => (j === editor.index ? c : x)) : [...comps, c] }); setEditor(null); }} />
      )}
    </div>
  );
}
