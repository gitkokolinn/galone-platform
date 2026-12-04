import AccountViewAction from '../../shared/AccountViewAction';
import { Link } from 'react-router-dom'
import { CheckCircle2, LoaderCircle } from 'lucide-react'
import { mmk, timeAgo, ledgerTime, statusLabel } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import { pick } from '../lib/pick'
import QueryError from './QueryError'

// Read-only companion to RequestQueue: the pending queue is what admins act
// on, this is the audit trail of what already went through. Deliberately has
// no financial action buttons — completed transactions aren't reversible here.
export default function CompletedTable({ items = [], isLoading, isError, error, retry, isFetching, accent = 'jade' }) {
  const { t } = useI18n()
  const accentText = accent === 'jade' ? 'text-jade' : 'text-gold'

  if (isLoading) {
    return (
      <div className="rounded-xl border border-line bg-panel p-8 flex items-center justify-center text-text-faint">
        <LoaderCircle size={16} className="animate-spin" />
      </div>
    )
  }

  if (isError) {
    return <QueryError error={error} retry={retry} busy={isFetching} />
  }

  if (!items.length) {
    return (
      <div className="rounded-xl border border-line bg-panel p-8 text-center">
        <p className="text-[12.5px] text-text-faint">ပြီးဆုံးသော မှတ်တမ်း မရှိသေးပါ</p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-panel overflow-hidden">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
            <th className="font-normal py-3 px-4">{t('users')}</th>
            <th className="font-normal py-3 px-4">ငွေလွှဲနည်း</th>
            <th className="font-normal py-3 px-4">မှတ်တမ်းအမှတ်</th>
            <th className="font-normal py-3 px-4 text-right">ပမာဏ</th>
            <th className="font-normal py-3 px-4">ပြီးဆုံး</th>
            <th className="font-normal py-3 px-4 text-right w-28">အခြေအနေ</th>
          </tr>
        </thead>
        <tbody>
          {items.map(r => (
            <tr key={r.id} className="border-b border-line last:border-0 hover:bg-panel-raised/50 transition-colors">
              <td className="py-3 px-4" data-label={t('users')}>
                <Link to={`/users/${r.userId}`} className="hover:text-gold transition-colors">
                  <div className="font-medium">{r.userName}</div>
                  <div className="text-[11px] text-text-faint font-mono">{r.phone}</div>
                </Link>
                <AccountViewAction as={Link} to={`/users/${r.userId}`} userId={r.userId} className="mt-2"/>
              </td>
              <td className="py-3 px-4 text-text-dim" data-label="ငွေလွှဲနည်း">{r.method}</td>
              <td className="py-3 px-4 text-text-faint font-mono text-[11.5px]" data-label="မှတ်တမ်းအမှတ်">
                {r.transactionNumber || r.accNumber || '—'}
                {(r.transferReferenceLast5||r.transfer_reference_last5)&&<small className="block text-[11px] text-text" data-transfer-last5>လုပ်ငန်းစဉ် နောက်ဆုံး 5 လုံး — <b>{r.transferReferenceLast5||r.transfer_reference_last5}</b></small>}
              </td>
              <td className={`py-3 px-4 text-right tnum font-semibold ${accentText}`} data-label="ပမာဏ">
                {mmk(r.amount)}
                {Number(pick(r, 'bonusAmount', 'bonus_amount') ?? 0) > 0 && (
                  <div className="text-[10.5px] font-normal text-gold">+ {mmk(pick(r, 'bonusAmount', 'bonus_amount'))} ပထမဆုံးငွေသွင်း ဆုကြေး</div>
                )}
              </td>
              <td className="py-3 px-4 text-text-faint text-[12px]" data-label="ပြီးဆုံး">
                <time dateTime={r.completedAt||r.updatedAt||r.createdAt}>{ledgerTime(r.completedAt||r.updatedAt||r.createdAt)}</time><small className="block text-[10px]">{timeAgo(r.completedAt||r.updatedAt||r.createdAt)}</small>
              </td>
              <td className="py-3 px-4 text-right" data-label="အခြေအနေ">
                <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full bg-jade/15 text-jade capitalize">
                  <CheckCircle2 size={10} /> {statusLabel(r.status||'completed')}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

