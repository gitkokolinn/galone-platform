import { useState } from 'react'
import { LoaderCircle, Eye, Send, Pencil, Trash2, Ban, Power, Copy } from 'lucide-react'
import {
  useGetTickersQuery, useCreateTickerMutation, useUpdateTickerMutation, useDeleteTickerMutation,
  useTickerActionMutation, usePreviewTickerMutation,
} from '../services/adminApi'
import { mmtTime, mmtInput } from '../lib/format'
import { pair, hasPlaceholder, PLACEHOLDER_HINT } from '../lib/announce'
import { useToast } from '../lib/useToast'
import StatusPill from './StatusPill'
import ConfirmDialog from './ConfirmDialog'

const EMPTY = { text_my: '', text_zh: '', reopening_at: '', start_at: '', end_at: '', when: 'now' }
const inputCls = 'w-full px-3 rounded-lg bg-panel-raised border border-line text-[13px] focus:outline-none focus:border-gold-dim'

const WHEN = [
  ['now', "ယခု လွှင့်တင်မည်"],
  ['schedule', "အချိန်သတ်မှတ်မည်"],
  ['draft', "မူကြမ်းအဖြစ် သိမ်းမည်"],
]

export default function TickerPanel() {
  const toast = useToast()
  const { data, isLoading, isError, error } = useGetTickersQuery()
  const [create, { isLoading: creating }] = useCreateTickerMutation()
  const [update, { isLoading: updating }] = useUpdateTickerMutation()
  const [remove] = useDeleteTickerMutation()
  const [act] = useTickerActionMutation()
  const [previewReq, { isLoading: previewing }] = usePreviewTickerMutation()

  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [preview, setPreview] = useState(null)
  const [confirm, setConfirm] = useState(null) // { item, action }

  const items = data?.items ?? data?.list ?? data?.tickers ?? data?.data ?? []
  const presets = data?.presets ?? []
  const set = (k) => (e) => { setForm(f => ({ ...f, [k]: e.target.value })); setPreview(null) }

  const allText = `${form.text_my} ${form.text_zh}`
  const problem =
    !form.text_my.trim() || !form.text_zh.trim()
      ? "ကစားသူထံ ပြမည့်စာသားများကို အပြည့်အစုံ ဖြည့်ပေးပါ။"
      : hasPlaceholder(allText) && !form.reopening_at
        ? "စာသားထဲတွင် ရက်စွဲ/အချိန်ဖြည့်ရန် နေရာပါရှိပါသည်။ ပြန်ဖွင့်ချိန်ကို ရွေးပေးပါ။"
        : form.when === 'schedule' && !form.start_at
          ? "ပြေးစာတန်း စတင်မည့်အချိန် ရွေးပါ။"
          : form.start_at && form.end_at && form.end_at <= form.start_at
            ? "ဆုံးချိန်သည် စတင်ချိန်ထက် နောက်ကျရပါမည်။"
            : null

  const body = () => ({
    text_my: form.text_my.trim(), text_zh: form.text_zh.trim(),
    reopening_at: mmtInput(form.reopening_at),
    start_at: form.when === 'schedule' ? mmtInput(form.start_at) : undefined,
    end_at: mmtInput(form.end_at),
    publish_now: form.when === 'now',
    enabled: true,
  })

  function reset() { setForm(EMPTY); setEditingId(null); setPreview(null) }

  function loadInto(item, asEdit) {
    const t = pair(item, 'text')
    setForm({ ...EMPTY, text_my: t.my, text_zh: t.zh, when: asEdit && item.status === 'scheduled' ? 'schedule' : 'draft' })
    setEditingId(asEdit ? item.id : null)
    setPreview(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function runPreview() {
    try {
      const res = await previewReq(body()).unwrap()
      const v = res?.preview ?? res
      setPreview(pair(v, 'text'))
    } catch (err) { toast.error(err, "ကြိုတင်ကြည့်ရှုမှုပုံစံ မရသေးပါ") }
  }

  async function save() {
    try {
      if (editingId != null) {
        await update({ id: editingId, ...body() }).unwrap()
        toast.success("ပြေးစာတန်း ပြင်ဆင်ပြီးပါပြီ")
      } else {
        await create(body()).unwrap()
        toast.success(form.when === 'now' ? "ပြေးစာတန်း လွှင့်တင်ပြီးပါပြီ" : form.when === 'schedule' ? "ပြေးစာတန်း အချိန်သတ်မှတ်ပြီးပါပြီ" : "မူကြမ်း သိမ်းပြီးပါပြီ")
      }
      reset()
    } catch (err) { toast.error(err, "ပြေးစာတန်း သိမ်းမရသေးပါ") }
  }

  async function runConfirmed() {
    const { item, action } = confirm
    try {
      if (action === 'delete') await remove(item.id).unwrap()
      else await act({ id: item.id, action }).unwrap()
      toast.success({ publish: "ပြေးစာတန်း လွှင့်တင်ပြီးပါပြီ", cancel: "ပြေးစာတန်း ပယ်ဖျက်ပြီးပါပြီ", enable: "ပြေးစာတန်း ဖွင့်ပြီးပါပြီ", disable: "ပြေးစာတန်း ရပ်ထားပြီးပါပြီ", delete: "ပြေးစာတန်း ဖယ်ရှားပြီးပါပြီ" }[action])
    } catch (err) { toast.error(err, "ဆောင်ရွက်မရသေးပါ"); throw err }
  }

  const CONFIRM_TEXT = {
    publish: ["ဒီပြေးစာတန်းကို ယခု လွှင့်တင်မလား။", "လက်ရှိပြေးစာတန်းကို အစားထိုးပြီး မှတ်တမ်းထဲသို့ ရွှေ့ပါမည်။ ယခင်ကြိုတင်စီစဉ်ထားသော စာတန်းများကို ပယ်ဖျက်ပါမည်။", 'Publish', 'gold'],
    cancel: ["ဒီပြေးစာတန်းကို ပယ်ဖျက်မလား။", "ကစားသူများထံ ပြသမှု ချက်ချင်းရပ်ပါမည်။", "ပြေးစာတန်း ပယ်ဖျက်မည်", 'coral'],
    enable: ["ဒီပြေးစာတန်းကို ဖွင့်မလား။", '', 'Enable', 'jade'],
    disable: ["ဒီပြေးစာတန်းကို ရပ်ထားမလား။", "ပြန်ဖွင့်မှသာ ကစားသူများ မြင်ရပါမည်။", 'Disable', 'coral'],
    delete: ["ဒီပြေးစာတန်းကို ဖယ်ရှားမလား။", "ဖယ်ရှားပြီးလျှင် ပြန်ယူမရပါ။", 'Delete', 'coral'],
  }

  const saving = creating || updating

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-line bg-panel p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display font-semibold text-[16px] mr-2">{editingId != null ? `Edit ticker #${editingId}` : "ပြေးစာတန်းသစ်"}</h3>
          {presets.map((p, i) => (
            <button
              key={p.id ?? i}
              onClick={() => { const t = pair(p, 'text'); setForm(f => ({ ...f, text_my: t.my, text_zh: t.zh })); setPreview(null) }}
              className="text-[11.5px] px-2.5 py-1 rounded-full bg-panel-raised border border-line text-text-dim hover:text-gold transition-colors"
            >
              {p.name || p.label || pair(p, 'text').my.slice(0, 28) || `ပုံစံ ${i + 1}`}
            </button>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            မြန်မာစာသား
            <textarea value={form.text_my} onChange={set('text_my')} rows={2} className={`${inputCls} py-2 resize-y`} />
          </label>
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            တရုတ်ဘာသာ ကစားသူများအတွက် စာသား
            <textarea value={form.text_zh} onChange={set('text_zh')} rows={2} className={`${inputCls} py-2 resize-y`} />
          </label>
        </div>
        <p className="text-[11.5px] text-text-faint">
          ပြန်ဖွင့်ချိန်အလိုက် အလိုအလျောက် ဖြည့်ပေးမည့်နေရာများ: <span className="font-mono">{PLACEHOLDER_HINT}</span>
        </p>

        <div className="flex items-center gap-0.5 bg-panel-raised border border-line rounded-lg p-1 w-fit">
          {WHEN.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setForm(f => ({ ...f, when: k }))}
              className={`px-3 py-1.5 rounded-md text-[12px] transition-colors ${form.when === k ? 'bg-panel text-text' : 'text-text-dim hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            ပြန်ဖွင့်ချိန် (မြန်မာစံတော်ချိန်)
            <input type="datetime-local" value={form.reopening_at} onChange={set('reopening_at')} className={`${inputCls} h-9`} />
          </label>
          {form.when === 'schedule' && (
            <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
              စတင်ချိန် (မြန်မာစံတော်ချိန်)
              <input type="datetime-local" value={form.start_at} onChange={set('start_at')} className={`${inputCls} h-9`} />
            </label>
          )}
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            ဆုံးချိန် (မြန်မာစံတော်ချိန်၊ မဖြည့်လည်းရပါသည်)
            <input type="datetime-local" value={form.end_at} onChange={set('end_at')} className={`${inputCls} h-9`} />
          </label>
        </div>

        {preview && (
          <div className="rounded-lg border border-gold/25 bg-gold/5 p-4 grid md:grid-cols-2 gap-3 text-[12.5px]">
            <div><div className="text-[10.5px] text-text-faint mb-1">မြန်မာဘာသာ ကစားသူမြင်ရမည့်ပုံစံ</div>{preview.my}</div>
            <div><div className="text-[10.5px] text-text-faint mb-1">တရုတ်ဘာသာ ကစားသူမြင်ရမည့်ပုံစံ</div>{preview.zh}</div>
          </div>
        )}
        {problem && <p className="text-[12px] text-coral">{problem}</p>}

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={runPreview}
            disabled={Boolean(problem) || previewing}
            className="flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-line text-[12.5px] text-text-dim hover:text-text disabled:opacity-40 transition-colors"
          >
            {previewing ? <LoaderCircle size={13} className="animate-spin" /> : <Eye size={13} />} ကြိုတင်ကြည့်မည်
          </button>
          <button
            onClick={save}
            disabled={Boolean(problem) || saving}
            className="flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-gold text-ink text-[12.5px] font-medium hover:bg-gold/90 disabled:opacity-40 transition-colors"
          >
            {saving ? <LoaderCircle size={13} className="animate-spin" /> : <Send size={13} />}
            {editingId != null ? "ပြောင်းလဲမှု သိမ်းမည်" : form.when === 'now' ? "လွှင့်တင်မည်" : form.when === 'schedule' ? 'Schedule' : "မူကြမ်း သိမ်းမည်"}
          </button>
          {editingId != null && (
            <button onClick={reset} className="px-3 h-9 text-[12.5px] text-text-dim hover:text-text transition-colors">ပမာဏပြင်ဆင်မှု ပယ်ဖျက်မည်</button>
          )}
        </div>
      </div>

      {/* list */}
      {isLoading && <div className="skeleton h-28" />}
      {isError && (
        <div className="rounded-xl border border-coral/25 bg-coral/5 p-8 text-center text-[13px] text-coral">
          {error?.data?.detail || "ပြေးစာတန်းများ ဖတ်မရသေးပါ"}
        </div>
      )}
      {!isLoading && !isError && (
        <div className="rounded-xl border border-line bg-panel overflow-hidden">
          {items.length === 0 && <div className="p-10 text-center text-[12.5px] text-text-faint">ပြေးစာတန်း မရှိသေးပါ</div>}
          {items.map(item => {
            const t = pair(item, 'text')
            const live = item.status === 'active'
            const open = ['draft', 'scheduled', 'active'].includes(item.status)
            return (
              <div key={item.id} className={`px-5 py-4 border-b border-line last:border-0 flex items-start gap-4 ${live ? 'bg-jade/5' : ''}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <StatusPill status={item.status} />
                    {item.enabled === false && <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-text-faint/15 text-text-faint">ပိတ်ထား</span>}
                    <span className="text-[11px] text-text-faint font-mono">#{item.id}</span>
                  </div>
                  <div className="text-[13px] truncate">{t.my}</div>
                  <div className="text-[12.5px] text-text-dim truncate">{t.zh}</div>
                  <div className="text-[11px] text-text-faint mt-1.5">
                    {item.start_at ? `from ${mmtTime(item.start_at)}` : "စတင်ချိန် မရှိပါ"}
                    {item.end_at ? ` · until ${mmtTime(item.end_at)}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end max-w-[320px]">
                  {(item.status === 'draft' || item.status === 'scheduled') && (
                    <Btn icon={Send} tone="gold" onClick={() => setConfirm({ item, action: 'publish' })}>ယခု လွှင့်တင်မည်</Btn>
                  )}
                  {(item.status === 'draft' || item.status === 'scheduled') && (
                    <Btn icon={Pencil} onClick={() => loadInto(item, true)}>ပြင်မည်</Btn>
                  )}
                  {(item.status === 'scheduled' || live) && (
                    <Btn icon={Ban} tone="coral" onClick={() => setConfirm({ item, action: 'cancel' })}>မလုပ်တော့ပါ</Btn>
                  )}
                  {open && (
                    <Btn icon={Power} onClick={() => setConfirm({ item, action: item.enabled === false ? 'enable' : 'disable' })}>
                      {item.enabled === false ? 'Enable' : 'Disable'}
                    </Btn>
                  )}
                  {!open && <Btn icon={Copy} onClick={() => loadInto(item, false)}>ပြန်သုံးမည်</Btn>}
                  {!live && <Btn icon={Trash2} tone="coral" onClick={() => setConfirm({ item, action: 'delete' })}>ဖယ်ရှားမည်</Btn>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={CONFIRM_TEXT[confirm.action][0]}
          body={CONFIRM_TEXT[confirm.action][1]}
          confirmLabel={CONFIRM_TEXT[confirm.action][2]}
          tone={CONFIRM_TEXT[confirm.action][3]}
          onConfirm={runConfirmed}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  )
}

function Btn({ icon: Icon, tone, onClick, children }) {
  const cls = tone === 'gold' ? 'bg-gold/15 text-gold hover:bg-gold/25'
    : tone === 'coral' ? 'bg-coral/10 text-coral hover:bg-coral/20'
    : 'border border-line text-text-dim hover:text-text'
  return (
    <button onClick={onClick} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11.5px] transition-colors ${cls}`}>
      <Icon size={11} /> {children}
    </button>
  )
}

