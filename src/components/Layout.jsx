import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Kanban, Contact, Building2, Package, CalendarCheck, LayoutDashboard, Settings, Search, Plus, LogOut, KeyRound,
  ChevronDown, ChevronUp, Triangle, Bell, CheckSquare, X, Radio, User, Minus, MoreHorizontal,
  PhoneMissed, Phone, MessageCircle, FileText, Megaphone, UserCheck, CalendarClock,
} from 'lucide-react';
import { api } from '../api';
import { useApp, MODULE_TO_SLUG } from '../store/AppContext';
import { Avatar, Dropdown, Spinner } from './common';
import RecordFormModal from './RecordFormModal';
import { timeAgo } from '../utils/format';

const NAV = [
  { to: '/pipelines', label: 'Pipelines', icon: Kanban, module: 'Pipelines' },
  { to: '/contacts', label: 'Contacts', icon: Contact, module: 'Contacts' },
  { to: '/companies', label: 'Companies', icon: Building2, module: 'Accounts' },
  { to: '/products', label: 'Products', icon: Package, module: 'Products' },
  { to: '/activities', label: 'Activities', icon: CalendarCheck, module: 'Tasks' },
  { to: '/dashboard', label: 'Dashboards', icon: LayoutDashboard },
];

function Drawer({ title, onClose, head, children }) {
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer">
        <div className="drawer-head">{title}<div className="grow" />{head}<button className="icon-btn round" onClick={onClose}><X size={16} /></button></div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

const FEED_VERB = { created: 'created', updated: 'updated', note_added: 'added a note to', stage_changed: 'changed the stage of', tag_added: 'tagged', activity_added: 'added an activity to', email_sent: 'sent an email to', call_logged: 'logged a call for', restored: 'restored' };
const fmtFeedTime = (d) => {
  const x = new Date(d);
  const t = x.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const y = new Date(Date.now() - 86400000);
  if (x.toDateString() === today.toDateString()) return `Today, ${t}`;
  if (x.toDateString() === y.toDateString()) return `Yesterday, ${t}`;
  return `${x.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, ${t}`;
};

function NotificationsDrawer({ onClose }) {
  const { meta, notifications, setNotifications } = useApp();
  const nav = useNavigate();
  const [tab, setTab] = useState('feeds');
  const [feeds, setFeeds] = useState(null);
  const [rem, setRem] = useState(null);
  useEffect(() => {
    api.get('/feeds').then((r) => setFeeds(r.data.items));
    api.get('/notifications', { params: { group: 'reminders' } }).then((r) => setRem(r.data.items));
  }, []);
  const openRem = (n) => {
    if (!n.read) {
      api.post('/notifications/read', { ids: [n.id] });
      setNotifications((s) => ({ ...s, unreadReminders: Math.max(0, s.unreadReminders - 1) }));
    }
    if (n.link) { nav(n.link); onClose(); }
  };
  return (
    <Drawer title={<h3>Notifications</h3>} onClose={onClose}>
      <div className="drawer-tabs">
        <a className={tab === 'feeds' ? 'on' : ''} onClick={() => setTab('feeds')}>Feeds</a>
        <a className={tab === 'reminders' ? 'on' : ''} onClick={() => setTab('reminders')}>Reminders{notifications.unreadReminders > 0 && <i className="udot" />}</a>
      </div>
      {tab === 'feeds' && (feeds === null ? <div className="center"><Spinner /></div> : feeds.length === 0 ? <div className="empty">No updates on the records you own or follow</div> : feeds.map((f) => (
        <div key={f.id} className="feed" onClick={() => { nav(`/${MODULE_TO_SLUG[f.module]}/${f.recordId}`); onClose(); }}>
          <Avatar name={f.user?.name || '?'} size={34} />
          <div className="grow">
            <div><b>{f.user?.name || 'System'}</b> {FEED_VERB[f.action] || f.action?.replace(/_/g, ' ')} a {meta.modules[f.module]?.singular || f.module} <b>{f.recordName}</b></div>
            <div className="feed-time">{fmtFeedTime(f.at)}</div>
          </div>
        </div>
      )))}
      {tab === 'reminders' && (rem === null ? <div className="center"><Spinner /></div> : rem.length === 0 ? <div className="empty">No reminders</div> : rem.map((n) => (
        <div key={n.id} className="feed" onClick={() => openRem(n)}>
          <span className="sig-ico"><CalendarClock size={17} /></span>
          <div className="grow"><div><b>{n.title}</b></div>{n.body && <div className="small muted">{n.body}</div>}<div className="feed-time">{fmtFeedTime(n.at)}</div></div>
          {!n.read && <i className="udot blue" />}
        </div>
      )))}
    </Drawer>
  );
}

const SIG_ICON = { missedCall: PhoneMissed, incomingCall: Phone, whatsappIn: MessageCircle, formSubmission: FileText, metaLead: Megaphone, ownerAssigned: UserCheck };
function SignalsDrawer({ onClose }) {
  const { notifications, setNotifications } = useApp();
  const nav = useNavigate();
  const [items, setItems] = useState(null);
  useEffect(() => { api.get('/notifications', { params: { group: 'signals' } }).then((r) => setItems(r.data.items)); }, []);
  // Bigin groups repeated signals from the same contact: "Aparna 2"
  const groups = [];
  const byKey = {};
  for (const n of items || []) {
    const k = `${n.kind}|${n.link || n.title}`;
    if (byKey[k]) { byKey[k].count++; if (!n.read) byKey[k].unread.push(n.id); continue; }
    byKey[k] = { ...n, count: 1, unread: n.read ? [] : [n.id] };
    groups.push(byKey[k]);
  }
  const markAll = async () => {
    await api.post('/notifications/read', { group: 'signals' });
    setItems((l) => l.map((n) => ({ ...n, read: true })));
    setNotifications((s) => ({ ...s, unreadSignals: 0 }));
  };
  const open = (g) => {
    if (g.unread.length) {
      api.post('/notifications/read', { ids: g.unread });
      setNotifications((s) => ({ ...s, unreadSignals: Math.max(0, s.unreadSignals - g.unread.length) }));
    }
    if (g.link) { nav(g.link); onClose(); }
  };
  const who = (g) => {
    if (g.kind === 'metaLead' || g.kind === 'formSubmission') return g.body || g.title;
    const m = g.title.match(/^(?:Missed call|WhatsApp) from (.+)$/);
    return m ? m[1] : g.title;
  };
  const text = (g) => ({
    missedCall: `You've a missed call from ${who(g)}`,
    whatsappIn: g.body,
    metaLead: g.title,
    formSubmission: g.title.replace('New web form submission: ', 'New submission in '),
  }[g.kind] || g.body || g.title);
  return (
    <Drawer title={<h3>Signals <span className="sig-count">{notifications.unreadSignals}</span> <span className="muted small">Unread</span></h3>}
      head={notifications.unreadSignals > 0 && <button className="btn link" onClick={markAll}>Mark all as read</button>} onClose={onClose}>
      {items === null ? <div className="center"><Spinner /></div> : groups.length === 0 ? <div className="empty">No signals yet</div> : groups.map((g) => {
        const Icon = SIG_ICON[g.kind] || Bell;
        return (
          <div key={g.id} className="signal" onClick={() => open(g)}>
            <span className="sig-ico"><Icon size={18} /></span>
            <div className="grow">
              <div className="row between"><b>{who(g)}{g.count > 1 && <span className="sig-n">{g.count}</span>}</b><span className="feed-time">{new Date(g.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>
              <div className="row between"><span className="sig-text">{text(g)}</span>{g.unread.length > 0 && <i className="udot blue" />}</div>
            </div>
          </div>
        );
      })}
    </Drawer>
  );
}

function ProfileDrawer({ onClose }) {
  const { user, meta, logout } = useApp();
  const nav = useNavigate();
  const org = meta.org?.companyName || 'FOCAS';
  return (
    <Drawer onClose={onClose}>
      <div className="pd-top">
        <Avatar name={user.name} size={72} solid />
        <div>
          <div className="pd-name">{user.name}</div>
          <div className="muted small">{user.email}</div>
          <div className="muted small">{user.profile?.name}{user.role?.name ? ` · ${user.role.name}` : ''}</div>
          <div className="row gap" style={{ marginTop: 8 }}>
            <a className="link" onClick={() => { nav('/settings/profile'); onClose(); }}>My Account</a>
            <span className="muted">•</span>
            <a className="link red" onClick={() => { logout(); nav('/login'); }}>Sign Out</a>
          </div>
        </div>
      </div>
      <div className="pd-sec">
        <h4>My Organization</h4>
        <div className="row gap"><span className="org-badge">{org.slice(0, 2).toUpperCase()}</span> {org}</div>
      </div>
    </Drawer>
  );
}

function useTimer(from, to) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (to || !from) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [from, to]);
  const sec = Math.max(0, Math.floor(((to || Date.now()) - from) / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

// Bigin's call pop-up (bottom right): Contact Info while it rings, Call Description during the call, Call Disposition after it.
// Answering and hanging up happen in the TeleCMI app.
function CallPopup() {
  const { call, setCall, saveCallNotes, closeCall, toast } = useApp();
  const nav = useNavigate();
  const [min, setMin] = useState(false);
  const [saving, setSaving] = useState(false);
  const time = useTimer(call?.startedAt, call?.endedAt);
  const id = call?.key || call?.callId;
  useEffect(() => setMin(false), [id]);
  if (!call) return null;
  const { contact, status } = call;
  const ended = status === 'ended';
  const waiting = status === 'ringing' || status === 'dialing';
  const name = contact?.name || call.number;
  const link = contact ? `/${contact.module === 'Accounts' ? 'companies' : 'contacts'}/${contact.id}` : null;
  const finish = async (close) => {
    setSaving(true);
    try {
      await saveCallNotes(call);
      if (close) closeCall(call);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };
  const notes = (
    <textarea rows={4} value={call.notes || ''} placeholder={ended ? '' : 'Call Description'} onChange={(e) => { const v = e.target.value; setCall((c) => c && { ...c, notes: v }); }} />
  );
  return (
    <div className={`call-panel${ended ? ' ended' : ''}`}>
      <div className="cp-head">
        <span className="cp-avatar">{contact ? String(name).charAt(0).toUpperCase() : <User size={ended ? 16 : 24} />}</span>
        <div className="cp-title">
          <div className="cp-line">
            {link ? <a className="cp-name" onClick={() => nav(link)}>{name}</a> : <span className="cp-name">{name}</span>}
            {ended && call.startedAt && <span className="cp-end"> - {time}</span>}
            {!contact && (
              <Dropdown trigger={<button className="cp-more" title="More"><MoreHorizontal size={13} /></button>}>
                <div className="dd-item" data-close onClick={() => nav(`/contacts?new=${encodeURIComponent(call.number)}`)}>Create New Contact</div>
              </Dropdown>
            )}
          </div>
          {!ended && <div className="cp-sub">{waiting ? 'Calling...' : time}</div>}
        </div>
        <button className="cp-ctl" title={min ? 'Expand' : 'Minimize'} onClick={() => setMin(!min)}>{min ? <ChevronUp size={16} /> : <Minus size={16} />}</button>
        <button className="cp-ctl" title="Close" disabled={saving} onClick={() => finish(true)}><X size={15} /></button>
      </div>
      {!min && waiting && (
        <div className="cp-info">
          <h4>Contact Info</h4>
          {[['Contact Owner', contact?.owner], ['Email', contact?.email], ['Phone', contact ? contact.phone : call.number], ['Mobile', contact?.mobile]].map(([l, v]) => (
            <div key={l} className="cp-row"><span>{l}</span><b>{v}</b></div>
          ))}
        </div>
      )}
      {!min && !ended && status !== 'ringing' && <div className="cp-desc">{notes}</div>}
      {!min && ended && (
        <div className="cp-disp">
          <div className="cp-disp-h">Call Disposition</div>
          <label>Description</label>
          {notes}
          <div className="cp-disp-f"><button disabled={saving} onClick={() => finish(true)}>Done</button></div>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, logout, meta, toasts, can, isAdmin } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('');
  const [quick, setQuick] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const { notifications } = useApp();

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => nav('/contacts')}>
          <Triangle size={24} className="brand-icon" strokeWidth={2.2} />
          <span>{meta.org?.companyName ? `${meta.org.companyName} CRM` : 'FOCAS CRM'}</span>
        </div>
        <form className="global-search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}${scope ? `&module=${scope}` : ''}`); }}>
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">All</option>
            {Object.values(meta.modules).filter((m) => can(m.apiName)).map((m) => <option key={m.apiName} value={m.apiName}>{m.plural}</option>)}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search (ctrl + k)" id="global-search" onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
          <button type="submit" className="icon-btn"><Search size={16} /></button>
        </form>
        <div className="top-right">
          <Dropdown align="right" trigger={<button className="quick-add" title="Create"><Plus size={20} /></button>}>
            {Object.values(meta.modules).filter((m) => can(m.apiName, 'create')).map((m) => (
              <div key={m.apiName} className="dd-item" data-close onClick={() => setQuick(m.apiName)}>{m.singular}</div>
            ))}
          </Dropdown>
          <button className="top-icon" title="My open tasks" onClick={() => nav('/activities')}><CheckSquare size={19} /></button>
          <button className="top-icon" title="Notifications" onClick={() => setDrawer('notif')}>
            <Bell size={19} />{notifications.unreadReminders > 0 && <span className="top-badge">{notifications.unreadReminders > 99 ? '99+' : notifications.unreadReminders}</span>}
          </button>
          <button className="top-icon" title="Signals" onClick={() => setDrawer('signals')}>
            <Radio size={19} />{notifications.unreadSignals > 0 && <span className="top-badge">{notifications.unreadSignals > 99 ? '99+' : notifications.unreadSignals}</span>}
          </button>
          <button className="top-icon" title="Settings" onClick={() => nav('/settings')}><Settings size={19} /></button>
          <button className="top-avatar" onClick={() => setDrawer('profile')}><Avatar name={user.name} size={32} solid /></button>
        </div>
      </header>
      <aside className="sidebar">
        {NAV.filter((n) => !n.module || can(n.module)).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Icon size={20} strokeWidth={1.7} />
            <span>{label}</span>
          </NavLink>
        ))}
      </aside>
      <main className="main">
        <Outlet />
      </main>
      <CallPopup />
      {drawer === 'notif' && <NotificationsDrawer onClose={() => setDrawer(null)} />}
      {drawer === 'signals' && <SignalsDrawer onClose={() => setDrawer(null)} />}
      {drawer === 'profile' && <ProfileDrawer onClose={() => setDrawer(null)} />}
      {quick && <RecordFormModal module={quick} onClose={() => setQuick(null)} onSaved={(r) => nav(`/${MODULE_TO_SLUG[quick]}/${r.id}`)} />}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.msg}</div>)}
      </div>
      <Link to="/settings" hidden />
    </div>
  );
}
