import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Plus, Pencil, Search, Trash2, Copy, Mail } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../store/AppContext';
import { Avatar, Modal } from '../../components/common';
import { fmtDateTime } from '../../utils/format';

export default function UsersControls() {
  return (
    <div className="settings-page">
      <div className="page-tabs">
        <NavLink to="users" className={({ isActive }) => (isActive ? 'on' : '')}>Users</NavLink>
        <NavLink to="profiles" className={({ isActive }) => (isActive ? 'on' : '')}>Profiles</NavLink>
        <NavLink to="roles" className={({ isActive }) => (isActive ? 'on' : '')}>Roles</NavLink>
      </div>
      <Routes>
        <Route index element={<Navigate to="users" replace />} />
        <Route path="users" element={<Users />} />
        <Route path="profiles" element={<Profiles />} />
        <Route path="roles" element={<Roles />} />
      </Routes>
    </div>
  );
}

// ---------------- Users ----------------
function Users() {
  const { toast, refreshMeta, user: me } = useApp();
  const [users, setUsers] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [roles, setRoles] = useState([]);
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [inviteInfo, setInviteInfo] = useState(null);
  const load = useCallback(async () => {
    const [u, p, r] = await Promise.all([api.get('/users'), api.get('/profiles'), api.get('/roles')]);
    setUsers(u.data);
    setProfiles(p.data);
    setRoles(r.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  const counts = useMemo(() => Object.fromEntries(['active', 'inactive', 'invited', 'deleted'].map((s) => [s, users.filter((u) => u.status === s).length])), [users]);
  const list = users.filter((u) => u.status === status && `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const pName = (id) => profiles.find((p) => p.id === id)?.name || '';
  const rName = (id) => roles.find((r) => r.id === id)?.name || '';

  const save = async () => {
    try {
      if (edit.id) await api.patch(`/users/${edit.id}`, edit);
      else {
        const { data } = await api.post('/users', edit);
        if (data.invite) setInviteInfo(data.invite);
      }
      toast('User saved');
      setEdit(null);
      load();
      refreshMeta();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const setStatusOf = async (u, s) => {
    if (s === 'deleted' && !window.confirm(`Delete ${u.name}? Transfer their records first if needed.`)) return;
    try {
      await api.patch(`/users/${u.id}`, { status: s });
      load();
      refreshMeta();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const transfer = async (u) => {
    const target = window.prompt(`Transfer all records owned by ${u.name} to (email of the other user):`);
    if (!target) return;
    const t = users.find((x) => x.email === target.trim().toLowerCase());
    if (!t) return toast('No user with that email', 'error');
    const { data } = await api.post(`/users/${u.id}/transfer`, { toUserId: t.id });
    toast(`${data.transferred} record(s) transferred to ${t.name}`);
  };
  const resetMfa = async () => {
    if (!window.confirm(`Reset two-factor authentication for ${edit.name}? They will sign in with only their password${me.id === edit.id ? '' : ' and must set it up again if your organization requires it'}.`)) return;
    try {
      const { data } = await api.post(`/users/${edit.id}/mfa/reset`);
      setEdit((e) => ({ ...e, mfaEnabled: data.mfaEnabled, mfaEnabledAt: data.mfaEnabledAt }));
      toast('Two-factor authentication reset');
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const resend = async (u) => {
    const { data } = await api.post(`/users/${u.id}/resend-invite`);
    setInviteInfo(data);
  };

  return (
    <>
      <div className="row between toolbar-lite">
        <div className="pill-tabs">
          {['active', 'inactive', 'invited', 'deleted'].map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
              {s[0].toUpperCase() + s.slice(1)} {counts[s] > 0 && <span className="cnt">{counts[s]}</span>}
            </button>
          ))}
        </div>
        <div className="row gap">
          <div className="input-icon search-round"><input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /><Search size={15} /></div>
          <button className="btn primary pill" onClick={() => setEdit({ name: '', email: '', password: '', invite: true, profileId: profiles.find((p) => p.name === 'Standard')?.id, roleId: roles.find((r) => r.name === 'Sales')?.id })}><Plus size={16} /> New User</button>
        </div>
      </div>
      <table className="bigin-table">
        <thead><tr><th style={{ width: 40 }}><input type="checkbox" disabled /></th><th>Full Name</th><th>Email</th><th>Role</th><th>Profile</th><th>TeleCMI Agent</th><th>Last Login</th><th /></tr></thead>
        <tbody>
          {list.map((u) => (
            <tr key={u.id}>
              <td>{u.id !== me.id && <input type="checkbox" disabled />}</td>
              <td><span className="owner-cell"><Avatar name={u.name} size={24} solid={u.id === me.id} /> <b>{u.name}</b></span></td>
              <td>{u.email}</td>
              <td>{rName(u.roleId)}</td>
              <td>{pName(u.profileId)}</td>
              <td>{u.telecmiUserId || <span className="muted">—</span>}</td>
              <td className="muted small">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : ''}</td>
              <td className="row gap end">
                <button className="icon-btn" title="Edit" onClick={() => setEdit({ ...u, password: '' })}><Pencil size={14} /></button>
                {u.status === 'invited' && <button className="btn sm" onClick={() => resend(u)}><Mail size={13} /> Invite link</button>}
                {u.status === 'active' && u.id !== me.id && <button className="btn sm" onClick={() => setStatusOf(u, 'inactive')}>Deactivate</button>}
                {(u.status === 'inactive' || u.status === 'deleted') && <button className="btn sm" onClick={() => setStatusOf(u, 'active')}>Activate</button>}
                {u.status !== 'deleted' && u.id !== me.id && <button className="icon-btn" title="Delete" onClick={() => setStatusOf(u, 'deleted')}><Trash2 size={14} /></button>}
                <button className="btn sm" onClick={() => transfer(u)}>Transfer</button>
              </td>
            </tr>
          ))}
          {list.length === 0 && <tr><td colSpan={8} className="empty-row">No {status} users</td></tr>}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? 'Edit User' : 'New User'} onClose={() => setEdit(null)} width={560}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>{edit.id ? 'Save' : edit.invite ? 'Send Invite' : 'Create'}</button></>}>
          <div className="form-grid">
            <div className="form-row"><label>Full Name</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="form-row"><label>Email</label><input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></div>
            <div className="form-row"><label>Role</label>
              <select value={edit.roleId || ''} onChange={(e) => setEdit({ ...edit, roleId: e.target.value })}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </div>
            <div className="form-row"><label>Profile</label>
              <select value={edit.profileId || ''} onChange={(e) => setEdit({ ...edit, profileId: e.target.value })}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </div>
            <div className="form-row"><label>Phone</label><input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></div>
          </div>
          {!edit.id && (
            <label className="chk" style={{ margin: '6px 0 10px' }}><input type="checkbox" checked={!!edit.invite} onChange={(e) => setEdit({ ...edit, invite: e.target.checked })} /> Send an invitation (user sets their own password)</label>
          )}
          {(edit.id || !edit.invite) && (
            <div className="form-row"><label>{edit.id ? 'Reset password (leave empty to keep)' : 'Password'}</label><input type="text" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></div>
          )}
          {edit.id && (
            <>
              <h4 className="sub">Two-factor authentication</h4>
              <div className="row gap mfa-admin-row">
                <span>{edit.mfaEnabled ? <><b>On</b> <span className="muted small">(authenticator app{edit.mfaEnabledAt ? `, since ${fmtDateTime(edit.mfaEnabledAt)}` : ''})</span></> : <span className="muted">Not set up</span>}</span>
                {edit.mfaEnabled && <button type="button" className="btn sm outline-red" onClick={resetMfa}>Reset</button>}
              </div>
            </>
          )}
          <h4 className="sub">TeleCMI calling</h4>
          <div className="form-grid">
            <div className="form-row"><label>TeleCMI agent id (e.g. 101 or 101_1111112)</label><input value={edit.telecmiUserId || ''} onChange={(e) => setEdit({ ...edit, telecmiUserId: e.target.value })} /></div>
            <div className="form-row"><label>Agent password (only for "agent token" mode)</label><input type="password" placeholder={edit.hasTelecmiPassword ? '•••••• (saved)' : ''} value={edit.telecmiPassword || ''} onChange={(e) => setEdit({ ...edit, telecmiPassword: e.target.value })} /></div>
          </div>
        </Modal>
      )}
      {inviteInfo && (
        <Modal title="Invitation" onClose={() => setInviteInfo(null)} width={560} footer={<button className="btn primary" onClick={() => setInviteInfo(null)}>Done</button>}>
          <p>{inviteInfo.emailed ? 'An invitation email was sent. You can also share this link:' : 'Email is not configured, so share this link with the user:'}</p>
          <div className="row gap"><code className="select grow">{inviteInfo.link}</code><button className="icon-btn" onClick={() => { navigator.clipboard.writeText(inviteInfo.link); toast('Copied'); }}><Copy size={15} /></button></div>
        </Modal>
      )}
    </>
  );
}

// ---------------- Profiles ----------------
const GLOBAL_PERMS = [['import', 'Import records'], ['export', 'Export records'], ['massUpdate', 'Mass update'], ['massDelete', 'Mass delete'], ['settings', 'Access to Settings (admin)']];

function Profiles() {
  const { meta, toast, loadMe } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => setList((await api.get('/profiles')).data), []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    try {
      if (edit.id) await api.put(`/profiles/${edit.id}`, edit);
      else await api.post('/profiles', edit);
      toast('Profile saved');
      setEdit(null);
      load();
      loadMe();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const setP = (m, a, v) => setEdit((e) => ({ ...e, permissions: { ...e.permissions, modules: { ...e.permissions.modules, [m]: { ...e.permissions.modules[m], [a]: v } } } }));
  return (
    <>
      <div className="row between toolbar-lite">
        <p className="muted">Profiles decide what users can do in each module.</p>
        <button className="btn primary pill" onClick={() => { const base = list.find((p) => p.name === 'Standard'); setEdit({ name: '', description: '', permissions: JSON.parse(JSON.stringify(base.permissions)) }); }}><Plus size={16} /> New Profile</button>
      </div>
      <table className="bigin-table">
        <thead><tr><th>Profile Name</th><th>Description</th><th>Users</th><th /></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td><b>{p.name}</b></td><td className="muted">{p.description}</td><td>{p.users}</td>
              <td className="row gap end">
                {!p.superAdmin && <button className="icon-btn" onClick={() => setEdit(JSON.parse(JSON.stringify(p)))}><Pencil size={14} /></button>}
                <button className="icon-btn" title="Clone" onClick={() => setEdit({ name: `${p.name} copy`, description: p.description, permissions: JSON.parse(JSON.stringify(p.permissions)) })}><Copy size={14} /></button>
                {!p.system && <button className="icon-btn" onClick={async () => { try { await api.delete(`/profiles/${p.id}`); load(); } catch (e) { toast(e.message, 'error'); } }}><Trash2 size={14} /></button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? `Edit Profile — ${edit.name}` : 'New Profile'} onClose={() => setEdit(null)} width={720}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-grid">
            <div className="form-row"><label>Profile name</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} disabled={edit.system} /></div>
            <div className="form-row"><label>Description</label><input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          </div>
          <h4 className="sub">Module permissions</h4>
          <table className="simple-table perm-table">
            <thead><tr><th>Module</th><th>View</th><th>Create</th><th>Edit</th><th>Delete</th></tr></thead>
            <tbody>
              {Object.values(meta.modules).map((m) => (
                <tr key={m.apiName}>
                  <td>{m.plural}</td>
                  {['view', 'create', 'edit', 'delete'].map((a) => (
                    <td key={a}><input type="checkbox" checked={!!edit.permissions.modules?.[m.apiName]?.[a]} onChange={(e) => setP(m.apiName, a, e.target.checked)} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <h4 className="sub">General permissions</h4>
          <div className="col-grid">
            {GLOBAL_PERMS.map(([k, l]) => (
              <label key={k} className="chk"><input type="checkbox" checked={!!edit.permissions[k]} onChange={(e) => setEdit({ ...edit, permissions: { ...edit.permissions, [k]: e.target.checked } })} /> {l}</label>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------------- Roles ----------------
function Roles() {
  const { toast } = useApp();
  const [list, setList] = useState([]);
  const [org, setOrg] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => {
    setList((await api.get('/roles')).data);
    setOrg((await api.get('/settings/org')).data);
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    try {
      if (edit.id) await api.put(`/roles/${edit.id}`, edit);
      else await api.post('/roles', edit);
      setEdit(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const tree = (parent, depth) =>
    list.filter((r) => (r.reportsTo || null) === parent).flatMap((r) => [
      <div key={r.id} className="role-row" style={{ paddingLeft: 12 + depth * 28 }}>
        <span className="role-dot" />
        <b>{r.name}</b>
        <span className="muted small">{r.users} user(s){r.shareWithPeers ? ' · shares data with peers' : ''}</span>
        <span className="grow" />
        <button className="btn sm" onClick={() => setEdit({ name: '', reportsTo: r.id, shareWithPeers: false })}><Plus size={12} /> Sub-role</button>
        <button className="icon-btn" onClick={() => setEdit({ ...r })}><Pencil size={14} /></button>
        {r.reportsTo && <button className="icon-btn" onClick={async () => { try { await api.delete(`/roles/${r.id}`); load(); } catch (e) { toast(e.message, 'error'); } }}><Trash2 size={14} /></button>}
      </div>,
      ...tree(r.id, depth + 1),
    ]);
  if (!org) return null;
  return (
    <>
      <div className="card">
        <h4>Data sharing</h4>
        <label className="chk"><input type="radio" checked={org.dataSharing !== 'private'} onChange={async () => { await api.put('/settings/org', { dataSharing: 'public' }); load(); }} /> <b>Public</b> — every user sees every record</label><br />
        <label className="chk"><input type="radio" checked={org.dataSharing === 'private'} onChange={async () => { await api.put('/settings/org', { dataSharing: 'private' }); load(); }} /> <b>Private</b> — users see their own records and records of users in roles below them (and peers if the role shares with peers). Super Admins see all.</label>
      </div>
      <div className="card"><h4>Role hierarchy</h4>{tree(null, 0)}</div>
      {edit && (
        <Modal title={edit.id ? 'Edit Role' : 'New Role'} onClose={() => setEdit(null)} width={480}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-row"><label>Role name</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          {edit.reportsTo !== null && edit.reportsTo !== undefined && (
            <div className="form-row"><label>Reports to</label>
              <select value={edit.reportsTo} onChange={(e) => setEdit({ ...edit, reportsTo: e.target.value })}>{list.filter((r) => r.id !== edit.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </div>
          )}
          <label className="chk"><input type="checkbox" checked={!!edit.shareWithPeers} onChange={(e) => setEdit({ ...edit, shareWithPeers: e.target.checked })} /> Share data with peers (users in the same role see each other's records)</label>
        </Modal>
      )}
    </>
  );
}
