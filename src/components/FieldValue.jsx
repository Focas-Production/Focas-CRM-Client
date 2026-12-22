import { Link } from 'react-router-dom';
import { Phone, Download } from 'lucide-react';
import { MODULE_TO_SLUG, useApp } from '../store/AppContext';
import { downloadUrl } from '../api';
import { displayValue } from '../utils/format';
import { Avatar, TagChip } from './common';

export default function FieldValue({ field, value, module, record }) {
  const { meta, dial } = useApp();
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return <span className="muted">{field.type === 'checkbox' ? 'No' : ''}</span>;
  switch (field.type) {
    case 'owner':
    case 'user':
      return <span className="owner-cell"><Avatar name={value.name} /> {value.name}</span>;
    case 'tags': {
      const colors = Object.fromEntries((meta.tags[module] || []).map((t) => [t.name, t.color]));
      return <span className="tags-cell">{value.map((t) => <TagChip key={t.name} tag={{ ...t, color: colors[t.name] || t.color }} />)}</span>;
    }
    case 'lookup':
      return value.id ? <Link className="link" to={`/${MODULE_TO_SLUG[field.lookupModule]}/${value.id}`} onClick={(e) => e.stopPropagation()}>{value.name}</Link> : <span>{value.name}</span>;
    case 'related':
      return value.id && value.module ? <Link className="link" to={`/${MODULE_TO_SLUG[value.module]}/${value.id}`} onClick={(e) => e.stopPropagation()}>{value.name}</Link> : <span>{value.name}</span>;
    case 'email':
      return <a className="link" href={`mailto:${value}`} onClick={(e) => e.stopPropagation()}>{value}</a>;
    case 'phone':
      return (
        <span className="phone-cell">
          <span>{value}</span>
          <button className="dial-btn" title={meta.channels?.telecmi ? 'Call with TeleCMI' : 'Call'}
            onClick={(e) => { e.stopPropagation(); dial(value, record ? { id: record.id, module } : {}); }}>
            <Phone size={12} />
          </button>
        </span>
      );
    case 'recording':
      return record?.id ? (
        <span className="rec-cell" onClick={(e) => e.stopPropagation()}>
          <audio controls preload="none" src={downloadUrl(`/integrations/telecmi/recording/${record.id}`)} />
          <a className="icon-btn" title="Download" href={downloadUrl(`/integrations/telecmi/recording/${record.id}`, { download: 1 })}><Download size={14} /></a>
        </span>
      ) : <span>{value}</span>;
    case 'url':
      return <a className="link" href={/^https?:/.test(value) ? value : `https://${value}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{value}</a>;
    case 'checkbox':
      return <span>{value ? 'Yes' : 'No'}</span>;
    default:
      return <span>{displayValue(field, value)}</span>;
  }
}
