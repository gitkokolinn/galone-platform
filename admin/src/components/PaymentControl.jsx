import { useState } from 'react'
import { CreditCard, LoaderCircle } from 'lucide-react'
import { useGetPaymentQuery, useSetPaymentModeMutation } from '../services/adminApi'
import { useToast } from '../lib/useToast'
import ConfirmDialog from './ConfirmDialog'

// Payment service hours. Auto window is 11:30 → 00:30 Myanmar time; a manual
// open/close beats the schedule until the next window boundary (backend rule).
// This switch only affects NEW deposits/withdraws — pending ones can still be
// completed or cancelled, holds stay, nothing auto-cancels. It is independent
// from game hours, the live-area notice and the ticker.
const ACTIONS = {
  open: {
    label: "ယခု ဖွင့်မည်", tone: 'gold',
    title: "ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှုကို ယခု ဖွင့်မလား။",
    body: 'နောက်နေ့ ည ၁၂:၃၀ အထိ သို့မဟုတ် ကိုယ်တိုင် ပြန်ပိတ်သည်အထိ ငွေသွင်း/ငွေထုတ် တောင်းဆိုချက်အသစ်များ လက်ခံပါမည်။',
  },
  closed: {
    label: "ယခု ပိတ်မည်", tone: 'coral',
    title: "ငွေသွင်း/ငွေထုတ် ဝန်ဆောင်မှုကို ယခု ပိတ်မလား။",
    body: 'နောက်နေ့ နေ့လယ် ၁၁:၃၀ သို့မဟုတ် ကိုယ်တိုင် ပြန်ဖွင့်သည်အထိ တောင်းဆိုချက်အသစ် လက်မခံပါ။ လက်ရှိတောင်းဆိုချက်များကိုတော့ ဆက်လက် အတည်ပြု / ပယ်ဖျက်နိုင်ပါသည်။',
  },
  auto: {
    label: "အလိုအလျောက်အချိန်သို့ ပြန်ထားမည်", tone: 'jade',
    title: "အလိုအလျောက်ဝန်ဆောင်မှုအချိန်သို့ ပြန်ထားမလား။",
    body: 'နေ့လယ် ၁၁:၃၀ မှ နောက်နေ့ ည ၁၂:၃၀ အထိ အလိုအလျောက် ဖွင့်ပိတ်ပါမည်။',
  },
}

export default function PaymentControl({ compact = false }) {
  const toast = useToast()
  const { data, isLoading, isError } = useGetPaymentQuery()
  const [setMode, { isLoading: saving }] = useSetPaymentModeMutation()
  const [pending, setPending] = useState(null) // 'open' | 'closed' | 'auto'

  const open = Boolean(data?.open)
  const manual = String(data?.mode || '').toUpperCase() === 'MANUAL'
  const current = !manual ? 'auto' : open ? 'open' : 'closed'
  const message = typeof data?.message === 'string' ? data.message : ''
  const schedule = typeof data?.schedule === 'string' ? data.schedule : ''

  async function confirm() {
    try {
      await setMode(pending).unwrap()
      toast.success("ဝန်ဆောင်မှုအချိန် ပြောင်းပြီးပါပြီ", ACTIONS[pending].label)
    } catch (err) {
      toast.error(err, "ဝန်ဆောင်မှုအချိန် ပြောင်းမရသေးပါ")
      throw err // keeps the dialog open
    }
  }

  const status = (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className={`w-2 h-2 rounded-full shrink-0 ${isLoading ? 'bg-text-faint/40' : open ? 'bg-jade live-dot' : 'bg-coral'}`} />
      <div className="min-w-0">
        <div className="text-[13px] font-medium">
          {isLoading ? "ဝန်ဆောင်မှုအချိန် စစ်ဆေးနေသည်…" : isError ? "ဝန်ဆောင်မှုအခြေအနေ ဖတ်မရသေးပါ" : open ? "ငွေသွင်း/ငွေထုတ် ဖွင့်ထားသည်" : "ငွေသွင်း/ငွေထုတ် ပိတ်ထားသည်"}
          {!isLoading && !isError && (
            <span className="ml-2 text-[11px] font-normal text-text-faint">{manual ? "ကိုယ်တိုင် သတ်မှတ်ထားသည်" : "အချိန်အလိုက် အလိုအလျောက်"}</span>
          )}
        </div>
        {!compact && (message || schedule || data?.myanmar_time) && (
          <div className="text-[12px] text-text-dim mt-0.5">
            {[message, schedule, data?.myanmar_time && `ယခုအချိန်: ${data.myanmar_time}`].filter(Boolean).join(' · ')}
          </div>
        )}
      </div>
    </div>
  )

  const buttons = (
    <div className="payment-actions flex items-center gap-0.5 bg-panel-raised border border-line rounded-lg p-1">
      {Object.entries(ACTIONS).map(([key, a]) => (
        <button
          key={key}
          disabled={saving || current === key || isLoading}
          onClick={() => setPending(key)}
          className={`px-3 py-1.5 rounded-md text-[12px] transition-colors disabled:cursor-default ${
            current === key ? 'bg-panel text-text' : 'text-text-dim hover:text-text disabled:opacity-40'
          }`}
        >
          {saving && pending === key ? <LoaderCircle size={12} className="animate-spin" /> : a.label}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <div className={`rounded-xl border border-line bg-panel flex items-center gap-4 flex-wrap ${compact ? 'px-4 py-3' : 'p-5'}`}>
        <CreditCard size={compact ? 15 : 18} className="text-text-faint shrink-0" />
        <div className="flex-1 min-w-0">{status}</div>
        {buttons}
      </div>
      {pending && (
        <ConfirmDialog
          title={ACTIONS[pending].title}
          body={ACTIONS[pending].body}
          confirmLabel={ACTIONS[pending].label}
          tone={ACTIONS[pending].tone}
          onConfirm={confirm}
          onClose={() => setPending(null)}
        />
      )}
    </>
  )
}

