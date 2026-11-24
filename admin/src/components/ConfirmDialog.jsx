import { useEffect, useState, useRef, useId } from 'react'
import { LoaderCircle } from 'lucide-react'

// Replaces window.confirm / window.prompt. `withReason` adds an optional
// free-text field whose value is passed to onConfirm.
export default function ConfirmDialog({
  title, body, confirmLabel = 'အတည်ပြုမည်', cancelLabel = 'မလုပ်တော့ပါ',
  tone = 'coral', withReason = false, reasonLabel = "အကြောင်းအရင်း (မဖြည့်လည်းရပါသည်)", reasonRequired = false,
  onConfirm, onClose,reasonValue,reasonReadOnly=false,reasonMaxLength,
}) {
  const dialog=useRef(null),inFlight=useRef(false),titleId=useId();
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(()=>{dialog.current?.showModal()},[])

  const missingReason = withReason && reasonRequired && !reason.trim()

  async function run() {
    if (missingReason||inFlight.current) return
    inFlight.current=true
    setBusy(true)
    try {
      await onConfirm(reason.trim() || null)
      onClose()
    } catch {
      inFlight.current=false
      setBusy(false) // the caller already surfaced the error; keep the dialog open
    }
  }

  const btn = tone === 'jade' ? 'bg-jade text-ink hover:bg-jade/90'
    : tone === 'gold' ? 'bg-gold text-ink hover:bg-gold/90'
    : 'bg-coral text-text hover:bg-coral/90'

  return (
    <dialog ref={dialog} className="admin-confirm-dialog" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-sm rounded-xl bg-panel border border-line p-5 modal-in">
        <h3 id={titleId} className="font-display font-semibold text-[17px]">{title}</h3>
        {body && <p className="text-[12.5px] text-text-dim mt-1.5">{body}</p>}
        {withReason && (
          <div className="mt-4">
            <label htmlFor={titleId+'-reason'} className="text-[11.5px] text-text-dim block mb-1">{reasonLabel}</label>
            <input
              id={titleId+'-reason'}
              autoFocus
              value={reasonValue??reason}
              disabled={busy||reasonReadOnly}
              maxLength={reasonMaxLength}
              onChange={e => setReason(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') run() }}
              className="w-full h-9 px-3 rounded-lg bg-panel-raised border border-line text-[13px] focus:outline-none focus:border-gold-dim"
            />
          </div>
        )}
        <div className="flex gap-2 mt-5">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 h-9 rounded-lg border border-line text-[12.5px] text-text-dim hover:text-text disabled:opacity-40 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={run}
            disabled={busy || missingReason}
            className={`flex-1 h-9 rounded-lg text-[12.5px] font-medium disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5 ${btn}`}
          >
            {busy && <LoaderCircle size={13} className="animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

