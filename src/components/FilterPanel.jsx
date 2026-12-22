import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, Search, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { NO_VALUE_OPS, opsFor } from '../utils/format';

const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Bigin-style dropdown: a button that opens a list with its own search box
export function Pick({ value, options, onChange, multi = false, placeholder = 'Select', compact = false, search = true, header = null }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const vals = multi ? (Array.isArray(value) ? value : []) : [value];
  const shown = options.filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(q.toLowerCase()));
  const pick = (o) => {
    if (!multi) { onChange(o.value); setOpen(false); return; }
    onChange(vals.includes(o.value) ? vals.filter((v) => v !== o.value) : [...vals, o.value]);
  };
  const label = (v) => options.find((o) => o.value === v)?.label ?? v;
  return (
    <div className={`pick${compact ? ' compact' : ''}${open ? ' open' : ''}`} ref={ref}>
      <button type="button" className="pick-btn" onClick={() => setOpen(!open)}>
        {multi ? (
          vals.length ? <span className="pick-chips">{vals.map((v) => (
            <span key={v} className="pick-chip">{label(v)}<X size={11} onClick={(e) => { e.stopPropagation(); onChange(vals.filter((x) => x !== v)); }} /></span>
          ))}</span> : <span className="pick-ph">{placeholder}</span>
        ) : <span>{value != null && value !== '' ? label(value) : <span className="pick-ph">{placeholder}</span>}</span>}
        <ChevronDown size={13} className="pick-caret" />
      </button>
      {open && (
        <div className="pick-menu">
          {header && <div className="pick-header" onClick={() => setOpen(false)}>{header}</div>}
          {search && <div className="pick-search"><input autoFocus placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
          <div className="pick-list">
            {shown.map((o) => (
              <div key={o.value} className={`pick-opt${vals.includes(o.value) ? ' sel' : ''}`} onClick={() => pick(o)}>
                {multi && !o.avatar && <input type="checkbox" readOnly checked={vals.includes(o.value)} />}
                {o.avatar && <span className={`pick-av${o.avatarClass ? ` ${o.avatarClass}` : ''}`}>{o.avatar}</span>}
                <span className="grow"><span className="pick-l">{o.label}</span>{o.sub && <span className="pick-sub">{o.sub}</span>}</span>
                {o.icon}
              </div>
            ))}
            {!shown.length && <div className="pick-empty">No matches</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// One condition's value editor (shared with the custom view editor and workflows)
export function ConditionValue({ field, cond, onChange, module }) {
  const { meta } = useApp();
  if (NO_VALUE_OPS.includes(cond.op)) return null;
  const t = field.type;
  const set = (value) => onChange({ ...cond, value });
  if (t === 'owner' || t === 'user') {
    const opts = [
      { value: '${me}', label: 'Logged in user', avatar: 'LI' },
      ...meta.users.map((u) => ({ value: u.id, label: u.name, sub: u.email, avatar: initials(u.name) })),
    ];
    return <Pick multi value={cond.value} options={opts} placeholder="Search" onChange={set} />;
  }
  if (['picklist', 'multiselect', 'tags', 'stage'].includes(t)) {
    let opts = field.options || [];
    if (t === 'tags') opts = (meta.tags[module] || []).map((x) => x.name);
    if (t === 'stage') opts = [...new Set(meta.pipelines.flatMap((p) => p.subPipelines.flatMap((sp) => sp.stages.map((s) => s.name))))];
    return <Pick multi value={cond.value} options={opts.map((o) => ({ value: o, label: o }))} placeholder="Select" onChange={set} />;
  }
  if (t === 'checkbox') {
    return <Pick value={String(cond.value ?? 'true')} search={false} options={[{ value: 'true', label: 'Selected' }, { value: 'false', label: 'Not Selected' }]} onChange={set} />;
  }
  const inputType = t === 'date' || t === 'datetime' ? (cond.op === 'last_n_days' ? 'number' : 'date') : ['number', 'currency', 'percent'].includes(t) ? 'number' : 'text';
  if (cond.op === 'between') {
    const arr = Array.isArray(cond.value) ? cond.value : ['', ''];
    return (
      <div className="between">
        <input type={inputType} value={arr[0] ?? ''} onChange={(e) => set([e.target.value, arr[1]])} />
        <span>and</span>
        <input type={inputType} value={arr[1] ?? ''} onChange={(e) => set([arr[0], e.target.value])} />
      </div>
    );
  }
  return <input className="fp-input" type={inputType} value={cond.value ?? ''} placeholder={cond.op === 'last_n_days' ? 'Days' : ''} onChange={(e) => set(e.target.value)} />;
}

export const defaultOp = (field) => opsFor(field.type)[0][0];

// ---- Bigin "System Defined Filters" ----
const PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['last_7_days', 'Last 7 Days'], ['last_30_days', 'Last 30 Days'], ['this_week', 'Current Week'], ['last_week', 'Last Week'], ['this_month', 'Current Month'], ['last_month', 'Last Month'], ['last_n_days', 'Last N Days']];
const SYS = [
  { key: '$touched', label: 'Touched Records', by: true, period: true },
  { key: '$untouched', label: 'Untouched Records', by: true, period: true },
  { key: '$record_action', label: 'Record Action', values: [['created', 'Created'], ['modified', 'Modified']], by: true, period: true },
  { key: '$related_action', label: 'Related Records Action', values: [['note_added', 'Note Added'], ['task_added', 'Task Added'], ['event_added', 'Event Added'], ['call_added', 'Call Added'], ['pipeline_added', 'Pipeline Added'], ['email_sent', 'Email Sent']], by: true, period: true, modules: ['Contacts', 'Accounts', 'Pipelines'] },
  { key: '$email_status', label: 'Latest Email Status', multi: [['Sent', 'Sent'], ['Opened', 'Opened'], ['Clicked', 'Clicked'], ['Received', 'Received'], ['Bounced', 'Bounced']], modules: ['Contacts'] },
  { key: '$activities', label: 'Activities', values: [['none', 'Without Any Activities'], ['without_open', 'Without Open Activities'], ['overdue', 'Overdue Activities'], ['due', 'Activities Due']], periodWhen: 'due', modules: ['Contacts', 'Accounts', 'Pipelines'] },
  { key: '$notes', label: 'Notes', values: [['added', 'Notes Added'], ['without', 'Without Notes']], byWhen: 'added', periodWhen: 'added', modules: ['Contacts', 'Accounts', 'Pipelines'] },
  { key: '$pipelines', label: 'Pipelines', values: [['any', 'With Pipelines'], ['open', 'With Open Pipelines'], ['won', 'With Won Pipelines'], ['lost', 'With Lost Pipelines'], ['without', 'Without Pipelines']], modules: ['Contacts', 'Accounts'] },
];
const sysDef = (key) => SYS.find((x) => x.key === key);

function SystemCondition({ def, cond, onChange }) {
  const { meta } = useApp();
  const set = (patch) => onChange({ ...cond, ...patch });
  const showBy = def.by || (def.byWhen && cond.value === def.byWhen);
  const showPeriod = def.period || (def.periodWhen && cond.value === def.periodWhen);
  const users = [{ value: 'any', label: 'Any User' }, { value: '${me}', label: 'Logged in user', avatar: 'LI' }, ...meta.users.map((u) => ({ value: u.id, label: u.name, sub: u.email, avatar: initials(u.name) }))];
  return (
    <>
      {def.values && <Pick compact={false} value={cond.value} options={def.values.map(([v, l]) => ({ value: v, label: l }))} onChange={(value) => set({ value })} />}
      {def.multi && <Pick multi value={cond.value} options={def.multi.map(([v, l]) => ({ value: v, label: l }))} placeholder="Select" onChange={(value) => set({ value })} />}
      {showBy && <div className="fp-sub"><span>By</span><Pick value={cond.by || 'any'} options={users} onChange={(by) => set({ by })} /></div>}
      {showPeriod && (
        <div className="fp-sub"><span>In the</span>
          <Pick value={cond.period || 'last_7_days'} options={PERIODS.map(([v, l]) => ({ value: v, label: l }))} onChange={(period) => set({ period })} />
          {cond.period === 'last_n_days' && <input className="fp-input fp-n" type="number" min="1" value={cond.n || ''} placeholder="Days" onChange={(e) => set({ n: e.target.value })} />}
        </div>
      )}
    </>
  );
}

// Bigin "Filter Contacts" panel
export default function FilterPanel({ module, applied, onApply, onClose }) {
  const { meta } = useApp();
  const fields = meta.fields[module];
  const fieldMap = useMemo(() => Object.fromEntries(fields.map((f) => [f.apiName, f])), [fields]);
  const [search, setSearch] = useState('');
  const [conds, setConds] = useState(() => (applied || []).filter((c) => fieldMap[c.field] || sysDef(c.field)));
  const [active, setActive] = useState(null);
  const chosen = new Set(conds.map((c) => c.field));
  const rest = fields.filter((f) => !chosen.has(f.apiName) && f.label.toLowerCase().includes(search.toLowerCase()));
  const sysRest = SYS.filter((d) => (!d.modules || d.modules.includes(module)) && !chosen.has(d.key) && d.label.toLowerCase().includes(search.toLowerCase()));
  const addSys = (d) => { setConds([...conds, { field: d.key, value: d.values?.[0]?.[0] ?? (d.multi ? [] : undefined), by: 'any', period: 'last_7_days' }]); setActive(d.key); setSearch(''); };

  const add = (f) => { setConds([...conds, { field: f.apiName, op: defaultOp(f), value: f.type === 'checkbox' ? 'true' : '' }]); setActive(f.apiName); setSearch(''); };
  const upd = (i, c) => setConds(conds.map((x, j) => (j === i ? c : x)));
  const remove = (i) => setConds(conds.filter((_, j) => j !== i));
  const ready = conds.filter((c) => (sysDef(c.field)
    ? !(sysDef(c.field).multi && !(c.value || []).length) && !(c.period === 'last_n_days' && !c.n)
    : NO_VALUE_OPS.includes(c.op) || (Array.isArray(c.value) ? c.value.some((v) => v !== '') : c.value !== '' && c.value != null)));

  return (
    <div className="filter-panel bigin-fp">
      <div className="fp-head">
        <button className="icon-btn" title="Close" onClick={onClose}><ChevronLeft size={16} /></button>
        <b>Filter {meta.modules[module].plural}</b>
      </div>
      <div className="fp-search">
        <input value={search} placeholder={conds.length ? 'Add another field' : ''} onChange={(e) => setSearch(e.target.value)} />
        {!search && <Search size={14} />}
      </div>
      <div className="fp-list">
        {conds.map((c, i) => {
          const def = sysDef(c.field);
          if (def) {
            return (
              <div key={c.field} className={`fp-block${active === c.field ? ' on' : ''}`} onMouseDown={() => setActive(c.field)}>
                <div className="fp-block-head"><span>{def.label}</span><button className="icon-btn" title="Remove" onClick={() => remove(i)}><X size={15} /></button></div>
                <SystemCondition def={def} cond={c} onChange={(nc) => upd(i, nc)} />
              </div>
            );
          }
          const f = fieldMap[c.field];
          return (
            <div key={c.field} className={`fp-block${active === c.field ? ' on' : ''}`} onMouseDown={() => setActive(c.field)}>
              <div className="fp-block-head">
                <span>{f.label}</span>
                <button className="icon-btn" title="Remove" onClick={() => remove(i)}><X size={15} /></button>
              </div>
              <Pick compact value={c.op} options={opsFor(f.type).map(([v, l]) => ({ value: v, label: l }))}
                onChange={(op) => upd(i, { ...c, op, value: op === 'between' ? ['', ''] : Array.isArray(c.value) && !['picklist', 'multiselect', 'tags', 'stage', 'owner', 'user'].includes(f.type) ? '' : c.value })} />
              <ConditionValue field={f} cond={c} module={module} onChange={(nc) => upd(i, nc)} />
            </div>
          );
        })}
        {(!conds.length || search) && sysRest.length > 0 && <div className="fp-section">System Defined Filters</div>}
        {(!conds.length || search) && sysRest.map((d) => (
          <label key={d.key} className="fp-field chk"><input type="checkbox" checked={false} onChange={() => addSys(d)} /> {d.label}</label>
        ))}
        {(!conds.length || search) && <div className="fp-section">Filter By Fields</div>}
        {(!conds.length || search) && rest.map((f) => (
          <label key={f.apiName} className="fp-field chk">
            <input type="checkbox" checked={false} onChange={() => add(f)} /> {f.label}
          </label>
        ))}
      </div>
      <div className="fp-foot">
        <button className="btn primary" disabled={!ready.length && !applied?.length} onClick={() => onApply(ready)}>Apply Filter</button>
        <button className="btn" onClick={() => { setConds([]); onApply([]); }}>Clear</button>
      </div>
    </div>
  );
}
