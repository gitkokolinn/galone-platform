import {ClipboardPaste,Play,Square,Save,Undo2,Radio,Volume2,RefreshCw,ExternalLink} from 'lucide-react';

function progressText(operation){
 if(operation?.phase==='accepted')return 'ဆောင်ရွက်ပြီးပါပြီ။ အခြေအနေ ပြန်စစ်နေပါသည်…';
 if(operation?.phase==='checking')return 'ဆောင်ရွက်ပြီး/မပြီး ပြန်စစ်နေပါသည်…';
 if(operation?.body?.status==='pause')return 'တိုက်ရိုက် ရပ်နေပါသည်…';
 if(operation?.body?.status==='resume')return operation.body.url?'သိမ်းပြီး တိုက်ရိုက် ဖွင့်နေပါသည်…':'တိုက်ရိုက် ဖွင့်နေပါသည်…';
 return operation?.path==='/live'?'လင့်ခ် သိမ်းနေပါသည်…':'ဆောင်ရွက်နေပါသည်…';
}

export default function LiveSettings({t,draft,clipboard,canUse,connected,busy,operation,operate,volume,onVolume,onEdit}){
 const invalid=draft.dirty&&!draft.valid;
 const error=invalid?(draft.value.trim()?'YouTube လင့်ခ်ကို မှန်ကန်စွာ ထည့်ပေးပါ။':'YouTube လင့်ခ် ထည့်ပေးပါ။'):'';
 const active=draft.status==='resume',savedId=draft.saved.slice(-11);
 function submit(action){
  if(!canUse||busy)return;
  if(action!=='pause'&&(!draft.valid||action==='save'&&!draft.dirty))return;
  if(action==='start'&&!draft.dirty&&active)return;
  const body=action==='pause'?{status:'pause'}:action==='save'?{url:draft.canonical}:{status:'resume',...(draft.dirty?{url:draft.canonical}:{})};
  clipboard.cancel();
  void operate('/live',body,{onAccepted:response=>draft.accept(response,body)});
 }
 return <section className="settings-content live-settings">
  <form className="stream-form stream-card" aria-label="တိုက်ရိုက် ချိတ်ဆက်မှု" aria-busy={busy} onSubmit={event=>{event.preventDefault();submit('start')}}>
   <div className="stream-section-heading"><h3><Radio size={18}/>တိုက်ရိုက် ချိတ်ဆက်မှု</h3><span className={'stream-state '+(connected?(active?'is-on':'is-off'):'is-checking')} data-stream-status>{!connected?'ပြန်စစ်နေသည်':active?'ဖွင့်ထားသည်':'ရပ်ထားသည်'}</span></div>
   <div className="stream-current" data-stream-current>
    <span>{connected?'လက်ရှိသိမ်းထားသောလင့်ခ်':'နောက်ဆုံးသိမ်းထားသောလင့်ခ်'}</span>
    {draft.saved?<a href={draft.saved} target="_blank" rel="noopener noreferrer" aria-label="လက်ရှိ YouTube လင့်ခ်ကို ဖွင့်မည်"><span>youtu.be/{savedId}</span><ExternalLink size={14}/></a>:<strong>လင့်ခ် မသိမ်းရသေးပါ</strong>}
   </div>
   <div className="stream-field-heading"><label htmlFor="stream-url-input">{t.url}</label>{draft.dirty&&<span className="stream-draft-badge" data-stream-dirty>မသိမ်းရသေး</span>}</div>
   <div className="stream-url-entry"><input id="stream-url-input" type="text" inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} readOnly={busy} aria-label={t.url} aria-invalid={invalid} aria-describedby={invalid?'stream-url-help stream-url-error':'stream-url-help'} placeholder="YouTube လင့်ခ်ကို ဒီမှာထည့်ပါ" value={draft.value} onChange={event=>{clipboard.cancel();onEdit();draft.setValue(event.target.value)}}/></div>
   {error?<p id="stream-url-error" className="stream-field-error" role="alert">{error}</p>:<p id="stream-url-help" className={'stream-link-help'+(draft.same?' is-same':'')}>{draft.same?'လက်ရှိလင့်ခ်နှင့် တူပါသည်။':draft.valid?<><span>အသစ်ထည့်ထားသော ဗီဒီယိုအမှတ်</span><code data-stream-draft-id>{draft.videoId}</code></>:'YouTube app မှ Share → Copy link လုပ်ပြီး ထည့်နိုင်ပါသည်။'}</p>}
   {error&&<span id="stream-url-help" className="stream-sr-only">YouTube လင့်ခ် သို့မဟုတ် video ID ကို ထည့်နိုင်ပါသည်။</span>}
   <div className="stream-edit-tools"><button className="quiet paste-button" type="button" disabled={clipboard.pending||busy} onClick={()=>{onEdit();void clipboard.paste()}}><ClipboardPaste size={16}/>{clipboard.pending?'ဖတ်နေသည်…':'ကူးထည့်မည်'}</button>{draft.dirty&&<button className="quiet stream-revert" type="button" disabled={busy} onClick={()=>{clipboard.cancel();onEdit();draft.reset()}}><Undo2 size={15}/>မူလလင့်ခ်</button>}</div>
   <button type="submit" className="primary stream-start" disabled={!canUse||!draft.valid||active&&!draft.dirty} data-stream-start><Play size={18}/>{draft.dirty?'သိမ်းပြီး ဖွင့်မည်':t.resume}</button>
   <div className="stream-secondary-actions"><button type="button" className="quiet stream-save" aria-label={t.save} title={active?'လက်ရှိတိုက်ရိုက်လင့်ခ်ကို ပြောင်းသိမ်းမည်':'ဖွင့်မထားဘဲ လင့်ခ်ကို သိမ်းမည်'} disabled={!canUse||!draft.valid||!draft.dirty} onClick={()=>submit('save')}><Save size={16}/>သိမ်းမည်</button><button type="button" className="stream-pause" aria-label={t.pause} title="ဝန်ထမ်းနှင့် ကစားသူဘက် တိုက်ရိုက်ကို ရပ်မည်" disabled={!canUse||!active} onClick={()=>submit('pause')}><Square size={16}/>ရပ်မည်</button></div>
   {!active&&draft.dirty&&draft.valid&&<p className="stream-action-help">“သိမ်းမည်” ကို နှိပ်လျှင် လင့်ခ်ကိုသာ သိမ်းပါမည်။</p>}
    <p className="stream-action-help">ပွဲမစခင် Live ကို ဖွင့်ကြည့်နိုင်ပါသည်။ လောင်းကြေးအဖွင့်အပိတ်ကို မပြောင်းပါ။</p>
   {busy&&<p className="stream-progress" role="status" data-stream-progress><RefreshCw size={16} aria-hidden="true"/>{progressText(operation)}</p>}
  </form>
  <section className="stream-audio" aria-label="အသိပေးသံ ဆက်တင်"><div className="stream-section-heading"><h3><Volume2 size={18}/>အသိပေးသံ</h3><output htmlFor="stream-volume">{Math.round(volume*100)}%</output></div><label className="volume-setting" htmlFor="stream-volume">အသံအတိုးအကျယ်<input id="stream-volume" type="range" min="0.1" max="1" step="0.1" value={volume} onChange={event=>onVolume(Number(event.target.value))}/></label><details className="stream-audio-help"><summary>သတိပေးချိန်များ</summary><p className="help">{t.audioHelp}</p></details></section>
 </section>;
}
