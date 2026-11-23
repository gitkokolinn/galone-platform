// This is playback drift within YouTube's media timeline, not camera/encoder
// latency. Seek only a confirmed playing Live with current timeline samples.
export function createLiveEdgeSync(now = () => globalThis.performance?.now?.() ?? Date.now()) {
  let live, state, duration, position;
  let liveAt=-Infinity,stateAt=-Infinity,durationAt=-Infinity,positionAt=-Infinity,lastSeek=-Infinity,refreshing=false;
  const fresh=()=>{
    const at=now();
    return live===true&&state===1&&at-liveAt<=15000&&at-stateAt<=2500&&at-durationAt<=2500&&at-positionAt<=1500&&
      Number.isFinite(duration)&&duration>0&&Number.isFinite(position)&&position>=0&&position<=duration;
  };
  const isCurrent=()=>fresh()&&duration-position<=2.5;
  const hasFreshFrame=()=>{
    const at=now();
    return live!==false&&state===1&&at-stateAt<=2500&&at-durationAt<=2500&&at-positionAt<=1500&&
      Number.isFinite(duration)&&duration>0&&Number.isFinite(position)&&position>=0&&position<=duration&&duration-position<=2.5;
  };
  return {
    observe(info,{allowSeek=true}={}) {
      if (!info || typeof info !== 'object') return null;
      const at=now(),has=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
      if(has(info,'videoData')){
        const video=info.videoData;
        if(!video||typeof video!=='object'){live=undefined;liveAt=-Infinity;}
        else{
          const details=video.liveBroadcastDetails;
          const reported=has(video,'isLive')?video.isLive:details&&has(details,'isLiveNow')?details.isLiveNow:undefined;
          if(has(video,'isLive')||(details&&has(details,'isLiveNow'))){live=typeof reported==='boolean'?reported:undefined;liveAt=at;}
        }
      }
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
