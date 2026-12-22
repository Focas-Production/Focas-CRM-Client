import { DuplicateWarning } from './Duplicates';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, ChevronDown, Contact as ContactIcon, ThumbsUp, ThumbsDown } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import FieldInput, { LookupInput } from './FieldInput';
import { Pick } from './FilterPanel';
import { usePopover } from './common';
import { toInputDate } from '../utils/format';

// Bigin's create/edit form: a panel that slides in from the right, labels on the left,
// the owner (Host for events) picked at the top right, fields in the order of the Bigin layout.

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const combine = (date, time) => (date ? new Date(`${date}T${time || '00:00'}`).toISOString() : null);
const nextHour = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; };

// Fields of the form in Bigin's order (for deals: the layout of the chosen pipeline)
export function layoutFields(fields, module, values) {
  const pname = module === 'Pipelines' ? values?.Pipeline?.name : null;
  const anyLayout = fields.some((f) => f.inLayout !== undefined);
  return fields
    .filter((f) => (anyLayout ? f.inLayout !== false : f.inForm !== false))
    .filter((f) => !pname || !f.layouts || f.layouts[pname])
    .map((f) => {
      const l = pname && f.layouts?.[pname];
      return l ? { ...f, section: l.section, order: l.order, label: l.label || f.label, required: !!l.required } : f;
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function OwnerPick({ label, value, onChange }) {
  const { meta } = useApp();
  const { open, setOpen, ref } = usePopover();
  const [q, setQ] = useState('');
  const users = meta.users.filter((u) => (u.active || u.id === value?.id) && u.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="sp-owner" ref={ref}>
      <span className="sp-owner-l">{label}</span>
      <button type="button" className="sp-owner-btn" onClick={() => setOpen(!open)}>
        <span className="sp-av">{(value?.name || '?')[0].toUpperCase()}</span>
        <span>{value?.name}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="pick-menu right">
          <div className="pick-search"><input autoFocus placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="pick-list">
            {users.map((u) => (
              <div key={u.id} className={`pick-opt${u.id === value?.id ? ' sel' : ''}`} onClick={() => { onChange({ id: u.id, name: u.name }); setOpen(false); }}>
                <span className="pick-av">{u.name[0].toUpperCase()}</span><span className="grow"><span className="pick-l">{u.name}</span>{u.email && <span className="pick-sub">{u.email}</span>}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const Row = ({ label, required, children, top }) => (
  <div className={`sp-row${top ? ' top' : ''}`}>
    <label>{label}</label>
    <div className={`sp-in${required ? ' sp-req' : ''}`}>{children}</div>
  </div>
);

function EditOptions() {
  const { isAdmin } = useApp();
  const nav = useNavigate();
  return isAdmin ? <a className="link" onClick={() => nav('/settings/fields')}>Edit Options</a> : null;
}

function Picklist({ field, value, onChange, placeholder }) {
  const opts = [...(field.options || []), ...(value && !(field.options || []).includes(value) ? [value] : [])];
  return (
    <div className="sp-pl"><Pick value={value || ''} placeholder={placeholder || '-None-'} search={opts.length > 10} header={<EditOptions />} onChange={(v) => onChange(v || null)}
      options={[{ value: '', label: '-None-' }, ...opts.map((o) => ({ value: o, label: o }))]} /></div>
  );
}

function StagePick({ values, value, onChange }) {
  const { meta } = useApp();
  const p = meta.pipelines.find((x) => x.id === values.Pipeline?.id) || meta.pipelines[0];
  const sp = p?.subPipelines.find((s) => s.name === values.Sub_Pipeline) || p?.subPipelines[0];
  const icon = (t) => (t === 'won' ? <span className="stage-ico won"><ThumbsUp size={12} /></span> : t === 'lost' ? <span className="stage-ico lost"><ThumbsDown size={12} /></span> : null);
  return <Pick value={value || ''} placeholder="Choose a stage" search={false} onChange={onChange} options={(sp?.stages || []).map((s) => ({ value: s.name, label: s.name, icon: icon(s.type) }))} />;
}

// One field, Bigin style
function Input({ f, values, setField, module }) {
  const v = values[f.apiName];
  if (f.type === 'picklist') return <Picklist field={f} value={v} onChange={(x) => setField(f, x)} />;
  if (f.type === 'stage') return <StagePick values={values} value={v} onChange={(x) => setField(f, x)} />;
  if (f.type === 'currency') return <div className="sp-cur"><input type="number" step="any" value={v ?? ''} onChange={(e) => setField(f, e.target.value === '' ? null : e.target.value)} /><span>₹</span></div>;
  if (f.type === 'checkbox') return <div className="sp-cbbox"><input type="checkbox" className="cb" checked={!!v} onChange={(e) => setField(f, e.target.checked)} /></div>;
  if (f.type === 'textarea') return <textarea rows={1} placeholder={module === 'Pipelines' && f.apiName === 'Description' ? 'A few words about this deal' : ''} value={v ?? ''} onChange={(e) => setField(f, e.target.value)} />;
  if (f.type === 'lookup' && f.lookupModule === 'Contacts') return <div className="sp-lookup"><LookupInput module="Contacts" value={v} onChange={(x) => setField(f, x)} placeholder="" /><ContactIcon size={15} className="sp-lookup-ico" /></div>;
  if (f.type === 'related') return <RelatedPick value={v} onChange={(x) => setField(f, x)} />;
  return <FieldInput field={f} value={v} values={values} module={module} onChange={(x) => setField(f, x)} />;
}

// "Related To": one search box over Contacts, Companies and Pipelines (Bigin shows the module as a tab)
function RelatedPick({ value, onChange, modules = [['Contacts', 'Contacts'], ['Accounts', 'Companies'], ['Pipelines', 'Pipelines']] }) {
  const [m, setM] = useState(value?.module || modules[0][0]);
  return (
    <div className="sp-related">
      <select value={m} onChange={(e) => { setM(e.target.value); onChange(null); }}>
        {modules.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <LookupInput module={m} value={value} placeholder={`Search ${modules.map((x) => x[1]).join('/')}`} onChange={(x) => onChange(x ? { ...x, module: m } : null)} />
    </div>
  );
}

const REMINDERS = ['5 mins before start time', '10 mins before start time', '15 mins before start time', '30 mins before start time', '1 hour before start time', '1 day before start time'];

export default function RecordFormModal({ module, record, initial = {}, onClose, onSaved }) {
  const { meta, user, toast, isAdmin } = useApp();
  const nav = useNavigate();
  const mod = meta.modules[module];
  const all = meta.fields[module];
  const isEdit = !!record?.id;
  const fmap = Object.fromEntries(all.map((f) => [f.apiName, f]));

  const blank = () => {
    const v = { ...initial };
    for (const f of all) {
      if (v[f.apiName] !== undefined) continue;
      if (f.defaultValue != null) v[f.apiName] = f.defaultValue;
    }
    if (!v.Owner) v.Owner = { id: user.id, name: user.name };
    if (module === 'Pipelines') {
      const p = meta.pipelines.find((x) => x.id === v.Pipeline?.id) || meta.pipelines[0];
      if (p) v.Pipeline ||= { id: p.id, name: p.name };
    }
    if (module === 'Events') {
      v.Event_Title ??= 'New Event';
      const s = nextHour();
      v.Start_DateTime ||= s.toISOString();
      v.End_DateTime ||= new Date(s.getTime() + 3600000).toISOString();
    }
    if (module === 'Tasks') v.Status ||= 'In Progress';
    if (module === 'Calls') {
      v.Call_Type ||= 'Outbound';
      v.Call_Status ||= 'Scheduled';
      v.Call_Start_Time ||= nextHour().toISOString();
      if (v.Related_To?.module === 'Contacts' && !v.Who_Id) { v.Who_Id = { id: v.Related_To.id, name: v.Related_To.name, module: 'Contacts' }; v.Related_To = null; }
    }
    return v;
  };
  const [values, setValues] = useState(() => (isEdit ? { ...record } : blank()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dups, setDups] = useState(null);
  const [repeat, setRepeat] = useState(record?.Recurring_Activity || initial.Recurring_Activity || null);
  const [showRepeat, setShowRepeat] = useState(!!repeat);

  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const fields = useMemo(() => layoutFields(all, module, values), [all, module, values.Pipeline?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  const pipeline = meta.pipelines.find((x) => x.id === values.Pipeline?.id);
  const shown = fields.filter((f) => !f.readOnly && f.apiName !== 'Owner' && f.type !== 'tags'
    && !(f.apiName === 'Sub_Pipeline' && (pipeline?.subPipelines.length || 0) < 2));

  const setField = (f, v) => {
    setValues((prev) => {
      if (v && v.__switch) return { ...prev, [f.apiName]: null, __relatedModule: v.__switch };
      const next = { ...prev, [f.apiName]: v };
      if (f.type === 'pipeline') next.Stage = null;
      if (f.apiName === 'Sub_Pipeline') next.Stage = null;
      // Picking a contact on a deal fills the company too (Bigin behaviour)
      if (module === 'Pipelines' && f.apiName === 'Contact_Name' && v?.Account_Name?.id && !prev.Account_Name) next.Account_Name = v.Account_Name;
      return next;
    });
  };
  const set = (k, v) => setValues((p) => ({ ...p, [k]: v }));

  const save = async (andNew, ignoreDups = false) => {
    setError('');
    const payload = {};
    const SYS = ['Created_By', 'Modified_By', 'Created_Time', 'Modified_Time', 'Last_Activity_Time', 'Full_Name', 'Closed_Time', 'Unsubscribed_Mode', 'Unsubscribed_Time'];
    const editable = new Set(all.filter((f) => !f.readOnly && !SYS.includes(f.apiName)).map((f) => f.apiName));
    for (const k of Object.keys(values)) {
      if (!editable.has(k)) continue;
      if (isEdit && JSON.stringify(values[k] ?? null) === JSON.stringify(record[k] ?? null)) continue;
      payload[k] = values[k];
    }
    if (module === 'Calls') {
      const who = values.Who_Id?.name || values.Related_To?.name || values.Dialled_Number || '';
      if (!isEdit || !values.Subject) payload.Subject = `${values.Call_Type === 'Inbound' ? 'Incoming call from' : values.Call_Type === 'Missed' ? 'Missed call from' : 'Outgoing call to'} ${who}`.trim();
      if (values.Call_Type !== 'Outbound' && values.Call_Status === 'Scheduled') payload.Call_Status = 'Completed';
    }
    const check = module === 'Calls' ? [] : fields;
    for (const f of check) {
      if (isEdit && !(f.apiName in payload)) continue;
      if (f.required && f.type !== 'stage' && f.apiName !== 'Sub_Pipeline' && (payload[f.apiName] == null || payload[f.apiName] === '')) return setError(`${f.label} is required`);
    }
    if (module === 'Pipelines' && !payload.Stage) return setError('Stage is required');
    if (module === 'Calls' && !payload.Call_Start_Time) return setError('Call Start Time is required');
    setSaving(true);
    try {
      if (['Tasks', 'Events'].includes(module) && (repeat || isEdit)) payload.Recurring_Activity = showRepeat ? repeat : null;
      if (!isEdit && !ignoreDups && ['Contacts', 'Accounts'].includes(module)) {
        const { data: found } = await api.post(`/records/${module}/check-duplicates`, { data: payload });
        if (found.length) { setDups({ found, andNew }); setSaving(false); return; }
      }
      setDups(null);
      const { data } = isEdit ? await api.patch(`/records/${module}/${record.id}`, payload) : await api.post(`/records/${module}`, payload);
      toast(`${mod.singular} ${isEdit ? 'updated' : 'created'}`);
      onSaved?.(data);
      if (andNew) setValues(blank());
      else onClose();
    } catch (e) {
      setError(e.message);
    }
    setSaving(false);
  };

  // ---------- rows ----------
  const fieldRow = (f) => (
    <Row key={f.apiName} label={f.label} required={f.required} top={['textarea', 'multiselect'].includes(f.type)}>
      <Input f={f} values={values} setField={setField} module={module} />
    </Row>
  );
  const repeatRow = (
    <Row key="repeat" label="Repeat">
      <input type="checkbox" className="cb" checked={showRepeat} onChange={(e) => { setShowRepeat(e.target.checked); if (e.target.checked && !repeat) setRepeat({ freq: 'daily', interval: 1, ends: 'never' }); }} />
      {showRepeat && <RepeatEditor value={repeat} onChange={(r) => { setRepeat(r); if (!r) setShowRepeat(false); }} />}
    </Row>
  );
  const reminderRow = (key, label, opts, def) => (
    <Row key={key} label={label}>
      <input type="checkbox" className="cb" checked={!!values[key]} onChange={(e) => set(key, e.target.checked ? def : null)} />
      {values[key] && <select className="sp-inline" value={values[key]} onChange={(e) => set(key, e.target.value)}>{[...new Set([...opts, values[key]])].map((o) => <option key={o}>{o}</option>)}</select>}
    </Row>
  );

  let body;
  let ownerLabel = `${mod.singular} Owner`;
  if (module === 'Tasks') {
    const f = (k) => fmap[k] && fieldRow(layoutFields(all, module).find((x) => x.apiName === k) || fmap[k]);
    body = [{
      name: 'Task Information',
      rows: [
        fmap.Subject && <Row key="s" label="Task Name" required><input autoFocus value={values.Subject || ''} onChange={(e) => set('Subject', e.target.value)} /></Row>,
        f('Due_Date'), f('Task_Category'), repeatRow,
        reminderRow('Remind_At', 'Reminder', ['On due date at 9:00 AM', 'On due date at 10:00 AM', '1 day before at 9:00 AM'], 'On due date at 9:00 AM'),
        fmap.Related_To && <Row key="rt" label="Related To"><RelatedPick value={values.Related_To} onChange={(x) => set('Related_To', x)} /></Row>,
        f('Description'),
        <div key="flags" className="sp-flags">
          <label className="chk"><input type="checkbox" checked={['High', 'Highest'].includes(values.Priority)} onChange={(e) => set('Priority', e.target.checked ? 'High' : 'Normal')} /> Mark as High Priority</label>
          <label className="chk"><input type="checkbox" checked={values.Status === 'Completed'} onChange={(e) => set('Status', e.target.checked ? 'Completed' : 'In Progress')} /> Mark as completed</label>
        </div>,
      ],
    }];
  } else if (module === 'Events') {
    ownerLabel = 'Host';
    const s = values.Start_DateTime ? new Date(values.Start_DateTime) : nextHour();
    const e = values.End_DateTime ? new Date(values.End_DateTime) : new Date(s.getTime() + 3600000);
    const setRange = (sd, st, ed, et) => setValues((p) => ({ ...p, Start_DateTime: combine(sd, st), End_DateTime: combine(ed, et) }));
    const users = meta.users.filter((u) => u.active);
    body = [{
      name: 'Event Information',
      rows: [
        <Row key="t" label="Title" required><input autoFocus value={values.Event_Title || ''} onChange={(x) => set('Event_Title', x.target.value)} /></Row>,
        <Row key="dt" label="Date & Time" required>
          <div className="sp-range">
            <input type="date" value={localDate(s)} onChange={(x) => setRange(x.target.value, values.All_day ? '00:00' : localTime(s), x.target.value > localDate(e) ? x.target.value : localDate(e), values.All_day ? '23:59' : localTime(e))} />
            {!values.All_day && <input type="time" value={localTime(s)} onChange={(x) => setRange(localDate(s), x.target.value, localDate(e), localTime(e))} />}
            <span>to</span>
            {!values.All_day && <input type="time" value={localTime(e)} onChange={(x) => setRange(localDate(s), localTime(s), localDate(e), x.target.value)} />}
            <input type="date" value={localDate(e)} onChange={(x) => setRange(localDate(s), localTime(s), x.target.value, localTime(e))} />
            <label className="chk"><input type="checkbox" checked={!!values.All_day} onChange={(x) => set('All_day', x.target.checked)} /> All day</label>
          </div>
        </Row>,
        repeatRow,
        reminderRow('Remind_At', 'Reminder', REMINDERS, '15 mins before start time'),
        <Row key="v" label="Location"><input value={values.Venue || ''} onChange={(x) => set('Venue', x.target.value)} /></Row>,
        fmap.Related_To && <Row key="rt" label="Related To"><RelatedPick value={values.Related_To} onChange={(x) => set('Related_To', x)} /></Row>,
        fmap.Participants && (
          <Row key="p" label="Participants">
            <Pick multi value={Array.isArray(values.Participants) ? values.Participants : []} placeholder="Add participants" onChange={(x) => set('Participants', x)}
              options={users.map((u) => ({ value: u.name, label: u.name, sub: u.email, avatar: u.name[0].toUpperCase() }))} />
          </Row>
        ),
        fmap.Description && fieldRow(fmap.Description),
      ],
    }];
  } else if (module === 'Calls') {
    ownerLabel = 'Call Owner';
    const ct = values.Call_Type || 'Outbound';
    const st = values.Call_Start_Time ? new Date(values.Call_Start_Time) : nextHour();
    const scheduled = ct === 'Outbound' && values.Call_Status === 'Scheduled';
    const purpose = ct === 'Inbound' ? 'Purpose Of Incoming Call' : 'Purpose Of Outgoing Call';
    body = [
      {
        name: 'Call Information',
        rows: [
          <Row key="w" label="To/From" required><div className="sp-lookup"><LookupInput module="Contacts" value={values.Who_Id} placeholder="" onChange={(x) => set('Who_Id', x ? { ...x, module: 'Contacts' } : null)} /><ContactIcon size={15} className="sp-lookup-ico" /></div></Row>,
          <Row key="rt" label="Related To"><RelatedPick value={values.Related_To} modules={[['Accounts', 'Companies'], ['Pipelines', 'Pipelines']]} onChange={(x) => set('Related_To', x)} /></Row>,
          <Row key="ct" label="Call Type" required>
            <Pick value={ct} search={false} onChange={(x) => setValues((p) => ({ ...p, Call_Type: x, Call_Status: x === 'Outbound' ? 'Scheduled' : 'Completed' }))} options={['Outbound', 'Inbound', 'Missed'].map((o) => ({ value: o, label: o }))} />
          </Row>,
          ct === 'Outbound' && (
            <Row key="cs" label="Outgoing Call Status" required>
              <Pick value={['Scheduled', 'Completed'].includes(values.Call_Status) ? values.Call_Status : 'Completed'} search={false} onChange={(x) => set('Call_Status', x)} options={['Scheduled', 'Completed'].map((o) => ({ value: o, label: o }))} />
            </Row>
          ),
          <Row key="st" label="Call Start Time" required>
            <div className="sp-range">
              <input type="date" value={localDate(st)} onChange={(x) => set('Call_Start_Time', combine(x.target.value, localTime(st)))} />
              <input type="time" value={localTime(st)} onChange={(x) => set('Call_Start_Time', combine(localDate(st), x.target.value))} />
            </div>
          </Row>,
          scheduled
            ? <Row key="rm" label="Reminder"><Picklist field={fmap.Reminder || { options: [] }} value={values.Reminder} onChange={(x) => set('Reminder', x)} /></Row>
            : ct !== 'Missed' && <Row key="cd" label="Call Duration" required><input placeholder="mm:ss" value={values.Call_Duration || ''} onChange={(x) => set('Call_Duration', x.target.value)} /></Row>,
          !scheduled && fmap.Description && <Row key="d" label="Description" top><textarea rows={3} value={values.Description || ''} onChange={(x) => set('Description', x.target.value)} /></Row>,
        ],
      },
      {
        name: purpose,
        rows: [
          fmap.Call_Purpose && <Row key="cp" label="Call Purpose"><Picklist field={fmap.Call_Purpose} value={values.Call_Purpose} onChange={(x) => set('Call_Purpose', x)} /></Row>,
          fmap.Call_Agenda && <Row key="ca" label="Call Agenda" top><textarea rows={3} value={values.Call_Agenda || ''} onChange={(x) => set('Call_Agenda', x.target.value)} /></Row>,
        ],
      },
    ];
  } else {
    if (module === 'Pipelines') ownerLabel = 'Deal Owner';
    const secs = [];
    for (const f of shown) {
      let s = secs.find((x) => x.name === (f.section || 'Information'));
      if (!s) secs.push((s = { name: f.section || 'Information', rows: [] }));
      s.rows.push(fieldRow(f));
    }
    body = secs;
  }
  const owner = fmap.Owner;
  ownerLabel = module === 'Events' ? 'Host' : 'Owner';

  return (
    <div className="sp-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="sp-panel">
        <div className="sp-head">
          <div className="row gap">
            <h3>{isEdit ? `Edit ${mod.singular}` : `Create ${module === 'Calls' ? 'Call' : mod.singular}`}</h3>
            {module === 'Pipelines' && !isEdit && meta.pipelines.length > 1 && !initial.Pipeline && (
              <Pick compact search={false} value={values.Pipeline?.id} onChange={(pid) => { const p = meta.pipelines.find((x) => x.id === pid); setValues((v) => ({ ...v, Pipeline: { id: p.id, name: p.name }, Stage: null, Sub_Pipeline: null })); }}
                options={meta.pipelines.map((p) => ({ value: p.id, label: p.name }))} />
            )}
          </div>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="sp-body">
          {dups && <DuplicateWarning module={module} matches={dups.found} onCancel={() => setDups(null)} onIgnore={() => save(dups.andNew, true)} />}
          {body.map((s, i) => (
            <div key={s.name} className="sp-sec">
              <div className="sp-sec-h">
                <span>{s.name}</span>
                {i === 0 && owner && <OwnerPick label={ownerLabel} value={values.Owner} onChange={(u) => set('Owner', u)} />}
              </div>
              {s.rows.filter(Boolean)}
            </div>
          ))}
        </div>
        <div className="sp-foot">
          {isAdmin ? <a className="link" onClick={() => { onClose(); nav('/settings/fields'); }}>Manage Fields</a> : <span />}
          <span className="grow" />
          {error && <span className="error-text">{error}</span>}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={saving} onClick={() => save(false)}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

// Bigin "Repeat" for tasks and events
function RepeatEditor({ value, onChange }) {
  const r = value || { freq: 'daily', interval: 1, ends: 'never' };
  const set = (patch) => onChange({ ...r, ...patch });
  const unit = { daily: 'day(s)', weekly: 'week(s)', monthly: 'month(s)', yearly: 'year(s)' }[r.freq];
  return (
    <div className="repeat-row">
      <select value={r.freq || 'daily'} onChange={(e) => set({ freq: e.target.value })}>
        <option value="daily">Daily</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
        <option value="yearly">Yearly</option>
      </select>
      <span>every</span>
      <input type="number" min="1" max="99" value={r.interval || 1} onChange={(e) => set({ interval: e.target.value })} />
      <span>{unit}</span>
      <span className="sep">Ends</span>
      <select value={r.ends || 'never'} onChange={(e) => set({ ends: e.target.value })}>
        <option value="never">Never</option>
        <option value="after">After</option>
        <option value="on">On</option>
      </select>
      {r.ends === 'after' && <><input type="number" min="2" max="100" value={r.count || 2} onChange={(e) => set({ count: e.target.value })} /><span>times</span></>}
      {r.ends === 'on' && <input type="date" value={toInputDate(r.until) || ''} onChange={(e) => set({ until: e.target.value })} />}
    </div>
  );
}
