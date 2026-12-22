import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Filter, ChevronDown, ChevronLeft, ChevronRight, Plus, MoreVertical, List, Columns3, Pencil, ArrowDown, ArrowUp,
  Search, Trash2, Tag as TagIcon, UserCog, Download, Upload, Edit3, X, Check, Settings2, Copy,
  ArrowUpNarrowWide, ArrowDownWideNarrow, TrendingUp, ChevronsLeft, ChevronsRight, Sheet, Mail,
} from 'lucide-react';
import { api, downloadUrl } from '../api';
import { MODULE_TO_SLUG, SLUG_TO_MODULE, useApp } from '../store/AppContext';
import FieldValue from '../components/FieldValue';
import FieldInput, { TagPicker } from '../components/FieldInput';
import FilterPanel from '../components/FilterPanel';
import ViewEditor from '../components/ViewEditor';
import ImportWizard from '../components/ImportWizard';
import RecordFormModal from '../components/RecordFormModal';
import { DuplicatesModal, MergeModal } from '../components/Duplicates';
import Kanban from '../components/Kanban';
import SheetGrid from '../components/SheetGrid';
import { Dropdown, Modal, Spinner, usePopover } from '../components/common';

const KANBAN_SORTS = [['Closing_Date', 'Closing Date'], ['Amount', 'Amount'], ['Deal_Name', 'Deal Name'], ['Created_Time', 'Created Time'], ['Modified_Time', 'Modified Time']];
const PER_PAGE = [10, 20, 30, 50, 100, 200];
const NOT_INLINE = ['tags', 'related', 'pipeline', 'stage', 'multiselect', 'recording'];

function InlineCell({ field, record, module, onSaved }) {
  const { toast, can } = useApp();
  const { open, setOpen, ref } = usePopover();
  const [val, setVal] = useState(record[field.apiName]);
  const editable = !field.readOnly && !NOT_INLINE.includes(field.type) && can(module, 'edit');
  const save = async () => {
    try {
      const { data } = await api.patch(`/records/${module}/${record.id}`, { [field.apiName]: val });
      onSaved(data);
      setOpen(false);
      toast('Updated');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <td className={`cell ${open ? 'editing' : ''}`} ref={ref}>
      <div className="cell-inner">
        <FieldValue field={field} value={record[field.apiName]} module={module} record={record} />
        {editable && !open && (
          <button className="cell-edit" title="Edit" onClick={(e) => { e.stopPropagation(); setVal(record[field.apiName]); setOpen(true); }}><Pencil size={12} /></button>
        )}
      </div>
      {open && (
        <div className="inline-editor" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Enter' && field.type !== 'textarea') save(); if (e.key === 'Escape') setOpen(false); }}>
          <FieldInput field={field} value={val} values={record} module={module} onChange={setVal} />
          <div className="inline-actions">
            <button className="btn sm" onClick={() => setOpen(false)}><X size={13} /></button>
            <button className="btn sm primary" onClick={save}><Check size={13} /></button>
          </div>
        </div>
      )}
    </td>
  );
}

export default function ModuleListPage({ module: moduleProp, embedded }) {
  const params = useParams();
  const module = moduleProp || SLUG_TO_MODULE[params.slug];
  const { meta, savePref, toast, refreshMeta, user, can, perm, isAdmin } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const nav = useNavigate();
  const mod = meta.modules[module];
  const fields = meta.fields[module];
  const fieldMap = useMemo(() => Object.fromEntries(fields.map((f) => [f.apiName, f])), [fields]);
  const views = meta.views[module] || [];

  const [viewId, setViewId] = useState(() => localStorage.getItem(`view_${module}`) || 'all');
  const [filters, setFilters] = useState([]);
  const [showFilter, setShowFilter] = useState(false);
  const [q, setQ] = useState('');
  const [qInput, setQInput] = useState('');
  const [page, setPage] = useState(1);
  const perPage = meta.prefs[`perPage_${module}`] || 100;
  const [sort, setSort] = useState({ by: null, order: 'desc' });
  const [res, setRes] = useState({ data: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected_] = useState(new Set());
  const [allInView, setAllInView] = useState(false); // "Select all records in this view"
  const setSelected = (v) => { setSelected_(v); setAllInView(false); };
  const [stats, setStats] = useState(null);
  const [mode, setMode] = useState(() => (module === 'Pipelines' ? localStorage.getItem('pipeline_mode') || 'kanban' : 'list'));
  const [pipelineId, setPipelineId] = useState(() => localStorage.getItem('pipeline_id') || meta.pipelines[0]?.id);
  const [subPipeline, setSubPipeline] = useState('');
  const [kbSort, setKbSort] = useState(() => JSON.parse(localStorage.getItem('kanban_sort') || 'null') || { by: 'Closing_Date', order: 'asc' });
  const saveKbSort = (v) => { setKbSort(v); localStorage.setItem('kanban_sort', JSON.stringify(v)); };
  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem('pipe_panel') !== '0');
  const choosePipeline = (id) => { setPipelineId(id); localStorage.setItem('pipeline_id', id); setSubPipeline(''); };
  const [reloadKey, setReloadKey] = useState(0);
  const [layout, setLayout] = useState(() => localStorage.getItem(`listLayout_${module}`) || 'list'); // list | sheet (Bigin)
  const chooseLayout = (l) => { setLayout(l); localStorage.setItem(`listLayout_${module}`, l); };
  const [modal, setModal] = useState(null); // {type, ...}
  useEffect(() => {
    const phone = searchParams.get('new');
    if (phone && module === 'Contacts') {
      setModal({ type: 'create', initial: { Phone: phone, Last_Name: phone } });
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, module, setSearchParams]);

  const view = views.find((v) => v.id === viewId) || views[0];
  const nameField = mod.nameField;
  const columns = useMemo(() => {
    let cols = view && !view.system && view.columns?.length ? view.columns : meta.prefs[`cols_${module}`];
    if (!cols?.length) cols = fields.filter((f) => f.inList).map((f) => f.apiName);
    cols = cols.filter((c) => fieldMap[c]);
    return [nameField, ...cols.filter((c) => c !== nameField)];
  }, [view, meta.prefs, module, fields, fieldMap, nameField]);

  useEffect(() => {
    // reset when module changes
    setViewId(localStorage.getItem(`view_${module}`) || 'all');
    setFilters([]); setQ(''); setQInput(''); setPage(1); setSelected(new Set()); setSort({ by: null, order: 'desc' });
    setMode(module === 'Pipelines' ? localStorage.getItem('pipeline_mode') || 'kanban' : 'list');
    setLayout(localStorage.getItem(`listLayout_${module}`) || 'list');
  }, [module]);

  const listParams = useMemo(() => ({
    viewId, page, perPage, q: q || undefined,
    filters: filters.length ? JSON.stringify(filters) : undefined,
    sortBy: sort.by || undefined, sortOrder: sort.by ? sort.order : undefined,
    pipelineId: module === 'Pipelines' && pipelineId && mode === 'list' && !embedded ? pipelineId : undefined,
  }), [viewId, page, perPage, q, filters, sort, module, pipelineId, mode, embedded]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/records/${module}`, { params: listParams });
      setRes(data);
      sessionStorage.setItem(`nav_${module}`, JSON.stringify(data.data.map((r) => r.id)));
    } catch (e) {
      toast(e.message, 'error');
    }
    setLoading(false);
  }, [module, listParams, toast]);

  const loadStats = useCallback(async () => {
    const { data } = await api.get(`/records/${module}/stats`);
    setStats(data);
  }, [module]);

  useEffect(() => { if (mode === 'list') load(); }, [load, mode, reloadKey]);
  useEffect(() => { loadStats(); }, [loadStats, reloadKey]);

  const reload = () => { setSelected(new Set()); setReloadKey((k) => k + 1); };
  const selectAllInView = async () => {
    try {
      const { data } = await api.get(`/records/${module}/ids`, { params: { ...listParams, page: undefined, perPage: undefined } });
      setSelected_(new Set(data));
      setAllInView(true);
    } catch (e) { toast(e.message, 'error'); }
  };
  const hasEmail = fields.some((f) => f.type === 'email');
  const exportSelectedUrl = () => (allInView
    ? downloadUrl(`/records/${module}/export`, { viewId, q, ...(filters.length ? { filters: JSON.stringify(filters) } : {}) })
    : downloadUrl(`/records/${module}/export`, { ids: [...selected].join(',') }));
  const chooseView = (id) => { setViewId(id); localStorage.setItem(`view_${module}`, id); setPage(1); setSelected(new Set()); };
  const toggleSort = (c) => setSort((s) => ({ by: c, order: s.by === c && s.order === 'asc' ? 'desc' : 'asc' }));
  const ids = [...selected];
  const allChecked = res.data.length > 0 && res.data.every((r) => selected.has(r.id));
  const pipeline = meta.pipelines.find((p) => p.id === pipelineId) || meta.pipelines[0];
  const from = res.total ? (page - 1) * perPage + 1 : 0;
  const to = Math.min(page * perPage, res.total);

  const bulkDelete = async () => {
    if (!window.confirm(`Delete ${ids.length} ${mod.plural.toLowerCase()}? This cannot be undone.`)) return;
    const { data } = await api.post(`/records/${module}/bulk-delete`, { ids });
    toast(`${data.deleted} deleted`);
    reload();
  };
  const deleteView = async () => {
    if (!window.confirm(`Delete view "${view.name}"?`)) return;
    await api.delete(`/views/${module}/${view.id}`);
    await refreshMeta();
    chooseView('all');
  };

  const statItems = filters.length ? [{ label: `Total ${mod.plural}`, value: res.total || 0, view: viewId }] : stats && [
    { label: `Total ${mod.plural}`, value: stats.total, view: 'all' },
    stats.withOpenPipelines != null && { label: `${mod.plural} With Open Pipelines`, value: stats.withOpenPipelines, view: 'with_open_pipelines' },
    stats.withoutPipelines != null && { label: 'Without Pipelines', value: stats.withoutPipelines, view: 'without_pipelines' },
    { label: 'Untouched', value: stats.untouched, view: 'untouched' },
  ].filter(Boolean);

  const isPipe = module === 'Pipelines' && !embedded;
  const page_ = (
    <div className={`list-page ${embedded ? 'embedded' : ''}`}>
      {selected.size > 0 ? (
        <div className="toolbar sel-toolbar">
          <div className="tb-left">
            {hasEmail && <button className="btn primary pill" onClick={() => setModal({ type: 'bulkMail' })}><Mail size={15} /> Send Mail</button>}
            <Dropdown trigger={<button className="btn pill more-btn">More <ChevronDown size={14} /></button>}>
              <div className="dd-item" data-close onClick={() => setModal({ type: 'bulkTags', mode: 'add' })}>Add Tags</div>
              <div className="dd-item" data-close onClick={() => setModal({ type: 'bulkTags', mode: 'remove' })}>Remove Tags</div>
              {perm('massUpdate') && can(module, 'edit') && <div className="dd-item" data-close onClick={() => setModal({ type: 'mass' })}>Update Field</div>}
              {can(module, 'edit') && <div className="dd-item" data-close onClick={() => setModal({ type: 'owner' })}>Change Owner</div>}
              {perm('massDelete') && can(module, 'delete') && <div className="dd-item" data-close onClick={bulkDelete}>Delete</div>}
              {perm('export') && <a className="dd-item" data-close href={exportSelectedUrl()}>Export</a>}
            </Dropdown>
            <div className="sel-count">
              <span>{selected.size.toLocaleString('en-IN')} Selected</span>
              {!allInView && res.total > selected.size && <><span className="dot">•</span><a className="link-u" onClick={selectAllInView}>Select all {mod.plural.toLowerCase()} in this view</a></>}
              <button className="icon-btn" title="Clear selection" onClick={() => setSelected(new Set())}><X size={15} /></button>
            </div>
          </div>
        </div>
      ) : (
      <div className="toolbar">
        <div className="tb-left">
          <button className={`round-btn ${showFilter || filters.length ? 'active' : ''}`} title="Filter" onClick={() => setShowFilter(!showFilter)}>
            <Filter size={16} />{filters.length > 0 && <span className="badge">{filters.length}</span>}
          </button>
          <Dropdown trigger={<button className="view-btn">{view?.name || 'All'} <ChevronDown size={14} /></button>}>
            {(close) => (
              <div className="view-menu">
                <div className="dd-label">System Views</div>
                {views.filter((v) => v.system).map((v) => (
                  <div key={v.id} className={`dd-item ${v.id === viewId ? 'sel' : ''}`} onClick={() => { chooseView(v.id); close(); }}>{v.name}</div>
                ))}
                {views.some((v) => !v.system) && <div className="dd-label">Custom Views</div>}
                {views.filter((v) => !v.system).map((v) => (
                  <div key={v.id} className={`dd-item ${v.id === viewId ? 'sel' : ''}`} onClick={() => { chooseView(v.id); close(); }}>{v.name}</div>
                ))}
                <div className="dd-sep" />
                <div className="dd-item accent" onClick={() => { setModal({ type: 'view' }); close(); }}><Plus size={14} /> Create View</div>
              </div>
            )}
          </Dropdown>
          {view && !view.system && (view.owner?.id === user.id || isAdmin) && (
            <>
              <button className="icon-btn" title="Edit view" onClick={() => setModal({ type: 'view', view })}><Edit3 size={15} /></button>
              <button className="icon-btn" title="Delete view" onClick={deleteView}><Trash2 size={15} /></button>
            </>
          )}
        </div>
        <div className="tb-right">
          {module === 'Pipelines' && !embedded && mode === 'kanban' && (
            <div className="sort-by">
              <span>Sort By</span>
              <select value={kbSort.by} onChange={(e) => saveKbSort({ ...kbSort, by: e.target.value })}>
                {KANBAN_SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <button className="round-btn" title={kbSort.order === 'asc' ? 'Ascending' : 'Descending'} onClick={() => saveKbSort({ ...kbSort, order: kbSort.order === 'asc' ? 'desc' : 'asc' })}>
                {kbSort.order === 'asc' ? <ArrowUpNarrowWide size={15} /> : <ArrowDownWideNarrow size={15} />}
              </button>
            </div>
          )}
          {module === 'Pipelines' && !embedded && (
            <div className="seg">
              <button className={mode === 'kanban' ? 'on' : ''} title="Kanban view" onClick={() => { setMode('kanban'); localStorage.setItem('pipeline_mode', 'kanban'); }}><Columns3 size={16} /></button>
              <button className={mode === 'list' ? 'on' : ''} title="List view" onClick={() => { setMode('list'); localStorage.setItem('pipeline_mode', 'list'); }}><List size={16} /></button>
            </div>
          )}
          {mode === 'list' && !embedded && (
            <div className="seg layout-seg">
              <button className={layout === 'list' ? 'on' : ''} title="List view" onClick={() => chooseLayout('list')}><List size={16} /></button>
              <button className={layout === 'sheet' ? 'on' : ''} title="Sheet view" onClick={() => chooseLayout('sheet')}><Sheet size={16} /></button>
            </div>
          )}
          {can(module, 'create') && (
            <div className="split-btn">
              <button className="btn primary" onClick={() => setModal({ type: 'create' })}><Plus size={16} /> {mod.singular}</button>
              <Dropdown align="right" trigger={<button className="btn primary split-arrow"><ChevronDown size={14} /></button>}>
                {perm('import') && <div className="dd-item" data-close onClick={() => setModal({ type: 'import' })}><Upload size={14} /> Import {mod.plural}</div>}
              </Dropdown>
            </div>
          )}
          <Dropdown align="right" trigger={<button className="round-btn"><MoreVertical size={16} /></button>}>
            {perm('import') && can(module, 'create') && <div className="dd-item" data-close onClick={() => setModal({ type: 'import' })}><Upload size={14} /> Import</div>}
            {perm('export') && <a className="dd-item" data-close href={downloadUrl(`/records/${module}/export`, { viewId, q, ...(filters.length ? { filters: JSON.stringify(filters) } : {}) })}><Download size={14} /> Export (current view)</a>}
            <div className="dd-item" data-close onClick={() => setModal({ type: 'tags' })}><TagIcon size={14} /> Manage Tags</div>
            {['Contacts', 'Accounts', 'Products'].includes(module) && can(module, 'edit') && can(module, 'delete') && <div className="dd-item" data-close onClick={() => setModal({ type: 'dups' })}><Copy size={14} /> Find and Merge Duplicates</div>}
            {isAdmin && <div className="dd-item" data-close onClick={() => nav(`/settings/fields?module=${module}`)}><Settings2 size={14} /> Customize Fields</div>}
          </Dropdown>
        </div>
      </div>
      )}

      <div className="list-body">
        {showFilter && (
          <FilterPanel module={module} applied={filters} onClose={() => setShowFilter(false)} onApply={(c) => { setFilters(c); setPage(1); }} />
        )}
        {mode === 'kanban' ? (
          <Kanban pipelineId={pipeline?.id} subPipeline={subPipeline || pipeline?.subPipelines[0]?.name} viewId={viewId} filters={filters} q={q} reloadKey={reloadKey} sort={kbSort}
            onCreate={(stage) => setModal({ type: 'create', initial: { Pipeline: { id: pipeline.id, name: pipeline.name }, Stage: stage } })} />
        ) : layout === 'sheet' && !embedded ? (
          <div className="table-wrap">
            {loading && <div className="table-loading"><Spinner /></div>}
            <SheetGrid module={module} rows={res.data} columns={columns} fieldMap={fieldMap} nameField={nameField}
              selected={selected} setSelected={setSelected}
              sortBy={sort.by || view?.sortBy} sortOrder={sort.by ? sort.order : view?.sortOrder || 'desc'}
              onSort={(c, o) => setSort(c ? { by: c, order: o } : { by: null, order: 'desc' })}
              onRowSaved={(nr) => setRes((x) => ({ ...x, data: x.data.map((y) => (y.id === nr.id ? nr : y)) }))}
              onOpen={(r) => nav(`/${MODULE_TO_SLUG[module]}/${r.id}`)}
              onEdit={(r) => setModal({ type: 'edit', record: r })}
              onClone={async (r) => { await api.post(`/records/${module}/${r.id}/clone`); toast('Cloned'); reload(); }}
              onDelete={async (r) => { if (!window.confirm(`Delete this ${mod.singular.toLowerCase()}?`)) return; await api.post(`/records/${module}/bulk-delete`, { ids: [r.id] }); toast('Deleted'); reload(); }}
              onAddActivity={(m, r) => setModal({ type: 'create', module: m, initial: { Related_To: { id: r.id, name: r[nameField], module } } })}
              onHideColumn={(c) => savePref(`cols_${module}`, columns.filter((x) => x !== c))}
              onCreateField={() => nav(`/settings/fields?module=${module}`)}
              columnChooser={(
                <Dropdown align="right" trigger={<button className="icon-btn" title="Choose columns"><Plus size={15} /></button>}>
                  <ColumnChooser fields={fields} columns={columns} nameField={nameField} onSave={(cols) => savePref(`cols_${module}`, cols)} />
                </Dropdown>
              )} />
            {!loading && res.data.length === 0 && <div className="empty-row">No {mod.plural.toLowerCase()} found.</div>}
          </div>
        ) : (
          <div className="table-wrap">
            {loading && <div className="table-loading"><Spinner /></div>}
            <table className="grid">
              <thead>
                <tr>
                  <th className="chk-col"><input type="checkbox" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(res.data.map((r) => r.id)) : new Set())} /></th>
                  {columns.map((c) => (
                    <th key={c} onClick={() => toggleSort(c)} className="sortable">
                      <span>{fieldMap[c]?.label}</span>
                      {(sort.by || view?.sortBy || 'Created_Time') === c && ((sort.by ? sort.order : view?.sortOrder || 'desc') === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                    </th>
                  ))}
                  <th className="col-chooser">
                    <Dropdown align="right" trigger={<button className="icon-btn" title="Choose columns"><Plus size={15} /></button>}>
                      <ColumnChooser fields={fields} columns={columns} nameField={nameField} onSave={(cols) => savePref(`cols_${module}`, cols)} />
                    </Dropdown>
                  </th>
                </tr>
              </thead>
              <tbody>
                {res.data.map((r) => (
                  <tr key={r.id} className={selected.has(r.id) ? 'sel' : ''} onClick={() => nav(`/${MODULE_TO_SLUG[module]}/${r.id}`)}>
                    <td className="chk-col" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(r.id)} onChange={(e) => { const s = new Set(selected); e.target.checked ? s.add(r.id) : s.delete(r.id); setSelected(s); }} />
                    </td>
                    {columns.map((c) =>
                      c === nameField ? (
                        <td key={c} className="name-cell"><b>{r[c] || '(no name)'}</b></td>
                      ) : (
                        <InlineCell key={c} field={fieldMap[c]} record={r} module={module} onSaved={(nr) => setRes((x) => ({ ...x, data: x.data.map((y) => (y.id === nr.id ? nr : y)) }))} />
                      )
                    )}
                    <td />
                  </tr>
                ))}
                {!loading && res.data.length === 0 && (
                  <tr><td colSpan={columns.length + 2} className="empty-row">No {mod.plural.toLowerCase()} found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isPipe && mode === 'kanban' ? (
        <div className="sub-tabs">
          {pipeline?.subPipelines.map((sp) => (
            <a key={sp.name} className={(subPipeline || pipeline.subPipelines[0]?.name) === sp.name ? 'on' : ''} onClick={() => setSubPipeline(sp.name)}>{sp.name}</a>
          ))}
          {isAdmin && <a className="add" title="Add sub-pipeline" onClick={() => nav('/settings/stages')}><Plus size={16} /></a>}
        </div>
      ) : (
      <div className="list-footer">
        <div className="stats">
          {statItems?.map((s) => (
            <span key={s.label} className={`stat ${viewId === s.view ? 'on' : ''}`} onClick={() => chooseView(s.view)}>
              {s.label} <span className="dot">•</span> <b>{s.value.toLocaleString('en-IN')}</b>
            </span>
          ))}
        </div>
        {mode === 'list' && (
          <div className="pager">
            <span>Records per page</span>
            <select value={perPage} onChange={(e) => { savePref(`perPage_${module}`, Number(e.target.value)); setPage(1); }}>
              {PER_PAGE.map((n) => <option key={n}>{n}</option>)}
            </select>
            <button className="icon-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
            <span>{from} to {to}{res.total > perPage ? ` of ${res.total.toLocaleString('en-IN')}` : ''}</span>
            <button className="icon-btn" disabled={to >= res.total} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
          </div>
        )}
      </div>
      )}

      {modal?.type === 'create' && <RecordFormModal module={modal.module || module} initial={modal.initial} onClose={() => setModal(null)} onSaved={reload} />}
      {modal?.type === 'edit' && <RecordFormModal module={module} record={modal.record} onClose={() => setModal(null)} onSaved={reload} />}
      {modal?.type === 'import' && <ImportWizard module={module} onClose={() => { setModal(null); reload(); refreshMeta(); }} />}
      {modal?.type === 'view' && <ViewEditor module={module} view={modal.view} columns={columns} onClose={() => setModal(null)} onSaved={(v) => { setModal(null); chooseView(v.id); }} />}
      {modal?.type === 'mass' && <MassUpdate module={module} ids={ids} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.type === 'owner' && <MassUpdate module={module} ids={ids} fixedField="Owner" onClose={() => setModal(null)} onDone={reload} />}
      {modal?.type === 'bulkTags' && <BulkTags module={module} ids={ids} mode={modal.mode} onClose={() => setModal(null)} onDone={() => { reload(); refreshMeta(); }} />}
      {modal?.type === 'bulkMail' && <BulkMail module={module} ids={ids} onClose={() => setModal(null)} />}
      {modal?.type === 'dups' && <DuplicatesModal module={module} onClose={() => setModal(null)} onMerged={reload} />}
      {modal?.type === 'merge' && <MergeModal module={module} ids={ids} onClose={() => setModal(null)} onMerged={() => { setSelected(new Set()); reload(); }} />}
      {modal?.type === 'tags' && <ManageTags module={module} onClose={() => { setModal(null); refreshMeta(); reload(); }} />}
    </div>
  );
  if (!isPipe) return page_;
  return (
    <div className="pipe-layout">
      {panelOpen && (
        <aside className="team-pipes">
          <div className="tp-head"><b>Team Pipelines</b>{isAdmin && <button className="tp-add" title="Create pipeline" onClick={() => nav('/settings/stages')}><Plus size={15} /></button>}</div>
          {meta.pipelines.map((p) => (
            <a key={p.id} className={p.id === pipeline?.id ? 'on' : ''} onClick={() => choosePipeline(p.id)}><TrendingUp size={15} /> {p.name}</a>
          ))}
          <button className="tp-collapse" title="Collapse" onClick={() => { setPanelOpen(false); localStorage.setItem('pipe_panel', '0'); }}><ChevronsLeft size={16} /></button>
        </aside>
      )}
      {!panelOpen && <button className="tp-expand" title="Team Pipelines" onClick={() => { setPanelOpen(true); localStorage.setItem('pipe_panel', '1'); }}><ChevronsRight size={16} /></button>}
      {page_}
    </div>
  );
}

function ColumnChooser({ fields, columns, nameField, onSave }) {
  const [cols, setCols] = useState(columns.filter((c) => c !== nameField));
  const [s, setS] = useState('');
  const move = (i, d) => {
    const n = [...cols];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    setCols(n);
  };
  return (
    <div className="col-chooser-menu">
      <div className="input-icon"><input placeholder="Search fields" value={s} onChange={(e) => setS(e.target.value)} /><Search size={13} /></div>
      <div className="dd-label">Selected columns (order)</div>
      {cols.map((c, i) => {
        const f = fields.find((x) => x.apiName === c);
        return f ? (
          <div key={c} className="col-item">
            <label className="chk"><input type="checkbox" checked onChange={() => setCols(cols.filter((x) => x !== c))} /> {f.label}</label>
            <span><button className="icon-btn" onClick={() => move(i, -1)}><ArrowUp size={12} /></button><button className="icon-btn" onClick={() => move(i, 1)}><ArrowDown size={12} /></button></span>
          </div>
        ) : null;
      })}
      <div className="dd-label">Available</div>
      {fields.filter((f) => f.apiName !== nameField && !cols.includes(f.apiName) && f.label.toLowerCase().includes(s.toLowerCase())).map((f) => (
        <div key={f.apiName} className="col-item"><label className="chk"><input type="checkbox" checked={false} onChange={() => setCols([...cols, f.apiName])} /> {f.label}</label></div>
      ))}
      <div className="col-foot"><button className="btn primary sm" data-close onClick={() => onSave(cols)}>Save</button></div>
    </div>
  );
}

function MassUpdate({ module, ids, fixedField, onClose, onDone }) {
  const { meta, toast } = useApp();
  const fields = meta.fields[module].filter((f) => !f.readOnly && f.type !== 'tags' && f.apiName !== meta.modules[module].nameField);
  const [fieldName, setFieldName] = useState(fixedField || fields[0]?.apiName);
  const [value, setValue] = useState(null);
  const [busy, setBusy] = useState(false);
  const field = fields.find((f) => f.apiName === fieldName);
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/records/${module}/bulk-update`, { ids, data: { [fieldName]: value } });
      toast(`${data.updated} record(s) updated`);
      onDone();
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };
  return (
    <Modal title={fixedField ? 'Change Owner' : 'Mass Update'} onClose={onClose} width={480}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>Update {ids.length}</button></>}>
      {!fixedField && (
        <div className="form-row"><label>Field</label>
          <select value={fieldName} onChange={(e) => { setFieldName(e.target.value); setValue(null); }}>{fields.map((f) => <option key={f.apiName} value={f.apiName}>{f.label}</option>)}</select>
        </div>
      )}
      {field && <div className="form-row"><label>New value</label><FieldInput field={field} value={value} values={{}} module={module} onChange={setValue} /></div>}
    </Modal>
  );
}

function BulkTags({ module, ids, mode, onClose, onDone }) {
  const { toast } = useApp();
  const [tags, setTags] = useState([]);
  const save = async () => {
    await api.post(`/records/${module}/bulk-tags`, { ids, [mode]: tags.map((t) => t.name) });
    toast(mode === 'add' ? 'Tags added' : 'Tags removed');
    onDone();
    onClose();
  };
  return (
    <Modal title={mode === 'add' ? 'Add Tags' : 'Remove Tags'} onClose={onClose} width={480}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!tags.length} onClick={save}>{mode === 'add' ? 'Add' : 'Remove'}</button></>}>
      <TagPicker module={module} value={tags} onChange={setTags} />
    </Modal>
  );
}

export function ManageTags({ module, onClose }) {
  const { toast } = useApp();
  const [tags, setTags] = useState([]);
  const [name, setName] = useState('');
  const load = useCallback(async () => setTags((await api.get(`/tags/${module}`)).data), [module]);
  useEffect(() => { load(); }, [load]);
  const upd = async (t, body) => { await api.patch(`/tags/${module}/${t.id}`, body); load(); };
  return (
    <Modal title="Manage Tags" onClose={onClose} width={560}>
      <form className="row gap" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await api.post(`/tags/${module}`, { name }); setName(''); load(); toast('Tag created'); }}>
        <input placeholder="New tag name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary">Add</button>
      </form>
      <table className="simple-table">
        <thead><tr><th>Color</th><th>Tag</th><th>Records</th><th /></tr></thead>
        <tbody>
          {tags.map((t) => (
            <tr key={t.id}>
              <td><input type="color" value={t.color || '#a3a3a3'} onChange={(e) => upd(t, { color: e.target.value })} /></td>
              <td><input defaultValue={t.name} onBlur={(e) => e.target.value !== t.name && upd(t, { name: e.target.value })} /></td>
              <td>{t.count}</td>
              <td><button className="icon-btn" onClick={async () => { if (window.confirm(`Delete tag "${t.name}"? It will be removed from ${t.count} record(s).`)) { await api.delete(`/tags/${module}/${t.id}`); load(); } }}><Trash2 size={14} /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// Bigin list "Send Mail": one email to each selected record
function BulkMail({ module, ids, onClose }) {
  const { toast, meta } = useApp();
  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState({ templateId: '', subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/email-templates', { params: { module } }).then((r) => setTemplates(r.data)); }, [module]);
  const pick = (id) => { const t = templates.find((x) => x.id === id); setForm((f) => ({ ...f, templateId: id, subject: t?.subject || f.subject, body: t?.body || f.body })); };
  const send = async () => {
    if (!form.subject.trim()) return toast('Enter a subject', 'error');
    setBusy(true);
    try {
      const { data } = await api.post(`/records/${module}/bulk-email`, { ids, ...form });
      toast(`${data.sent} email(s) sent${data.skipped ? `, ${data.skipped} skipped (no email or opted out)` : ''}${data.failed ? `, ${data.failed} failed: ${data.errors[0]}` : ''}`, data.failed ? 'error' : 'success', 7000);
      if (data.sent) onClose();
    } catch (e) { toast(e.message, 'error', 6000); }
    setBusy(false);
  };
  return (
    <Modal title={`Send Mail to ${ids.length.toLocaleString('en-IN')} ${meta.modules[module].plural.toLowerCase()}`} onClose={onClose} width={720}
      footer={<><span className="muted small grow">Each record gets its own email. Merge fields like {'{{First_Name}}'} are filled per record.</span>
        <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !meta.channels?.email || ids.length > 1000} onClick={send}>{busy ? 'Sending…' : 'Send'}</button></>}>
      {!meta.channels?.email && <p className="warn">Email is not set up yet. An admin can configure it in Settings → Channels → Email.</p>}
      {ids.length > 1000 && <p className="warn">You can send to at most 1,000 records at a time.</p>}
      <div className="form-row"><label>Template</label>
        <select value={form.templateId} onChange={(e) => pick(e.target.value)}><option value="">— No template —</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </div>
      <div className="form-row"><label>Subject</label><input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
      <div className="form-row"><label>Message</label><textarea rows={10} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
    </Modal>
  );
}
