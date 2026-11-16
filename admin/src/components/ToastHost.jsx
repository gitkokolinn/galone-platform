import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { CheckCircle2, AlertTriangle, Info, BellRing, X } from 'lucide-react'
import { selectToasts, toastDismissed } from '../features/toast/toastSlice'

const KIND = {
  success: { icon: CheckCircle2, text: 'text-jade', ring: 'border-jade/30' },
  error: { icon: AlertTriangle, text: 'text-coral', ring: 'border-coral/30' },
  alert: { icon: BellRing, text: 'text-gold', ring: 'border-gold/40' },
  info: { icon: Info, text: 'text-text-dim', ring: 'border-line' },
}

export default function ToastHost() {
  const toasts = useSelector(selectToasts)
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)]" aria-live="polite">
      {toasts.map(t => <Toast key={t.id} toast={t} />)}
    </div>
  )
}

function Toast({ toast }) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const k = KIND[toast.kind] || KIND.info
  const Icon = k.icon

  useEffect(() => {
    // errors stay a little longer so they can actually be read
    const ms = toast.kind === 'error' ? 7000 : 4500
    const timer = setTimeout(() => dispatch(toastDismissed(toast.id)), ms)
    return () => clearTimeout(timer)
  }, [toast.id, toast.kind, dispatch])

  function open() {
    if (!toast.to) return
    navigate(toast.to)
    dispatch(toastDismissed(toast.id))
  }

  return (
    <div
      className={`toast-in flex items-start gap-3 rounded-xl border bg-panel-raised px-4 py-3 shadow-lg shadow-black/30 ${k.ring} ${toast.to ? 'cursor-pointer hover:bg-panel' : ''}`}
      onClick={open}
      role="status"
    >
      <Icon size={16} className={`${k.text} mt-0.5 shrink-0`} />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{toast.title}</div>
        {toast.body && <div className="text-[12px] text-text-dim mt-0.5 break-words">{toast.body}</div>}
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); dispatch(toastDismissed(toast.id)) }}
        className="text-text-faint hover:text-text shrink-0"
        aria-label="အသိပေးချက် ပိတ်ရန်"
      >
        <X size={14} />
      </button>
    </div>
  )
}

