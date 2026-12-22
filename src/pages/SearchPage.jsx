import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { MODULE_TO_SLUG, useApp } from '../store/AppContext';
import { Empty, Spinner } from '../components/common';
import { fmtDateTime } from '../utils/format';

export default function SearchPage() {
  const [sp] = useSearchParams();
  const q = sp.get('q') || '';
  const module = sp.get('module') || '';
  const { meta } = useApp();
  const [res, setRes] = useState(null);
  useEffect(() => {
    setRes(null);
    api.get('/search', { params: { q, module: module || undefined, limit: module ? 100 : 10 } }).then((r) => setRes(r.data));
  }, [q, module]);

  return (
    <div className="search-page">
      <h2 className="page-title">Search results for “{q}”</h2>
      {!res ? <Spinner /> : Object.keys(res).length === 0 ? <Empty title="No matching records" /> : (
        Object.entries(res).map(([m, rows]) => (
          <div key={m} className="card">
            <h4>{meta.modules[m].plural} <span className="muted">({rows.length})</span></h4>
            <table className="simple-table">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="link" to={`/${MODULE_TO_SLUG[m]}/${r.id}`}>{r[meta.modules[m].nameField] || '(no name)'}</Link></td>
                    <td>{r.Phone || r.Stage || r.Status || ''}</td>
                    <td>{r.Email || r.Account_Name?.name || r.Related_To?.name || ''}</td>
                    <td>{r.Owner?.name}</td>
                    <td className="muted">{fmtDateTime(r.Created_Time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!module && rows.length >= 10 && <Link className="link small" to={`/search?q=${encodeURIComponent(q)}&module=${m}`}>See all in {meta.modules[m].plural} →</Link>}
          </div>
        ))
      )}
    </div>
  );
}
