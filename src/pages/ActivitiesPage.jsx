import { useState } from 'react';
import { CheckSquare, CalendarDays, PhoneCall } from 'lucide-react';
import ModuleListPage from './ModuleListPage';

const TABS = [
  ['Tasks', CheckSquare],
  ['Events', CalendarDays],
  ['Calls', PhoneCall],
];

export default function ActivitiesPage() {
  const [tab, setTab] = useState(() => localStorage.getItem('activities_tab') || 'Tasks');
  return (
    <div className="activities">
      <div className="act-tabs">
        {TABS.map(([m, Icon]) => (
          <button key={m} className={tab === m ? 'on' : ''} onClick={() => { setTab(m); localStorage.setItem('activities_tab', m); }}>
            <Icon size={15} /> {m}
          </button>
        ))}
      </div>
      <ModuleListPage key={tab} module={tab} embedded />
    </div>
  );
}
