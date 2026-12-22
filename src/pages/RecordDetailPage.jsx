import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, MoreVertical, Pencil, Trash2, Copy, Check, X, Phone, Mail,
  PhoneCall, CalendarDays, CheckSquare, Plus, Crown, MapPin, Building2, Globe, Smartphone, Download, Paperclip, IndianRupee, Calendar, User as UserIcon, Hash,
  UserPlus, RefreshCw, StickyNote, MessageCircle, Workflow, ChevronDown, ThumbsUp, ThumbsDown, Tag, Eye, Combine,
} from 'lucide-react';
import { EmailCompose, EmailsPanel, WhatsAppPanel } from '../components/Channels';
import { api, downloadUrl } from '../api';
import { MODULE_TO_SLUG, SLUG_TO_MODULE, useApp } from '../store/AppContext';
import FieldValue from '../components/FieldValue';
import FieldInput, { TagPicker } from '../components/FieldInput';
import RecordFormModal, { layoutFields } from '../components/RecordFormModal';
import { Pick } from '../components/FilterPanel';
import { ActivitiesTab, ActivityDetail, RowActions } from '../components/ActivityViews';
import { Avatar, Dropdown, Empty, Spinner } from '../components/common';
import { MergeModal } from '../components/Duplicates';
import { displayValue, fmtDate, fmtDateTime, fmtMoney } from '../utils/format';

const BASIC = {
  Contacts: ['Email', 'Phone', 'Mobile'],
  Accounts: ['Phone', 'Website'],
  Pipelines: ['Amount', 'Closing_Date', 'Contact_Name'],
  Products: ['Product_Code', 'Unit_Price'],
};
const BASIC_ICON = { Email: Mail, Phone: Phone, Mobile: Smartphone, Website: Globe, Amount: IndianRupee, Closing_Date: Calendar, Contact_Name: UserIcon, Product_Code: Hash, Unit_Price: IndianRupee };

// Bigin's stage cell: a short progress line (green when won, red when lost) and a thumb for closed stages
function StageCell({ deal, pipe }) {
  const sp = pipe?.subPipelines.find((x) => x.name === deal.Sub_Pipeline) || pipe?.subPipelines[0];
  const stages = sp?.stages || [];
  const i = stages.findIndex((x) => x.name === deal.Stage);
  const type = stages[i]?.type || deal._stageType;
  const pct = type === 'won' || type === 'lost' ? 100 : stages.length ? Math.round(((i + 1) / stages.length) * 100) : 0;
  return (
    <span className="stage-cell">
      <span className="stage-line"><span className={type} style={{ width: `${pct}%` }} /></span>
      {deal.Stage}
      {type === 'won' && <ThumbsUp size={14} className="thumb won" />}
      {type === 'lost' && <ThumbsDown size={14} className="thumb lost" />}
    </span>
  );
}

function DealsTab({ deals, secondary, onAdd, onEdit, onLogCall, onTask, onDelete }) {
  const { meta, can } = useApp();
  // Bigin lists the pipelines in creation order; it opens the one with deals, else the default pipeline
  const pipes = [...meta.pipelines].sort((a, b) => a.id.localeCompare(b.id));
  const [kind, setKind] = useState('primary');
  const list = kind === 'primary' ? deals : secondary || [];
  const pickFor = (rows) => (pipes.find((p) => p.isDefault && rows.some((d) => d.Pipeline?.id === p.id)) || pipes.find((p) => rows.some((d) => d.Pipeline?.id === p.id)) || pipes.find((p) => p.isDefault) || pipes[0])?.id;
  const [pid, setPid] = useState(() => pickFor(deals));
  const p = pipes.find((x) => x.id === pid) || pipes[0];
  const rows = list.filter((d) => d.Pipeline?.id === p?.id);
  const count = (x) => list.filter((d) => d.Pipeline?.id === x.id).length;
  return (
    <div className="deals-tab bigin-card">
      <Dropdown trigger={<button className="records-kind">{kind === 'primary' ? 'Primary records' : 'Secondary records'} <ChevronDown size={14} /></button>}>
        {[['primary', 'Primary records'], ['secondary', 'Secondary records']].map(([k, l]) => (
          <div key={k} className={`dd-item${k === kind ? ' sel' : ''}`} data-close onClick={() => { setKind(k); setPid(pickFor(k === 'primary' ? deals : secondary || [])); }}>{l}</div>
        ))}
      </Dropdown>
      <div className="row between" style={{ marginTop: 14 }}>
        <div className="seg-pills">{pipes.map((x) => <a key={x.id} className={x.id === p?.id ? 'on' : ''} onClick={() => setPid(x.id)}>{x.name}{count(x) > 0 && <span className="pill-n">{count(x)}</span>}</a>)}</div>
        {kind === 'primary' && can('Pipelines', 'create') && p && <button className="btn outline-green round" onClick={() => onAdd(p)}><Plus size={14} /> Deal</button>}
      </div>
      <table className="bigin-table deals-table" style={{ marginTop: 14 }}>
        <thead><tr><th>Deal Name</th><th>Amount</th><th>Stage</th><th>Closing Date</th><th className="ra-th" /></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td><Link className="deal-name" to={`/pipelines/${d.id}`}>{d.Deal_Name}</Link> <Link className="peek" title="Open" to={`/pipelines/${d.id}`}><Eye size={15} /></Link></td>
              <td>{d.Amount != null && d.Amount !== '' ? fmtMoney(d.Amount) : ''}</td>
              <td><StageCell deal={d} pipe={p} /></td>
              <td>{fmtDate(d.Closing_Date)}</td>
              <RowActions onEdit={can('Pipelines', 'edit') ? () => onEdit(d) : null}
                items={[['Log a Call', PhoneCall, () => onLogCall(d)], ['Create a Task', CheckSquare, () => onTask(d)], ...(can('Pipelines', 'delete') ? [['Delete', Trash2, () => onDelete(d)]] : [])]} />
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="empty-row">This record doesn't have any {kind} deals.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

// Bigin "Products" on a pipeline record
function ProductsTab({ id, items: initial, canEdit, onSaved }) {
  const { toast } = useApp();
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState([]);
  const [updateAmount, setUpdateAmount] = useState(true);
  useEffect(() => setItems(initial), [initial]);
  useEffect(() => {
    if (!editing) return undefined;
    const t = setTimeout(() => api.get('/records/Products/lookup', { params: { q } }).then((r) => setOpts(r.data)), 200);
    return () => clearTimeout(t);
  }, [q, editing]);
  const total = (i) => Math.max((Number(i.unitPrice) || 0) * (Number(i.quantity) || 0) - (Number(i.discount) || 0), 0);
  const grand = items.reduce((a, i) => a + total(i), 0);
  const add = async (o) => {
    if (items.some((i) => i.productId === o.id)) return;
    const { data } = await api.get(`/records/Products/${o.id}`);
    setItems([...items, { productId: o.id, name: data.Product_Name, code: data.Product_Code || '', unitPrice: data.Unit_Price || 0, quantity: 1, discount: 0 }]);
    setQ('');
  };
  const upd = (k, f, v) => setItems(items.map((x, j) => (j === k ? { ...x, [f]: v } : x)));
  const save = async () => {
    try {
      await api.put(`/records/Pipelines/${id}/products`, { items, updateAmount });
      toast('Products saved', 'success');
      setEditing(false);
      onSaved();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <div className="deals-tab">
      <div className="row between">
        <b>Products</b>
        {canEdit && !editing && <button className="btn outline-green" onClick={() => setEditing(true)}>{items.length ? <><Pencil size={13} /> Edit Products</> : <><Plus size={14} /> Add Products</>}</button>}
      </div>
      {editing && (
        <div className="prod-search">
          <input placeholder="Search products to add" value={q} onChange={(e) => setQ(e.target.value)} />
          {opts.length > 0 && <div className="prod-opts">{opts.filter((o) => !items.some((i) => i.productId === o.id)).slice(0, 8).map((o) => <div key={o.id} className="pick-opt" onClick={() => add(o)}>{o.name}</div>)}</div>}
        </div>
      )}
      <table className="bigin-table" style={{ marginTop: 14 }}>
        <thead><tr><th>Product Name</th><th>Product Code</th><th className="num">List Price</th><th className="num">Quantity</th><th className="num">Discount</th><th className="num">Total</th>{editing && <th />}</tr></thead>
        <tbody>
          {items.map((i, k) => (
            <tr key={i.productId}>
              <td><Link className="link" to={`/products/${i.productId}`}>{i.name}</Link></td>
              <td>{i.code}</td>
              {editing ? (
                <>
                  <td className="num"><input className="num-in" type="number" value={i.unitPrice} onChange={(e) => upd(k, 'unitPrice', e.target.value)} /></td>
                  <td className="num"><input className="num-in" type="number" min="0" value={i.quantity} onChange={(e) => upd(k, 'quantity', e.target.value)} /></td>
                  <td className="num"><input className="num-in" type="number" min="0" value={i.discount} onChange={(e) => upd(k, 'discount', e.target.value)} /></td>
                </>
              ) : (
                <><td className="num">{fmtMoney(i.unitPrice)}</td><td className="num">{i.quantity}</td><td className="num">{fmtMoney(i.discount)}</td></>
              )}
              <td className="num">{fmtMoney(total(i))}</td>
              {editing && <td><button className="icon-btn" title="Remove" onClick={() => setItems(items.filter((_, j) => j !== k))}><X size={14} /></button></td>}
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={editing ? 7 : 6} className="empty-row">No products added to this pipeline record.</td></tr>}
          {items.length > 0 && <tr className="grand"><td colSpan={5} className="num"><b>Grand Total</b></td><td className="num"><b>{fmtMoney(grand)}</b></td>{editing && <td />}</tr>}
        </tbody>
      </table>
      {editing && (
        <div className="row gap" style={{ marginTop: 12 }}>
          <label className="chk grow"><input type="checkbox" checked={updateAmount} onChange={(e) => setUpdateAmount(e.target.checked)} /> Update the Amount of this pipeline record with the grand total</label>
          <button className="btn" onClick={() => { setItems(initial); setEditing(false); }}>Cancel</button>
          <button className="btn primary" onClick={save}>Save</button>
        </div>
      )}
    </div>
  );
}

function RelatedTable({ rows, slug, cols, empty }) {
  return (
    <table className="bigin-table">
      <thead><tr>{cols.map(([, l]) => <th key={l}>{l}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>{cols.map(([k], i) => <td key={k}>{i === 0 ? <Link className="link" to={`/${slug}/${r.id}`}>{r[k]}</Link> : typeof r[k] === 'object' ? r[k]?.name : r[k]}</td>)}</tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={cols.length} className="empty-row">{empty}</td></tr>}
      </tbody>
    </table>
  );
}

const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function FilesTab({ module, id, files, onChange }) {
  const { toast, can } = useApp();
  const [busy, setBusy] = useState(false);
  const upload = async (list) => {
    setBusy(true);
    try {
      for (const f of list) {
        if (f.size > 25 * 1048576) { toast(`${f.name} is larger than 25 MB`, 'error'); continue; }
        await api.post(`/records/${module}/${id}/files`, f, { params: { name: f.name, mime: f.type || undefined }, headers: { 'Content-Type': 'application/octet-stream' } });
      }
      toast('File attached');
      onChange();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };
  return (
    <div>
      {can(module, 'edit') && (
        <label className="dropzone small-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload([...e.dataTransfer.files]); }}>
          <Paperclip size={18} /> {busy ? 'Uploading…' : 'Drop files here or click to attach (max 25 MB)'}
          <input type="file" multiple hidden onChange={(e) => { upload([...e.target.files]); e.target.value = ''; }} />
        </label>
      )}
      <table className="bigin-table" style={{ marginTop: 14 }}>
        <thead><tr><th>File Name</th><th>Size</th><th>Attached By</th><th>Date Added</th><th /></tr></thead>
        <tbody>
          {files.map((f) => (
            <tr key={f.id}>
              <td><a className="link" href={downloadUrl(`/files/${f.id}`, { inline: 1 })} target="_blank" rel="noreferrer">{f.name}</a></td>
              <td>{fmtSize(f.size)}</td><td>{f.owner?.name}</td><td>{fmtDateTime(f.at)}</td>
              <td className="row gap end">
                <a className="icon-btn" title="Download" href={downloadUrl(`/files/${f.id}`)}><Download size={14} /></a>
                {can(module, 'edit') && <button className="icon-btn" title="Delete" onClick={async () => { if (window.confirm(`Delete ${f.name}?`)) { await api.delete(`/files/${f.id}`); onChange(); } }}><Trash2 size={14} /></button>}
              </td>
            </tr>
          ))}
          {files.length === 0 && <tr><td colSpan={5} className="empty-row">No files attached</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function DetailField({ field, record, module, onSaved, icon: Icon, bare }) {
  const { toast, can } = useApp();
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(record[field.apiName]);
  const editable = !field.readOnly && !['tags', 'recording'].includes(field.type) && can(module, 'edit');
  const save = async () => {
    try {
      const { data } = await api.patch(`/records/${module}/${record.id}`, { [field.apiName]: val });
      onSaved(data);
      setEditing(false);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <div className={`df ${editing ? 'editing' : ''} ${Icon ? 'basic' : ''} ${bare ? 'bare' : ''}`}>
      {Icon ? <span className="df-ico" title={field.label}><Icon size={16} /></span> : !bare && <div className="df-label">{field.label}</div>}
      {editing ? (
        <div className="df-edit">
          <FieldInput field={field} value={val} values={{ ...record, [field.apiName]: val }} module={module}
            onChange={(v) => setVal(v && v.__switch ? null : v)} />
          <button className="btn sm" onClick={() => setEditing(false)}><X size={13} /></button>
          <button className="btn sm primary" onClick={save}><Check size={13} /></button>
        </div>
      ) : (
        <div className="df-value" onClick={() => editable && (setVal(record[field.apiName]), setEditing(true))}>
          {record[field.apiName] == null || record[field.apiName] === '' || (Array.isArray(record[field.apiName]) && !record[field.apiName].length)
            ? <span className="muted">--</span>
            : <FieldValue field={field} value={record[field.apiName]} module={module} record={record} />}
          {editable && <Pencil size={12} className="df-pen" />}
        </div>
      )}
    </div>
  );
}

function StageBar({ record, onChange }) {
  const { meta } = useApp();
  const p = meta.pipelines.find((x) => x.id === record.Pipeline?.id);
  const sp = p?.subPipelines.find((s) => s.name === record.Sub_Pipeline) || p?.subPipelines[0];
  if (!sp) return null;
  const idx = sp.stages.findIndex((s) => s.name === record.Stage);
  return (
    <div className="stagebar">
      {sp.stages.map((s, i) => (
        <div key={s.name} className={`stage ${i < idx ? 'done' : ''} ${i === idx ? 'cur' : ''} ${s.type}`} onClick={() => onChange(s.name)} title={`Move to ${s.name}`}>
          {s.name}
        </div>
      ))}
    </div>
  );
}

// Bigin header: hover the owner, click the pencil, pick a user, Save
function OwnerEdit({ module, rec, onSaved }) {
  const { meta, can, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  const [val, setVal] = useState(null);
  const [busy, setBusy] = useState(false);
  const label = meta.fields[module]?.find((f) => f.apiName === 'Owner')?.label || 'Owner';
  const editable = can(module, 'edit') && !meta.fields[module]?.find((f) => f.apiName === 'Owner')?.readOnly;
  const close = () => { setOpen(false); setList(false); };
  const save = async () => {
    if (!val || val.id === rec.Owner?.id) return close();
    setBusy(true);
    try {
      await api.patch(`/records/${module}/${rec.id}`, { Owner: { id: val.id, name: val.name } });
      toast(`${label} changed`);
      close();
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };
  return (
    <div className="dh-owner-wrap">
      <div className="dh-owner"><Crown size={13} /> {rec.Owner?.name}
        {editable && <button className="dh-owner-edit" title={`Edit ${label}`} onClick={() => { setVal(rec.Owner || null); setOpen(true); setList(false); }}><Pencil size={13} /></button>}
      </div>
      {open && <>
        <div className="pop-backdrop" onClick={close} />
        <div className="owner-pop">
          <div className="owner-pop-h">Edit {MODULE_SINGULAR(meta, module)} Info</div>
          <div className="owner-pop-b">
            <label>{label}</label>
            <div className="owner-pick">
              <button className={`owner-sel ${list ? 'on' : ''}`} onClick={() => setList(!list)}><span>{val?.name || '-None-'}</span><ChevronDown size={14} /></button>
              {list && (
                <div className="owner-list">
                  {meta.users.filter((u) => u.active && u.id !== val?.id).map((u) => (
                    <div key={u.id} className="owner-opt" onClick={() => { setVal({ id: u.id, name: u.name }); setList(false); }}>
                      <Avatar name={u.name} size={28} />
                      <div><div>{u.name}</div><div className="muted small">{u.email}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="owner-pop-f">
            <button className="btn pill" onClick={close}>Cancel</button>
            <button className="btn primary pill" disabled={busy} onClick={save}>Save</button>
          </div>
        </div>
      </>}
    </div>
  );
}
const MODULE_SINGULAR = (meta, m) => meta.modules[m]?.singular || m;

export default function RecordDetailPage() {
  const { slug, id } = useParams();
  const module = SLUG_TO_MODULE[slug];
  const { meta, toast, user, can, isAdmin, dial } = useApp();
  const [sp] = useSearchParams();
  const [mailKey, setMailKey] = useState(0);
  const nav = useNavigate();
  const mod = meta.modules[module];
  const fields = meta.fields[module];
  const [rec, setRec] = useState(null);
  const [rel, setRel] = useState(null);
  const [tab, setTab] = useState(sp.get('tab') || 'timeline');
  const [modal, setModal] = useState(null);
  const [note, setNote] = useState('');
  const [editNote, setEditNote] = useState(null);

  const load = useCallback(async () => {
    try {
      const [{ data: r }, { data: rl }] = await Promise.all([api.get(`/records/${module}/${id}`), api.get(`/records/${module}/${id}/related`)]);
      setRec(r);
      setRel(rl);
    } catch (e) {
      toast(e.message, 'error');
      nav(`/${slug}`);
    }
  }, [module, id, slug, nav, toast]);
  useEffect(() => { setRec(null); load(); }, [load]);

  const navIds = useMemo(() => JSON.parse(sessionStorage.getItem(`nav_${module}`) || '[]'), [module]);
  const pos = navIds.indexOf(id);

  const sections = useMemo(() => {
    const s = {};
    for (const f of fields) if (f.apiName !== 'Tag') (s[f.section || 'Information'] ||= []).push(f);
    return s;
  }, [fields]);

  if (!rec || !rel) return <div className="center"><Spinner /></div>;

  if (mod.activity || ['Tasks', 'Events', 'Calls'].includes(module)) {
    return (
      <>
        <ActivityDetail module={module} rec={rec} rel={rel} setRec={setRec} reload={load} onEdit={() => setModal({ type: 'edit' })} />
        {modal?.type === 'edit' && <RecordFormModal module={module} record={rec} onClose={() => setModal(null)} onSaved={() => load()} />}
      </>
    );
  }
  const name = rec[mod.nameField] || '(no name)';
  const update = async (body) => {
    const { data } = await api.patch(`/records/${module}/${id}`, body);
    setRec(data);
    const { data: rl } = await api.get(`/records/${module}/${id}/related`);
    setRel(rl);
  };
  const findDupes = async () => {
    try {
      const { data } = await api.post(`/records/${module}/check-duplicates`, { data: rec, excludeId: id });
      if (!data.length) return toast(`No duplicate ${mod.plural.toLowerCase()} found`);
      setModal({ type: 'merge', ids: [id, ...data.slice(0, 2).map((m) => m.id)] });
    } catch (e) { toast(e.message, 'error'); }
  };
  const del = async () => {
    if (!window.confirm(`Delete this ${mod.singular.toLowerCase()}?`)) return;
    await api.delete(`/records/${module}/${id}`);
    toast(`${mod.singular} deleted`);
    nav(`/${slug}`);
  };
  const addNote = async () => {
    if (!note.trim()) return;
    await api.post(`/records/${module}/${id}/notes`, { content: note });
    setNote('');
    load();
  };
  const delOther = async (m, r) => {
    if (!window.confirm(`Delete this ${meta.modules[m].singular.toLowerCase()}?`)) return;
    try { await api.delete(`/records/${m}/${r.id}`); toast(`${meta.modules[m].singular} deleted`); load(); } catch (e) { toast(e.message, 'error'); }
  };
  const relatedRef = { id, name, module };
  const newActivity = (m) => setModal({ type: 'create', module: m, initial: { Related_To: relatedRef } });

  const person = ['Contacts', 'Accounts'].includes(module);
  const phone = rec.Mobile || rec.Phone;
  const following = (rec._followers || []).includes(user.id);
  const follow = async () => {
    await api.post(`/records/${module}/${id}/follow`, { follow: !following });
    setRec({ ...rec, _followers: following ? (rec._followers || []).filter((x) => x !== user.id) : [...(rec._followers || []), user.id] });
    toast(following ? 'Unfollowed' : `You'll get updates on this ${mod.singular.toLowerCase()} in Notifications`);
  };
  const actCount = rel.tasks.length + rel.events.length + rel.calls.length;
  const tabs = [
    ['timeline', 'Timeline'],
    ['notes', 'Notes', rel.notes.length],
    ['activities', 'Activities', actCount],
    person && ['emails', 'Emails'],
    person && meta.channels?.whatsapp && ['whatsapp', 'WhatsApp'],
    rel.deals && ['deals', 'Pipelines', rel.deals.length || null],
    rel.products && ['products', 'Products', rel.products.length || null],
    rel.contacts && ['contacts', 'Contacts', rel.contacts.length],
    ['files', 'Files', rel.files?.length || null],
    rel.reporting && ['reporting', 'Reporting Contacts', rel.reporting.length || null],
  ].filter(Boolean);
  const cur = tabs.some((t) => t[0] === tab) ? tab : 'timeline';

  const fmap = Object.fromEntries(fields.map((f) => [f.apiName, f]));
  // Only the fields of the Bigin layout (for deals: the layout of the record's pipeline), in Bigin's order
  const shownFields = layoutFields(fields, module, rec);
  const inShown = new Set(shownFields.map((f) => f.apiName));
  const basic = (BASIC[module] || []).filter((k) => fmap[k] && (inShown.has(k) || (rec[k] != null && rec[k] !== '')));
  const addr = fields.filter((f) => /^(Mailing|Billing|Shipping)_/.test(f.apiName));
  const addrText = addr.map((f) => rec[f.apiName]).filter(Boolean).join(', ');
  const skip = new Set([mod.nameField, 'Tag', 'Owner', 'Description', 'First_Name', 'Last_Name', 'Full_Name', 'Pipeline', 'Stage', 'Sub_Pipeline', ...basic, ...addr.map((f) => f.apiName)]);
  const other = shownFields.filter((f) => !skip.has(f.apiName));

  return (
    <div className="detail-page bigin">
      <div className="detail-head">
        <button className="icon-btn" title="Back" onClick={() => nav(`/${slug}`)}><ArrowLeft size={20} /></button>
        <span className="dh-avatar">{(name[0] || '?').toUpperCase()}</span>
        <div className="dh-title">
          <div className="row gap">
            <h2>{name}</h2>
            <button className={`follow-btn ${following ? 'on' : ''}`} onClick={follow}>{following ? 'Following' : 'Follow'}</button>
          </div>
          <OwnerEdit module={module} rec={rec} onSaved={load} />
        </div>
        <div className="dh-actions">
          {phone && <button className="round-btn" title={`Call ${phone}`} onClick={() => dial(phone, { id, module })}><Phone size={16} /></button>}
          {person && <button className="btn primary" onClick={() => setModal({ type: 'email' })}><Mail size={15} /> Send Mail</button>}
          {can(module, 'edit') && <button className="round-btn green" title="Edit" onClick={() => setModal({ type: 'edit' })}><Pencil size={15} /></button>}
          <Dropdown align="right" trigger={<button className="round-btn"><MoreVertical size={16} /></button>}>
            {can(module, 'create') && <div className="dd-item" data-close onClick={async () => { const { data } = await api.post(`/records/${module}/${id}/clone`); toast('Cloned'); nav(`/${slug}/${data.id}`); }}><Copy size={14} /> Clone</div>}
            {can(module, 'delete') && <div className="dd-item" data-close onClick={del}><Trash2 size={14} /> Delete</div>}
            {can(module, 'edit') && can(module, 'delete') && <div className="dd-item" data-close onClick={findDupes}><Combine size={14} /> Find &amp; Merge Duplicates</div>}
          </Dropdown>
          <div className="seg round">
            <button disabled={pos <= 0} title="Previous" onClick={() => nav(`/${slug}/${navIds[pos - 1]}`)}><ChevronLeft size={16} /></button>
            <button disabled={pos < 0 || pos >= navIds.length - 1} title="Next" onClick={() => nav(`/${slug}/${navIds[pos + 1]}`)}><ChevronRight size={16} /></button>
          </div>
        </div>
      </div>

      {module === 'Pipelines' && <StageBar record={rec} onChange={(s) => update({ Stage: s })} />}

      <div className="detail-body">
        <div className="detail-left">
          {(() => {
            const all = rel.deals || [];
            const won = all.filter((d) => d._stageType === 'won').length;
            const lost = all.filter((d) => d._stageType === 'lost').length;
            const open = all.length - won - lost;
            if (!['Contacts', 'Accounts'].includes(module) || !all.length) return null;
            return (
              <>
                <h4 className="dl-h">Stats</h4>
                {won > 0 && <div className="stat-line"><i className="sdot won" /> Won Pipeline Record <span className="muted">•</span> <b>{won}</b></div>}
                {open > 0 && <div className="stat-line"><i className="sdot open" /> Open Pipeline Record <span className="muted">•</span> <b>{open}</b></div>}
                {lost > 0 && <div className="stat-line"><i className="sdot lost" /> Lost Pipeline Record <span className="muted">•</span> <b>{lost}</b></div>}
              </>
            );
          })()}
          <h4 className="dl-h">Basic Info</h4>
          {basic.map((k) => <DetailField key={k} field={fmap[k]} record={rec} module={module} onSaved={setRec} icon={BASIC_ICON[k]} />)}
          {addr.length > 0 && <div className="df basic"><span className="df-ico"><MapPin size={16} /></span><div className="df-value plain-v" onClick={() => can(module, 'edit') && setModal({ type: 'edit' })}>{addrText || <span className="muted">--</span>}</div></div>}
          {rec.Account_Name?.name && module !== 'Accounts' && <div className="df basic"><span className="df-ico"><Building2 size={16} /></span><Link className="link" to={`/companies/${rec.Account_Name.id}`}>{rec.Account_Name.name}</Link></div>}

          <h4 className="dl-h">Tags</h4>
          {can(module, 'edit') ? <div className="dl-tags"><TagPicker module={module} value={rec.Tag || []} onChange={(t) => update({ Tag: t })} /></div> : fmap.Tag && <FieldValue field={fmap.Tag} value={rec.Tag} module={module} record={rec} />}

          {fmap.Description && <>
            <h4 className="dl-h">Description</h4>
            <DetailField field={fmap.Description} record={rec} module={module} onSaved={setRec} bare />
          </>}

          <h4 className="dl-h">Other Info</h4>
          {other.map((f) => <DetailField key={f.apiName} field={f} record={rec} module={module} onSaved={setRec} />)}
          <div className="dl-modified">
            <Avatar name={rec.Modified_By?.name || rec.Created_By?.name} size={26} />
            <span>Last Modified on {fmtWhen(rec.Modified_Time || rec.Created_Time)}</span>
          </div>
        </div>
        <div className="detail-right">
          <div className="tabs">
            {tabs.map(([k, l, n]) => (
              <button key={k} className={cur === k ? 'on' : ''} onClick={() => setTab(k)}>{l} {n ? <span className="tab-n">{n}</span> : null}</button>
            ))}
          </div>
          <div className="tab-body">
            {cur === 'notes' && (
              <>
                <div className="note-box">
                  <textarea rows={3} placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addNote(); }} />
                  <div className="row end"><button className="btn primary sm" disabled={!note.trim()} onClick={addNote}>Save</button></div>
                </div>
                {rel.notes.length === 0 && <Empty title="No notes yet" />}
                {rel.notes.map((n) => (
                  <div key={n.id} className="note">
                    <Avatar name={n.owner?.name} size={28} />
                    <div className="grow">
                      <div className="note-meta"><b>{n.owner?.name}</b> <span className="muted">· {fmtDateTime(n.createdAt)}</span></div>
                      {n.title && <div><b>{n.title}</b></div>}
                      {editNote?.id === n.id ? (
                        <div>
                          <textarea rows={3} value={editNote.content} onChange={(e) => setEditNote({ ...editNote, content: e.target.value })} />
                          <div className="row end gap"><button className="btn sm" onClick={() => setEditNote(null)}>Cancel</button>
                            <button className="btn sm primary" onClick={async () => { await api.patch(`/notes/${n.id}`, { content: editNote.content }); setEditNote(null); load(); }}>Save</button></div>
                        </div>
                      ) : (
                        <div className="note-content">{n.content}</div>
                      )}
                    </div>
                    {(n.owner?.id === user.id || isAdmin) && (
                      <div className="note-actions">
                        <button className="icon-btn" onClick={() => setEditNote({ id: n.id, content: n.content })}><Pencil size={13} /></button>
                        <button className="icon-btn" onClick={async () => { if (window.confirm('Delete note?')) { await api.delete(`/notes/${n.id}`); load(); } }}><Trash2 size={13} /></button>
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}

            {cur === 'whatsapp' && <WhatsAppPanel module={module} record={rec} />}
            {cur === 'emails' && <EmailsPanel module={module} record={rec} reloadKey={mailKey} onCompose={() => setModal({ type: 'email' })} />}

            {cur === 'activities' && <ActivitiesTab rel={rel} onNew={newActivity} onEdit={(m, r) => setModal({ type: 'editOther', module: m, record: r })} onDelete={delOther} />}

            {cur === 'deals' && <DealsTab deals={rel.deals} secondary={rel.secondaryDeals}
              onEdit={(d) => setModal({ type: 'editOther', module: 'Pipelines', record: d })}
              onLogCall={(d) => setModal({ type: 'create', module: 'Calls', initial: { Related_To: { id: d.id, name: d.Deal_Name, module: 'Pipelines' }, ...(module === 'Contacts' ? { Who_Id: { id, name, module: 'Contacts' } } : {}) } })}
              onTask={(d) => setModal({ type: 'create', module: 'Tasks', initial: { Related_To: { id: d.id, name: d.Deal_Name, module: 'Pipelines' } } })}
              onDelete={(d) => delOther('Pipelines', { ...d, name: d.Deal_Name })} onAdd={(p) => setModal({ type: 'create', module: 'Pipelines', initial: { Pipeline: { id: p.id, name: p.name }, ...(module === 'Contacts' ? { Contact_Name: { id, name }, Account_Name: rec.Account_Name } : { Account_Name: { id, name } }) } })} />}

            {cur === 'contacts' && rel.contacts && (
              <RelatedTable rows={rel.contacts} slug="contacts" cols={[['Full_Name', 'Contact Name'], ['Email', 'Email'], ['Phone', 'Phone'], ['Owner', 'Contact Owner']]} empty="No contacts" />
            )}
            {cur === 'reporting' && rel.reporting && (
              <RelatedTable rows={rel.reporting} slug="contacts" cols={[['Full_Name', 'Contact Name'], ['Email', 'Email'], ['Phone', 'Phone'], ['Owner', 'Contact Owner']]} empty="No contacts report to this contact" />
            )}

            {cur === 'products' && rel.products && <ProductsTab id={id} items={rel.products} canEdit={can('Pipelines', 'edit')} onSaved={load} />}

            {cur === 'files' && <FilesTab module={module} id={id} files={rel.files || []} onChange={load} />}

            {cur === 'timeline' && <History items={rel.timeline} record={rec} module={module} mod={mod} fields={fields} />}
          </div>
        </div>
      </div>

      {modal?.type === 'email' && <EmailCompose module={module} record={rec} onClose={() => setModal(null)} onSent={() => { setMailKey((k) => k + 1); setTab('emails'); load(); }} />}
      {modal?.type === 'edit' && <RecordFormModal module={module} record={rec} onClose={() => setModal(null)} onSaved={() => load()} />}
      {modal?.type === 'create' && <RecordFormModal module={modal.module} initial={modal.initial} onClose={() => setModal(null)} onSaved={() => load()} />}
      {modal?.type === 'merge' && <MergeModal module={module} ids={modal.ids} onClose={() => setModal(null)} onMerged={(m) => { const mid = m?.id || m?.masterId; if (mid && mid !== id) nav(`/${slug}/${mid}`); else load(); }} />}
      {modal?.type === 'editOther' && <RecordFormModal module={modal.module} record={modal.record} onClose={() => setModal(null)} onSaved={() => load()} />}
    </div>
  );
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();
function fmtWhen(v) {
  if (!v) return '';
  const d = new Date(v);
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (sameDay(d, new Date())) return `Today, ${t}`;
  if (sameDay(d, y)) return `Yesterday, ${t}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}, ${t}`;
}
function dayLabel(d) {
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (sameDay(d, new Date())) return 'TODAY';
  if (sameDay(d, y)) return 'YESTERDAY';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
}
const clock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const HIST_FILTERS = [['all', 'All'], ['updates', 'Field Updates'], ['activities', 'Activities'], ['notes', 'Notes'], ['messages', 'Emails & Messages'], ['pipelines', 'Pipelines']];
const kindOf = (t) => (['updated', 'stage_changed', 'workflow'].includes(t.action) ? 'updates'
  : t.action === 'note_added' ? 'notes'
  : /email|whatsapp/.test(t.action || '') ? 'messages'
  : t.action === 'deal_added' ? 'pipelines'
  : t.action === 'activity_added' ? 'activities' : 'other');
const ACT_ICON = { Calls: PhoneCall, Tasks: CheckSquare, Events: CalendarDays, Notes: StickyNote, Pipelines: Workflow };
const short = (t, n = 30) => (t && t.length > n ? `${t.slice(0, n)}...` : t);
const dayHead = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
const clockPad = (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

// Bigin "History": day headers with a green dot, the time on the left, an icon and "X by <b>user</b>"
function History({ items, record, mod, fields }) {
  const [filter, setFilter] = useState('all');
  const by = (t) => (t.via ? <> via <b>{t.via}</b></> : <> by <b>{t.user?.name || 'System'}</b></>);
  const rows = [];
  for (const t of items) {
    if (t.action === 'created') continue;
    const kind = kindOf(t);
    if (t.changes?.length) {
      for (const c of t.changes) {
        if (c.field === 'Tag') {
          const from = (c.from || []).map((x) => x.name || x);
          const to = (c.to || []).map((x) => x.name || x);
          for (const n of from.filter((x) => !to.includes(x))) rows.push({ key: `${t.id}-${n}-r`, at: t.at, kind, icon: Tag, iconClass: 'pink', title: <>Tag removed{by(t)}</>, sub: n });
          for (const n of to.filter((x) => !from.includes(x))) rows.push({ key: `${t.id}-${n}-a`, at: t.at, kind, icon: Tag, iconClass: 'pink', title: <>Tag added{by(t)}</>, sub: n });
          continue;
        }
        const from = fmtChange(fields, c.field, c.from);
        const to = fmtChange(fields, c.field, c.to);
        rows.push({ key: `${t.id}${c.field}`, at: t.at, kind, icon: RefreshCw, title: <>{c.label} {t.via ? 'was updated' : 'updated'}{by(t)}</>, sub: `${from ? `'${from}'` : 'Blank value'} to ${to ? `'${to}'` : 'Blank value'}` });
      }
      continue;
    }
    if (t.title) { // copied from Bigin
      const Icon = ACT_ICON[t.kind] || RefreshCw;
      rows.push({ key: t.id, at: t.at, kind, icon: Icon, title: <>{t.title}{by(t)}</>, sub: short(t.sub), link: t.refId && `/${MODULE_TO_SLUG[t.refModule]}/${t.refId}` });
      continue;
    }
    const m = /^(Call|Task|Event|Deal) added: (.*)$/.exec(t.summary || '');
    if (m) {
      const k = { Call: 'Calls', Task: 'Tasks', Event: 'Events', Deal: 'Pipelines' }[m[1]];
      rows.push({ key: t.id, at: t.at, kind, icon: ACT_ICON[k], title: <>{m[1] === 'Deal' ? 'Pipeline record' : m[1]} added{by(t)}</>, sub: short(m[2]) });
      continue;
    }
    const nm = /^Note added: (.*)$/.exec(t.summary || '');
    const icon = t.action === 'note_added' ? StickyNote : /email/.test(t.action || '') ? Mail : /whatsapp/.test(t.action || '') ? MessageCircle : t.action === 'workflow' ? Workflow : RefreshCw;
    rows.push({ key: t.id, at: t.at, kind, icon, title: nm ? <>Note added{by(t)}</> : <>{t.summary || t.action}{t.action === 'workflow' ? null : by(t)}</>, sub: nm ? short(nm[1], 60) : null });
  }
  rows.push({ key: 'created', at: record.Created_Time, kind: 'other', icon: UserPlus, title: <>{mod.singular} added by <b>{record.Created_By?.name || 'System'}</b></>, sub: record[mod.nameField] || record.Full_Name });
  rows.sort((x, y) => new Date(y.at) - new Date(x.at));
  const shown = rows.filter((r) => filter === 'all' || r.kind === filter);
  const groups = [];
  for (const r of shown) {
    const label = dayHead(new Date(r.at));
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) groups.push((g = { label, rows: [] }));
    g.rows.push(r);
  }
  return (
    <div className="history bigin-card">
      <div className="hist-head">
        <b>History</b>
        <span className="hist-filter">Filter :
          <Pick compact search={false} value={filter} onChange={setFilter} options={HIST_FILTERS.map(([k, l]) => ({ value: k, label: l }))} />
        </span>
      </div>
      {groups.length === 0 && <div className="muted small pad">No history for this filter</div>}
      <div className="hist-list">
        {groups.map((g) => (
          <div key={g.label} className="hist-day">
            <div className="hist-day-l"><span className="hist-time" /><span className="hist-line"><i className="hist-gdot" /></span><span className="hist-date">{g.label}</span></div>
            {g.rows.map((r) => {
              const Icon = r.icon;
              return (
                <div key={r.key} className="hist-row">
                  <div className="hist-time">{clockPad(new Date(r.at))}</div>
                  <div className="hist-line"><i className="hist-odot" /></div>
                  <div className="hist-body">
                    <span className={`hist-ico ${r.iconClass || ''}`}><Icon size={17} /></span>
                    <div>
                      <div className="hist-title">{r.title}</div>
                      {r.sub && <div className="hist-sub">{r.link ? <Link to={r.link}>{r.sub}</Link> : r.sub}</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function fmtChange(fields, apiName, v) {
  const f = fields.find((x) => x.apiName === apiName);
  if (f && ['datetime'].includes(f.type) && v) return fmtDateTime(v);
  if (f && f.type === 'date') return fmtDate(v);
  return displayValue(f, v);
}

export { MODULE_TO_SLUG };
