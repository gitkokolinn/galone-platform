import {RefreshCw} from 'lucide-react'
import { useState } from 'react'
import RequestQueue from '../components/RequestQueue'
import CompletedTable from '../components/CompletedTable'
import Pagination from '../components/Pagination'
import PaymentControl from '../components/PaymentControl'
import QueryError from '../components/QueryError'
import {
  useGetRechargeQuery, useApproveRechargeMutation, useRejectRechargeMutation,
  useGetSuccessRechargesQuery, useGetDashboardQuery, useSupervisorApproveRechargeMutation,
} from '../services/adminApi'
import { mmk } from '../lib/format'
import { useI18n } from '../lib/i18n.jsx'

const PAGE_SIZE = 6

export default function RechargeRequests() {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const { data, error, isLoading, isFetching, refetch } = useGetRechargeQuery({page,limit:PAGE_SIZE,status:'pending'},{pollingInterval:10000,skipPollingIfUnfocused:true})
  const { data: dash, refetch:refreshDashboard } = useGetDashboardQuery() // cached/shared with Dashboard page — gives the full pending total, not just this page
  const completed = useGetSuccessRechargesQuery()
  const [approveRecharge] = useApproveRechargeMutation()
  const [rejectRecharge] = useRejectRechargeMutation()
  const [supervisorApprove] = useSupervisorApproveRechargeMutation()

  const items = data?.data || []

  return (
    <div className="flex flex-col gap-8 owner-finance-screen">
      <PaymentControl compact />

      <div className="owner-finance-toolbar"><p>ငွေလွှဲမှတ်တမ်း၊ လက်ခံအကောင့်နှင့် ပမာဏကို စစ်ဆေးပြီး ဆောင်ရွက်ပါ။</p><button type="button" disabled={isFetching} onClick={()=>{void refetch();void completed.refetch();void refreshDashboard()}}><RefreshCw size={15}/>စာရင်းပြန်ဖတ်ရန်</button></div>
      {/* pending queue — the actionable part */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-4 text-[12.5px] text-text-dim">
          <span><span className="tnum font-medium text-text">{data?.total ?? '—'}</span> {t('pending')}</span>
          <span className="w-px h-3 bg-line" />
          <span>{t('total')} <span className="tnum font-medium text-jade">{dash?.pending_recharge?.amount==null?'—':mmk(dash.pending_recharge.amount)}</span></span>
        </div>
        {error ? <QueryError error={error} retry={refetch} busy={isFetching} /> : isLoading ? (
          <div className="rounded-xl border border-line bg-panel p-12 text-center text-text-faint text-[13px]">ဖတ်နေသည်…</div>
        ) : (
          <RequestQueue
            items={items}
            accent="jade"
            kind="recharge"
            onApprove={(id) => approveRecharge(id).unwrap()}
            onReject={(id, reason) => rejectRecharge({ id, reason }).unwrap()}
            onSupervisor={(id, deny) => supervisorApprove({ id, deny }).unwrap()}
          />
        )}
        <Pagination page={page} totalPages={data?.total_pages || 1} onChange={setPage} />
      </section>

      {/* completed history — read-only */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline gap-3">
          <h3 className="font-display font-semibold text-[16px]">လတ်တလောပြီးဆုံးမှု</h3>
          <span className="text-[12px] text-text-faint">
            နောက်ဆုံး {completed.data?.length ?? 50} အတည်ပြုပြီး ငွေသွင်း
          </span>
        </div>
        <CompletedTable
          items={completed.data}
          isLoading={completed.isLoading}
          isError={completed.isError}
          error={completed.error}
          retry={completed.refetch}
          isFetching={completed.isFetching}
          accent="jade"
        />
      </section>
    </div>
  )
}

