import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import { fmtDate, fmtMoney } from '../utils/format';
import { Spinner } from './common';

const PAGE = 50;
const todayStr = () => new Date().toISOString().slice(0, 10);

// Bigin shows "Today" / "Yesterday" / "Tomorrow", otherwise MM/DD/YYYY, red when an open deal is overdue
function closeLabel(d) {
  if (!d) return '';
  const day = String(d).slice(0, 10);
  const off = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  if (day === todayStr()) return 'Today';
  if (day === off(-1)) return 'Yesterday';
  if (day === off(1)) return 'Tomorrow';
  return fmtDate(day);
}

export default function Kanban({ pipelineId, subPipeline, viewId, filters, q, reloadKey, sort, onCreate }) {
  const { toast, can } = useApp();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const loadingMore = useRef({});

  const params = useCallback((extra) => ({
    pipelineId, subPipeline, viewId, filters: filters?.length ? JSON.stringify(filters) : undefined, q: q || undefined,
    sort: sort?.by, order: sort?.order, limit: PAGE, ...extra,
  }), [pipelineId, subPipeline, viewId, filters, q, sort]);

  const load = useCallback(async () => {
    const { data } = await api.get('/records/Pipelines/kanban', { params: params() });
    setData(data);
  }, [params]);

  useEffect(() => { setData(null); load(); }, [load, reloadKey]);

  const more = async (st) => {
    if (loadingMore.current[st.name] || st.records.length >= st.count) return;
    loadingMore.current[st.name] = true;
    try {
      const { data: d } = await api.get('/records/Pipelines/kanban', { params: params({ stage: st.name, skip: st.records.length }) });
      const got = d.stages[0]?.records || [];
      setData((cur) => ({ ...cur, stages: cur.stages.map((s) => (s.name === st.name ? { ...s, records: [...s.records, ...got.filter((r) => !s.records.some((x) => x.id === r.id))] } : s)) }));
    } finally {
      loadingMore.current[st.name] = false;
    }
  };

  const drop = async (stage) => {
    setOver(null);
    if (!dragId) return;
    const from = data.stages.find((s) => s.records.some((r) => r.id === dragId));
    if (!from || from.name === stage.name) return;
    const rec = from.records.find((r) => r.id === dragId);
    setData((d) => ({
      ...d,
      stages: d.stages.map((s) => {
        if (s.name === from.name) return { ...s, count: s.count - 1, amount: s.amount - (rec.Amount || 0), records: s.records.filter((r) => r.id !== dragId) };
        if (s.name === stage.name) return { ...s, count: s.count + 1, amount: s.amount + (rec.Amount || 0), records: [{ ...rec, Stage: stage.name }, ...s.records] };
        return s;
      }),
    }));
    try {
      await api.patch(`/records/Pipelines/${dragId}`, { Stage: stage.name });
      toast(`Moved to ${stage.name}`);
    } catch (e) {
      toast(e.message, 'error');
      load();
    }
    setDragId(null);
  };

  if (!data) return <div className="kanban center"><Spinner /></div>;
  const today = todayStr();
  const canEdit = can('Pipelines', 'edit');

  return (
    <div className="kanban">
      {data.stages.map((s) => (
        <div key={s.name} className={`kb-col ${over === s.name ? 'over' : ''} ${s.type}`}
          onDragOver={(e) => { if (canEdit) { e.preventDefault(); setOver(s.name); } }}
          onDragLeave={() => setOver(null)}
          onDrop={() => drop(s)}>
          <div className="kb-head">
            <div className="kb-title" title={s.name}>{s.name}</div>
            <div className="kb-amount">{fmtMoney(s.amount || 0)} <span className="dot">•</span> {s.count.toLocaleString('en-US')} Deals</div>
          </div>
          <div className="kb-cards" onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight > el.scrollHeight - 200) more(s); }}>
            {s.records.map((r) => {
              const overdue = s.type === 'open' && r.Closing_Date && String(r.Closing_Date).slice(0, 10) < today;
              return (
                <div key={r.id} className="kb-card" draggable={canEdit} onDragStart={() => setDragId(r.id)} onClick={() => nav(`/pipelines/${r.id}`)}>
                  <div className="kb-name" title={r.Deal_Name}>{r.Deal_Name}</div>
                  {r.Contact_Name?.name && <div className="kb-sub" title={r.Contact_Name.name}>{r.Contact_Name.name}</div>}
                  {!r.Contact_Name?.name && r.Account_Name?.name && <div className="kb-sub">{r.Account_Name.name}</div>}
                  <div className="kb-line">
                    <span>{fmtMoney(r.Amount || 0)}</span>
                    {r.Closing_Date && <><span className="dot">•</span><span className={overdue ? 'overdue' : ''}>{closeLabel(r.Closing_Date)}</span></>}
                  </div>
                </div>
              );
            })}
            {s.records.length < s.count && <div className="kb-more" onClick={() => more(s)}>Load more…</div>}
            {s.count === 0 && can('Pipelines', 'create') && (
              <button className="kb-add" onClick={() => onCreate(s.name)}><Plus size={14} /> Deal</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
