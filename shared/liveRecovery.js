export const LIVE_RECOVERY={stableMs:4000,gapMs:6000,freshMs:15000,baselineMs:120000,outageMs:2*60*60*1000,pushMs:3*60*1000,minBetMs:5000};
export const LIVE_RECOVERY_COPY={
 my:{title:'Live ပြန်ရပါပြီ၊ ပြန်လည်ကစားနိုင်ပါပြီ',body:'တိုက်ရိုက်ကြည့်ရှုရင်း ကစားပွဲကို ဆက်လက်ကစားနိုင်ပါပြီ။ နှိပ်ပြီး ကစားပွဲထဲ ပြန်ဝင်လိုက်ပါ။'},
 ch:{title:'直播已恢复，可以继续游戏了',body:'您现在可以一边观看直播，一边继续游戏。点击返回游戏。'}
};
const time=v=>v==null?NaN:new Date(v).getTime();
export function recoveryGameActive(c){return !!c?.drawing_id&&['running','paused'].includes(c.game_mode)&&!Number(c.close_requested)&&c.operation!=='break'}
export function recoveryCanPlay(c,now=Date.now(),margin=0){return recoveryGameActive(c)&&c.game_mode==='running'&&c.video_status==='resume'&&c.betting_status==='open'&&c.display_mode==='youtube'&&c.status==='active'&&c.operation==='continue'&&c.resultOne==='none'&&!c.result_publish_at&&c.evidence_status!=='showing'&&time(c.betting_deadline_at)>Number(now)+margin;}
export function recoveryProofFresh(c,state,now=Date.now(),maxAge=LIVE_RECOVERY.freshMs){
 const age=Number(now)-time(state?.healthy_at);return !!c?.video&&c.guard_video===c.video&&state?.healthy_video===c.video&&Number(state.healthy_revision)===Number(c.revision)&&age>=0&&age<=maxAge;
}
export function recoveryNoticeCurrent(c,state,incident,now=Date.now()){
 return incident?.state==='queued'&&time(incident.expires_at)>Number(now)&&Number(incident.id)===Number(state?.incident_id)&&incident.recovery_video===c?.video&&Number(incident.recovery_revision)===Number(c?.revision)&&Number(incident.drawing_id)===Number(c?.drawing_id)&&recoveryCanPlay(c,now)&&recoveryProofFresh(c,state,now);
}
// Called only with verified iframe telemetry. A page refresh starts a new
// observer; it cannot manufacture a global outage or reuse old playback.
export function createLiveRecoveryPublisher({send,now=()=>Date.now(),observation=globalThis.crypto?.randomUUID?.()||'observer-'+Math.random().toString(36).slice(2)}={}){
 let last=-Infinity,flight=false,stopped=false,controller;
 return{observe({video,revision,position,healthy,visible=true,online=true}){if(stopped||!healthy||!visible||!online||!video||!Number.isSafeInteger(revision)||revision<1||!Number.isFinite(position)||position<0||flight||now()-last<2000)return;last=now();flight=true;controller=new AbortController();Promise.resolve().then(()=>send({video,revision,position,is_live:true,player_state:1,observation},{signal:controller.signal})).catch(()=>{}).finally(()=>{flight=false})},stop(){stopped=true;controller?.abort()}};
}
