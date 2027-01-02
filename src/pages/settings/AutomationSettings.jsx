import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Zap, Search, ArrowUp, ArrowDown, MoreVertical } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Modal, Avatar, Dropdown } from '../../components/common';
import FieldInput from '../../components/FieldInput';
import { ConditionValue, defaultOp } from '../../components/FilterPanel';
import { opsFor, fmtDate } from '../../utils/format';
import { CopyField, Toggle } from './ChannelSettings';
import { useSetting } from './OrganizationSettings';

const TRIGGERS = [['create', 'A record is created'], ['edit', 'A record is edited'], ['create_or_edit', 'A record is created or edited']];
const EXEC_ON = { create: 'Create', edit: 'Edit', create_or_edit: 'Create or Edit' };
const ACTIONS = [
  ['assign_owner', 'Assign owner (round robin)'], ['update_field', 'Update a field'], ['add_tags', 'Add tags'], ['remove_tags', 'Remove tags'],
  ['create_task', 'Create a task'], ['create_deal', 'Create a deal (Contacts)'], ['send_email', 'Send email'], ['send_whatsapp', 'Send WhatsApp template'],
  ['notify', 'Send in-app notification'], ['webhook', 'Webhook'],
];
const ACTION_LABEL = Object.fromEntries(ACTIONS);

export default function AutomationSettings() {
  const [tab, setTab] = useState('rules');
  return (
    <div className="settings-page">
      <div className="page-tabs">
        <a className={tab === 'rules' ? 'on' : ''} onClick={() => setTab('rules')}>Automation Rules</a>
        <a className={tab === 'zohoflow' ? 'on' : ''} onClick={() => setTab('zohoflow')}>Zoho Flow Actions</a>
        <a className={tab === 'webhooks' ? 'on' : ''} onClick={() => setTab('webhooks')}>Webhooks</a>
      </div>
      {tab === 'rules' ? <AutomationRules /> : tab === 'zohoflow' ? <ZohoFlow /> : <Webhooks />}
    </div>
  );
}

function AutomationRules() {
  const [sub, setSub] = useState('workflows');
  return (
    <>
      <div className="seg-pills">
        <a className={sub === 'workflows' ? 'on' : ''} onClick={() => setSub('workflows')}>Workflows</a>
        <a className={sub === 'stage' ? 'on' : ''} onClick={() => setSub('stage')}>Stage Automation</a>
      </div>
      {sub === 'workflows' ? <Workflows /> : <StageAutomation />}
    </>
  );
}

function Modified({ w }) {
  const name = w.modifiedBy?.name || '';
  return <span className="row gap" style={{ gap: 8 }}><Avatar name={name || '?'} size={22} solid /> {fmtDate(w.updatedAt || w.createdAt)}</span>;
}
function StatusSwitch({ w, onChange }) {
  return <span className={`switch ${w.active ? 'on' : ''}`} title={w.active ? 'Active' : 'Inactive'} onClick={() => onChange(!w.active)}><span /></span>;
}
function RowMenu({ onEdit, onDelete }) {
  return (
    <Dropdown align="right" trigger={<button className="icon-btn row-more"><MoreVertical size={15} /></button>}>
      <div className="dd-item" data-close onClick={onEdit}>Edit</div>
      <div className="dd-item" data-close onClick={onDelete}>Delete</div>
    </Dropdown>
  );
}

// "Module" of a rule as Bigin shows it: deals use their team pipeline's name
function moduleLabel(meta, w) {
  if (w.module === 'Pipelines') return meta.pipelines.find((p) => p.id === w.pipelineId)?.name || meta.modules.Pipelines?.plural;
  return meta.modules[w.module]?.plural || w.module;
}

function Workflows() {
  const { meta, toast } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState('');
  const [modF, setModF] = useState('');
  const [statF, setStatF] = useState('');
  const [reorder, setReorder] = useState(null);
  const load = useCallback(async () => setList((await api.get('/workflows')).data.filter((w) => w.kind !== 'stage')), []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    try {
      if (!edit.name) return toast('Give the workflow a name', 'error');
      if (edit.module === 'Pipelines' && !edit.pipelineId) return toast('Choose a team pipeline', 'error');
      if (!edit.actions?.length) return toast('Add at least one action', 'error');
      if (edit.id) await api.put(`/workflows/${edit.id}`, edit);
      else await api.post('/workflows', edit);
      toast('Workflow saved');
      setEdit(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const newFlow = () => setEdit({ name: '', module: 'Contacts', active: true, trigger: 'create', fieldChanged: '', criteria: { match: 'all', conditions: [] }, actions: [] });
  const shown = list
    .filter((w) => !q || w.name.toLowerCase().includes(q.toLowerCase()))
    .filter((w) => !modF || (modF.startsWith('p:') ? w.pipelineId === modF.slice(2) : w.module === modF))
    .filter((w) => !statF || (statF === 'on') === !!w.active);
  const modOptions = [...Object.values(meta.modules).filter((m) => m.apiName !== 'Pipelines').map((m) => [m.apiName, m.plural]), ...meta.pipelines.map((p) => [`p:${p.id}`, p.name])];
  return (
    <>
      <h3 className="rules-title">Workflows</h3>
      <div className="row between rules-head">
        <p className="muted rules-desc">With workflows, you can trigger automatic actions when records match specified criteria. Workflows can trigger email alerts, create tasks, update fields, and tag or untag matching records.</p>
        <div className="row gap">
          <div className="search-box"><input placeholder="Search workflows" value={q} onChange={(e) => setQ(e.target.value)} /><Search size={14} /></div>
          <button className="btn outline-green pill" onClick={() => setReorder(list.slice())}>Reorder Rules</button>
          <button className="btn primary pill" onClick={newFlow}><Plus size={16} /> New Workflow</button>
        </div>
      </div>
      <table className="bigin-table rules-table">
        <thead><tr>
          <th>Workflow Name</th>
          <th><span className="row gap">Module <select className="th-filter" value={modF} onChange={(e) => setModF(e.target.value)}><option value="">All</option>{modOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></span></th>
          <th>Actions</th><th>Execute On</th><th>Last Modified</th>
          <th><span className="row gap">Status <select className="th-filter" value={statF} onChange={(e) => setStatF(e.target.value)}><option value="">All</option><option value="on">Active</option><option value="off">Inactive</option></select></span></th>
          <th style={{ width: 40 }} />
        </tr></thead>
        <tbody>
          {shown.map((w) => (
            <tr key={w.id}>
              <td><a className="rule-name" onClick={() => setEdit(JSON.parse(JSON.stringify(w)))}>{w.name}</a></td>
              <td><span className="mod-chip">{moduleLabel(meta, w)}</span></td>
              <td>{(w.actions || []).length}</td>
              <td>{EXEC_ON[w.trigger] || 'Create'}</td>
              <td><Modified w={w} /></td>
              <td><StatusSwitch w={w} onChange={async (v) => { await api.put(`/workflows/${w.id}`, { active: v }); load(); }} /></td>
              <td><RowMenu onEdit={() => setEdit(JSON.parse(JSON.stringify(w)))} onDelete={async () => { if (window.confirm(`Delete workflow "${w.name}"?`)) { await api.delete(`/workflows/${w.id}`); load(); } }} /></td>
            </tr>
          ))}
          {shown.length === 0 && <tr><td colSpan={7} className="empty-row"><Zap size={18} /> No workflows</td></tr>}
        </tbody>
      </table>
      {edit && <WorkflowEditor wf={edit} setWf={setEdit} onSave={save} onClose={() => setEdit(null)} />}
      {reorder && (
        <Modal title="Reorder Rules" onClose={() => setReorder(null)} width={560}
          footer={<><button className="btn" onClick={() => setReorder(null)}>Cancel</button><button className="btn primary" onClick={async () => { await api.put('/workflows/reorder', { ids: reorder.map((w) => w.id) }); toast('Order saved'); setReorder(null); load(); }}>Save</button></>}>
          <p className="muted small">Workflows of the same module run in this order.</p>
          {reorder.map((w, i) => (
            <div key={w.id} className="reorder-row">
              <span className="muted">{i + 1}</span><b className="grow">{w.name}</b><span className="mod-chip">{moduleLabel(meta, w)}</span>
              <button className="icon-btn" disabled={i === 0} onClick={() => { const a = reorder.slice(); [a[i - 1], a[i]] = [a[i], a[i - 1]]; setReorder(a); }}><ArrowUp size={14} /></button>
              <button className="icon-btn" disabled={i === reorder.length - 1} onClick={() => { const a = reorder.slice(); [a[i + 1], a[i]] = [a[i], a[i + 1]]; setReorder(a); }}><ArrowDown size={14} /></button>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}

function StageAutomation() {
  const { meta, toast } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const [pid, setPid] = useState('');
  const [sp, setSp] = useState('');
  const [statF, setStatF] = useState('');
  const load = useCallback(async () => setList((await api.get('/workflows', { params: { module: 'Pipelines' } })).data.filter((w) => w.kind === 'stage')), []);
  useEffect(() => { load(); }, [load]);
  const pipe = meta.pipelines.find((p) => p.id === pid);
  const subs = pipe ? pipe.subPipelines : [];
  const shown = list.filter((w) => (!pid || w.pipelineId === pid) && (!sp || w.subPipeline === sp) && (!statF || (statF === 'on') === !!w.active));
  const save = async () => {
    try {
      if (!edit.pipelineId || !edit.stage) return toast('Choose the team pipeline and stage', 'error');
      if (!edit.actions?.length) return toast('Add at least one action', 'error');
      const body = { ...edit, name: edit.name || edit.stage };
      if (edit.id) await api.put(`/workflows/${edit.id}`, body);
      else await api.post('/workflows', body);
      toast('Stage automation saved');
      setEdit(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <>
      <h3 className="rules-title">Stage Automation</h3>
      <p className="muted rules-desc">The automation rule is triggered when the pipeline record moves to the setup stage with the automation rule.</p>
      <div className="row between rules-head">
        <div className="row gap" style={{ gap: 14 }}>
          <label className="row gap">Team Pipeline: <select className="pill-select" value={pid} onChange={(e) => { setPid(e.target.value); setSp(''); }}><option value="">All Team Pipelines</option>{meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="row gap">Sub-Pipeline: <select className="pill-select" value={sp} onChange={(e) => setSp(e.target.value)}><option value="">All Sub-Pipelines</option>{subs.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}</select></label>
        </div>
        <button className="btn primary pill" onClick={() => setEdit({ kind: 'stage', module: 'Pipelines', active: true, trigger: 'edit', pipelineId: pid || meta.pipelines.find((p) => p.isDefault)?.id || meta.pipelines[0]?.id, subPipeline: sp, stage: '', criteria: { match: 'all', conditions: [] }, actions: [] })}><Plus size={16} /> Stage Automation</button>
      </div>
      <table className="bigin-table rules-table">
        <thead><tr>
          <th>Stages</th><th>Actions</th><th>Last Modified</th>
          <th><span className="row gap">Status <select className="th-filter" value={statF} onChange={(e) => setStatF(e.target.value)}><option value="">All</option><option value="on">Active</option><option value="off">Inactive</option></select></span></th>
          <th style={{ width: 40 }} />
        </tr></thead>
        <tbody>
          {shown.map((w) => (
            <tr key={w.id}>
              <td><a className="rule-name" onClick={() => setEdit(JSON.parse(JSON.stringify(w)))}>{w.stage}</a>{!pid && <span className="muted small"> · {moduleLabel(meta, w)}</span>}</td>
              <td><span className="count-badge">{(w.actions || []).length}</span></td>
              <td><Modified w={w} /></td>
              <td><StatusSwitch w={w} onChange={async (v) => { await api.put(`/workflows/${w.id}`, { active: v }); load(); }} /></td>
              <td><RowMenu onEdit={() => setEdit(JSON.parse(JSON.stringify(w)))} onDelete={async () => { if (window.confirm(`Delete the stage automation for "${w.stage}"?`)) { await api.delete(`/workflows/${w.id}`); load(); } }} /></td>
            </tr>
          ))}
          {shown.length === 0 && <tr><td colSpan={5} className="empty-row">No stage automation</td></tr>}
        </tbody>
      </table>
      {edit && <WorkflowEditor wf={edit} setWf={setEdit} onSave={save} onClose={() => setEdit(null)} />}
    </>
  );
}

// ---------------- Webhooks ----------------
function Webhooks() {
  const { meta, toast } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => setList((await api.get('/webhooks')).data), []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    try {
      if (!edit.name || !/^https?:\/\//.test(edit.url || '')) return toast('Enter a name and a URL starting with https://', 'error');
      if (edit.id) await api.put(`/webhooks/${edit.id}`, edit);
      else await api.post('/webhooks', edit);
      toast('Webhook saved');
      setEdit(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <>
      <h3 className="rules-title">Webhooks</h3>
      <div className="row between rules-head">
        <p className="muted rules-desc">Webhooks send record details to another application (for example a Zoho Flow webhook trigger) when a workflow runs. Add a webhook here, then choose it in a workflow's actions.</p>
        <button className="btn primary pill" onClick={() => setEdit({ name: '', module: 'Contacts', method: 'POST', url: '', bodyType: 'form', params: [], headers: [] })}><Plus size={16} /> New Webhook</button>
      </div>
      <table className="bigin-table rules-table">
        <thead><tr><th>Webhook Name</th><th>Module</th><th>URL</th><th>Method</th><th>Last Modified</th><th style={{ width: 40 }} /></tr></thead>
        <tbody>
          {list.map((h) => (
            <tr key={h.id}>
              <td><a className="rule-name" onClick={() => setEdit(JSON.parse(JSON.stringify(h)))}>{h.name}</a></td>
              <td><span className="mod-chip">{meta.modules[h.module]?.plural}</span></td>
              <td className="small ellipsis" style={{ maxWidth: 420 }}>{h.url}</td>
              <td>{h.method}</td>
              <td><Modified w={h} /></td>
              <td><RowMenu onEdit={() => setEdit(JSON.parse(JSON.stringify(h)))} onDelete={async () => { if (!window.confirm(`Delete webhook "${h.name}"?`)) return; try { await api.delete(`/webhooks/${h.id}`); load(); } catch (e) { toast(e.message, 'error'); } }} /></td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan={6} className="empty-row">No webhooks yet</td></tr>}
        </tbody>
      </table>
      {edit && <WebhookEditor h={edit} setH={setEdit} onSave={save} onClose={() => setEdit(null)} />}
    </>
  );
}

function WebhookEditor({ h, setH, onSave, onClose }) {
  const { meta } = useApp();
  const fields = meta.fields[h.module] || [];
  const setP = (i, patch) => setH({ ...h, params: h.params.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const setHd = (i, patch) => setH({ ...h, headers: h.headers.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  return (
    <Modal title={h.id ? 'Edit Webhook' : 'New Webhook'} onClose={onClose} width={760}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={onSave}>Save</button></>}>
      <div className="form-grid">
        <div className="form-row"><label>Name</label><input value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} /></div>
        <div className="form-row"><label>Module</label><select value={h.module} disabled={!!h.id} onChange={(e) => setH({ ...h, module: e.target.value, params: [] })}>{Object.values(meta.modules).map((m) => <option key={m.apiName} value={m.apiName}>{m.plural}</option>)}</select></div>
        <div className="form-row"><label>Method</label><select value={h.method} onChange={(e) => setH({ ...h, method: e.target.value })}>{['POST', 'PUT', 'GET', 'DELETE'].map((m) => <option key={m}>{m}</option>)}</select></div>
        <div className="form-row"><label>URL to notify</label><input placeholder="https://" value={h.url} onChange={(e) => setH({ ...h, url: e.target.value })} /></div>
        {['POST', 'PUT'].includes(h.method) && <div className="form-row"><label>Body</label><select value={h.bodyType} onChange={(e) => setH({ ...h, bodyType: e.target.value })}><option value="form">Form data</option><option value="json">JSON</option></select></div>}
        <div className="form-row"><label>Description</label><input value={h.description || ''} onChange={(e) => setH({ ...h, description: e.target.value })} /></div>
      </div>
      <h4 className="sub">Parameters</h4>
      <p className="muted small">Leave empty to send every field. Values can be a field of the record or your own text (merge fields like {'{{Full_Name}}'} allowed).</p>
      {h.params.map((p, i) => (
        <div key={i} className="cond-row">
          <input style={{ width: 180 }} placeholder="Parameter name" value={p.name} onChange={(e) => setP(i, { name: e.target.value })} />
          <select style={{ width: 130 }} value={p.type} onChange={(e) => setP(i, { type: e.target.value, value: '' })}><option value="field">Field</option><option value="custom">Custom value</option></select>
          {p.type === 'custom'
            ? <input className="grow" value={p.value || ''} onChange={(e) => setP(i, { value: e.target.value })} />
            : <select className="grow" value={p.value || ''} onChange={(e) => setP(i, { value: e.target.value, name: p.name || e.target.value })}><option value="">Select field</option><option value="id">Record Id</option>{fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>}
          <button className="icon-btn" onClick={() => setH({ ...h, params: h.params.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
        </div>
      ))}
      <button className="btn link" onClick={() => setH({ ...h, params: [...h.params, { name: '', type: 'field', value: '' }] })}><Plus size={13} /> Add parameter</button>
      <h4 className="sub">Headers</h4>
      {h.headers.map((p, i) => (
        <div key={i} className="cond-row">
          <input style={{ width: 220 }} placeholder="Header" value={p.name} onChange={(e) => setHd(i, { name: e.target.value })} />
          <input className="grow" placeholder="Value" value={p.value} onChange={(e) => setHd(i, { value: e.target.value })} />
          <button className="icon-btn" onClick={() => setH({ ...h, headers: h.headers.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
        </div>
      ))}
      <button className="btn link" onClick={() => setH({ ...h, headers: [...h.headers, { name: '', value: '' }] })}><Plus size={13} /> Add header</button>
    </Modal>
  );
}

function WorkflowEditor({ wf, setWf, onSave, onClose }) {
  const { meta } = useApp();
  const [templates, setTemplates] = useState([]);
  useEffect(() => { api.get('/email-templates').then((r) => setTemplates(r.data)); }, []);
  const [hooks, setHooks] = useState([]);
  useEffect(() => { api.get('/webhooks').then((r) => setHooks(r.data)); }, []);
  const stageRule = wf.kind === 'stage';
  const pipe = meta.pipelines.find((p) => p.id === wf.pipelineId);
  const fields = meta.fields[wf.module];
  const conds = wf.criteria?.conditions || [];
  const setConds = (c) => setWf({ ...wf, criteria: { ...wf.criteria, conditions: c } });
  const setA = (i, patch) => setWf({ ...wf, actions: wf.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const editable = fields.filter((f) => !f.readOnly && !['tags', 'related'].includes(f.type));
  const users = meta.users.filter((u) => u.active);

  return (
    <Modal title={stageRule ? (wf.id ? 'Edit Stage Automation' : 'New Stage Automation') : wf.id ? `Edit workflow — ${wf.name}` : 'New Workflow'} onClose={onClose} width={900}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={onSave}>Save</button></>}>
      {stageRule ? (
        <div className="form-grid">
          <div className="form-row"><label>Team Pipeline</label><select value={wf.pipelineId || ''} onChange={(e) => setWf({ ...wf, pipelineId: e.target.value, subPipeline: '', stage: '' })}>{meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="form-row"><label>Sub-Pipeline</label><select value={wf.subPipeline || ''} onChange={(e) => setWf({ ...wf, subPipeline: e.target.value, stage: '' })}><option value="">All Sub-Pipelines</option>{(pipe?.subPipelines || []).map((sp) => <option key={sp.name} value={sp.name}>{sp.name}</option>)}</select></div>
          <div className="form-row"><label>When a record moves to stage</label><select value={wf.stage || ''} onChange={(e) => setWf({ ...wf, stage: e.target.value })}><option value="">Select stage</option>{[...new Set((pipe?.subPipelines || []).filter((sp) => !wf.subPipeline || sp.name === wf.subPipeline).flatMap((sp) => sp.stages.map((st) => st.name)))].map((n) => <option key={n}>{n}</option>)}</select></div>
        </div>
      ) : (
      <div className="form-grid">
        <div className="form-row"><label>Workflow name</label><input value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} /></div>
        <div className="form-row"><label>Module</label>
          <select value={wf.module === 'Pipelines' ? `p:${wf.pipelineId || ''}` : wf.module} disabled={!!wf.id} onChange={(e) => { const v = e.target.value; setWf({ ...wf, module: v.startsWith('p:') ? 'Pipelines' : v, pipelineId: v.startsWith('p:') ? v.slice(2) : undefined, criteria: { match: 'all', conditions: [] } }); }}>
            {Object.values(meta.modules).filter((m) => m.apiName !== 'Pipelines').map((m) => <option key={m.apiName} value={m.apiName}>{m.plural}</option>)}
            {meta.pipelines.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}
          </select>
        </div>
        <div className="form-row"><label>Execute On</label><select value={wf.trigger} onChange={(e) => setWf({ ...wf, trigger: e.target.value })}>{TRIGGERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        {wf.trigger !== 'create' && (
          <div className="form-row"><label>Only when this field changes (optional)</label>
            <select value={wf.fieldChanged || ''} onChange={(e) => setWf({ ...wf, fieldChanged: e.target.value })}><option value="">Any field</option>{fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>
          </div>
        )}
      </div>
      )}

      <h4 className="sub">Condition</h4>
      <div className="row gap">
        <label className="chk"><input type="radio" checked={wf.criteria?.match !== 'any'} onChange={() => setWf({ ...wf, criteria: { ...wf.criteria, match: 'all' } })} /> All conditions</label>
        <label className="chk"><input type="radio" checked={wf.criteria?.match === 'any'} onChange={() => setWf({ ...wf, criteria: { ...wf.criteria, match: 'any' } })} /> Any condition</label>
        {conds.length === 0 && <span className="muted small">No conditions — runs for every record</span>}
      </div>
      {conds.map((c, i) => {
        const f = fields.find((x) => x.apiName === c.field);
        const upd = (nc) => setConds(conds.map((x, j) => (j === i ? nc : x)));
        return (
          <div key={i} className="cond-row">
            <span className="cond-n">{i + 1}</span>
            <select value={c.field} onChange={(e) => { const nf = fields.find((x) => x.apiName === e.target.value); upd({ field: nf.apiName, op: defaultOp(nf), value: '' }); }}>{fields.map((x) => <option key={x.apiName} value={x.apiName}>{x.label}</option>)}</select>
            {f && <select value={c.op} onChange={(e) => upd({ ...c, op: e.target.value })}>{opsFor(f.type).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
            <div className="grow">{f && <ConditionValue field={f} cond={c} module={wf.module} onChange={upd} />}</div>
            <button className="icon-btn" onClick={() => setConds(conds.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        );
      })}
      <button className="btn link" onClick={() => setConds([...conds, { field: fields[0].apiName, op: defaultOp(fields[0]), value: '' }])}><Plus size={13} /> Add condition</button>

      <h4 className="sub">Actions</h4>
      {wf.actions.map((a, i) => (
        <div key={i} className="action-card">
          <div className="row between"><b>{i + 1}. {ACTION_LABEL[a.type]}</b><button className="icon-btn" onClick={() => setWf({ ...wf, actions: wf.actions.filter((_, j) => j !== i) })}><Trash2 size={14} /></button></div>
          {a.type === 'assign_owner' && (
            <div className="multi">{users.map((u) => (
              <label key={u.id} className="chk"><input type="checkbox" checked={(a.userIds || []).includes(u.id)} onChange={(e) => setA(i, { userIds: e.target.checked ? [...(a.userIds || []), u.id] : (a.userIds || []).filter((x) => x !== u.id) })} /> {u.name}</label>
            ))}<span className="muted small">Records are shared one by one among the selected users.</span></div>
          )}
          {a.type === 'update_field' && (
            <div className="row gap">
              <select value={a.field || ''} onChange={(e) => setA(i, { field: e.target.value, value: null })}><option value="">Field…</option>{editable.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>
              {a.field && <div className="grow"><FieldInput field={fields.find((f) => f.apiName === a.field)} value={a.value} values={{}} module={wf.module} onChange={(v) => setA(i, { value: v })} /></div>}
            </div>
          )}
          {(a.type === 'add_tags' || a.type === 'remove_tags') && (
            <input placeholder="Tag names, comma separated" value={(a.tags || []).join(', ')} onChange={(e) => setA(i, { tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
          )}
          {a.type === 'create_task' && (
            <div className="form-grid">
              <div className="form-row"><label>Subject (merge fields allowed)</label><input value={a.subject || ''} placeholder="Call {{Full_Name}}" onChange={(e) => setA(i, { subject: e.target.value })} /></div>
              <div className="form-row"><label>Due after (days)</label><input type="number" value={a.dueInDays ?? 0} onChange={(e) => setA(i, { dueInDays: e.target.value })} /></div>
              <div className="form-row"><label>Assign to</label><select value={a.assignTo || 'owner'} onChange={(e) => setA(i, { assignTo: e.target.value })}><option value="owner">Record owner</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
              <div className="form-row"><label>Priority</label><select value={a.priority || 'Normal'} onChange={(e) => setA(i, { priority: e.target.value })}>{['Highest', 'High', 'Normal', 'Low', 'Lowest'].map((p) => <option key={p}>{p}</option>)}</select></div>
            </div>
          )}
          {a.type === 'create_deal' && (
            <div className="form-grid">
              <div className="form-row"><label>Deal name</label><input value={a.dealName || '{{Full_Name}}'} onChange={(e) => setA(i, { dealName: e.target.value })} /></div>
              <div className="form-row"><label>Pipeline</label><select value={a.pipelineId || ''} onChange={(e) => setA(i, { pipelineId: e.target.value })}>{meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <div className="form-row"><label>Stage</label><select value={a.stage || ''} onChange={(e) => setA(i, { stage: e.target.value })}><option value="">First stage</option>{(meta.pipelines.find((p) => p.id === a.pipelineId) || meta.pipelines[0])?.subPipelines.flatMap((s) => s.stages).map((s) => <option key={s.name}>{s.name}</option>)}</select></div>
              <div className="form-row"><label>Amount</label><input type="number" value={a.amount || ''} onChange={(e) => setA(i, { amount: e.target.value })} /></div>
            </div>
          )}
          {a.type === 'send_email' && (
            <div className="form-grid">
              <div className="form-row"><label>Template</label><select value={a.templateId || ''} onChange={(e) => setA(i, { templateId: e.target.value })}><option value="">Select template</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
              <div className="form-row"><label>Send to</label>
                <select value={a.to === 'custom' ? 'custom' : a.toField || 'Email'} onChange={(e) => (e.target.value === 'custom' ? setA(i, { to: 'custom' }) : setA(i, { to: 'field', toField: e.target.value }))}>
                  {fields.filter((f) => f.type === 'email').map((f) => <option key={f.apiName} value={f.apiName}>{f.label} of the record</option>)}
                  <option value="custom">A specific address</option>
                </select>
              </div>
              {a.to === 'custom' && <div className="form-row"><label>Address</label><input value={a.address || ''} onChange={(e) => setA(i, { address: e.target.value })} /></div>}
            </div>
          )}
          {a.type === 'send_whatsapp' && (
            <div className="form-grid">
              <div className="form-row"><label>WhatsApp template name</label><input value={a.templateName || ''} onChange={(e) => setA(i, { templateName: e.target.value })} /></div>
              <div className="form-row"><label>Parameters (name=value per line, merge fields allowed)</label>
                <textarea rows={3} value={(a.parameters || []).map((p) => `${p.name}=${p.value}`).join('\n')} onChange={(e) => setA(i, { parameters: e.target.value.split('\n').filter((l) => l.includes('=')).map((l) => ({ name: l.split('=')[0].trim(), value: l.slice(l.indexOf('=') + 1).trim() })) })} />
              </div>
            </div>
          )}
          {a.type === 'notify' && (
            <div className="form-grid">
              <div className="form-row"><label>Notify</label><select value={a.to || 'owner'} onChange={(e) => setA(i, { to: e.target.value })}><option value="owner">Record owner</option><option value="admins">Administrators</option></select></div>
              <div className="form-row"><label>Message</label><input value={a.message || ''} onChange={(e) => setA(i, { message: e.target.value })} /></div>
            </div>
          )}
          {a.type === 'webhook' && (a.url && !a.webhookId
            ? <div className="row gap"><select style={{ width: 100 }} value={a.method || 'POST'} onChange={(e) => setA(i, { method: e.target.value })}><option>POST</option><option>PUT</option></select><input placeholder="https://…" value={a.url || ''} onChange={(e) => setA(i, { url: e.target.value })} /></div>
            : <select value={a.webhookId || ''} onChange={(e) => setA(i, { webhookId: e.target.value })}><option value="">Select webhook</option>{hooks.filter((h) => h.module === wf.module).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>)}
        </div>
      ))}
      <select className="add-action" value="" onChange={(e) => e.target.value && setWf({ ...wf, actions: [...wf.actions, { type: e.target.value }] })}>
        <option value="">+ Add action…</option>
        {ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <label className="chk" style={{ marginTop: 12 }}><input type="checkbox" checked={wf.active} onChange={(e) => setWf({ ...wf, active: e.target.checked })} /> Active</label>
      {stageRule && <p className="muted small">Runs when a deal in this pipeline moves into the stage (or is created in it), if the conditions above match.</p>}
      <p className="muted small">Merge fields: {'{{Full_Name}}'}, {'{{Phone}}'}, {'{{Owner.name}}'}, any field API name.</p>
    </Modal>
  );
}

// ---------------- Zoho Flow: records come in through Flow's "Webhook" action ----------------
const FLOW_MODULES = ['Contacts', 'Pipelines', 'Accounts', 'Tasks', 'Events', 'Calls', 'Products'];
function ZohoFlow() {
  const { meta, toast } = useApp();
  const [c, setC, save] = useSetting('zohoflow');
  const [mod, setMod] = useState('Contacts');
  if (!c) return null;
  const users = meta.users.filter((u) => u.active);
  const fields = (meta.fields[mod] || []).filter((f) => !f.readOnly || f.apiName === 'Tag');
  const newKey = async () => {
    if (!window.confirm('Create a new key? Flows using the old URL will stop working until you paste the new URL into them.')) return;
    const k = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    await save({ webhookKey: k });
    toast('New URL created');
  };
  const sample = mod === 'Contacts'
    ? '{\n  "First Name": "${First Name}",\n  "Last Name": "${Last Name}",\n  "Mobile": "${Phone}",\n  "Email": "${Email}",\n  "Tag": "WATI"\n}'
    : `{\n${fields.filter((f) => f.required || f.inLayout).slice(0, 5).map((f) => `  "${f.label}": "..."`).join(',\n')}\n}`;
  return (
    <div>
      <div className="card narrow-wide">
        <h4>Zoho Flow</h4>
        <p className="muted small">Let Zoho Flow add records to the CRM, for example a new WATI contact. A contact with the same mobile, phone or email is updated instead of added again.</p>
        <Toggle checked={c.enabled} onChange={(v) => setC({ ...c, enabled: v })} label="Allow Zoho Flow to add records" />
        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="form-row"><label>Owner of new records</label>
            <select value={c.ownerId || ''} onChange={(e) => setC({ ...c, ownerId: e.target.value })}>
              <option value="">Default owner (Organization settings)</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Add these tags (comma separated)</label>
            <input value={(c.tags || []).join(', ')} onChange={(e) => setC({ ...c, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
          </div>
        </div>
        <div className="row gap" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={() => save()}>Save</button>
          <button className="btn" onClick={newKey}>Create new URL</button>
        </div>
      </div>
      <div className="card narrow-wide">
        <h4>Set up in Zoho Flow</h4>
        <div className="form-row"><label>Module</label>
          <select value={mod} onChange={(e) => setMod(e.target.value)}>{FLOW_MODULES.map((m) => <option key={m} value={m}>{meta.modules[m]?.plural}</option>)}</select>
        </div>
        <CopyField label="Webhook URL" value={`${c.webhookUrl}/${meta.modules[mod]?.slug || mod}`} />
        <ol className="muted small" style={{ lineHeight: 1.8 }}>
          <li>In Zoho Flow, open your flow (for example <b>WATI to Bigin Contact Sync</b>).</li>
          <li>Remove the Bigin action, then search the actions for <b>Webhook</b> and add the action that sends a request to a URL.</li>
          <li>URL: the Webhook URL above. Method: <b>POST</b>. Payload type: <b>JSON</b>.</li>
          <li>Body: the field names below as keys, and the trigger’s values as values, for example:</li>
        </ol>
        <pre className="code-block">{sample}</pre>
        <p className="muted small">The reply is <code>{'{"status":"success","action":"created" or "updated","id":"…"}'}</code>. Field names can be the label (“Last Name”) or the API name (Last_Name). Owner takes a user’s email or name; Company Name, Pipeline and other lookups take the name.</p>
        <table className="bigin-table" style={{ marginTop: 10 }}>
          <thead><tr><th>Field</th><th>API name</th><th>Type</th></tr></thead>
          <tbody>{fields.map((f) => <tr key={f.apiName}><td>{f.label}{f.required ? ' *' : ''}</td><td><code>{f.apiName}</code></td><td>{f.type}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
