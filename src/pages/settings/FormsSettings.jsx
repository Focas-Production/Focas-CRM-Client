import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Copy, ExternalLink, ArrowUp, ArrowDown } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Modal } from '../../components/common';

const FORM_MODULES = ['Contacts', 'Accounts', 'Pipelines'];

export default function FormsSettings() {
  const { meta, toast } = useApp();
  const [forms, setForms] = useState([]);
  const [edit, setEdit] = useState(null);
  const [embed, setEmbed] = useState(null);
  const load = useCallback(async () => setForms((await api.get('/forms')).data), []);
  useEffect(() => { load(); }, [load]);

  const blank = () => ({
    name: 'Enquiry form', title: 'Enquire now', description: '', module: 'Contacts', active: true, submitLabel: 'Submit',
    fields: [{ apiName: 'Last_Name', label: 'Name', required: true }, { apiName: 'Phone', label: 'Phone', required: true }, { apiName: 'Email', label: 'Email' }],
    successMessage: 'Thank you! We will get in touch with you shortly.', redirectUrl: '', tags: [], ownerId: '', dedupeField: 'Phone',
    createDeal: { enabled: false, pipelineId: meta.pipelines[0]?.id, stage: '' }, color: '#22b073',
  });
  const save = async () => {
    try {
      if (edit.id) await api.put(`/forms/${edit.id}`, edit);
      else await api.post('/forms', edit);
      toast('Form saved');
      setEdit(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const fields = edit ? meta.fields[edit.module].filter((f) => !f.readOnly && !['tags', 'owner', 'related', 'lookup', 'pipeline', 'stage', 'user'].includes(f.type)) : [];
  const setF = (i, patch) => setEdit({ ...edit, fields: edit.fields.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i, d) => {
    const a = [...edit.fields];
    if (i + d < 0 || i + d >= a.length) return;
    [a[i], a[i + d]] = [a[i + d], a[i]];
    setEdit({ ...edit, fields: a });
  };
  const pipeline = edit && meta.pipelines.find((p) => p.id === edit.createDeal?.pipelineId);

  return (
    <div className="settings-page">
      <div className="row between"><h2 className="page-title">Forms</h2><button className="btn primary pill" onClick={() => setEdit(blank())}><Plus size={16} /> New Form</button></div>
      <p className="muted">Web forms capture leads from your website or landing pages straight into the CRM. Workflows and assignment rules run on every submission.</p>
      <table className="bigin-table">
        <thead><tr><th>Form</th><th>Module</th><th>Submissions</th><th>Status</th><th /></tr></thead>
        <tbody>
          {forms.map((f) => (
            <tr key={f.id}>
              <td><b>{f.name}</b></td><td>{meta.modules[f.module]?.plural}</td><td>{f.submissions}</td>
              <td>{f.active ? <span className="pill won">Active</span> : <span className="pill">Inactive</span>}</td>
              <td className="row gap end">
                <a className="icon-btn" href={f.url} target="_blank" rel="noreferrer" title="Open form"><ExternalLink size={14} /></a>
                <button className="btn sm" onClick={() => setEmbed(f)}>Embed / Link</button>
                <button className="icon-btn" onClick={() => setEdit({ ...f })}><Pencil size={14} /></button>
                <button className="icon-btn" onClick={async () => { if (window.confirm(`Delete form "${f.name}"?`)) { await api.delete(`/forms/${f.id}`); load(); } }}><Trash2 size={14} /></button>
              </td>
            </tr>
          ))}
          {forms.length === 0 && <tr><td colSpan={5} className="empty-row">No forms yet</td></tr>}
        </tbody>
      </table>

      {embed && (
        <Modal title={`Share "${embed.name}"`} onClose={() => setEmbed(null)} width={640}>
          <div className="form-row"><label>Direct link</label><div className="row gap"><code className="select grow">{embed.url}</code><button className="icon-btn" onClick={() => { navigator.clipboard.writeText(embed.url); toast('Copied'); }}><Copy size={15} /></button></div></div>
          <div className="form-row"><label>Embed on your website</label>
            <code className="select">{`<iframe src="${embed.url}" width="100%" height="640" style="border:0"></iframe>`}</code>
          </div>
          <p className="muted small">Add ?utm_source=…&utm_campaign=… to the link to record the campaign on the contact's timeline. The link must be reachable from the internet (set PUBLIC_URL in server/.env when deployed).</p>
        </Modal>
      )}

      {edit && (
        <Modal title={edit.id ? `Edit form — ${edit.name}` : 'New Form'} onClose={() => setEdit(null)} width={860}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-grid">
            <div className="form-row"><label>Form name (internal)</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="form-row"><label>Creates</label>
              <select value={edit.module} disabled={!!edit.id} onChange={(e) => setEdit({ ...edit, module: e.target.value, fields: [] })}>{FORM_MODULES.map((m) => <option key={m} value={m}>{meta.modules[m].plural}</option>)}</select>
            </div>
            <div className="form-row"><label>Heading</label><input value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="form-row"><label>Button text</label><input value={edit.submitLabel} onChange={(e) => setEdit({ ...edit, submitLabel: e.target.value })} /></div>
            <div className="form-row wide"><label>Description</label><input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          </div>
          <h4 className="sub">Fields</h4>
          <table className="simple-table">
            <thead><tr><th /><th>CRM field</th><th>Label on form</th><th>Required</th><th>Hidden value</th><th /></tr></thead>
            <tbody>
              {edit.fields.map((f, i) => (
                <tr key={i}>
                  <td><button className="icon-btn" onClick={() => move(i, -1)}><ArrowUp size={12} /></button><button className="icon-btn" onClick={() => move(i, 1)}><ArrowDown size={12} /></button></td>
                  <td><select value={f.apiName} onChange={(e) => setF(i, { apiName: e.target.value, label: fields.find((x) => x.apiName === e.target.value)?.label })}>{fields.map((x) => <option key={x.apiName} value={x.apiName}>{x.label}</option>)}</select></td>
                  <td><input value={f.label || ''} onChange={(e) => setF(i, { label: e.target.value })} /></td>
                  <td><input type="checkbox" checked={!!f.required} onChange={(e) => setF(i, { required: e.target.checked })} /></td>
                  <td><label className="chk"><input type="checkbox" checked={!!f.hidden} onChange={(e) => setF(i, { hidden: e.target.checked })} />{f.hidden && <input style={{ width: 120 }} value={f.value || ''} placeholder="value" onChange={(e) => setF(i, { value: e.target.value })} />}</label></td>
                  <td><button className="icon-btn" onClick={() => setEdit({ ...edit, fields: edit.fields.filter((_, j) => j !== i) })}><Trash2 size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn link" onClick={() => setEdit({ ...edit, fields: [...edit.fields, { apiName: fields[0].apiName, label: fields[0].label }] })}><Plus size={13} /> Add field</button>
          <h4 className="sub">After submission</h4>
          <div className="form-grid">
            <div className="form-row"><label>Thank-you message</label><input value={edit.successMessage} onChange={(e) => setEdit({ ...edit, successMessage: e.target.value })} /></div>
            <div className="form-row"><label>Or redirect to URL</label><input value={edit.redirectUrl || ''} onChange={(e) => setEdit({ ...edit, redirectUrl: e.target.value })} /></div>
            <div className="form-row"><label>Record owner</label>
              <select value={edit.ownerId || ''} onChange={(e) => setEdit({ ...edit, ownerId: e.target.value })}><option value="">Default owner / assignment rules</option>{meta.users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            </div>
            <div className="form-row"><label>Tags to add (comma separated)</label><input value={(edit.tags || []).join(', ')} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></div>
            <div className="form-row"><label>If the person already exists (match by)</label>
              <select value={edit.dedupeField || ''} onChange={(e) => setEdit({ ...edit, dedupeField: e.target.value })}><option value="">Always create new</option><option value="Phone">Phone</option><option value="Email">Email</option></select>
            </div>
            <div className="form-row"><label>Button colour</label><input type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></div>
          </div>
          {edit.module === 'Contacts' && (
            <div className="row gap wrap">
              <label className="chk"><input type="checkbox" checked={!!edit.createDeal?.enabled} onChange={(e) => setEdit({ ...edit, createDeal: { ...edit.createDeal, enabled: e.target.checked } })} /> Also create a deal in</label>
              <select value={edit.createDeal?.pipelineId || ''} onChange={(e) => setEdit({ ...edit, createDeal: { ...edit.createDeal, pipelineId: e.target.value } })}>{meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select value={edit.createDeal?.stage || ''} onChange={(e) => setEdit({ ...edit, createDeal: { ...edit.createDeal, stage: e.target.value } })}><option value="">First stage</option>{pipeline?.subPipelines.flatMap((sp) => sp.stages).map((s) => <option key={s.name}>{s.name}</option>)}</select>
            </div>
          )}
          <label className="chk" style={{ marginTop: 10 }}><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Form is active</label>
        </Modal>
      )}
    </div>
  );
}
