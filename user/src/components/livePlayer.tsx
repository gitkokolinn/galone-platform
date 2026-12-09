import {bindForegroundResume} from '../../../shared/foregroundResume.js';
import {canAutoResumeLive,keepWarmLiveFrame,LIVE_REVEAL_GRACE_MS} from '../utils/livePlaybackCover';
import useLiveSafety from "../utils/useLiveSafety";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {createPortal} from 'react-dom';
import type { RefObject } from "react";
import LiveRecoveryNotice from "./liveRecoveryNotice";
import LiveLoadingNotice from "./liveLoadingNotice";
import { translate, useLanguage } from "../i18n";
import { liveEmbedUrl, livePlayerOrigin } from "../utils/liveEmbed";
import { createLiveEdgeSync } from "../../../shared/livePlayback.js";
type Phase =
  | "connecting"
  | "buffering"
  | "playing"
  | "ended"
  | "error";
type Props = {
  routeActive?: boolean;
  covered?: boolean;
  pauseWhileCovered?: boolean;
  allowLiveRecovery?: boolean;
  coverHostRef?: RefObject<HTMLDivElement | null>;
  reloadToken?: number;
  iframeRef: RefObject<HTMLIFrameElement | null>;
  src: string;
  title: string;
  onFrameLoad: () => void;
  onPlayingChange?: (playing:boolean) => void;
};
export default function LivePlayer({
  iframeRef,
  src,
  title,
  onFrameLoad,
  reloadToken = 0,
  onPlayingChange,
  coverHostRef,
  routeActive = true,
  covered = false,
  pauseWhileCovered = false,
  allowLiveRecovery = false,
}: Props) {
  const [coverHost,setCoverHost] = useState<HTMLDivElement|null>(null);
  useLayoutEffect(()=>{
    if(!coverHostRef)return;
    if(coverHostRef.current){setCoverHost(coverHostRef.current);return;}
    // An ancestor's ref can attach after this child's layout effect.
    const frame=requestAnimationFrame(()=>setCoverHost(coverHostRef.current));
    return()=>cancelAnimationFrame(frame);
  },[coverHostRef]);
  const [language] = useLanguage(),
    t = (key: string) => translate(key, language),
    id = "galone-player-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const embedSrc=liveEmbedUrl(src);
  const [phase, setPhase] = useState<Phase>(embedSrc?"connecting":"error"),
    [reload, setReload] = useState(0),[freshnessPending,setFreshnessPending]=useState(!!embedSrc),[returning,setReturning]=useState(false),
    [recoveryAttempt,setRecoveryAttempt]=useState(0),[playerError,setPlayerError]=useState<number|null>(null);
  const safety = useLiveSafety(
    iframeRef,
    embedSrc,
    embedSrc + ":" + reloadToken + ":" + reload,
  );
  useLayoutEffect(()=>{onPlayingChange?.(phase==='playing'&&!freshnessPending&&!safety.checking&&!safety.reason)},[phase,freshnessPending,safety.checking,safety.reason,onPlayingChange]);
  // Coverage changes audio/visibility, never the iframe generation or handshake.
  const coveredRef=useRef(covered||!routeActive),nativeOwnerRef=useRef(covered&&routeActive||pauseWhileCovered),pauseCoveredRef=useRef(pauseWhileCovered),playedFrame=useRef(false);
  const previousRoute=useRef(routeActive),wasUsable=useRef(routeActive&&!covered),phaseRef=useRef(phase),safetyRef=useRef(safety);
  const syncRef=useRef<ReturnType<typeof createLiveEdgeSync>|null>(null),refreshRef=useRef<(gate?:boolean,foreground?:boolean)=>void>(()=>{}),lastMute=useRef(-Infinity),knownMuted=useRef(false),freshnessFailed=useRef(false);
  const recoveryAllowed=useRef(allowLiveRecovery),lastAutoRecovery=useRef(-Infinity);
  const lastPlayerReply=useRef(-Infinity),foregroundProbeAt=useRef(-Infinity),lastFrameWallAt=useRef(-Infinity);
  const [warmExpired,setWarmExpired]=useState(false),[warmPause,setWarmPause]=useState(false);
  useLayoutEffect(()=>{
    coveredRef.current=covered||!routeActive;nativeOwnerRef.current=covered&&routeActive||pauseWhileCovered;pauseCoveredRef.current=pauseWhileCovered;
    phaseRef.current=phase;safetyRef.current=safety;
    recoveryAllowed.current=allowLiveRecovery;
  },[covered,pauseWhileCovered,routeActive,phase,safety,allowLiveRecovery]);
  const lastState = useRef<number | null>(null),
    ready = useRef(false),
    lastStart = useRef(0),
    reconnectAttempt = useRef(0),
    reveal = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = useCallback(
    (event: string, func?: string, args: unknown[] = []) => {
      const frame = iframeRef.current;
      if (!frame) return;
      const origin = livePlayerOrigin(frame.src);
      if (!origin) return;
      frame.contentWindow?.postMessage(
        JSON.stringify(
          event === "command"
            ? { event, func, args }
            : { event, id, channel: "widget" },
        ),
        origin,
      );
    },
    [iframeRef, id],
  );
  const listen = useCallback(() => {
    send("listening");
    for (const event of [
      "onReady",
      "onStateChange",
      "onError",
      "onAutoplayBlocked",
    ])
      send("command", "addEventListener", [event]);
  }, [send]);
  const startAutomatically = useCallback(() => {
    if (!canAutoResumeLive({covered:coveredRef.current,playing:lastState.current===1,visible:document.visibilityState==='visible',online:navigator.onLine!==false,elapsed:Date.now()-lastStart.current})) return;
    lastStart.current = Date.now();
    // Muting before every automatic start also recovers browsers which refused
    // an earlier playback attempt. Live stays muted; announcement sounds have
    // their own preference.
    send("command", "mute");
    send("command", "playVideo");
  }, [send]);
  useEffect(() => {
    reconnectAttempt.current = 0;
    // A changed external source or an explicit refresh starts a new session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecoveryAttempt(0);
  }, [src, reloadToken]);
  const clearReveal = useCallback(() => {
    if (reveal.current !== null) {
      clearTimeout(reveal.current);
      reveal.current = null;
    }
  }, []);
  useLayoutEffect(() => {
    ready.current = false;
    // Synchronize UI with the replacement external iframe document.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlayerError(null);
    playedFrame.current=false;lastPlayerReply.current=-Infinity;foregroundProbeAt.current=-Infinity;lastFrameWallAt.current=-Infinity;knownMuted.current=false;lastMute.current=-Infinity;freshnessFailed.current=false;
    lastState.current = null;
    lastStart.current = 0;
    // A replacement document must prove its current edge before it is shown,
    // including Retry/reconnect within this component. Covers never change it.
    setReturning(false);
    setFreshnessPending(!!embedSrc);
    setPhase(embedSrc?"connecting":"error");
    clearReveal();
    if(!embedSrc)return;
    const liveEdge = createLiveEdgeSync();
    syncRef.current=liveEdge;
    const refresh=(gate=true,foreground=false)=>{
      if(freshnessFailed.current||coveredRef.current||navigator.onLine===false||document.visibilityState!=='visible'||safetyRef.current.reason||safetyRef.current.checking||['error','ended'].includes(phaseRef.current))return;
      // Some phones stop the monotonic clock during device sleep. A cached
      // frame cannot count as current merely because that clock barely moved.
      const frameAge=Date.now()-lastFrameWallAt.current;
      const fresh=liveEdge.hasFreshFrame()&&frameAge>=0&&frameAge<=1500;
      if(gate&&!fresh){
        liveEdge.requestFresh();if(foreground&&playedFrame.current)foregroundProbeAt.current=performance.now();setReturning(foreground&&playedFrame.current);setFreshnessPending(true);
      }
      send('command','mute');
      // Wake a silent/stale decoder even if its cached state says PLAYING.
      // A player still delivering fresh playback needs no redundant start.
      if(foreground&&playedFrame.current&&!fresh&&Date.now()-lastStart.current>=1000){
        lastStart.current=Date.now();send('command','playVideo');
      }else if(lastState.current!==3)startAutomatically();
      send('listening');
    };
    refreshRef.current=refresh;
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (
        !frame ||
        event.source !== frame.contentWindow ||
        event.origin !== livePlayerOrigin(frame.src)
      )
        return;
      let data;
      try {
        data =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (!data || typeof data !== "object") return;
      const videoId = data.info?.videoData?.video_id;
      if (videoId && videoId !== embedSrc.split("/embed/")[1]?.split("?")[0]) return;
      if (data.event === "onReady" && !ready.current) {
        freshnessFailed.current=false;
        setFreshnessPending(true);
        setPhase('connecting');
        ready.current = true;
        send("command","mute");if(pauseCoveredRef.current)send("command","pauseVideo");
        startAutomatically();
      }
      if (data.event === "onError") {
        setPlayerError(typeof data.info==='number'?data.info:null);
        setFreshnessPending(false);
        setWarmPause(false);
        ready.current = true;
        clearReveal();
        setPhase("error");
        return;
      }
      if (data.event === "onAutoplayBlocked") {
        if(freshnessFailed.current)return;
        ready.current = true;
        lastState.current = null;
        clearReveal();
        setPhase("connecting");
        startAutomatically();
        return;
      }
      const state =
        data.event === "onStateChange"
          ? data.info
          : ["infoDelivery", "initialDelivery"].includes(data.event)
            ? data.info?.playerState
            : undefined;
      const info=typeof data.info==='object'&&data.info?data.info:data.event==='onStateChange'?{playerState:data.info}:{};
      // Repeated listening on a real initialized widget acknowledges with
      // alreadyInitialized, not another full initialDelivery. This proves the
      // bridge is alive, never that media is current or ready to reveal.
      if(data.event==='alreadyInitialized'||typeof state==='number'||Number.isFinite(info.currentTime))lastPlayerReply.current=performance.now();
      if(Number.isFinite(info.currentTime))lastFrameWallAt.current=Date.now();
      if(typeof info.muted==='boolean')knownMuted.current=info.muted;
      if((info.muted===false||Number(info.volume)>0&&!knownMuted.current)&&Date.now()-lastMute.current>=250){lastMute.current=Date.now();send('command','mute');}
      const allowSeek=!nativeOwnerRef.current&&document.visibilityState==='visible'&&navigator.onLine!==false&&!safetyRef.current.reason&&!safetyRef.current.checking&&phaseRef.current!=='ended';
      const allowCatchUp=allowSeek&&recoveryAllowed.current&&!coveredRef.current&&phaseRef.current==='playing';
      const seek=liveEdge.observe(info,{allowSeek,allowCatchUp});
      if(seek!==null){send('command','mute');send('command','seekTo',[seek,true]);}
      if(liveEdge.needsFreshStart({allowed:allowCatchUp,lastRestartAt:lastAutoRecovery.current})){
        lastAutoRecovery.current=performance.now();
        setReload(value=>value+1);
        return;
      }
      // A timeout is a recoverable UI state. Keep checking the same document;
      // a genuine current frame can arrive late or acknowledge a delayed seek.
      if(liveEdge.hasFreshFrame()){
        setReturning(false);
        if(freshnessFailed.current){freshnessFailed.current=false;phaseRef.current='playing';setPhase('playing');playedFrame.current=true;}
        if(state===1&&!safetyRef.current.checking&&!safetyRef.current.reason)setRecoveryAttempt(0);
        setFreshnessPending(false);
      }
      if(freshnessFailed.current&&[-1,2,5].includes(state as number))startAutomatically();
      if(freshnessFailed.current)return;
      if (typeof state !== "number" || state === lastState.current) return;
      // Some embeds deliver their initial state after the one-shot onReady
      // event. That state must also complete the handshake and start playback.
      ready.current = true;
      lastState.current = state;
      clearReveal();
      if (state === 1) {
        send("command","mute");if(pauseCoveredRef.current)send("command","pauseVideo");
        reveal.current = setTimeout(() => {
          reveal.current = null;
          if(freshnessFailed.current)return;
          reconnectAttempt.current = 0;
          playedFrame.current=true;setWarmPause(false);
          setPhase("playing");
        }, 300);
      } else if (state === 3) setPhase("buffering");
      else if (state === -1 || state === 2 || state === 5) {
        const pausedWarm=state===2&&coveredRef.current&&playedFrame.current;
        setWarmPause(pausedWarm);if(pausedWarm)setWarmExpired(false);
        setPhase("connecting");
        startAutomatically();
      }
      else if (state === 0) {setWarmPause(false);setPhase("ended");}
    };
    window.addEventListener("message", onMessage);
    listen();
    const handshake = setInterval(() => {
      if (!ready.current && lastState.current === null) listen();
    }, 500);
    // Ask for fresh timeline metadata without adding SDK event subscriptions
    // or changing the iframe source. Healthy background Live stays current.
    const telemetry=setInterval(()=>{if(!nativeOwnerRef.current&&document.visibilityState==='visible'&&navigator.onLine!==false)send('listening')},5000);
    return () => {
      clearInterval(handshake);clearInterval(telemetry);
      if(syncRef.current===liveEdge){syncRef.current=null;refreshRef.current=()=>{}};
      clearReveal();
      window.removeEventListener("message", onMessage);
    };
  }, [src, embedSrc, reload, reloadToken, iframeRef, send, listen, clearReveal, startAutomatically]);
  useLayoutEffect(()=>{
    const usable=routeActive&&!covered,returning=routeActive&&!previousRoute.current,revealing=usable&&!wasUsable.current;
    previousRoute.current=routeActive;wasUsable.current=usable;
    send('command','mute');
    if(pauseWhileCovered&&phase!=='ended'&&phase!=='error')send('command','pauseVideo');
    // Coverage pauses the verification budget; it must not waive a cold or
    // unfinished freshness check. Already-verified warm playback stays false.
    if(!usable)return;
    if(returning||revealing)refreshRef.current(returning);
  },[routeActive,covered,pauseWhileCovered,phase,send]);
  useEffect(()=>bindForegroundResume(()=>refreshRef.current(true,true),{immediate:true}),[]);
  useEffect(()=>{
    if(!freshnessPending||!routeActive||covered)return;
    const timer=setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)send('listening')},1000);
    return()=>clearInterval(timer);
  },[freshnessPending,routeActive,covered,send]);
  useEffect(()=>{
    if(!freshnessPending||!routeActive||covered)return;
    // Spend this budget only while the viewer can actually watch Live. A
    // missing/limited edge must reach Retry instead of checking forever.
    let remaining=returning?30000:15000,started:number|null=null,timer:ReturnType<typeof setTimeout>|undefined;
    const time=()=>performance.now();
    const fail=()=>{
      freshnessFailed.current=true;clearReveal();
      setFreshnessPending(false);setWarmPause(false);setPhase('error');
    };
    const schedule=()=>{
      clearTimeout(timer);
      if(started!==null){remaining=Math.max(0,remaining-(time()-started));started=null;}
      if(coveredRef.current||document.visibilityState!=='visible'||navigator.onLine===false)return;
      // A responsive player may need several seconds to refill media after the
      // phone wakes. Do not discard that document just because six seconds
      // passed. A silent bridge still gets the short recovery deadline.
      const silent=returning&&time()-Math.max(lastPlayerReply.current,foregroundProbeAt.current)>=6000;
      if(remaining<=0||silent){fail();return;}
      started=time();timer=setTimeout(schedule,returning?Math.min(6000,remaining):remaining);
    };
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',schedule);window.addEventListener('offline',schedule);
    schedule();
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);window.removeEventListener('online',schedule);window.removeEventListener('offline',schedule)};
  },[freshnessPending,returning,routeActive,covered,clearReveal,embedSrc,reload]);
  const warmFrame=keepWarmLiveFrame({covered:covered||!routeActive,eligible:warmPause,phase,expired:warmExpired,online:navigator.onLine!==false,blocked:!!safety.reason||safety.checking});
  useEffect(()=>{
    if(!warmFrame)return;
    const expire=()=>setWarmExpired(true),timer=setTimeout(expire,LIVE_REVEAL_GRACE_MS);
    window.addEventListener('offline',expire);
    return()=>{clearTimeout(timer);window.removeEventListener('offline',expire)};
  },[warmFrame]);
  useEffect(() => {
    if (!routeActive || covered || (phase !== "connecting" && phase !== "buffering") || safety.reason || safety.checking) return;
    const resume = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      if (!ready.current) listen();
      startAutomatically();
    };
    // Nudge an idle player without remounting it. Buffering gets more time and
    // is not interrupted by repeated play commands.
    const nudge = phase === "connecting" ? setInterval(resume, 1500) : null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reconnect = () => {
      if(freshnessFailed.current)return;
      if (document.visibilityState !== "visible" || navigator.onLine === false) {
        timer = setTimeout(reconnect, 5000);
        return;
      }
      reconnectAttempt.current = Math.min(reconnectAttempt.current + 1, 2);
      setWarmPause(false);setWarmExpired(false);
      setPhase("connecting");
      setReload(value => value + 1);
    };
    // Freshness owns its bounded recovery budget; do not race it with a
    // second document-replacement timer. Paused playback still gets nudged.
    if(!freshnessPending)timer = setTimeout(reconnect, Math.min((phase === "buffering" ? 30000 : 15000) * 2 ** reconnectAttempt.current, 60000));
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      if (nudge !== null) clearInterval(nudge);
      clearTimeout(timer);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [routeActive,covered,freshnessPending,phase, reload, src, reloadToken, safety.reason, safety.checking, listen, startAutomatically]);
  const restart = useCallback(() => {
    freshnessFailed.current=false;setFreshnessPending(false);
    clearReveal();setWarmPause(false);setWarmExpired(false);
    setPhase("connecting");
    setReload(value=>value+1);
  },[clearReveal]);
  const recovering=!!embedSrc&&recoveryAttempt<2&&![100,101,150,153].includes(playerError??0);
  useEffect(()=>{
    if(!recovering||!routeActive||covered||(!safety.reason&&phase!=='error'))return;
    // An ended/recorded iframe remains blocked. Retry with a fresh document;
    // only the authoritative server pause may claim the broadcast was stopped.
    // A timed-out handshake gets time for a late acknowledgement before retry.
    let remaining=returning?1500:freshnessFailed.current?8000:recoveryAttempt===0?1500:5000;
    let started:number|null=null,timer:ReturnType<typeof setTimeout>|undefined;
    const schedule=()=>{
      clearTimeout(timer);
      if(started!==null){remaining=Math.max(0,remaining-(performance.now()-started));started=null;}
      if(document.visibilityState!=='visible'||navigator.onLine===false)return;
      if(remaining<=0){setRecoveryAttempt(value=>value+1);restart();return;}
      started=performance.now();timer=setTimeout(schedule,remaining);
    };
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',schedule);window.addEventListener('offline',schedule);
    schedule();
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);window.removeEventListener('online',schedule);window.removeEventListener('offline',schedule)};
  },[recovering,returning,routeActive,covered,safety.reason,phase,recoveryAttempt,reload,restart]);
  const load = () => {
    if (!livePlayerOrigin(iframeRef.current?.src || "")) return;
    // YouTube can report playback before the iframe load event. Keep that
    // confirmed state; resetting it here can cover an already-playing stream.
    listen();
    if (phase === "connecting" || phase === "buffering") startAutomatically();
    onFrameLoad();
  };
  const retry = () => {
    setRecoveryAttempt(0);reconnectAttempt.current=0;
    restart();
  };
  const watchId = embedSrc.split("/embed/")[1]?.split("?")[0] || "",
    watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(watchId)}`;
  if (safety.reason) {
    const stopped = (
      <LiveRecoveryNotice t={t} automatic={recovering} reason={safety.reason} onRetry={retry} watchUrl={watchId?watchUrl:undefined}/>
    );
    return coverHost?createPortal(stopped,coverHost):stopped;
  }
  const cover = freshnessPending || (phase !== 'playing'&&!warmFrame) || safety.checking ? (
    phase === 'error' && !safety.checking ? (
        <LiveRecoveryNotice t={t} automatic={recovering} onRetry={retry} watchUrl={watchId?watchUrl:undefined}/>
    ) : <LiveLoadingNotice t={t} active={routeActive&&!covered} state={returning&&freshnessPending&&!safety.checking&&phase!=='ended'?'resuming':freshnessPending || safety.checking || phase === 'ended' ? 'checking' : phase === 'buffering' ? 'buffering' : 'connecting'}/>
  ) : null;
  return (
    <div data-live-player-container data-live-freshness-pending={freshnessPending||undefined} className="relative flex h-full w-full items-center justify-center">
    <div
      data-live-player-shell
      data-player-phase={phase}
      className="relative mx-auto h-full w-auto min-h-0 max-w-full overflow-hidden border-0 bg-[#09090b] shadow-none outline-none aspect-[9/16]"
    >
      {embedSrc&&<iframe
        key={src + ":" + reload + ":" + reloadToken}
        id={id}
        ref={iframeRef}
        data-live-player
        data-live-covered={covered||!routeActive?'true':undefined}
        title={title}
        referrerPolicy="strict-origin-when-cross-origin"
        tabIndex={-1}
        className="pointer-events-none absolute inset-0 h-full w-full border-0 shadow-none outline-none"
        // Keep the embed visible to the browser so its autoplay policy does not
        // treat it as hidden. The opaque cover hides thumbnails until playing.
        style={{border:0,outline:0,boxShadow:'none'}}
        src={embedSrc}
        allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        onLoad={load}
      />}
    </div>
    {coverHost&&cover?createPortal(cover,coverHost):cover}
    </div>
  );
}
