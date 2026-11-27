import AccountViewAction from '../../shared/AccountViewAction';
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGetCashbackQuery } from '../services/adminApi'
import { mmk } from '../lib/format'
import { pick } from '../lib/pick'
import { useI18n } from '../lib/i18n.jsx'
import Pagination from '../components/Pagination'
import StatusPill from '../components/StatusPill'
import { useNewIds } from '../lib/useNewIds'
import QueryError from '../components/QueryError'

const PAGE_SIZE = 8
const FILTERS = [[undefined, "အားလုံး"], ['pending', "မရယူရသေး"], ['credited', "ထည့်ပေးပြီး"]]

// Daily loss cashback is created automatically at 12:00 MMT for the previous
// Myanmar day: net loss × the player's CURRENT VIP rate. It starts as
// 'pending' (= unclaimed, never expires) and flips to 'credited' when the
// player claims everything with one click. Nothing is paid out from here.
export default function Cashback() {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState(undefined)
  const { currentData:data, error, isLoading:initialLoading, isFetching, refetch } = useGetCashbackQuery({ page, limit: PAGE_SIZE, status })
  const isLoading=!data&&(initialLoading||isFetching)

  const items = error?[]:data?.data || []
  const fresh = useNewIds(items)
  const unclaimed = items.filter(c => c.status === 'pending').reduce((s, c) => s + Number(c.amount || 0), 0)

  const pct = (rate) => {
    const r = Number(rate)
    if (!Number.isFinite(r)) return '—'
    return `${(r <= 1 ? r * 100 : r).toFixed(r <= 1 ? 1 : 0).replace(/\.0$/, '')}%`
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl bg-panel border border-line p-5 flex items-center gap-6 flex-wrap">
        <div>
          <div className="text-[11.5px] text-text-dim mb-1">ဒီစာမျက်နှာရှိ မရယူရသေးသောဆုကြေး</div>
          <div className="font-display font-semibold text-[24px] tnum text-gold">{mmk(unclaimed)}</div>
        </div>
        <div className="flex-1" />
        <p className="text-[12px] text-text-faint max-w-sm text-right">
          နေ့စဉ် မြန်မာစံတော်ချိန် နေ့လယ် 12 နာရီတွင် အလိုအလျောက်တွက်ပေးပါသည်။ ကစားသူကိုယ်တိုင် ရယူနိုင်ပြီး ဝန်ထမ်းက ထပ်ပေးရန် မလိုပါ။
        </p>
      </div>

      <div className="flex items-center gap-1 bg-panel border border-line rounded-lg p-1 w-fit">
        {FILTERS.map(([key, label]) => (
          <button
            key={label}
            onClick={() => { setStatus(key); setPage(1) }}
            className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${status === key ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <QueryError error={error} retry={refetch} busy={isFetching} />}
      <div className="rounded-xl border border-line bg-panel overflow-hidden">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
              <th className="font-normal py-3 px-4">{t('users')}</th>
              <th className="font-normal py-3 px-4">ရက်စွဲ (မြန်မာစံတော်ချိန်)</th>
              <th className="font-normal py-3 px-4 text-right">အရှုံးပမာဏ</th>
              <th className="font-normal py-3 px-4 text-right">အထူးအဆင့်</th>
              <th className="font-normal py-3 px-4 text-right">နှုန်း</th>
              <th className="font-normal py-3 px-4 text-right">{t('cashback')}</th>
              <th className="font-normal py-3 px-4 text-right w-28">အခြေအနေ</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={7} className="py-10 text-center text-text-faint text-[12.5px]">ဖတ်နေသည်…</td></tr>
            )}
            {!isLoading && items.map(c => (
              <tr key={c.id} className={`border-b border-line last:border-0 hover:bg-panel-raised/50 transition-colors ${fresh.has(c.id) ? 'row-flash' : ''}`}>
                <td className="py-3 px-4" data-label={t('users')}>
                  <Link to={`/users/${c.userId}`} className="font-medium hover:text-gold transition-colors">{c.userName}</Link><br/><AccountViewAction as={Link} to={`/users/${c.userId}`} userId={c.userId} className="mt-2"/>
                </td>
                <td className="py-3 px-4 text-text-faint text-[12px]" data-label="ရက်စွဲ (မြန်မာစံတော်ချိန်)">{pick(c, 'date', 'periodDate', 'period_date')}</td>
                <td className="py-3 px-4 text-right tnum text-text-dim" data-label="အရှုံးပမာဏ">{mmk(pick(c, 'netLoss', 'net_loss', 'turnover') ?? 0)}</td>
                <td className="py-3 px-4 text-right tnum text-text-faint" data-label="အထူးအဆင့်">{pick(c, 'vipLevel', 'vip_level') ?? '—'}</td>
                <td className="py-3 px-4 text-right tnum text-text-faint" data-label="နှုန်း">{pct(c.rate)}</td>
                <td className="py-3 px-4 text-right tnum font-semibold text-gold" data-label={t('cashback')}>{mmk(c.amount)}</td>
                <td className="py-3 px-4 text-right" data-label="အခြေအနေ">
                  {/* pending = unclaimed by the player */}
                  {c.status === 'pending'
                    ? <span className="inline-block text-[10.5px] px-2 py-0.5 rounded-full bg-gold/15 text-gold">မရယူရသေး</span>
                    : <StatusPill status={c.status} />}
                </td>
              </tr>
            ))}
            {!isLoading && !error && items.length === 0 && (
              <tr><td colSpan={7} className="py-10 text-center text-text-faint text-[12.5px]">{t('no_results')}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination page={page} totalPages={data?.total_pages || 1} onChange={setPage} />
    </div>
  )
}

