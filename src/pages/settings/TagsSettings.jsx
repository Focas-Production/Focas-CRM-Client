import { useState } from 'react';
import { useApp } from '../../store/AppContext';
import { ManageTags } from '../ModuleListPage';

export default function TagsSettings() {
  const { meta, refreshMeta } = useApp();
  const [module, setModule] = useState(null);
  return (
    <div>
      <h2 className="page-title">Tags</h2>
      <div className="card">
        {Object.values(meta.modules).map((m) => (
          <div key={m.apiName} className="act">
            <b className="grow">{m.plural}</b>
            <span className="muted">{(meta.tags[m.apiName] || []).length} tags</span>
            <button className="btn sm" onClick={() => setModule(m.apiName)}>Manage</button>
          </div>
        ))}
      </div>
      {module && <ManageTags module={module} onClose={() => { setModule(null); refreshMeta(); }} />}
    </div>
  );
}
