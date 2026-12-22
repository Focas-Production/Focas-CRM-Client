// Bigin "Sheet" view of a module list: spreadsheet grid, click a cell to select it,
// double-click / Enter / start typing to edit in place, arrows to move, Esc to cancel.
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, ChevronDown, Eye, Pencil, MoreVertical, CalendarCheck, CalendarClock, PlusCircle, Plus, X,
  CheckSquare, CalendarDays, PhoneCall,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import FieldValue from './FieldValue';
import FieldInput from './FieldInput';
import { Dropdown } from './common';
import { layoutFields } from './RecordFormModal';

const NOT_INLINE = ['tags', 'related', 'pipeline', 'stage', 'multiselect', 'recording'];
const TYPE_TO_EDIT = ['text', 'email', 'phone', 'number', 'currency', 'percent', 'url', 'textarea', undefined];

export default function SheetGrid({
  module, rows, columns, fieldMap, nameField, selected, setSelected, sortBy, sortOrder, onSort,
  onRowSaved, onOpen, onEdit, onClone, onDelete, onAddActivity, onHideColumn, columnChooser, onCreateField,
}) {
  const { toast, can, isAdmin } = useApp();
  const [active, setActive] = useState(null); // { r, c } (c indexes columns)
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [flags, setFlags] = useState({});
  const [peek, setPeek] = useState(null);
  const wrap = useRef(null);
  const canEdit = can(module, 'edit');
  const isActivity = ['Tasks', 'Events', 'Calls'].includes(module);

  const idsKey = rows.map((r) => r.id).join(',');
  useEffect(() => {
    if (isActivity || !rows.length) { setFlags({}); return; }
    api.post(`/records/${module}/activity-flags`, { ids: rows.map((r) => r.id) }).then((r) => setFlags(r.data)).catch(() => {});
  }, [module, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setActive(null); setEditing(false); }, [module, idsKey]);

  const fieldAt = (c) => fieldMap[columns[c]];
  const editableAt = (c) => {
    const f = fieldAt(c);
    return canEdit && f && !f.readOnly && !NOT_INLINE.includes(f.type) && columns[c] !== nameField;
  };

  const commit = async () => {
    if (!editing || !active) return;
    const rec = rows[active.r];
    const f = fieldAt(active.c);
    setEditing(false);
    const before = rec[f.apiName];
    const same = JSON.stringify(before ?? null) === JSON.stringify(draft ?? null) || ((before == null || before === '') && (draft == null || draft === ''));
    if (same) return;
    try {
      const { data } = await api.patch(`/records/${module}/${rec.id}`, { [f.apiName]: draft });
      onRowSaved(data);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const select = async (r, c) => {
    if (editing && (active?.r !== r || active?.c !== c)) await commit();
    setActive({ r, c });
    wrap.current?.focus({ preventScroll: true });
  };
  const startEdit = (initial) => {
    if (!active || !editableAt(active.c)) return;
    const v = rows[active.r][columns[active.c]];
    setDraft(initial !== undefined ? initial : v);
    setEditing(true);
  };

  const onKey = (e) => {
    if (!active) return;
    if (editing) {
      if (e.key === 'Escape') { e.preventDefault(); setEditing(false); wrap.current?.focus(); }
      if (e.key === 'Enter' && fieldAt(active.c)?.type !== 'textarea') { e.preventDefault(); commit().then(() => wrap.current?.focus()); }
      if (e.key === 'Tab') { e.preventDefault(); commit().then(() => { setActive({ r: active.r, c: Math.min(columns.length - 1, active.c + 1) }); wrap.current?.focus(); }); }
      return;
    }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, e.shiftKey ? -1 : 1] }[e.key];
    if (mv) {
      e.preventDefault();
      setActive({ r: Math.max(0, Math.min(rows.length - 1, active.r + mv[0])), c: Math.max(0, Math.min(columns.length - 1, active.c + mv[1])) });
      return;
    }
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); if (columns[active.c] === nameField) onOpen(rows[active.r]); else startEdit(); return; }
    if (e.key === 'Escape') { setActive(null); return; }
    const f = fieldAt(active.c);
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && editableAt(active.c) && TYPE_TO_EDIT.includes(f.type)) {
      e.preventDefault();
      startEdit(e.key);
    }
  };

  // after an edit ends (Enter / Esc / Tab / save), keyboard control goes back to the grid
  useEffect(() => {
    if (!editing) { if (active) wrap.current?.focus({ preventScroll: true }); return; }
    const el = wrap.current?.querySelector('.sh-editor input:not([type=checkbox]), .sh-editor select, .sh-editor textarea, .sh-editor button');
    if (el) { el.focus({ preventScroll: true }); if (el.setSelectionRange && typeof el.value === 'string') { try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* not a text input */ } } }
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the selected cell in view
  useEffect(() => {
    if (!active) return;
    wrap.current?.querySelector(`[data-cell="${active.r}-${active.c}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const curSort = sortBy || 'Created_Time';

  return (
    <div className="sheet-wrap" ref={wrap} tabIndex={0} onKeyDown={onKey}>
      <table className="grid sheet">
        <thead>
          <tr>
            <th className="chk-col sticky-0"><input type="checkbox" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
            {!isActivity && <th className="act-col sticky-1" />}
            {columns.map((c, i) => {
              const f = fieldMap[c];
              const sorted = curSort === c;
              return (
                <th key={c} className={`sh-th ${i === 0 ? `sticky-name ${isActivity ? 'no-act' : ''}` : ''}`}>
                  <div className="sh-th-in">
                    <span className="sh-th-label" onClick={() => onSort(c, sorted && sortOrder === 'asc' ? 'desc' : 'asc')}>{f?.label}</span>
                    {sorted && (sortOrder === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                    <Dropdown align="right" trigger={<button className="sh-th-menu"><ChevronDown size={13} /></button>}>
                      <div className="dd-item" data-close onClick={() => onSort(c, 'asc')}><ArrowUp size={13} /> Sort Ascending</div>
                      <div className="dd-item" data-close onClick={() => onSort(c, 'desc')}><ArrowDown size={13} /> Sort Descending</div>
                      {sorted && sortBy && <div className="dd-item" data-close onClick={() => onSort(null)}><X size={13} /> Unsort</div>}
                      {c !== nameField && <div className="dd-item" data-close onClick={() => onHideColumn(c)}>Hide Column</div>}
                    </Dropdown>
                  </div>
                </th>
              );
            })}
            <th className="col-chooser">{columnChooser}</th>
            {isAdmin && <th className="create-field-th"><a className="link" onClick={onCreateField}><Plus size={13} /> Create Field</a></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((rec, r) => (
            <tr key={rec.id} className={`${selected.has(rec.id) ? 'sel' : ''} ${active?.r === r ? 'active-row' : ''}`}>
              <td className="chk-col sticky-0">
                <input type="checkbox" checked={selected.has(rec.id)} onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(rec.id); else s.delete(rec.id); setSelected(s); }} />
              </td>
              {!isActivity && (
                <td className="act-col sticky-1">
                  <Dropdown trigger={
                    <button className={`act-flag ${flags[rec.id] || 'none'}`} title={flags[rec.id] === 'overdue' ? 'Overdue activity' : flags[rec.id] ? 'Open activity' : 'Add activity'}>
                      {flags[rec.id] === 'overdue' ? <CalendarClock size={15} className="f-ico" /> : flags[rec.id] ? <CalendarCheck size={15} className="f-ico" /> : null}
                      <PlusCircle size={15} className="add-ico" />
                    </button>
                  }>
                    {can('Tasks', 'create') && <div className="dd-item" data-close onClick={() => onAddActivity('Tasks', rec)}><CheckSquare size={14} /> Task</div>}
                    {can('Events', 'create') && <div className="dd-item" data-close onClick={() => onAddActivity('Events', rec)}><CalendarDays size={14} /> Event</div>}
                    {can('Calls', 'create') && <div className="dd-item" data-close onClick={() => onAddActivity('Calls', rec)}><PhoneCall size={14} /> Call</div>}
                  </Dropdown>
                </td>
              )}
              {columns.map((c, ci) => {
                const f = fieldMap[c];
                const on = active?.r === r && active?.c === ci;
                if (c === nameField) {
                  return (
                    <td key={c} data-cell={`${r}-${ci}`} className={`sh-td sticky-name ${isActivity ? 'no-act' : ''} ${on ? 'on' : ''}`} onClick={() => select(r, ci)}>
                      <div className="sh-name">
                        <a className="sh-name-link" onClick={(e) => { e.stopPropagation(); onOpen(rec); }}>{rec[c] || '(no name)'}</a>
                        <button className="sh-peek" title="Quick view" onClick={(e) => { e.stopPropagation(); setPeek(rec); }}><Eye size={14} /></button>
                      </div>
                    </td>
                  );
                }
                return (
                  <td key={c} data-cell={`${r}-${ci}`} className={`sh-td ${on ? 'on' : ''} ${on && editing ? 'editing' : ''}`}
                    onClick={() => select(r, ci)} onDoubleClick={() => { setActive({ r, c: ci }); if (editableAt(ci)) { setDraft(rec[c]); setEditing(true); } }}>
                    {on && editing ? (
                      <div className="sh-editor" onClick={(e) => e.stopPropagation()}>
                        <FieldInput field={f} value={draft} values={{ ...rec, [c]: draft }} module={module} onChange={(v) => setDraft(v && v.__switch ? null : v)} />
                      </div>
                    ) : (
                      <div className="sh-val"><FieldValue field={f} value={rec[c]} module={module} record={rec} /></div>
                    )}
                  </td>
                );
              })}
              <td className="sh-row-end" colSpan={isAdmin ? 2 : 1}>
                <div className="sh-row-acts">
                  {canEdit && <button className="icon-btn" title="Edit" onClick={() => onEdit(rec)}><Pencil size={14} /></button>}
                  <Dropdown align="right" trigger={<button className="icon-btn"><MoreVertical size={15} /></button>}>
                    {can(module, 'create') && <div className="dd-item" data-close onClick={() => onClone(rec)}>Clone</div>}
                    {can(module, 'delete') && <div className="dd-item" data-close onClick={() => onDelete(rec)}>Delete</div>}
                  </Dropdown>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {peek && <QuickView module={module} rec={peek} onClose={() => setPeek(null)} onOpen={() => onOpen(peek)} />}
    </div>
  );
}

function QuickView({ module, rec, onClose, onOpen }) {
  const { meta } = useApp();
  const mod = meta.modules[module];
  const fields = layoutFields(meta.fields[module] || [], module, rec).filter((f) => !['Tag'].includes(f.apiName));
  return (
    <>
      <div className="pop-backdrop" onClick={onClose} />
      <aside className="quick-view">
        <div className="qv-head">
          <b>{rec[mod.nameField] || '(no name)'}</b>
          <div className="row gap">
            <button className="btn sm outline-green" onClick={onOpen}>View {mod.singular}</button>
            <button className="icon-btn" onClick={onClose}><X size={16} /></button>
          </div>
        </div>
        <div className="qv-body">
          {fields.map((f) => (
            <div key={f.apiName} className="qv-row"><span className="qv-l">{f.label}</span><span className="qv-v">{rec[f.apiName] == null || rec[f.apiName] === '' ? '--' : <FieldValue field={f} value={rec[f.apiName]} module={module} record={rec} />}</span></div>
          ))}
        </div>
      </aside>
    </>
  );
}
