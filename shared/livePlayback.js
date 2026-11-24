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
  let live, state, duration, position, head, windowStart, windowEnd, seekable, nonDvr;
  let windowReported=false;
  let liveAt=-Infinity,stateAt=-Infinity,durationAt=-Infinity,positionAt=-Infinity;
  let headAt=-Infinity,windowAt=-Infinity,motionAt=-Infinity,lastSeek=-Infinity,refreshing=false;
  let anchorAt,anchorPosition,recoveryCandidateAt;
  const has=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const positive=value=>Number.isFinite(value)&&value>0;
  const nonnegative=value=>Number.isFinite(value)&&value>=0;
  // IFrame telemetry contains deltas: unchanged Live/state/capability fields
  // need not be repeated. Advancing currentTime renews their playback evidence;
  // a frozen frame, explicit state change or non-Live report never does.
  const moving=()=>now()-motionAt<=1500;
  const confirmedLive=()=>live===true&&(now()-liveAt<=15000||moving());
  const playing=()=>live!==false&&state===1&&(now()-stateAt<=6000||moving())&&now()-positionAt<=1500&&nonnegative(position);
  const liveHead=()=>now()-headAt<=6000||moving()?head:undefined;
  const cannotSeek=()=>nonDvr===true||seekable===false;
  const mediaWindow=()=>{
    // Duration may describe the ingestion timeline, ahead of playable segments.
    // YouTube's seekable window is the edge that a seek can actually reach.
    if(windowReported)return now()-windowAt<=2500&&positive(windowEnd)?{start:windowStart,end:windowEnd}:null;
    return now()-durationAt<=2500&&positive(duration)?{start:0,end:duration}:null;
  };
  const hasFreshFrame=()=>{
    if(!playing()||liveHead()===false)return false;
    if(confirmedLive()&&(liveHead()===true||nonDvr===true))return true;
    const window=mediaWindow();
    return !!window&&position<=window.end&&window.end-position<=2.5;
  };
  const isCurrent=()=>confirmedLive()&&hasFreshFrame();
  const lagSeconds=()=>anchorAt===undefined||!nonnegative(position)?0:Math.max(0,(now()-anchorAt)/1000-(position-anchorPosition));
  return {
    observe(info,{allowSeek=true,allowCatchUp=false}={}) {
      if (!info || typeof info !== 'object') return null;
      const at=now();
      if(liveReports(info).length){live=readLiveStatus(info);liveAt=live===undefined?-Infinity:at;}
      if(has(info,'playerState')){state=[-1,0,1,2,3,5].includes(info.playerState)?info.playerState:undefined;stateAt=at;}
      if(has(info,'duration')){duration=positive(info.duration)?info.duration:undefined;durationAt=at;}
      if(has(info,'currentTime')){
        const next=nonnegative(info.currentTime)?info.currentTime:undefined;
        if(next===undefined||next<position){motionAt=-Infinity;head=undefined;headAt=-Infinity;anchorAt=anchorPosition=recoveryCandidateAt=undefined;}
        else if(state===1&&next>position&&at-positionAt<=2500)motionAt=at;
        position=next;positionAt=at;
      }
      const video=info.videoData;
      if(video&&typeof video==='object'&&(has(video,'allowLiveDvr')||has(video,'isSeekable'))){
        nonDvr=video.allowLiveDvr===false||video.isSeekable===false?true:
          video.allowLiveDvr===true||video.isSeekable===true?false:undefined;
      }
      if(has(info,'progressState')){
        const progress=info.progressState;
        if(progress&&typeof progress==='object'){
          if(has(progress,'isAtLiveHead')){head=typeof progress.isAtLiveHead==='boolean'?progress.isAtLiveHead:undefined;headAt=at;}
          if(has(progress,'allowSeeking'))seekable=typeof progress.allowSeeking==='boolean'?progress.allowSeeking:undefined;
          if(has(progress,'seekableStart')||has(progress,'seekableEnd')){
            windowReported=true;
            const valid=nonnegative(progress.seekableStart)&&positive(progress.seekableEnd)&&progress.seekableStart<progress.seekableEnd;
            windowStart=valid?progress.seekableStart:undefined;windowEnd=valid?progress.seekableEnd:undefined;windowAt=at;
          }
        }else{head=windowStart=windowEnd=seekable=undefined;headAt=windowAt=-Infinity;}
      }
      if(live===false||state===0){anchorAt=anchorPosition=recoveryCandidateAt=undefined;}
      if(hasFreshFrame()&&(anchorAt===undefined||position-anchorPosition>(at-anchorAt)/1000+1)){
        anchorAt=at;anchorPosition=position;recoveryCandidateAt=undefined;
      }
      if(isCurrent())refreshing=false;
      const window=mediaWindow();
      const stalledBehind=allowCatchUp&&moving()&&lagSeconds()>=5&&window&&window.end-position>=4;
      if(!allowSeek||!has(info,'currentTime')||!confirmedLive()||!playing()||hasFreshFrame()&&!stalledBehind||cannotSeek()||at-lastSeek<4000)return null;
      if(!window||position>window.end)return null;
      const target=Math.max(window.start,window.end-1);
      if(Math.abs(target-position)<0.25)return null;
      lastSeek=at;
      return target;
    },
    isCurrent,
    hasFreshFrame,
    lagSeconds,
    needsFreshStart({allowed=false,lastRestartAt=-Infinity}={}){
      // A real loss of media progress, not a timer-based periodic reload.
      // Wait for resumed motion, a stable loss and a safe point in the round.
      if(!allowed||!confirmedLive()||!playing()||!moving()||lagSeconds()<5||now()-lastRestartAt<60000){recoveryCandidateAt=undefined;return false;}
      if(recoveryCandidateAt===undefined){recoveryCandidateAt=now();return false;}
      return now()-recoveryCandidateAt>=3000;
    },
    requestFresh(){
      if(refreshing)return;
      // Same-document resume invalidates frame/timeline evidence, not cached
      // stream properties which the SDK may never repeat. A new source gets a
      // new synchronizer instance and cannot inherit any of these properties.
      refreshing=true;duration=position=head=undefined;
      durationAt=positionAt=headAt=windowAt=motionAt=-Infinity;lastSeek=-Infinity;
    },
  };
}
