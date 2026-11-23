// Normalize only explicit current-Live booleans from the widget. Content which
// used to be Live (isLiveContent), titles and application settings are not proof.
function liveReports(info){
  if(!info||typeof info!=='object')return [];
  const has=(object,key)=>Object.prototype.hasOwnProperty.call(object,key),reports=[];
  if(has(info,'isLive'))reports.push(info.isLive);
  if(has(info,'videoData')){
    const video=info.videoData;
    if(!video||typeof video!=='object')reports.push(undefined);
    else{
      if(has(video,'isLive'))reports.push(video.isLive);
      const details=video.liveBroadcastDetails;
      if(details&&typeof details==='object'&&has(details,'isLiveNow'))reports.push(details.isLiveNow);
    }
  }
  return reports;
}
export function readLiveStatus(info){
  const reports=liveReports(info);
  if(reports.includes(false))return false;
  if(reports.some(value=>typeof value!=='boolean'))return undefined;
  return reports.includes(true)?true:undefined;
}

// This is playback drift within YouTube's media timeline, not camera/encoder
// latency. Seek only a confirmed playing Live with current timeline samples.
export function createLiveEdgeSync(now = () => globalThis.performance?.now?.() ?? Date.now()) {
  let live, state, duration, position;
  let liveAt=-Infinity,stateAt=-Infinity,durationAt=-Infinity,positionAt=-Infinity,lastSeek=-Infinity,refreshing=false;
  const fresh=()=>{
    const at=now();
    return live===true&&state===1&&at-liveAt<=15000&&at-stateAt<=6000&&at-durationAt<=2500&&at-positionAt<=1500&&
      Number.isFinite(duration)&&duration>0&&Number.isFinite(position)&&position>=0&&position<=duration;
  };
  const isCurrent=()=>fresh()&&duration-position<=2.5;
  const hasFreshFrame=()=>{
    const at=now();
    return live!==false&&state===1&&at-stateAt<=6000&&at-durationAt<=2500&&at-positionAt<=1500&&
      Number.isFinite(duration)&&duration>0&&Number.isFinite(position)&&position>=0&&position<=duration&&duration-position<=2.5;
  };
  return {
    observe(info,{allowSeek=true}={}) {
      if (!info || typeof info !== 'object') return null;
      const at=now(),has=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
      if(liveReports(info).length){live=readLiveStatus(info);liveAt=live===undefined?-Infinity:at;}
      if(has(info,'playerState')){state=[-1,0,1,2,3,5].includes(info.playerState)?info.playerState:undefined;stateAt=at;}
      if(has(info,'duration')){duration=Number.isFinite(info.duration)&&info.duration>0?info.duration:undefined;durationAt=at;}
      if(has(info,'currentTime')){position=Number.isFinite(info.currentTime)&&info.currentTime>=0?info.currentTime:undefined;positionAt=at;}
      if(isCurrent())refreshing=false;
      if(!allowSeek||!has(info,'currentTime')||!fresh()||duration-position<=2.5||at-lastSeek<4000)return null;
      lastSeek=at;
      return Math.max(0,duration-1);
    },
    isCurrent,
    hasFreshFrame,
    requestFresh(){
      if(refreshing)return;
      refreshing=true;live=state=duration=position=undefined;
      liveAt=stateAt=durationAt=positionAt=-Infinity;lastSeek=-Infinity;
    },
  };
}
