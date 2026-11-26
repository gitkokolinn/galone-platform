import {youtubeWatchLink} from './youtubeLink.js';
const messages={unavailable:'ဒီဘရောက်ဇာတွင် တစ်ချက်နှိပ်ထည့်၍ မရပါ။ လင့်ခ်အကွက်ကို ဖိထားပြီး Paste ကို ရွေးပေးပါ။',timeout:'ကူးထားသောလင့်ခ်ကို ဖတ်ရန် ကြာနေပါတယ်။ ပြန်နှိပ်ပါ သို့မဟုတ် လင့်ခ်အကွက်မှာ ကိုယ်တိုင် Paste လုပ်ပေးပါ။',invalid:'YouTube လင့်ခ်ကို အရင်ကူးယူပြီး ပြန်ထည့်ပေးပါ။'};
function failure(code){return Object.assign(new Error(messages[code]||messages.unavailable),{code})}
export async function readClipboardLink({readText,signal,timeoutMs=8000}={}){
 if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
 if(typeof readText!=='function')throw failure('unavailable');
 const value=await new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);error?reject(error):resolve(result)};
  const abort=()=>finish(new DOMException('Cancelled','AbortError'));
  const timer=setTimeout(()=>finish(failure('timeout')),timeoutMs);
  signal?.addEventListener('abort',abort,{once:true});
  Promise.resolve().then(()=>{if(signal?.aborted)throw new DOMException('Cancelled','AbortError');return readText()}).then(value=>finish(null,value),()=>finish(failure('unavailable')));
 });
 const link=youtubeWatchLink(value);if(!link)throw failure('invalid');return link;
}

// Editing feedback must not replace an unresolved server-action warning.
export function clipboardFeedback(current,text,error=false){
 return current?.persistent&&current.uncertain?{...current,clipboardText:text}:{text,error,source:'clipboard'};
}
export function clearClipboardFeedback(current){
 if(current?.source==='clipboard')return null;
 if(current?.clipboardText){const{clipboardText,...remaining}=current;return remaining}
 return current;
}
