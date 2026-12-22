import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { toInputDate, toInputDateTime } from '../utils/format';
import { TagChip, usePopover } from './common';

export function LookupInput({ module, value, onChange, placeholder }) {
  const { open, setOpen, ref } = usePopover();
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const timer = useRef();
  useEffect(() => {
    if (!open) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { data } = await api.get(`/records/${module}/lookup`, { params: { q } });
      setItems(data);
    }, 200);
  }, [q, open, module]);
  return (
    <div className="lookup" ref={ref}>
      {value?.name ? (
        <div className="lookup-value" onClick={() => setOpen(true)}>
          <span>{value.name}</span>
          <X size={14} onClick={(e) => { e.stopPropagation(); onChange(null); }} />
        </div>
      ) : (
        <div className="input-icon">
          <input value={q} placeholder={placeholder || 'Search...'} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} />
          <Search size={14} />
        </div>
      )}
      {open && (
        <div className="lookup-menu">
          {items.length === 0 && <div className="muted pad">No records found</div>}
          {items.map((it) => (
            <div key={it.id} className="lookup-item" onClick={() => { onChange({ id: it.id, name: it.name, module, Account_Name: it.Account_Name }); setOpen(false); setQ(''); }}>
              <div>{it.name}</div>
              {it.sub && <small className="muted">{it.sub}</small>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TagPicker({ module, value = [], onChange }) {
  const { meta } = useApp();
  const { open, setOpen, ref } = usePopover();
  const [q, setQ] = useState('');
  const all = meta.tags[module] || [];
  const colors = Object.fromEntries(all.map((t) => [t.name, t.color]));
  const names = value.map((t) => t.name);
  const filtered = all.filter((t) => !names.includes(t.name) && t.name.toLowerCase().includes(q.toLowerCase()));
  const add = (name) => {
    if (!name || names.includes(name)) return;
    onChange([...value, { name, color: colors[name] }]);
    setQ('');
  };
  return (
    <div className="tagpicker" ref={ref}>
      <div className="tagpicker-box" onClick={() => setOpen(true)}>
        {value.map((t) => <TagChip key={t.name} tag={t} colors={colors} onRemove={() => onChange(value.filter((x) => x.name !== t.name))} />)}
        <input value={q} placeholder={value.length ? '' : '+ Tag'} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(q.trim()); } }} />
      </div>
      {open && (filtered.length > 0 || q) && (
        <div className="lookup-menu">
          {filtered.slice(0, 30).map((t) => (
            <div key={t.name} className="lookup-item" onClick={() => add(t.name)}><TagChip tag={t} /></div>
          ))}
          {q && !all.some((t) => t.name.toLowerCase() === q.toLowerCase()) && (
            <div className="lookup-item" onClick={() => add(q.trim())}>+ Create tag "<b>{q}</b>"</div>
          )}
        </div>
      )}
    </div>
  );
}

const RELATED_MODULES = [['Contacts', 'Contact'], ['Accounts', 'Company'], ['Pipelines', 'Deal']];

export default function FieldInput({ field, value, onChange, values = {}, module }) {
  const { meta } = useApp();
  const t = field.type;
  const set = (v) => onChange(v);

  if (field.readOnly) return <input disabled value={typeof value === 'object' && value ? value.name : value ?? ''} />;

  switch (t) {
    case 'textarea':
      return <textarea rows={3} value={value ?? ''} onChange={(e) => set(e.target.value)} />;
    case 'number':
    case 'currency':
    case 'percent':
      return <input type="number" step="any" value={value ?? ''} onChange={(e) => set(e.target.value === '' ? null : e.target.value)} />;
    case 'date':
      return <input type="date" value={toInputDate(value)} onChange={(e) => set(e.target.value || null)} />;
    case 'datetime':
      return <input type="datetime-local" value={toInputDateTime(value)} onChange={(e) => set(e.target.value ? new Date(e.target.value).toISOString() : null)} />;
    case 'checkbox':
      return <input type="checkbox" className="cb" checked={!!value} onChange={(e) => set(e.target.checked)} />;
    case 'email':
      return <input type="email" value={value ?? ''} onChange={(e) => set(e.target.value)} />;
    case 'phone':
      return <input type="tel" value={value ?? ''} onChange={(e) => set(e.target.value)} />;
    case 'url':
      return <input type="url" value={value ?? ''} placeholder="https://" onChange={(e) => set(e.target.value)} />;
    case 'picklist':
      return (
        <select value={value ?? ''} onChange={(e) => set(e.target.value || null)}>
          <option value="">-None-</option>
          {(field.options || []).map((o) => <option key={o}>{o}</option>)}
          {value && !(field.options || []).includes(value) && <option>{value}</option>}
        </select>
      );
    case 'multiselect': {
      const arr = Array.isArray(value) ? value : [];
      return (
        <div className="multi">
          {(field.options || []).map((o) => (
            <label key={o} className="chk">
              <input type="checkbox" checked={arr.includes(o)} onChange={(e) => set(e.target.checked ? [...arr, o] : arr.filter((x) => x !== o))} /> {o}
            </label>
          ))}
        </div>
      );
    }
    case 'owner':
    case 'user':
      return (
        <select value={value?.id ?? ''} onChange={(e) => { const u = meta.users.find((x) => x.id === e.target.value); set(u ? { id: u.id, name: u.name } : null); }}>
          {t === 'user' && <option value="">-None-</option>}
          {meta.users.filter((u) => u.active || u.id === value?.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      );
    case 'lookup':
      return <LookupInput module={field.lookupModule} value={value} onChange={set} />;
    case 'related': {
      const rm = value?.module || values.__relatedModule || 'Contacts';
      return (
        <div className="related-input">
          <select value={rm} onChange={(e) => { onChange({ __switch: e.target.value }); }}>
            {RELATED_MODULES.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select>
          <LookupInput module={rm} value={value} onChange={(v) => set(v ? { ...v, module: rm } : null)} />
        </div>
      );
    }
    case 'tags':
      return <TagPicker module={module} value={value || []} onChange={set} />;
    case 'pipeline':
      return (
        <select value={value?.id ?? ''} onChange={(e) => { const p = meta.pipelines.find((x) => x.id === e.target.value); set(p ? { id: p.id, name: p.name } : null); }}>
          {meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      );
    case 'stage': {
      const p = meta.pipelines.find((x) => x.id === values.Pipeline?.id) || meta.pipelines[0];
      return (
        <select value={value ?? ''} onChange={(e) => set(e.target.value)}>
          {(p?.subPipelines || []).map((sp) => (
            <optgroup key={sp.name} label={sp.name}>
              {sp.stages.map((s) => <option key={s.name}>{s.name}</option>)}
            </optgroup>
          ))}
        </select>
      );
    }
    default:
      return <input value={value ?? ''} onChange={(e) => set(e.target.value)} />;
  }
}
