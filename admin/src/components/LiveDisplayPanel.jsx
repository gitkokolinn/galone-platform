import { useState } from 'react'
import { LoaderCircle, Eye, Send, RotateCcw, Timer , Video as Youtube, Megaphone } from 'lucide-react'
import {
  useGetLiveDisplayQuery, usePreviewLiveDisplayMutation, usePublishLiveDisplayMutation,
  useRestoreLiveDisplayMutation, useCancelAutoRestoreMutation,
} from '../services/adminApi'
import { mmtTime, mmtInput } from '../lib/format'
import { pair, hasPlaceholder, PLACEHOLDER_HINT } from '../lib/announce'
import { useToast } from '../lib/useToast'
import ConfirmDialog from './ConfirmDialog'

const EMPTY = { title_my: '', title_zh: '', message_my: '', message_zh: '', reopening_at: '', auto_restore_at: '' }

const inputCls = 'w-full px-3 rounded-lg bg-panel-raised border border-line text-[13px] focus:outline-none focus:border-gold-dim'

export default function LiveDisplayPanel() {
  const toast = useToast()
  const { data, isLoading, isError, error } = useGetLiveDisplayQuery()
  const [previewReq, { isLoading: previewing }] = usePreviewLiveDisplayMutation()
  const [publish] = usePublishLiveDisplayMutation()
  const [restore] = useRestoreLiveDisplayMutation()
  const [cancelAuto] = useCancelAutoRestoreMutation()

  const [form, setForm] = useState(EMPTY)
  const [preview, setPreview] = useState(null)
  const [dialog, setDialog] = useState(null) // 'publish' | 'restore' | 'cancel-auto'

  // GET may return { current, presets, history } or the live-display object itself
  const cur = data?.current ?? data ?? {}
  const presets = data?.presets ?? []
  const history = data?.history ?? []
  const announcement = cur.announcement
  const isCustom = cur.mode === 'custom' && announcement
  const set = (k) => (e) => { setForm(f => ({ ...f, [k]: e.target.value })); setPreview(null) }

  const allText = [form.title_my, form.title_zh, form.message_my, form.message_zh].join(' ')
  const problem =
    !form.title_my.trim() || !form.title_zh.trim() || !form.message_my.trim() || !form.message_zh.trim()
      ? "ကစားသူထံ ပြမည့်ခေါင်းစဉ်နှင့် စာသားများကို အပြည့်အစုံ ဖြည့်ပေးပါ။"
      : hasPlaceholder(allText) && !form.reopening_at
        ? "စာသားထဲတွင် ရက်စွဲ/အချိန်ဖြည့်ရန် နေရာပါရှိပါသည်။ ပြန်ဖွင့်ချိန်ကို ရွေးပေးပါ။"
        : form.auto_restore_at && form.reopening_at && form.auto_restore_at < form.reopening_at
          ? "ပြန်ဖွင့်မည့်အချိန်ထက် စောနေပါသည်။ အချိန်ပြန်ရွေးပေးပါ။"
          : null

  const body = () => ({
    title_my: form.title_my.trim(), title_zh: form.title_zh.trim(),
    message_my: form.message_my.trim(), message_zh: form.message_zh.trim(),
    reopening_at: mmtInput(form.reopening_at),
    auto_restore_at: mmtInput(form.auto_restore_at),
  })

  function loadPreset(p) {
    const t = pair(p, 'title'), m = pair(p, 'message')
    setForm(f => ({ ...f, title_my: t.my, title_zh: t.zh, message_my: m.my, message_zh: m.zh }))
    setPreview(null)
  }

  async function runPreview() {
    try {
      const res = await previewReq(body()).unwrap()
      const v = res?.preview ?? res
      setPreview({ title: pair(v, 'title'), message: pair(v, 'message') })
    } catch (err) {
      toast.error(err, "ကြိုတင်ကြည့်ရှုမှုပုံစံ မရသေးပါ")
    }
  }

  async function doPublish() {
    try {
      await publish(body()).unwrap()
      toast.success("တိုက်ရိုက်နေရာ ပြောင်းပြီးပါပြီ", "ကစားသူများ ကြေညာချက်ကို မြင်ရပါပြီ")
      setForm(EMPTY); setPreview(null)
    } catch (err) { toast.error(err, "လွှင့်တင်မရသေးပါ"); throw err }
  }
  async function doRestore() {
    try { await restore().unwrap(); toast.success("တိုက်ရိုက်ဗီဒီယို ပြန်ဖွင့်ပြီးပါပြီ") }
    catch (err) { toast.error(err, "ဗီဒီယို ပြန်ဖွင့်မရသေးပါ"); throw err }
  }
  async function doCancelAuto() {
    try { await cancelAuto().unwrap(); toast.success("အလိုအလျောက်ပြန်ဖွင့်မှု ပယ်ဖျက်ပြီးပါပြီ") }
    catch (err) { toast.error(err, "အလိုအလျောက်ပြန်ဖွင့်မှု ပယ်ဖျက်မရသေးပါ"); throw err }
  }

  if (isLoading) return <div className="skeleton h-40" />
  if (isError) {
    return (
      <div className="rounded-xl border border-coral/25 bg-coral/5 p-8 text-center text-[13px] text-coral">
        {error?.data?.detail || "တိုက်ရိုက်နေရာ သတ်မှတ်ချက် ဖတ်မရသေးပါ"}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* what players see right now */}
      <div className="rounded-xl border border-line bg-panel p-5 flex items-start gap-4 flex-wrap">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isCustom ? 'bg-gold/15' : 'bg-jade/15'}`}>
          {isCustom ? <Megaphone size={16} className="text-gold" /> : <Youtube size={16} className="text-jade" />}
        </div>
        <div className="flex-1 min-w-[220px]">
          <div className="text-[13px] font-medium">
            {isCustom ? "ကြေညာချက် ပြသနေသည်" : "တိုက်ရိုက်ဗီဒီယို ပြသနေသည်"}
          </div>
          {isCustom ? (
            <div className="mt-1.5 text-[12.5px] text-text-dim">
              <div className="font-medium text-text">{pair(announcement, 'title').my}</div>
              <div>{pair(announcement, 'message').my}</div>
              {announcement.reopening_at_mmt && (
                <div className="mt-1 text-text-faint">ပြန်ဖွင့်ချိန်: {announcement.reopening_at_mmt}</div>
              )}
            </div>
          ) : (
            <p className="text-[12px] text-text-faint mt-1">
              {cur.live_ended
                ? (cur.live_ended_text || 'The live stream is stopped — players see the “live stopped” text in the player area.')
                : "ကစားသူများ မူလတိုက်ရိုက်ဗီဒီယိုကို မြင်ရပါမည်။"}
            </p>
          )}
          {isCustom && cur.auto_restore_at && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-gold">
              <Timer size={12} /> ဗီဒီယို အလိုအလျောက်ပြန်ဖွင့်မည့်အချိန် {mmtTime(cur.auto_restore_at)}
              <span className="text-text-faint">(အမှန်တကယ် တိုက်ရိုက်လွှင့်နေမှသာ)</span>
            </div>
          )}
        </div>
        {isCustom && (
          <div className="flex gap-2">
            {cur.auto_restore_at && (
              <button
                onClick={() => setDialog('cancel-auto')}
                className="px-3 py-1.5 rounded-md border border-line text-text-dim text-[12px] hover:text-text transition-colors"
              >
                အလိုအလျောက်ပြန်ဖွင့်မှု ပယ်ဖျက်မည်
              </button>
            )}
            <button
              onClick={() => setDialog('restore')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-jade/15 text-jade text-[12px] hover:bg-jade/25 transition-colors"
            >
              <RotateCcw size={12} /> ဗီဒီယို ပြန်ဖွင့်မည်
            </button>
          </div>
        )}
      </div>

      {/* composer */}
      <div className="rounded-xl border border-line bg-panel p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display font-semibold text-[16px] mr-2">ကြေညာချက်သစ်</h3>
          {presets.map((p, i) => (
            <button
              key={p.id ?? i}
              onClick={() => loadPreset(p)}
              className="text-[11.5px] px-2.5 py-1 rounded-full bg-panel-raised border border-line text-text-dim hover:text-gold transition-colors"
            >
              {p.name || p.label || pair(p, 'title').my || `ပုံစံ ${i + 1}`}
            </button>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <Lang label="မြန်မာဘာသာ ကစားသူများအတွက်">
            <input value={form.title_my} onChange={set('title_my')} placeholder="ခေါင်းစဉ်" className={`${inputCls} h-9`} />
            <textarea value={form.message_my} onChange={set('message_my')} placeholder="စာသား" rows={4} className={`${inputCls} py-2 resize-y`} />
          </Lang>
          <Lang label="တရုတ်ဘာသာ ကစားသူများအတွက်">
            <input value={form.title_zh} onChange={set('title_zh')} placeholder="ကစားသူမြင်ရမည့် ခေါင်းစဉ်" className={`${inputCls} h-9`} />
            <textarea value={form.message_zh} onChange={set('message_zh')} placeholder="ကစားသူမြင်ရမည့် စာသား" rows={4} className={`${inputCls} py-2 resize-y`} />
          </Lang>
        </div>

        <p className="text-[11.5px] text-text-faint">
          ပြန်ဖွင့်ချိန်အလိုက် အလိုအလျောက် ဖြည့်ပေးမည့်နေရာများ: <span className="font-mono">{PLACEHOLDER_HINT}</span>
        </p>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            ပြန်ဖွင့်ချိန် (မြန်မာစံတော်ချိန်)
            <input type="datetime-local" value={form.reopening_at} onChange={set('reopening_at')} className={`${inputCls} h-9`} />
          </label>
          <label className="text-[11.5px] text-text-dim flex flex-col gap-1">
            ဗီဒီယို အလိုအလျောက်ပြန်ဖွင့်ချိန် (မြန်မာစံတော်ချိန်၊ မဖြည့်လည်းရပါသည်)
            <input type="datetime-local" value={form.auto_restore_at} onChange={set('auto_restore_at')} className={`${inputCls} h-9`} />
          </label>
        </div>

        {preview && (
          <div className="grid md:grid-cols-2 gap-3">
            {[['မြန်မာဘာသာ', 'my'], ['တရုတ်ဘာသာ', 'zh']].map(([label, k]) => (
              <div key={k} className="rounded-lg border border-gold/25 bg-gold/5 p-4">
                <div className="text-[10.5px] text-text-faint mb-1">{label} ကြိုတင်ကြည့်မည်</div>
                <div className="font-medium text-[13.5px]">{preview.title[k]}</div>
                <div className="text-[12.5px] text-text-dim mt-1 whitespace-pre-wrap">{preview.message[k]}</div>
              </div>
            ))}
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
            onClick={() => setDialog('publish')}
            disabled={Boolean(problem)}
            className="flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-gold text-ink text-[12.5px] font-medium hover:bg-gold/90 disabled:opacity-40 transition-colors"
          >
            <Send size={13} /> လွှင့်တင်မည်
          </button>
          <span className="text-[11.5px] text-text-faint">ကြေညာချက်လွှင့်တင်ခြင်းက ပွဲ သို့မဟုတ် ငွေသွင်း/ငွေထုတ်ကို ဖွင့်/ပိတ် မလုပ်ပါ။</span>
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-line bg-panel overflow-hidden">
          <div className="px-5 py-3 text-[12px] text-text-faint border-b border-line">လတ်တလောကြေညာချက်များ</div>
          {history.slice(0, 8).map((h, i) => {
            const t = pair(h, 'title'), m = pair(h, 'message')
            return (
              <div key={h.id ?? i} className="px-5 py-3 border-b border-line last:border-0 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium truncate">{t.my || t.zh}</div>
                  <div className="text-[12px] text-text-dim truncate">{m.my || m.zh}</div>
                </div>
                <span className="text-[11px] text-text-faint shrink-0">{mmtTime(h.published_at || h.created_at)}</span>
                <button
                  onClick={() => loadPreset(h)}
                  className="text-[11.5px] text-text-dim hover:text-gold transition-colors shrink-0"
                >
                  ပြန်သုံးမည်
                </button>
              </div>
            )
          })}
        </div>
      )}

      {dialog === 'publish' && (
        <ConfirmDialog
          title="ဒီကြေညာချက်ကို လွှင့်တင်မလား။"
          body="ကစားသူအားလုံး၏ ဗီဒီယိုနေရာတွင် ချက်ချင်းပြသပါမည်။"
          confirmLabel="လွှင့်တင်မည်" tone="gold"
          onConfirm={doPublish} onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'restore' && (
        <ConfirmDialog
          title="တိုက်ရိုက်ဗီဒီယိုကို ပြန်ဖွင့်မလား။"
          body="ကြေညာချက်နှင့် ကြိုတင်သတ်မှတ်ထားသော ပြန်ဖွင့်ချိန်ကို ပယ်ဖျက်ပါမည်။"
          confirmLabel="Restore" tone="jade"
          onConfirm={doRestore} onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'cancel-auto' && (
        <ConfirmDialog
          title="အလိုအလျောက် ပြန်ဖွင့်မှုကို ပယ်ဖျက်မလား။"
          body="သင်ကိုယ်တိုင် ဗီဒီယိုပြန်ဖွင့်သည်အထိ ကြေညာချက်ကို ပြထားပါမည်။"
          confirmLabel="အလိုအလျောက်ပြန်ဖွင့်မှု ပယ်ဖျက်မည်" tone="gold"
          onConfirm={doCancelAuto} onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

function Lang({ label, children }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11.5px] text-text-dim">{label}</div>
      {children}
    </div>
  )
}

