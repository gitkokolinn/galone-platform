import AccountViewAction from '../../shared/AccountViewAction';
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { ArrowLeft, Radio, LoaderCircle } from 'lucide-react'
import { useGetDrawingDetailQuery, useGetDrawingBetsQuery } from '../services/adminApi'
import QueryError from '../components/QueryError'
import { selectIsLive } from '../features/socket/socketSlice'
import { mmk, dateTime } from '../lib/format'
import { pick, drawingResults, isLiveStatus } from '../lib/pick'
import { animalLabel, ANIMAL_KEYS } from '../lib/animals'
import { useNewIds } from '../lib/useNewIds'
import { useI18n } from '../lib/i18n.jsx'
import Pagination from '../components/Pagination'
import StatusPill from '../components/StatusPill'

const BET_PAGE_SIZE = 20
const STATUS_FILTERS = [['all', "အားလုံး"], ['pending', "စောင့်ဆိုင်းဆဲ"], ['won', "နိုင်"], ['lost', "ရှုံး"]]

export default function DrawingDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t, lang } = useI18n()
  const socketLive = useSelector(selectIsLive)

  const [page, setPage] = useState(1)
  const [animal, setAnimal] = useState('all')
  const [betStatus, setBetStatus] = useState('all')

  const { data: drawing, isLoading, isFetching, isError, error, refetch } = useGetDrawingDetailQuery(id, {
    pollingInterval: socketLive ? 0 : 8000, // fallback only — the socket normally pushes updates
  })
  const bets = useGetDrawingBetsQuery(
    {
      id, page, limit: BET_PAGE_SIZE,
      animal: animal === 'all' ? undefined : animal,
      status: betStatus === 'all' ? undefined : betStatus,
    },
    { pollingInterval: socketLive ? 0 : 8000 }
  )

  const rows = bets.data?.data || []
  const fresh = useNewIds(rows)

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4 max-w-5xl">
        <div className="skeleton h-20" />
        <div className="grid grid-cols-5 gap-4">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-24" />)}</div>
        <div className="skeleton h-64" />
      </div>
    )
  }

  if (isError || !drawing) {
    return (
      <div className="rounded-xl border border-coral/25 bg-coral/5 p-10 text-center max-w-xl">
        <p className="text-[13px] text-coral">{error?.status === 404 ? `ပွဲစဉ် #${id} ကို မတွေ့ပါ။` : "ပွဲစဉ် ဖတ်မရသေးပါ"}</p>
        <QueryError error={error} retry={refetch} busy={isFetching} />
        <button onClick={() => navigate('/drawings')} className="mt-4 text-[12.5px] text-text-dim hover:text-text">← {t('all_drawings')}</button>
      </div>
    )
  }

  const results = drawingResults(drawing)
  const live = isLiveStatus(drawing.status)
  const totalAmount = Number(pick(drawing, 'totalAmount', 'total_amount') ?? 0)
  const totalPayout = Number(pick(drawing, 'totalPayout', 'total_payout') ?? 0)
  const houseNet = totalAmount - totalPayout
  const split = (drawing.split || []).slice().sort((a, b) => Number(b.amount) - Number(a.amount))
  const maxSplit = Math.max(1, ...split.map(s => Number(s.amount)))

  function changeAnimal(a) { setAnimal(a); setPage(1) }
  function changeStatus(s) { setBetStatus(s); setPage(1) }

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <button
        onClick={() => navigate('/drawings')}
        className="flex items-center gap-1.5 text-[12.5px] text-text-dim hover:text-text w-fit transition-colors"
      >
        <ArrowLeft size={14} /> {t('all_drawings')}
      </button>

      {/* identity */}
      <div className="rounded-xl bg-panel border border-line p-5 flex items-center gap-6 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display font-semibold text-[22px]">ပွဲစဉ် #{drawing.id}</h2>
            <StatusPill status={drawing.status} />
            {live && (
              <span className="flex items-center gap-1.5 text-[11px] text-jade">
                <Radio size={12} className="live-dot" /> {t('live')}
              </span>
            )}
          </div>
          <p className="text-[12px] text-text-faint mt-1">
            စတင်ချိန် {pick(drawing, 'createdAt', 'created_at') ? dateTime(pick(drawing, 'createdAt', 'created_at')) : '—'}
            {pick(drawing, 'endedAt', 'ended_at') && <> · ပြီးဆုံးချိန် {dateTime(pick(drawing, 'endedAt', 'ended_at'))}</>}
          </p>
        </div>
        <div className="flex-1" />
        <div>
          <div className="text-[11.5px] text-text-dim mb-1">ရလဒ်</div>
          <div className="font-display font-semibold text-[20px]">
            {results.length ? results.map(r => animalLabel(r, lang)).join('  ·  ') : <span className="text-text-faint text-[15px]">{live ? "ဆောင်ရွက်နေဆဲ" : "မဆွဲရသေးပါ"}</span>}
          </div>
        </div>
      </div>

      {/* totals */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card label="ကစားသူများ" value={pick(drawing, 'bettorCount', 'bettor_count') ?? 0} />
        <Card label="လက်ခံထားသော လောင်းကြေး" value={pick(drawing, 'totalBets', 'total_bets') ?? 0} />
        <Card label="လောင်းကြေးပမာဏ" value={mmk(totalAmount)} />
        <Card label="ဆုငွေပေးပြီး" value={mmk(totalPayout)} />
        <Card label="ပွဲအမြတ်" value={mmk(houseNet)} tone={houseNet >= 0 ? 'text-jade' : 'text-coral'} />
      </div>

      {/* per-animal split */}
      {split.length > 0 && (
        <div className="rounded-xl bg-panel border border-line p-5">
          <h3 className="font-display font-semibold text-[15px] mb-4">အကောင်အလိုက် လောင်းကြေး</h3>
          <div className="flex flex-col gap-3">
            {split.map(s => {
              const isWinner = results.includes(s.animal)
              return (
                <div key={s.animal} className="flex items-center gap-3">
                  <div className="w-28 text-[13px] shrink-0">{animalLabel(s.animal, lang)}</div>
                  <div className="flex-1 h-2.5 rounded-full bg-panel-raised overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-500 ${isWinner ? 'bg-jade' : 'bg-gold/70'}`}
                      style={{ width: `${(Number(s.amount) / maxSplit) * 100}%` }}
                    />
                  </div>
                  <div className="w-24 text-right text-[11.5px] text-text-faint tnum">{s.count} လောင်းကြေး</div>
                  <div className="w-32 text-right text-[13px] tnum font-medium">{mmk(s.amount)}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* every bet */}
      <div className="rounded-xl bg-panel border border-line overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-line flex-wrap">
          <h3 className="font-display font-semibold text-[15px]">လောင်းကြေးအားလုံး</h3>
          <span className="text-[11.5px] text-text-faint tnum">{bets.data?.total ?? 0}</span>
          {bets.isFetching && !bets.isLoading && <LoaderCircle size={13} className="animate-spin text-text-faint" />}
          <div className="flex-1" />
          <div className="flex items-center gap-1 bg-panel-raised border border-line rounded-lg p-0.5">
            {STATUS_FILTERS.map(([key, label]) => (
              <button
                key={key}
                onClick={() => changeStatus(key)}
                className={`px-2.5 py-1 rounded-md text-[12px] transition-colors ${betStatus === key ? 'bg-panel text-text' : 'text-text-dim hover:text-text'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            value={animal}
            onChange={e => changeAnimal(e.target.value)}
            className="h-8 px-2 rounded-lg bg-panel-raised border border-line text-[12px] focus:outline-none focus:border-gold-dim"
          >
            <option value="all">အကောင်အားလုံး</option>
            {ANIMAL_KEYS.map(a => <option key={a} value={a}>{animalLabel(a, lang)}</option>)}
          </select>
        </div>

        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-text-faint text-[11.5px]">
              <th className="font-normal py-3 px-4">ကစားသူ</th>
              <th className="font-normal py-3 px-4">အကောင်</th>
              <th className="font-normal py-3 px-4 text-right">ပမာဏ</th>
              <th className="font-normal py-3 px-4">{t('status')}</th>
              <th className="font-normal py-3 px-4 text-right">ဆုငွေ</th>
              <th className="font-normal py-3 px-4">တင်ချိန်</th>
            </tr>
          </thead>
          <tbody>
            {bets.isLoading && Array.from({ length: 5 }).map((_, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <td colSpan={6} className="py-3 px-4"><div className="skeleton h-5" /></td>
              </tr>
            ))}
            {bets.isError && (
              <tr><td colSpan={6} className="p-3"><QueryError error={bets.error} retry={bets.refetch} busy={bets.isFetching} /></td></tr>
            )}
            {!bets.isLoading && !bets.isError && rows.map(b => (
              <tr key={b.id} className={`border-b border-line last:border-0 hover:bg-panel-raised/50 transition-colors ${fresh.has(b.id) ? 'row-flash' : ''}`}>
                <td className="py-2.5 px-4" data-label="ကစားသူ">
                  <Link to={`/users/${pick(b, 'userId', 'user_id')}`} className="hover:text-gold transition-colors">
                    <div className="font-medium">{pick(b, 'userName', 'user_name')}</div>
                    <div className="text-[11px] text-text-faint font-mono">{b.phone}</div>
                  </Link>
                  <AccountViewAction as={Link} to={`/users/${pick(b, 'userId', 'user_id')}`} userId={pick(b, 'userId', 'user_id')} className="mt-2"/>
                </td>
                <td className="py-2.5 px-4" data-label="အကောင်">{animalLabel(b.animal, lang)}</td>
                <td className="py-2.5 px-4 text-right tnum font-medium" data-label="ပမာဏ">{mmk(b.amount)}</td>
                <td className="py-2.5 px-4" data-label={t('status')}><StatusPill status={b.status} /></td>
                <td className="py-2.5 px-4 text-right tnum text-text-dim" data-label="ဆုငွေ">{b.payout != null ? mmk(b.payout) : '—'}</td>
                <td className="py-2.5 px-4 text-text-faint text-[12px]" data-label="တင်ချိန်">{pick(b, 'createdAt', 'created_at') ? dateTime(pick(b, 'createdAt', 'created_at')) : '—'}</td>
              </tr>
            ))}
            {!bets.isLoading && !bets.isError && rows.length === 0 && (
              <tr><td colSpan={6} className="py-10 text-center text-text-faint text-[12.5px]">{live ? "လောင်းကြေး မရှိသေးပါ။ လောင်းကြေးဝင်လာလျှင် ဒီနေရာမှာ ပေါ်ပါမည်။" : t('no_results')}</td></tr>
            )}
          </tbody>
        </table>

        <div className="px-4 pb-4 pt-3">
          <Pagination page={page} totalPages={bets.data?.total_pages || 1} onChange={setPage} />
        </div>
      </div>
    </div>
  )
}

function Card({ label, value, tone = '' }) {
  return (
    <div className="rounded-xl bg-panel border border-line p-4">
      <div className="text-[11.5px] text-text-dim mb-1.5">{label}</div>
      <div className={`font-display font-semibold text-[20px] tnum ${tone}`}>{value}</div>
    </div>
  )
}

