import {RefreshCw} from 'lucide-react'
import { useState } from 'react'
import RequestQueue from '../components/RequestQueue'
import CompletedTable from '../components/CompletedTable'
import Pagination from '../components/Pagination'
import PaymentControl from '../components/PaymentControl'
import QueryError from '../components/QueryError'
import {
  useGetWithdrawQuery, useApproveWithdrawMutation, useRejectWithdrawMutation,
  useGetCommissionWithdrawQuery, useApproveCommissionWithdrawMutation, useRejectCommissionWithdrawMutation,
  useGetSuccessWithdrawsQuery, useGetDashboardQuery,
} from '../services/adminApi'
import { mmk } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'

const PAGE_SIZE = 6

export default function WithdrawRequests() {
  const { t } = useI18n()
  const [tab, setTab] = useState('regular') // 'regular' | 'commission'
  const [page, setPage] = useState(1)

  const { data: dash, refetch:refreshDashboard } = useGetDashboardQuery()

  const regular = useGetWithdrawQuery({ page, limit: PAGE_SIZE, status: 'pending' }, {skip:tab!=='regular',pollingInterval:10000,skipPollingIfUnfocused:true})
  const commission = useGetCommissionWithdrawQuery({ page, limit: PAGE_SIZE, status: 'pending' }, {skip:tab!=='commission',pollingInterval:10000,skipPollingIfUnfocused:true})
  const completed = useGetSuccessWithdrawsQuery(undefined,{skip:tab!=='regular'})
  const commissionDone=useGetCommissionWithdrawQuery({page:1,limit:50,status:'completed'},{skip:tab!=='commission'})
  const history=tab==='regular'?completed:{...commissionDone,data:commissionDone.data?.data||[]}

  const [approveWithdraw] = useApproveWithdrawMutation()
  const [rejectWithdraw] = useRejectWithdrawMutation()
  const [approveCommission] = useApproveCommissionWithdrawMutation()
  const [rejectCommission] = useRejectCommissionWithdrawMutation()

  const active = tab === 'regular' ? regular : commission
  const items = active.data?.data || []

  function switchTab(t2) { setTab(t2); setPage(1) }

  return (
    <div className="flex flex-col gap-8 owner-finance-screen">
      <PaymentControl compact />

      <div className="owner-finance-toolbar"><p>ရွေးထားသော ငွေထုတ်အမျိုးအစား၏ စောင့်ဆိုင်းစာရင်းနှင့် ပြီးဆုံးမှတ်တမ်းကို စစ်ဆေးပါ။</p><button type="button" disabled={active.isFetching} onClick={()=>{void active.refetch();void history.refetch();void refreshDashboard()}}><RefreshCw size={15}/>စာရင်းပြန်ဖတ်ရန်</button></div>
      {/* pending queue — the actionable part */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5 bg-panel border border-line rounded-lg p-1">
            <button
              onClick={() => switchTab('regular')}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${tab === 'regular' ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'}`}
            >
              ပုံမှန်
            </button>
            <button
              onClick={() => switchTab('commission')}
              className={`px-3 py-1.5 rounded-md text-[12.5px] transition-colors ${tab === 'commission' ? 'bg-panel-raised text-text' : 'text-text-dim hover:text-text'}`}
            >
              မိတ်ဆက်ခ
            </button>
          </div>
          <div className="flex items-center gap-4 text-[12.5px] text-text-dim">
            <span><span className="tnum font-medium text-text">{active.data?.total ?? '—'}</span> {t('pending')}</span>
            {tab === 'regular' && (
              <>
                <span className="w-px h-3 bg-line" />
                <span>{t('total')} <span className="tnum font-medium text-gold">{dash?.pending_withdraw?.amount==null?'—':mmk(dash.pending_withdraw.amount)}</span></span>
              </>
            )}
          </div>
        </div>

        {active.error ? <QueryError error={active.error} retry={active.refetch} busy={active.isFetching} /> : active.isLoading ? (
          <div className="rounded-xl border border-line bg-panel p-12 text-center text-text-faint text-[13px]">ဖတ်နေသည်…</div>
        ) : (
          <RequestQueue
            items={items}
            accent="gold"
            kind={tab === 'regular' ? 'withdraw' : 'commission'}
            onApprove={(id,reference) => (tab === 'regular' ? approveWithdraw({id,transfer_reference:reference}) : approveCommission({id,transfer_reference:reference})).unwrap()}
            onReject={(id, reason) => (tab === 'regular' ? rejectWithdraw({ id, reason }) : rejectCommission({ id, reason })).unwrap()}
          />
        )}

        <Pagination page={page} totalPages={active.data?.total_pages || 1} onChange={setPage} />
      </section>

      {/* completed history — read-only.
          Uses the matching regular or commission history for the selected tab. */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline gap-3">
          <h3 className="font-display font-semibold text-[16px]">လတ်တလောပြီးဆုံးမှု</h3>
          <span className="text-[12px] text-text-faint">
            နောက်ဆုံး {history.data?.length ?? 50} အတည်ပြုပြီး {tab==='commission'?'မိတ်ဆက်ခ ငွေထုတ်':'ငွေထုတ်'}
          </span>
        </div>
        <CompletedTable
          items={history.data}
          isLoading={history.isLoading}
          isError={history.isError}
          error={history.error}
          retry={history.refetch}
          isFetching={history.isFetching}
          accent="gold"
        />
      </section>
    </div>
  )
}

