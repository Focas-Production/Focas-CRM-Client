import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from '../../store/AppContext';
import UsersControls from './UsersControls';
import FieldsSettings from './FieldsSettings';
import PipelinesSettings from './PipelinesSettings';
import DataAdmin from './DataAdmin';
import ProfileSettings from './ProfileSettings';
import OrganizationSettings from './OrganizationSettings';
import FormsSettings from './FormsSettings';
import AutomationSettings from './AutomationSettings';
import ComplianceSettings from './ComplianceSettings';
import { EmailSettings, MessagesSettings, MyMailbox, PhoneSettings, SocialSettings, SignalsSettings } from './ChannelSettings';

const GENERAL = [
  ['users-controls', 'Users and Controls'],
  ['organization', 'Organization'],
  ['fields', 'Fields'],
  ['stages', 'Stages'],
  ['forms', 'Forms'],
  ['automation', 'Automation'],
  ['data-administration', 'Data Administration'],
  ['compliance', 'Compliance'],
];
const CHANNELS = [
  ['email', 'Email'],
  ['messages', 'Messages'],
  ['phone', 'Phone'],
  ['social', 'Social'],
  ['signals', 'Signals'],
];

export default function SettingsPage() {
  const { isAdmin } = useApp();
  const link = ([k, l]) => <NavLink key={k} to={`/settings/${k}`} className={({ isActive }) => (isActive ? 'on' : '')}>{l}</NavLink>;
  return (
    <div className="settings">
      <nav className="settings-nav">
        <h3>Settings</h3>
        {isAdmin && GENERAL.map(link)}
        {isAdmin && <h3 className="sub">Channels</h3>}
        {isAdmin && CHANNELS.map(link)}
        {!isAdmin && link(['profile', 'My Account'])}
        {!isAdmin && link(['mailbox', 'My Mailbox'])}
      </nav>
      <div className="settings-body">
        <Routes>
          <Route index element={<Navigate to={isAdmin ? 'users-controls' : 'profile'} replace />} />
          <Route path="profile" element={<ProfileSettings />} />
          <Route path="mailbox" element={<div className="settings-page"><h2 className="page-title">My Mailbox</h2><MyMailbox /></div>} />
          {isAdmin && (
            <>
              <Route path="users-controls/*" element={<UsersControls />} />
              <Route path="organization" element={<OrganizationSettings />} />
              <Route path="fields" element={<FieldsSettings />} />
              <Route path="stages" element={<PipelinesSettings />} />
              <Route path="forms" element={<FormsSettings />} />
              <Route path="automation" element={<AutomationSettings />} />
              <Route path="data-administration/*" element={<DataAdmin />} />
              <Route path="compliance" element={<ComplianceSettings />} />
              <Route path="email" element={<EmailSettings />} />
              <Route path="messages" element={<MessagesSettings />} />
              <Route path="phone" element={<PhoneSettings />} />
              <Route path="social" element={<SocialSettings />} />
              <Route path="signals" element={<SignalsSettings />} />
              {/* old links */}
              <Route path="users" element={<Navigate to="/settings/users-controls" replace />} />
              <Route path="pipelines" element={<Navigate to="/settings/stages" replace />} />
              <Route path="migration" element={<Navigate to="/settings/data-administration/migrate" replace />} />
              <Route path="tags" element={<Navigate to="/settings/data-administration/tags" replace />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/settings" replace />} />
        </Routes>
      </div>
    </div>
  );
}
