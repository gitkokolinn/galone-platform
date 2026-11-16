import {statusLabel} from '../lib/format';
const MAP = {
  completed: 'bg-jade/15 text-jade',
  approved: 'bg-jade/15 text-jade',
  paid: 'bg-jade/15 text-jade',
  won: 'bg-jade/15 text-jade',
  active: 'bg-jade/15 text-jade',
  claimed: 'bg-jade/15 text-jade',
  credited: 'bg-jade/15 text-jade',
  reviewed: 'bg-jade/15 text-jade',
  pending: 'bg-gold/15 text-gold',
  open: 'bg-gold/15 text-gold',
  betting: 'bg-gold/15 text-gold',
  failed: 'bg-coral/15 text-coral',
  rejected: 'bg-coral/15 text-coral',
  cancelled: 'bg-coral/15 text-coral',
  overridden: 'bg-coral/15 text-coral',
  scheduled: 'bg-gold/15 text-gold',
  draft: 'bg-panel-raised text-text-dim',
  dismissed: 'bg-text-faint/15 text-text-faint',
  ended: 'bg-text-faint/15 text-text-faint',
  replaced: 'bg-text-faint/15 text-text-faint',
  frozen: 'bg-coral/15 text-coral',
  lost: 'bg-text-faint/15 text-text-faint',
  closed: 'bg-text-faint/15 text-text-faint',
}

export default function StatusPill({ status }) {
  const label = status || '—'
  return (
    <span className={`inline-block text-[10.5px] px-2 py-0.5 rounded-full capitalize ${MAP[String(label).toLowerCase()] || 'bg-panel-raised text-text-dim'}`}>
      {statusLabel(label)}
    </span>
  )
}

