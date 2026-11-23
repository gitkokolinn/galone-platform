import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { selectIsLive } from '../features/socket/socketSlice'
import { Pencil, Search, ShieldCheck, LoaderCircle, RefreshCw } from 'lucide-react'
import { useGetUsersQuery } from '../services/adminApi'
import { mmk } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'
import Pagination from '../components/Pagination'
import QueryError from '../components/QueryError'

const PAGE_SIZE = 8

export default function Users() {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState(()=>new URLSearchParams(location.search).get('filter')==='frozen'?'frozen':'all')
  const [page, setPage] = useState(1)
  const navigate = useNavigate()
  const socketLive = useSelector(selectIsLive)

  const { data, error, isLoading, isFetching, refetch } = useGetUsersQuery(
    { page, limit: PAGE_SIZE, q, filter },
    { pollingInterval: socketLive ? 30000 : 10000 } // online dots have no per-row socket event yet, so keep a slow poll even while live
  )

  function updateQuery(v) { setQ(v); setPage(1) }
  function updateFilter(v) { setFilter(v); setPage(1) }


  const users = data?.data || []
  const totalPages = data?.total_pages || 1

  return (
    <div className="flex flex-col gap-5" data-admin-users-state={error ? 'error' : isLoading ? 'loading' : users.length ? 'ready' : 'empty'}>
      <div className="users-toolbar flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input
            value={q}
            onChange={e => updateQuery(e.target.value)}
            placeholder={t('filter_placeholder')}
            aria-label={t('filter_placeholder')}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-panel border border-line text-[13px] placeholder:text-text-faint focus:outline-none focus:border-gold-dim"
          />
        </div>
        <div className="flex items-center gap-1 bg-panel border border-line rounded-lg p-1">
          {[
            ['all', t('all')],
            ['agent', t('agents')],
            ['frozen', t('frozen')],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => updateFilter(key)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${
                filter === key ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" className="oc-button" aria-label="ကစားသူစာရင်း ပြန်ဖတ်ရန်" onClick={refetch} disabled={isFetching}>
          {isFetching ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
        </button>
        {data && <span className="text-[12px] text-text-faint tnum">{data.total ?? 0} {t('users').toLowerCase()}</span>}
      </div>

      {error && <QueryError error={error} retry={refetch} busy={isFetching} />}

      <div className="rounded-xl border border-line bg-panel overflow-hidden">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
              <th className="font-normal py-3 px-4">{t('id')}</th>
              <th className="font-normal py-3 px-4">{t('name')}</th>
              <th className="font-normal py-3 px-4">{t('phone')}</th>
              <th className="font-normal py-3 px-4">{t('status')}</th>
              <th className="font-normal py-3 px-4 text-right">{t('balance')}</th>
              <th className="font-normal py-3 px-4 text-right">{t('commission')}</th>
              <th className="font-normal py-3 px-4 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={7} className="py-10 text-center text-text-faint text-[12.5px]">ဖတ်နေသည်…</td></tr>
            )}
            {!isLoading && users.map(u => (
              <tr
                key={u.id}
                onClick={() => navigate(`/users/${u.id}`)}
                className="border-b border-line last:border-0 hover:bg-panel-raised/60 cursor-pointer transition-colors"
              >
                <td className="py-3 px-4 font-mono text-[12px] text-text-faint" data-label={t('id')}>#{u.id}</td>
                <td className="py-3 px-4" data-label={t('name')}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${u.isOnline ? 'bg-jade live-dot' : 'bg-text-faint/40'}`}
                      title={u.isOnline ? t('online') : t('offline')}
                    />
                    <span className="font-medium">{u.name}</span>
                    {u.isAgent && <ShieldCheck size={13} className="text-jade" />}
                    {(u.vipLevel ?? u.vip_level) != null && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gold/15 text-gold tnum">အထူးအဆင့် {u.vipLevel ?? u.vip_level}</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-4 text-text-dim" data-label={t('phone')}>{u.phone}</td>
                <td className="py-3 px-4" data-label={t('status')}>
                  <StatusBadge isFrozen={u.isFrozen} t={t} />
                </td>
                <td className="py-3 px-4 text-right tnum font-medium" data-label={t('balance')}>{mmk(u.balance)}</td>
                <td className="py-3 px-4 text-right tnum text-text-dim" data-label={t('commission')}>{mmk(u.commissionBalance)}</td>
                <td className="py-3 px-4">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate(`/users/${u.id}`) }}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-text-faint hover:text-gold hover:bg-gold/10 transition-colors"
                      title={t('edit')}
                      aria-label={`${u.name} အချက်အလက် ကြည့်ရန်`}
                    >
                      <Pencil size={13} />
                    </button>

                  </div>
                </td>
              </tr>
            ))}
            {!isLoading && !error && users.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-text-faint text-[12.5px]">{t('no_results')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />


    </div>
  )
}

// Account state, not connection state: "Active" means the account is usable,
// "Frozen" means is_frozen is set server-side and the user is blocked from
// betting/withdrawing. Whether they're connected right now is a separate
// thing the users endpoint doesn't currently report.
function StatusBadge({ isFrozen, t }) {
  if (isFrozen) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full bg-coral/15 text-coral">
        <span className="w-1.5 h-1.5 rounded-full bg-coral" />
        {t('frozen')}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full bg-jade/15 text-jade">
      <span className="w-1.5 h-1.5 rounded-full bg-jade" />
      {t('active')}
    </span>
  )
}

