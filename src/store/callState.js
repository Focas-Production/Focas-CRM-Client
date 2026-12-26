// State of the call pop-up. "call" is null or:
// { direction: 'in' | 'out', status: 'ringing' | 'dialing' | 'active' | 'ended', key, callId, number, contact, startedAt, endedAt, notes, saved }
export const unsaved = (call) => !!call && (call.notes || '').trim() !== (call.saved || '').trim();

// Incoming calls are matched by TeleCMI's conversation id (key), outgoing calls by the CRM call id
const same = (a, b) => (!!a.key && a.key === b.key) || (!!a.callId && a.callId === b.callId);
// a pop-up that may be replaced by another call: nothing in progress and nothing left to save
const free = (cur) => !cur || (cur.status === 'ringing') || (cur.status === 'ended' && !unsaved(cur));

// closed: Set of keys / call ids whose pop-up the user already finished
export function nextCall(cur, ev, closed, now = Date.now()) {
  const mine = !!cur && same(cur, ev);
  if (ev.status !== 'ringing' && !mine && ((ev.key && closed.has(ev.key)) || (ev.callId && closed.has(ev.callId)))) return cur;
  switch (ev.status) {
    case 'ringing':
      return mine || !free(cur) ? cur : { ...ev, direction: 'in' };
    case 'active':
      if (mine) return cur.status === 'ended' ? cur : { ...cur, ...ev, direction: cur.direction, contact: ev.contact || cur.contact, startedAt: now };
      return ev.direction === 'in' && free(cur) ? { ...ev, startedAt: now } : cur;
    case 'ended':
      if (mine) return { ...cur, callId: cur.callId || ev.callId, status: 'ended', endedAt: cur.endedAt || now };
      return ev.callId && free(cur) && cur?.status !== 'ringing' ? { ...ev, direction: ev.key ? 'in' : 'out', endedAt: now } : cur;
    case 'answered': // someone picked it up
      return mine && cur.status === 'ringing' ? null : cur;
    case 'hangup':
      if (!mine) return cur;
      return cur.status === 'ringing' ? null : { ...cur, status: 'ended', endedAt: cur.endedAt || now };
    default:
      return cur;
  }
}
