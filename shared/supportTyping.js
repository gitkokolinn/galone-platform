// Ephemeral metadata only: no message text, persistent storage or failed-send
// error UI. A paused/closed composer stops publishing and expires server-side.
export function createTypingPublisher(send,{now=Date.now,schedule=setTimeout,cancel=clearTimeout}={}){
 const id=crypto.randomUUID();let active=false,last=0,timer=null;
 const post=value=>{active=value;last=now();void Promise.resolve().then(()=>send({active:value,typing_id:id})).catch(()=>{})};
 const stop=()=>{cancel(timer);timer=null;if(active)post(false)};
 return{change(value=true){if(!value){stop();return}if(!active||now()-last>=3000)post(true);cancel(timer);timer=schedule(stop,1800)},stop};
}
