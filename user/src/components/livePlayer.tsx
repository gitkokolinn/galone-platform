import {canAutoResumeLive,keepWarmLiveFrame,LIVE_REVEAL_GRACE_MS} from '../utils/livePlaybackCover';
import {readMutePreference} from '../utils/liveAudio';
import useLiveSafety from "../utils/useLiveSafety";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {createPortal} from 'react-dom';
import type { RefObject } from "react";
import { FaRedo, FaExclamationTriangle } from "react-icons/fa";
import LiveInterruptionNotice from "./liveInterruptionNotice";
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
  covered?: boolean;
  pauseWhileCovered?: boolean;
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
  covered = false,
  pauseWhileCovered = false,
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
    [reload, setReload] = useState(0);
  const safety = useLiveSafety(
    iframeRef,
    src,
    src + ":" + reloadToken + ":" + reload,
  );
  useLayoutEffect(()=>{onPlayingChange?.(phase==='playing'&&!safety.checking&&!safety.reason)},[phase,safety.checking,safety.reason,onPlayingChange]);
  // Coverage changes audio/visibility, never the iframe generation or handshake.
  const coveredRef=useRef(covered),pauseCoveredRef=useRef(pauseWhileCovered),wasCovered=useRef(false),restoreAudio=useRef(false),playedFrame=useRef(false);
  const [warmExpired,setWarmExpired]=useState(false),[warmPause,setWarmPause]=useState(false);
  useLayoutEffect(()=>{coveredRef.current=covered;pauseCoveredRef.current=pauseWhileCovered},[covered,pauseWhileCovered]);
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
    // an earlier playback attempt. User audio controls still work once playing.
    send("command", "mute");
    send("command", "playVideo");
  }, [send]);
  useEffect(() => { reconnectAttempt.current = 0; }, [src, reloadToken]);
  const clearReveal = useCallback(() => {
    if (reveal.current !== null) {
      clearTimeout(reveal.current);
      reveal.current = null;
    }
  }, []);
  useLayoutEffect(() => {
    ready.current = false;
    playedFrame.current=false;
    lastState.current = null;
    lastStart.current = 0;
    // The iframe generation changed; reset only its external playback state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase(embedSrc?"connecting":"error");
    clearReveal();
    if(!embedSrc)return;
    const liveEdge = createLiveEdgeSync();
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
        ready.current = true;
        if(coveredRef.current){send("command","mute");if(pauseCoveredRef.current)send("command","pauseVideo")}
        startAutomatically();
      }
      if (data.event === "onError") {
        setWarmPause(false);
        ready.current = true;
        clearReveal();
        setPhase("error");
        return;
      }
      if (data.event === "onAutoplayBlocked") {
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
      if (!coveredRef.current && document.visibilityState === 'visible' && navigator.onLine !== false) {
        const seek = liveEdge.observe(typeof data.info === 'object' ? data.info : {playerState: state});
        if (seek !== null) send('command', 'seekTo', [seek, true]);
      }
      if (typeof state !== "number" || state === lastState.current) return;
      // Some embeds deliver their initial state after the one-shot onReady
      // event. That state must also complete the handshake and start playback.
      ready.current = true;
      lastState.current = state;
      clearReveal();
      if (state === 1) {
        if(coveredRef.current){send("command","mute");if(pauseCoveredRef.current)send("command","pauseVideo")}
        reveal.current = setTimeout(() => {
          reveal.current = null;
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
    return () => {
      clearInterval(handshake);
      clearReveal();
      window.removeEventListener("message", onMessage);
    };
  }, [src, embedSrc, reload, reloadToken, iframeRef, send, listen, clearReveal, startAutomatically]);
  useLayoutEffect(()=>{
    const revealing=wasCovered.current&&!covered;
    wasCovered.current=covered;
    if(covered){
      restoreAudio.current=false;
      send('command','mute');
      if(pauseWhileCovered&&phase!=='ended'&&phase!=='error')send('command','pauseVideo');
      return;
    }
    if(revealing)restoreAudio.current=true;
    if(!restoreAudio.current||safety.reason||safety.checking)return;
    if(phase==='playing'){
      send('command',readMutePreference()?'mute':'unMute');
      restoreAudio.current=false;
    }else if(phase==='connecting'||phase==='buffering'){
      // Native replay can pause YouTube on phones. Resume the existing iframe;
      // its live-edge observer corrects drift once playback telemetry returns.
      startAutomatically();
    }
  },[covered,pauseWhileCovered,phase,safety.reason,safety.checking,send,startAutomatically]);
  const warmFrame=keepWarmLiveFrame({covered,eligible:warmPause,phase,expired:warmExpired,online:navigator.onLine!==false,blocked:!!safety.reason||safety.checking});
  useEffect(()=>{
    if(!warmFrame)return;
    const expire=()=>setWarmExpired(true),timer=setTimeout(expire,LIVE_REVEAL_GRACE_MS);
    window.addEventListener('offline',expire);
    return()=>{clearTimeout(timer);window.removeEventListener('offline',expire)};
  },[warmFrame]);
  useEffect(() => {
    if (covered || (phase !== "connecting" && phase !== "buffering") || safety.reason || safety.checking) return;
    const resume = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      if (!ready.current) listen();
      startAutomatically();
    };
    // Nudge an idle player without remounting it. Buffering gets more time and
    // is not interrupted by repeated play commands.
    const nudge = phase === "connecting" ? setInterval(resume, 1500) : null;
    let timer: ReturnType<typeof setTimeout>;
    const reconnect = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) {
        timer = setTimeout(reconnect, 5000);
        return;
      }
      reconnectAttempt.current = Math.min(reconnectAttempt.current + 1, 2);
      setWarmPause(false);setWarmExpired(false);
      setPhase("connecting");
      setReload(value => value + 1);
    };
    timer = setTimeout(reconnect, Math.min((phase === "buffering" ? 30000 : 15000) * 2 ** reconnectAttempt.current, 60000));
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
  }, [covered,phase, reload, src, reloadToken, safety.reason, safety.checking, listen, startAutomatically]);
  const load = () => {
    if (!livePlayerOrigin(iframeRef.current?.src || "")) return;
    // YouTube can report playback before the iframe load event. Keep that
    // confirmed state; resetting it here can cover an already-playing stream.
    listen();
    if (phase === "connecting" || phase === "buffering") startAutomatically();
    onFrameLoad();
  };
  const retry = () => {
    clearReveal();setWarmPause(false);setWarmExpired(false);
    setPhase("connecting");
    setReload((value) => value + 1);
  };
  const watchId = embedSrc.split("/embed/")[1]?.split("?")[0] || "",
    watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(watchId)}`;
  if (safety.reason) {
    const stopped = (
      <div
        data-live-auto-stopped={safety.reason}
        data-live-interruption-notice
        role="status"
        className="live-player-cover absolute inset-0 z-40 flex h-full w-full flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-5 text-center text-white"
      >
        <LiveInterruptionNotice t={t} ended={safety.reason === "ended"}/>
      </div>
    );
    return coverHost?createPortal(stopped,coverHost):stopped;
  }
  const cover = (phase !== 'playing'&&!warmFrame) || safety.checking ? (
    phase === 'error' && !safety.checking ? (
        <div data-player-cover data-live-error className="live-player-cover absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-4 py-3 text-center text-white">
            <span aria-hidden="true" className="text-xl text-[var(--gold)]"><FaExclamationTriangle/></span>
            <p role="status" className="text-sm leading-relaxed text-white/85">{t('player_error')}</p>
            <button type="button" onClick={retry} className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--gold)]/40 px-3 py-2 text-xs font-bold text-[var(--gold)]"><FaRedo aria-hidden="true"/>{t('retry')}</button>
            {watchId&&<a href={watchUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-xs text-white/75 underline">{t('player_open_youtube')}</a>}
        </div>
    ) : <LiveLoadingNotice t={t} state={safety.checking || phase === 'ended' ? 'checking' : phase === 'buffering' ? 'buffering' : 'connecting'}/>
  ) : null;
  return (
    <div data-live-player-container className="relative flex h-full w-full items-center justify-center">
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
        data-live-covered={covered?'true':undefined}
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
