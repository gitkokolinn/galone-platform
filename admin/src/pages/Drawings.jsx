import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Radio, ChevronRight, LoaderCircle } from 'lucide-react'
import { useGetDrawingsQuery, useGetDashboardQuery } from '../services/adminApi'
import { selectIsLive } from '../features/socket/socketSlice'
import { useSelector } from 'react-redux'
import { mmk, dateTime } from '../lib/format'
import { pick, drawingResults, isLiveStatus } from '../lib/pick'
import { animalLabel } from '../lib/animals'
import { useNewIds } from '../lib/useNewIds'
import { useI18n } from '../lib/i18n.jsx'
import Pagination from '../components/Pagination'
import StatusPill from '../components/StatusPill'
import TestRoundControls from '../components/TestRoundControls'

const PAGE_SIZE = 12
const FILTERS = [['all', "အားလုံး"], ['active', "လက်ရှိပွဲ"], ['completed', "ပြီးဆုံး"]]

export default function Drawings() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const socketLive = useSelector(selectIsLive)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState('all')

  // the websocket keeps this fresh; polling is only the fallback while it's down
  const { data, isLoading, isFetching, isError, error } = useGetDrawingsQuery(
    { page, limit: PAGE_SIZE, status: filter === 'all' ? undefined : filter },
    { pollingInterval: socketLive ? 0 : 10000 }
  )
  const { data: dash } = useGetDashboardQuery()

  const items = data?.data || []
  const fresh = useNewIds(items)
  const current = dash?.drawing

  function changeFilter(f) { setFilter(f); setPage(1) }

  return (
    <div className="flex flex-col gap-5">
      <TestRoundControls current={current} />
      {/* current drawing — one click to watch it live */}
      {current?.id != null && (
        <Link
          to={`/drawings/${current.id}`}
          className="rounded-xl bg-panel border border-line px-5 py-4 flex items-center gap-4 hover:border-gold-dim transition-colors group"
        >
          <Radio size={16} className="text-jade" />
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-medium">ပွဲစဉ် #{current.id}</div>
            <div className="text-[11.5px] text-text-faint">
              {current.betting_state?.icon} {current.status} — လောင်းကြေးများကို တိုက်ရိုက်ကြည့်ရန်
            </div>
          </div>
          <ChevronRight size={15} className="text-text-faint group-hover:text-text transition-colors" />
        </Link>
      )}

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-panel border border-line rounded-lg p-1">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => changeFilter(key)}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${
                filter === key ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {isFetching && !isLoading && <LoaderCircle size={14} className="animate-spin text-text-faint" />}
        <span className="text-[12px] text-text-faint tnum">{data?.total ?? 0} {t('drawings').toLowerCase()}</span>
      </div>

      {isError && (
        <div className="rounded-xl border border-coral/25 bg-coral/5 p-10 text-center">
          <p className="text-[13px] text-coral">ပွဲစဉ်များ ဖတ်မရသေးပါ</p>
          <p className="text-[12px] text-text-faint mt-1">{error?.data?.detail || 'The /admin/drawings endpoint may not be deployed yet.'}</p>
        </div>
      )}

      {!isError && (
        <div className="rounded-xl border border-line bg-panel overflow-hidden">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
                <th className="font-normal py-3 px-4">ပွဲစဉ်</th>
                <th className="font-normal py-3 px-4">{t('status')}</th>
                <th className="font-normal py-3 px-4">ရလဒ်</th>
                <th className="font-normal py-3 px-4 text-right">ကစားသူများ</th>
                <th className="font-normal py-3 px-4 text-right">လောင်းကြေးများ</th>
                <th className="font-normal py-3 px-4 text-right">လောင်းကြေးပမာဏ</th>
                <th className="font-normal py-3 px-4 text-right">ဆုငွေ</th>
                <th className="font-normal py-3 px-4">စတင်ချိန်</th>
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading && Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td colSpan={9} className="py-3 px-4"><div className="skeleton h-5" /></td>
                </tr>
              ))}
              {!isLoading && items.map(d => {
                const results = drawingResults(d)
                const live = isLiveStatus(d.status)
                return (
                  <tr
                    key={d.id}
                    onClick={() => navigate(`/drawings/${d.id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/drawings/${d.id}`) }}
                    tabIndex={0}
                    className={`border-b border-line last:border-0 hover:bg-panel-raised/60 cursor-pointer transition-colors focus:outline-none focus:bg-panel-raised/60 ${fresh.has(d.id) ? 'row-flash' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono text-[12.5px]" data-label="ပွဲစဉ်">
                      <span className="flex items-center gap-2">
                        {live && <span className="w-1.5 h-1.5 rounded-full bg-jade live-dot" />}
                        #{d.id}
                      </span>
                    </td>
                    <td className="py-3 px-4" data-label={t('status')}><StatusPill status={d.status} /></td>
                    <td className="py-3 px-4 text-text-dim" data-label="ရလဒ်">
                      {results.length ? results.map(r => animalLabel(r, lang)).join('  ·  ') : <span className="text-text-faint">—</span>}
                    </td>
                    <td className="py-3 px-4 text-right tnum" data-label="ကစားသူများ">{pick(d, 'bettorCount', 'bettor_count') ?? '—'}</td>
                    <td className="py-3 px-4 text-right tnum" data-label="လောင်းကြေးများ">{pick(d, 'totalBets', 'total_bets') ?? '—'}</td>
                    <td className="py-3 px-4 text-right tnum font-medium" data-label="လောင်းကြေးပမာဏ">{mmk(pick(d, 'totalAmount', 'total_amount') ?? 0)}</td>
                    <td className="py-3 px-4 text-right tnum text-text-dim" data-label="ဆုငွေ">{mmk(pick(d, 'totalPayout', 'total_payout') ?? 0)}</td>
                    <td className="py-3 px-4 text-text-faint text-[12px]" data-label="စတင်ချိန်">{pick(d, 'createdAt', 'created_at') ? dateTime(pick(d, 'createdAt', 'created_at')) : '—'}</td>
                    <td className="py-3 pr-3"><ChevronRight size={14} className="text-text-faint" /></td>
                  </tr>
                )
              })}
              {!isLoading && items.length === 0 && (
                <tr><td colSpan={9} className="py-10 text-center text-text-faint text-[12.5px]">{t('no_results')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} totalPages={data?.total_pages || 1} onChange={setPage} />
    </div>
  )
}

