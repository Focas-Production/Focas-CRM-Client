import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { Spinner } from '../components/common';
import CustomDashboard from '../components/CustomDashboard';
import { Plus } from 'lucide-react';
import { fmtDate, fmtDateTime, fmtMoney } from '../utils/format';

const PALETTE = ['#2a9d8f', '#5b8def', '#f4a261', '#e76f51', '#8e7dbe', '#43aa8b', '#f9c74f', '#577590', '#ef476f', '#90be6d', '#277da1', '#b5838d'];
const RANGES = [['today', 'Today'], ['this_week', 'This Week'], ['this_month', 'This Month'], ['last_month', 'Last Month'], ['last_30_days', 'Last 30 Days'], ['this_year', 'This Year']];

function Kpi({ label, value, sub, to }) {
  const body = (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
  return to ? <Link to={to} className="plain">{body}</Link> : body;
}

function ChartCard({ title, children, empty }) {
  return (
    <div className="card chart-card">
      <h4>{title}</h4>
      {empty ? <div className="muted center pad">No data for this period</div> : <div className="chart-box">{children}</div>}
    </div>
  );
}

// Bigin Dashboards: the Home dashboard plus custom dashboards
export default function DashboardPage() {
  const { toast } = useApp();
  const [dashes, setDashes] = useState([]);
  const [active, setActive] = useState(() => localStorage.getItem('dash_active') || 'home');
  useEffect(() => { api.get('/dashboards').then((r) => setDashes(r.data)); }, []);
  const choose = (id) => { setActive(id); localStorage.setItem('dash_active', id); };
  const create = async () => {
    const name = window.prompt('Dashboard name', 'New Dashboard');
    if (!name) return;
    const { data } = await api.post('/dashboards', { name });
    setDashes([...dashes, data]);
    choose(data.id);
  };
  const cur = dashes.find((d) => d.id === active);
  return (
    <div className="dashboard">
      <div className="dash-tabs">
        <a className={!cur ? 'on' : ''} onClick={() => choose('home')}>Home</a>
        {dashes.map((d) => <a key={d.id} className={cur?.id === d.id ? 'on' : ''} onClick={() => choose(d.id)}>{d.name}</a>)}
        <button className="dash-add" title="New Dashboard" onClick={create}><Plus size={15} /> Dashboard</button>
      </div>
      {cur ? (
        <CustomDashboard dash={cur} onChange={(d) => setDashes(dashes.map((x) => (x.id === d.id ? d : x)))}
          onDelete={async () => {
            if (!window.confirm(`Delete the dashboard "${cur.name}"?`)) return;
            try { await api.delete(`/dashboards/${cur.id}`); setDashes(dashes.filter((x) => x.id !== cur.id)); choose('home'); } catch (e) { toast(e.message, 'error'); }
          }} />
      ) : <HomeDashboard />}
    </div>
  );
}

function HomeDashboard() {
  const { meta } = useApp();
  const [range, setRange] = useState('this_month');
  const [owner, setOwner] = useState('');
  const [pipelineId, setPipelineId] = useState(meta.pipelines[0]?.id);
  const [d, setD] = useState(null);

  useEffect(() => {
    setD(null);
    api.get('/dashboard', { params: { range, owner: owner || undefined, pipelineId } }).then((r) => setD(r.data));
  }, [range, owner, pipelineId]);

  return (
    <div>
      <div className="toolbar">
        <div className="tb-left"><h2 className="page-title">Home</h2></div>
        <div className="tb-right">
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">All users</option>
            <option value="me">Me</option>
            {meta.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select value={range} onChange={(e) => setRange(e.target.value)}>{RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
      </div>
      {!d ? <div className="center"><Spinner /></div> : (
        <div className="dash-body">
          <div className="kpis">
            <Kpi label="Total Contacts" value={d.kpis.totalContacts.toLocaleString('en-IN')} to="/contacts" />
            <Kpi label="New Contacts" value={d.kpis.newContacts.toLocaleString('en-IN')} sub={RANGES.find((r) => r[0] === range)?.[1]} />
            <Kpi label="Open Deals" value={d.kpis.openDeals} sub={fmtMoney(d.kpis.openAmount) || '₹0'} to="/pipelines" />
            <Kpi label="Won Deals" value={d.kpis.wonDeals} sub={fmtMoney(d.kpis.wonAmount) || '₹0'} />
            <Kpi label="Tasks Due Today" value={d.kpis.tasksToday} to="/activities" />
            <Kpi label="Overdue Tasks" value={<span className={d.kpis.overdue ? 'red' : ''}>{d.kpis.overdue}</span>} to="/activities" />
            <Kpi label="Calls Today" value={d.kpis.callsToday} />
          </div>

          <div className="charts">
            <ChartCard title="Contacts created — last 30 days">
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={d.perDay}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} width={36} />
                  <Tooltip labelFormatter={fmtDate} />
                  <Area dataKey="count" name="Contacts" stroke="#2a9d8f" fill="#2a9d8f33" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Contacts by Lead Source" empty={!d.bySource.length}>
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={d.bySource} dataKey="count" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} label={({ name, value }) => `${name} (${value})`} fontSize={11}>
                    {d.bySource.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Contacts by CA status" empty={!d.byStatus.length}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.byStatus} layout="vertical" margin={{ left: 20 }}>
                  <XAxis type="number" allowDecimals={false} fontSize={11} />
                  <YAxis type="category" dataKey="name" width={130} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="count" name="Contacts" fill="#5b8def" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Contacts by Owner" empty={!d.byOwner.length}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.byOwner}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} width={36} />
                  <Tooltip />
                  <Bar dataKey="count" name="Contacts" fill="#2a9d8f" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title={
              <span className="row gap">Pipeline by Stage
                <select value={pipelineId} onChange={(e) => setPipelineId(e.target.value)}>{meta.pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </span>
            }>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.byStage}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="name" fontSize={10} interval={0} angle={-15} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} fontSize={11} width={36} />
                  <Tooltip formatter={(v, n) => (n === 'Amount' ? fmtMoney(v) : v)} />
                  <Bar dataKey="count" name="Deals" fill="#f4a261" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Contacts by Tag" empty={!d.byTag.length}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={d.byTag}>
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} width={36} />
                  <Tooltip />
                  <Bar dataKey="count" name="Contacts" radius={[4, 4, 0, 0]}>
                    {d.byTag.map((t, i) => <Cell key={i} fill={t.color || PALETTE[i % PALETTE.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <div className="card chart-card">
              <h4>My Open Tasks</h4>
              {d.myTasks.length === 0 && <div className="muted pad">Nothing pending 🎉</div>}
              {d.myTasks.map((t) => (
                <div key={t.id} className="act">
                  <Link className="link grow" to={`/tasks/${t.id}`}>{t.Subject}</Link>
                  {t.Related_To?.name && <span className="muted small">{t.Related_To.name}</span>}
                  <span className="pill">{fmtDate(t.Due_Date)}</span>
                </div>
              ))}
            </div>

            <div className="card chart-card">
              <h4>Upcoming Events</h4>
              {d.upcomingEvents.length === 0 && <div className="muted pad">No upcoming events</div>}
              {d.upcomingEvents.map((e) => (
                <div key={e.id} className="act">
                  <Link className="link grow" to={`/events/${e.id}`}>{e.Event_Title}</Link>
                  <span className="muted small">{fmtDateTime(e.Start_DateTime)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
