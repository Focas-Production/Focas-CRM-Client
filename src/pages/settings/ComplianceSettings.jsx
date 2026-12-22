import { useEffect, useRef, useState } from 'react';
import { Download, Eraser, Search, X } from 'lucide-react';
import { api, downloadUrl } from '../../api';
import { useApp } from '../../store/AppContext';

const BASIS = ['Not Applicable', 'Contract', 'Legal Obligation', 'Vital Interest', 'Public Interest', 'Legitimate Interests', 'Obtained Consent', 'Pending'];

export default function ComplianceSettings() {
  const { toast, refreshMeta } = useApp();
  const [cfg, setCfg] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/compliance/settings').then((r) => setCfg(r.data)); }, []);
  if (!cfg) return null;

  const toggle = async () => {
    const next = !cfg.gdprEnabled;
    if (!next && !window.confirm('Disable GDPR compliance? The GDPR fields are hidden from Contacts (their values are kept) and "Restrict Data Processing" is no longer enforced.')) return;
    setBusy(true);
    try {
      const { data } = await api.put('/compliance/settings', { gdprEnabled: next });
      setCfg({ ...cfg, ...data });
      await refreshMeta();
      toast(next ? 'GDPR compliance enabled' : 'GDPR compliance disabled');
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };

  return (
    <div className="settings-page">
      <h2 className="page-title">Compliance</h2>
      <div className="card narrow-wide">
        <h4>GDPR Compliance</h4>
        <p className="muted small">The General Data Protection Regulation (GDPR) gives people control over their personal data. Enable it to record the lawful basis for processing each contact's data, how they agreed to be contacted, and to restrict processing on request.</p>
        <label className={`switch-row${busy ? ' disabled' : ''}`}>
          <span className={`switch ${cfg.gdprEnabled ? 'on' : ''}`} onClick={() => !busy && toggle()}><span /></span>
          Enable GDPR compliance
        </label>
        {cfg.gdprEnabled && (
          <div className="gdpr-info">
            <p>A <b>GDPR</b> section is added to Contacts with these fields:</p>
            <table className="simple-table">
              <tbody>
                <tr><td><b>Data Processing Basis</b></td><td className="muted">{BASIS.join(', ')}</td></tr>
                <tr><td><b>Data Source</b></td><td className="muted">Where the contact's data came from</td></tr>
                <tr><td><b>Contact Through</b></td><td className="muted">Email, Phone, WhatsApp/SMS — channels the contact agreed to</td></tr>
                <tr><td><b>Restrict Data Processing</b></td><td className="muted">When checked, the contact cannot be emailed, messaged on WhatsApp or called from the CRM</td></tr>
              </tbody>
            </table>
            <p className="muted small">Emails are also never sent to contacts with <b>Email Opt Out</b> checked.</p>
          </div>
        )}
      </div>
      <DataRequests />
    </div>
  );
}

// Data subject requests: export a contact's data / erase personal data
function DataRequests() {
  const { toast } = useApp();
  const [contact, setContact] = useState(null);
  const [busy, setBusy] = useState(false);

  const erase = async () => {
    if (window.prompt(`This permanently removes the personal data of "${contact.name}" (name, email, phones, address, description and copies in emails, messages and history). The record itself is kept.\n\nType ERASE to confirm.`) !== 'ERASE') return;
    setBusy(true);
    try {
      const { data } = await api.post(`/compliance/contacts/${contact.id}/erase`);
      toast(`Personal data erased (${data.erasedFields.length} field${data.erasedFields.length === 1 ? '' : 's'})`);
      setContact({ ...contact, name: 'Anonymised Contact', sub: '' });
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };

  return (
    <div className="card narrow-wide">
      <h4>Data subject requests</h4>
      <p className="muted small">When a contact asks for a copy of their data or to be forgotten, pick the contact and choose an action.</p>
      <div className="form-row"><label>Contact</label>
        {contact ? (
          <div className="lookup-value gdpr-picked" onClick={() => setContact(null)}>
            <span><b>{contact.name}</b>{contact.sub && <span className="muted small"> · {contact.sub}</span>}</span>
            <X size={14} />
          </div>
        ) : <ContactPicker onPick={setContact} />}
      </div>
      <div className="row gap">
        <a className={`btn${contact ? '' : ' disabled-link'}`} href={contact ? downloadUrl(`/compliance/contacts/${contact.id}/export`) : undefined} onClick={(e) => !contact && e.preventDefault()}>
          <Download size={14} /> Export contact's data
        </a>
        <button className="btn outline-red" disabled={!contact || busy} onClick={erase}><Eraser size={14} /> Erase personal data</button>
      </div>
      <p className="muted small gdpr-note">The export is a JSON file with the contact, notes, activities, deals, emails, WhatsApp messages, attachment details and history.</p>
    </div>
  );
}

function ContactPicker({ onPick }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const t = useRef();
  useEffect(() => {
    clearTimeout(t.current);
    t.current = setTimeout(() => {
      api.get('/records/Contacts/lookup', { params: { q } }).then((r) => setRows(r.data)).catch(() => setRows([]));
    }, 250);
    return () => clearTimeout(t.current);
  }, [q]);
  return (
    <div className="lookup">
      <div className="input-icon">
        <input placeholder="Search contacts by name, email or phone" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
        <Search size={15} />
      </div>
      {open && (
        <div className="lookup-menu">
          {rows.map((r) => (
            <div key={r.id} className="lookup-item" onMouseDown={() => { onPick(r); setOpen(false); }}>
              <span>{r.name}</span>
              {r.sub && <span className="muted small">{r.sub}</span>}
            </div>
          ))}
          {rows.length === 0 && <div className="lookup-item muted">No contacts found</div>}
        </div>
      )}
    </div>
  );
}
