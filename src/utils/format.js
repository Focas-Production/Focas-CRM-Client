const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

export function fmtDate(v) {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  if (!d) return String(v);
  return `${m}/${d}/${y}`;
}

export function fmtDateTime(v) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return String(v);
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${pad(h)}:${pad(d.getMinutes())} ${ampm}`;
}

export function timeAgo(v) {
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} day(s) ago`;
  return fmtDateTime(v);
}

export const fmtMoney = (n) => (n == null || n === '' ? '' : `₹${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || '?';

export function toInputDate(v) {
  return v ? String(v).slice(0, 10) : '';
}
export function toInputDateTime(v) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function displayValue(field, v) {
  if (v == null || v === '') return '';
  switch (field?.type) {
    case 'date': return fmtDate(v);
    case 'datetime': return fmtDateTime(v);
    case 'currency': return fmtMoney(v);
    case 'percent': return `${v}%`;
    case 'checkbox': return v ? 'Yes' : 'No';
    case 'multiselect': return Array.isArray(v) ? v.join(', ') : String(v);
    case 'tags': return (Array.isArray(v) ? v : String(v).split(/[,;]/)).map((t) => (typeof t === 'object' ? t?.name : t)).filter(Boolean).join(', ');
    default:
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? x?.name : x)).join(', ');
      if (typeof v === 'object') return v.name ?? '';
      return String(v);
  }
}

export const OPS = {
  text: [['is', 'Is'], ['isnt', "Isn't"], ['contains', 'Contains'], ['not_contains', "Doesn't Contain"], ['starts_with', 'Starts With'], ['ends_with', 'Ends With'], ['empty', 'Is Empty'], ['not_empty', 'Is Not Empty']],
  picklist: [['is', 'Is'], ['isnt', "Isn't"], ['empty', 'Is Empty'], ['not_empty', 'Is Not Empty']],
  number: [['=', '='], ['!=', '≠'], ['<', '<'], ['<=', '≤'], ['>', '>'], ['>=', '≥'], ['between', 'Between'], ['empty', 'Is Empty'], ['not_empty', 'Is Not Empty']],
  date: [['on', 'Is'], ['before', 'Is Before'], ['after', 'Is After'], ['between', 'Between'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['tomorrow', 'Tomorrow'], ['last_n_days', 'Last N Days'], ['last_7_days', 'Last 7 Days'], ['last_30_days', 'Last 30 Days'], ['next_7_days', 'Next 7 Days'], ['this_week', 'Current Week'], ['last_week', 'Last Week'], ['this_month', 'Current Month'], ['last_month', 'Last Month'], ['this_year', 'Current Year'], ['empty', 'Is Empty'], ['not_empty', 'Is Not Empty']],
  checkbox: [['is', 'Is']],
  owner: [['is', 'Is'], ['isnt', "Isn't"]],
};

export function opsFor(type) {
  if (['number', 'currency', 'percent'].includes(type)) return OPS.number;
  if (['date', 'datetime'].includes(type)) return OPS.date;
  if (['picklist', 'multiselect', 'tags', 'stage'].includes(type)) return OPS.picklist;
  if (type === 'checkbox') return OPS.checkbox;
  if (type === 'owner' || type === 'user') return OPS.owner;
  return OPS.text;
}

export const NO_VALUE_OPS = ['empty', 'not_empty', 'today', 'yesterday', 'tomorrow', 'last_7_days', 'last_30_days', 'next_7_days', 'this_week', 'last_week', 'this_month', 'last_month', 'this_year'];
