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

  const { data: dash } = useGetDashboardQuery()

  const regular = useGetWithdrawQuery({ page, limit: PAGE_SIZE, status: 'pending' }, { skip: tab !== 'regular' })
  const commission = useGetCommissionWithdrawQuery({ page, limit: PAGE_SIZE, status: 'pending' }, { skip: tab !== 'commission' })
  const completed = useGetSuccessWithdrawsQuery()

  const [approveWithdraw] = useApproveWithdrawMutation()
  const [rejectWithdraw] = useRejectWithdrawMutation()
  const [approveCommission] = useApproveCommissionWithdrawMutation()
  const [rejectCommission] = useRejectCommissionWithdrawMutation()

  const active = tab === 'regular' ? regular : commission
  const items = active.data?.data || []

  function switchTab(t2) { setTab(t2); setPage(1) }

  return (
    <div className="flex flex-col gap-8">
      <PaymentControl compact />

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
              ကော်မရှင်
            </button>
          </div>
          <div className="flex items-center gap-4 text-[12.5px] text-text-dim">
            <span><span className="tnum font-medium text-text">{active.data?.total ?? 0}</span> {t('pending')}</span>
            {tab === 'regular' && (
              <>
                <span className="w-px h-3 bg-line" />
                <span>{t('total')} <span className="tnum font-medium text-gold">{mmk(dash?.pending_withdraw?.amount ?? 0)}</span></span>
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
            onApprove={(id) => (tab === 'regular' ? approveWithdraw(id) : approveCommission(id)).unwrap()}
            onReject={(id, reason) => (tab === 'regular' ? rejectWithdraw({ id, reason }) : rejectCommission({ id, reason })).unwrap()}
          />
        )}

        <Pagination page={page} totalPages={active.data?.total_pages || 1} onChange={setPage} />
      </section>

      {/* completed history — read-only.
          Covers regular withdrawals only; the backend has no equivalent
          endpoint for completed commission withdrawals yet. */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline gap-3">
          <h3 className="font-display font-semibold text-[16px]">လတ်တလောပြီးဆုံးမှု</h3>
          <span className="text-[12px] text-text-faint">
            နောက်ဆုံး {completed.data?.length ?? 50} အတည်ပြုပြီး ငွေထုတ်
          </span>
        </div>
        <CompletedTable
          items={completed.data}
          isLoading={completed.isLoading}
          isError={completed.isError}
          error={completed.error}
          retry={completed.refetch}
          isFetching={completed.isFetching}
          accent="gold"
        />
      </section>
    </div>
  )
}

