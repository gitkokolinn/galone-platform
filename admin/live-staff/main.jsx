import {restoreSession} from '../shared/restoreSession';
import {createLiveRecoveryPublisher} from '../../shared/liveRecovery.js';
import AlertToggle from '../shared/AlertToggle';
import {useAlerts} from '../shared/useAlerts';
import {DEFAULT_ALERT_VOLUME} from '../shared/alertSound';
import {validateStaffVideo} from './videoFile';
import AnimalDiceBox from './AnimalDiceBox.jsx';
import StaffHistory from './StaffHistory';
import useStreamDraft from './useStreamDraft';
import useClipboardLink from './useClipboardLink';
import {clipboardFeedback,clearClipboardFeedback} from './clipboardLink';
import {confirmationVerb,confirmationHelp,actionSuccess,actionConfirmed,uncertainAction} from './staffActions';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  Bell,
  LogOut,
  Radio,
  RefreshCw,
  Play,
  Square,
  Check,
  AlertTriangle,
  Video,
  Upload,
  ExternalLink,
  Settings,
  History,
  X,
  ChevronRight,
} from "lucide-react";
import "./style.css";
import useAutoLivePause from "./useAutoLivePause.js";
import { roundReminder } from "./roundReminders.js";
import { liveWarning, broadcastReport } from "./liveHealth.js";
import { words, requestErrorMessage } from "./messages.js";
import CameraRecorder from "./CameraRecorder.jsx";
import ResultPicker, { animals } from "./ResultPicker.jsx";
import {createLiveEdgeSync} from '../../shared/livePlayback.js';
import {liveEmbedUrl} from '../../shared/liveEmbed.js';
const API = "/api/live-staff";
function App() {
  const lang = "my";
  const t = words[lang];
  const [session, setSession] = useState(null),
    [loaded, setLoaded] = useState(false),
    [startupError, setStartupError] = useState(""),
    [sessionAttempt, setSessionAttempt] = useState(0),
    [logoutError, setLogoutError] = useState(""),
    [data, setData] = useState(null),
    [connected, setConnected] = useState(false),
    [now, setNow] = useState(Date.now()),
    [busy, setBusy] = useState(false),
    [pauseBusy, setPauseBusy] = useState(false),
    [operation,setOperation]=useState(null),
    [notice, setNotice] = useState(null),
    [confirmation, setConfirmation] = useState(null),
    [selected, setSelected] = useState([]),
    [volume, setVolume] = useState(DEFAULT_ALERT_VOLUME),
    [file, setFile] = useState(null),
    [fileChecking, setFileChecking] = useState(false),
    [fileError, setFileError] = useState(""),
    [recorded, setRecorded] = useState(false),
    [cameraActive, setCameraActive] = useState(false),
    [clip, setClip] = useState(""),
    [progress, setProgress] = useState(0),
    [reload, setReload] = useState(0),
    [videoState, setVideoState] = useState("unknown"),
    [broadcast, setBroadcast] = useState("unknown"),
    [videoFreshness, setVideoFreshness] = useState({generation:"",state:"checking"}),
    [aux, setAux] = useState(null),
    [historyFilters,setHistoryFilters]=useState({source:'round',drawing_id:'',kind:'',from:'',to:''});
  const streamDraft=useStreamDraft(data?.live,session?.id||session?.username||'');
  const url=streamDraft.value;
  const playerGeneration=JSON.stringify([data?.live?.video,data?.live?.revision,data?.live?.video_status,reload]);
  const freshnessState=videoFreshness.generation===playerGeneration?videoFreshness.state:"checking";
  const alerts=useAlerts(volume);
  const sound=alerts.enabled;
  const completedLocally = useRef(null),
    startedLocally = useRef(null);
  const reminderPlayed = useRef(new Set()),
    lastBeep = useRef(0);
  const auxDialog = useRef(null),
    lastNotice = useRef({ signature: "", at: 0 });
  const csrf = useRef(""),
    cursor = useRef(null),
    audio = useRef(null),
    soundEnabled = useRef(false),
    volumeRef = useRef(DEFAULT_ALERT_VOLUME),
    lastSound = useRef(0),
    lastGood = useRef(0),
    stateRead = useRef(0),
    stateFlight = useRef(null),
    actionFlight = useRef(false),
    pendingAction = useRef(null),
    sessionEpoch = useRef(0),
    fileRead = useRef(0),
    fileProbe = useRef(null),
    frame = useRef(null),
    dialog = useRef(null),
    cancelButton = useRef(null),
    offset = useRef(0),
    lastVideoMessage = useRef(0),
    videoStarted = useRef(Date.now()),
    videoStateSince = useRef(Date.now());
  const playerReady = useRef(false), playerState = useRef(null), lastPlay = useRef(0),
    playerFault = useRef(false), playerEnded = useRef(false), playerBroadcast = useRef("unknown"),
    playerFreshness = useRef("checking");
  const recoveryAllowed=useRef(false),lastAutoRecovery=useRef(-Infinity);
  useLayoutEffect(()=>{
    recoveryAllowed.current=!!data?.drawing?.betting_state?.can_bet&&!data?.drawing?.game_paused&&!data?.drawing?.result_publish_at&&data?.live?.video_status==='resume'&&!cameraActive;
  },[data?.drawing?.betting_state?.can_bet,data?.drawing?.game_paused,data?.drawing?.result_publish_at,data?.live?.video_status,cameraActive]);
  const sendPlayer = useCallback((event, func, args = []) => {
    const el = frame.current;
    if (!el) return;
    const origin = new URL(el.src).origin;
    if (!['https://www.youtube.com','https://www.youtube-nocookie.com'].includes(origin)) return;
    el.contentWindow?.postMessage(JSON.stringify(event === 'command'
      ? {event, func, args} : {event, id:'galone-staff',channel:'widget'}), origin);
  }, []);
  const listenPlayer = useCallback(() => {
    sendPlayer('listening');
    for (const name of ['onReady','onStateChange','onError','onAutoplayBlocked'])
      sendPlayer('command','addEventListener',[name]);
  }, [sendPlayer]);
  const startPlayer = useCallback(() => {
    if (playerFault.current || playerEnded.current || playerBroadcast.current === 'recorded' ||
        [0,1].includes(playerState.current) || document.visibilityState !== 'visible' ||
        navigator.onLine === false || Date.now()-lastPlay.current<1000) return;
    lastPlay.current=Date.now();
    sendPlayer('command','mute');sendPlayer('command','playVideo');
  }, [sendPlayer]);
  const clearSession=useCallback(()=>{
    sessionEpoch.current++;stateRead.current++;stateFlight.current?.abort.abort();
    csrf.current="";cursor.current=null;lastGood.current=0;
    setSession(null);setData(null);setConnected(false);
    pendingAction.current=null;setNotice(null);setOperation(null);
    setLogoutError("");setAux(null);setConfirmation(null);setSelected([]);setFile(null);
  },[]);
  const request = useCallback(async (path, { method = "GET", body, signal } = {}) => {
    const generation=sessionEpoch.current;
    try {
    const response = await fetch(API + path, {
      method,
      credentials: "include",
      signal: signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000),
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(method !== "GET" ? { "X-Live-Staff-CSRF": csrf.current } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401 && generation===sessionEpoch.current && path!=="/logout")clearSession();
      throw Object.assign(new Error(result.detail || "ဆောင်ရွက်မရသေးပါ။ ပြန်စမ်းပေးပါ။"),{status:response.status});
    }
    return result;
    } catch (error) {
      if (signal?.aborted) throw error;
      throw Object.assign(new Error(requestErrorMessage(error, lang)), {status:error?.status, cause:error});
    }
  }, [clearSession]);
  const announce = useCallback((text, error = false, options = {}) => {
    const at=Date.now(),signature=String(error)+text;
    if(lastNotice.current.signature===signature&&at-lastNotice.current.at<3000)return;
    lastNotice.current={signature,at};setNotice({text,error,...options});
  },[]);
  const clipboardNotice=useCallback((text,error)=>setNotice(current=>clipboardFeedback(current,text,error)),[]);
  const clearClipboardNotice=useCallback(()=>{lastNotice.current={signature:'',at:0};setNotice(clearClipboardFeedback)},[]);
  const clipboard=useClipboardLink({enabled:aux==='settings',value:url,onValue:streamDraft.setValue,onNotice:clipboardNotice});
  const closeAux=()=>{clipboard.cancel();clearClipboardNotice();setAux(null)};
  const playSound=alerts.play;
  const refresh = useCallback(({force=false}={}) => {
    if(actionFlight.current&&!force)return Promise.resolve(false);
    if(stateFlight.current&&!force)return stateFlight.current.promise;
    if(force){stateRead.current++;stateFlight.current?.abort.abort();setConnected(false)}
    const read={id:++stateRead.current,epoch:sessionEpoch.current,abort:new AbortController(),promise:null};
    stateFlight.current=read;
    read.promise=(async()=>{
    try {
      const result = await request(
        "/state" + (cursor.current === null ? "" : `?after=${cursor.current}`),
        {signal:read.abort.signal},
      );
      if(read.id!==stateRead.current||read.epoch!==sessionEpoch.current)return false;
      if(!Array.isArray(result.events)||!Number.isSafeInteger(Number(result.cursor))||!Number.isFinite(Date.parse(result.server_time)))throw Error(t.requestInvalid);
      offset.current = Date.parse(result.server_time) - Date.now();
      const initial = cursor.current === null;
      cursor.current = Number(result.cursor);
      lastGood.current = Date.now();
      setConnected(true);
      setData((old) => ({
        ...result,
        events: initial
          ? result.events
          : [...(old?.events || []), ...result.events]
              .filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i)
              .slice(-20),
      }));
      const pending=pendingAction.current;
      if(pending&&actionConfirmed(pending.path,pending.body,result)){
        pendingAction.current=null;
        announce(actionSuccess(pending.path,pending.body,{pending:!!result.drawing?.result_publish_at}));
      }
      if (!initial) {
        const latest = result.events
          .filter(
            (e) =>
              e.kind === "betting_closed" &&
              Number(e.drawing_id) === Number(result.drawing?.id) &&
              result.drawing?.status === "closed" &&
              result.drawing?.resultOne === "none" &&
              Number(result.drawing?.id) !== completedLocally.current &&
              !result.drawing?.game_paused,
          )
          .at(-1);
        if (latest && latest.id > lastSound.current) {
          lastSound.current = latest.id;
          await playSound(latest.kind);
        }
      }
      return true;
    } catch (error) {
      if(read.abort.signal.aborted||read.id!==stateRead.current||read.epoch!==sessionEpoch.current)return false;
      if (!lastGood.current&&!pendingAction.current) setNotice({ error: true, text: error.message });
      setConnected(false);
      return false;
    } finally {
      if(stateFlight.current===read)stateFlight.current=null;
    }
    })();return read.promise;
  }, [request, playSound,announce]);
  const setBettingPaused = async (paused) => {
    if (pauseBusy) return;
    setPauseBusy(true);
    try {
      const result = await request("/betting-pause", { method: "POST", body: { paused } });
      announce(result.betting_paused ? "လောင်းကြေး ရပ်နားထားပြီးပါပြီ။" : "လောင်းကြေး ပြန်လည်ဖွင့်ပေးပြီးပါပြီ။");
      await refresh({ force: true });
    } catch (error) {
      announce(error?.message || "လောင်းကြေး အခြေအနေ ပြောင်းလဲမှု မအောင်မြင်ပါ။", true);
    } finally {
      setPauseBusy(false);
    }
  };
  useEffect(() => {
    const abort=new AbortController();
    setStartupError("");
    void restoreSession(signal=>request('/session',{signal}),{signal:abort.signal,onRetry:error=>{
      if(!abort.signal.aborted)setStartupError(error.status>=500?t.requestNetwork:error.message);
    }}).then(value=>{
      if(abort.signal.aborted)return;
      if(value){csrf.current=value.csrf;setSession(value.staff)}
      setLoaded(true);
    });
    return () => {abort.abort();audio.current?.pause()};
  }, [request,sessionAttempt]);
  useEffect(() => {
    sessionEpoch.current++;
    if (!session) return;
    cursor.current = null;
    lastGood.current = 0;
    completedLocally.current = null;
    startedLocally.current = null;
    lastSound.current = 0;
    reminderPlayed.current.clear();
    setData(null);
    refresh({force:true});
    const interval = setInterval(refresh, 2000);
    return () => {clearInterval(interval);sessionEpoch.current++;stateRead.current++;stateFlight.current?.abort.abort()};
  }, [session, refresh]);
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
      if (lastGood.current && Date.now() - lastGood.current > 6500)
        setConnected(false);
    }, 500);
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    document.documentElement.lang = "my";
  }, []);
  useEffect(() => {
    if (!notice||notice.persistent) return;
    const timer = setTimeout(
      () => setNotice((current) => (current === notice ? null : current)),
      notice.error ? 7000 : 2500,
    );
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (aux) {
      auxDialog.current?.showModal();
    } else auxDialog.current?.close();
  }, [aux]);

  useEffect(() => {
    fileRead.current++;fileProbe.current?.abort();setFileChecking(false);setFileError("");
    setSelected([]);
    setFile(null);
    setRecorded(false);
    return()=>{fileRead.current++;fileProbe.current?.abort()};
  }, [data?.drawing?.id]);
  useEffect(() => {
    setVideoState("unknown");
    setBroadcast("unknown");
    lastVideoMessage.current = 0;
    videoStarted.current = Date.now();
    videoStateSince.current = Date.now();
    playerReady.current=false;playerState.current=null;lastPlay.current=0;
    playerFault.current=false;playerEnded.current=false;playerBroadcast.current="unknown";
    playerFreshness.current="checking";setVideoFreshness({generation:playerGeneration,state:"checking"});
  }, [playerGeneration]);
  useEffect(() => {
    if (!file) {
      setClip("");
      return;
    }
    const object = URL.createObjectURL(file);
    setClip(object);
    return () => URL.revokeObjectURL(object);
  }, [file]);
  useEffect(() => {
    if (confirmation) {
      dialog.current?.showModal();
      cancelButton.current?.focus();
    } else dialog.current?.close();
  }, [confirmation]);
  useEffect(() => {
    const liveEdge = createLiveEdgeSync();
    const recovery=createLiveRecoveryPublisher({send:(body,{signal})=>request('/live-health',{method:'POST',body,signal})});
    let wasUnavailable = document.visibilityState !== 'visible' || navigator.onLine === false;
    const onMessage = (event) => {
      if (
        ![
          "https://www.youtube.com",
          "https://www.youtube-nocookie.com",
        ].includes(event.origin) ||
        event.source !== frame.current?.contentWindow
      )
        return;
      let value;
      try {
        value =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      const reportedVideo = value?.info?.videoData?.video_id;
      const currentVideo = frame.current?.src.split('/embed/')[1]?.split('?')[0];
      if (reportedVideo && reportedVideo !== currentVideo) return;
      if (!value || typeof value !== 'object') return;
      lastVideoMessage.current = Date.now();
      if (value?.info?.muted === false || value?.event === "onReady") {
        for (const [func, args] of [
          ["mute", []],
          ["setVolume", [0]],
        ])
          frame.current?.contentWindow?.postMessage(
            JSON.stringify({ event: "command", func, args }),
            event.origin,
          );
      }
      const report = broadcastReport(value?.info);
      if (report) {playerBroadcast.current=report;setBroadcast(report);}
      if (value?.event === "onAutoplayBlocked" && !playerFault.current && !playerEnded.current) setVideoState("blocked");
      if (value?.event === "onReady") {
        playerReady.current=true;
        // Ready can arrive late or more than once. It must not restart an
        // ended/error/recorded player or start playback while hidden/offline.
        startPlayer();
      }
      const reportedState =
        ["infoDelivery", "initialDelivery"].includes(value?.event)
          ? value.info?.playerState
          : value?.event === "onStateChange"
            ? value.info
            : undefined;
      const info = value.info && typeof value.info === 'object'
        ? value.info : value.event === 'onStateChange' ? {playerState:value.info} : {};
      if (value.event === 'onError') playerFault.current=true;
      if (reportedState === 0) playerEnded.current=true;
      // Hidden/offline reports still invalidate stale Live eligibility. Only
      // fresh, visible, online, healthy playback may correct its media edge.
      const allowSeek=document.visibilityState==='visible'&&navigator.onLine!==false&&!playerFault.current&&!playerEnded.current;
      const allowCatchUp=allowSeek&&recoveryAllowed.current;
      const seek=liveEdge.observe(info,{allowSeek,allowCatchUp});
      recovery.observe({video:data?.live?.video,revision:Number(data?.live?.revision),position:info.currentTime,
        healthy:allowSeek&&data?.live?.video_status==='resume'&&playerBroadcast.current==='live'&&liveEdge.hasFreshFrame()&&info.playerState===1,
        visible:document.visibilityState==='visible',online:navigator.onLine!==false});
      if(seek!==null){sendPlayer('command','mute');sendPlayer('command','seekTo',[seek,true]);}
      if(liveEdge.hasFreshFrame() && !playerFault.current && !playerEnded.current){
        playerFreshness.current="ready";
        setVideoFreshness(previous=>previous.generation===playerGeneration&&previous.state==="ready"
          ?previous:{generation:playerGeneration,state:"ready"});
      }
      if ([-1,0,1,2,3,5].includes(reportedState)) {
        playerReady.current=true;
        playerState.current=reportedState;
        // Initial telemetry can arrive without the one-shot onReady event.
        if([-1,2,5].includes(reportedState))startPlayer();
        const nextState =
          { 1: "playing", 2: "stopped", 3: "buffering", 0: "ended" }[
            reportedState
          ] || "unknown";
        if(!playerFault.current && (!playerEnded.current || reportedState===0))setVideoState((previous) => {
          if (previous !== nextState) videoStateSince.current = Date.now();
          return nextState;
        });
      }
      if (value?.event === "onError") setVideoState("playerError");
      if(liveEdge.needsFreshStart({allowed:allowCatchUp,lastRestartAt:lastAutoRecovery.current})){
        lastAutoRecovery.current=performance.now();setReload(value=>value+1);
      }
    };
    window.addEventListener("message", onMessage);
    listenPlayer();
    const handshake=setInterval(()=>{
      if(!playerReady.current)listenPlayer();
    },500);
    const nudge=setInterval(()=>{
      if([-1,2,5,null].includes(playerState.current))startPlayer();
    },1500);
    // Refresh full metadata after the one-shot initial delivery, without
    // changing the iframe or repeatedly adding event subscriptions.
    const telemetry=setInterval(()=>{
      if(document.visibilityState==='visible'&&navigator.onLine!==false)sendPlayer('listening');
    },5000);
    const resume=(event)=>{
      if(document.visibilityState!=='visible'||navigator.onLine===false){wasUnavailable=true;return;}
      if(wasUnavailable||event?.type==='pageshow'&&event.persisted){
        const current=liveEdge.hasFreshFrame();liveEdge.requestFresh();wasUnavailable=false;
        if(!current&&!playerFault.current&&!playerEnded.current&&playerFreshness.current!=='failed'){
          playerFreshness.current="checking";setVideoFreshness({generation:playerGeneration,state:"checking"});
        }
      }
      sendPlayer('listening');startPlayer();
    };
    window.addEventListener('online',resume);window.addEventListener('offline',resume);
    window.addEventListener('pageshow',resume);document.addEventListener('visibilitychange',resume);
    return () => {
      clearInterval(handshake);clearInterval(nudge);clearInterval(telemetry);
      recovery.stop();
      window.removeEventListener('message',onMessage);
      window.removeEventListener('online',resume);window.removeEventListener('offline',resume);
      window.removeEventListener('pageshow',resume);document.removeEventListener('visibilitychange',resume);
    };
  }, [playerGeneration,listenPlayer,sendPlayer,startPlayer,request]);
  useEffect(()=>{
    if(freshnessState!=="checking" || data?.live?.video_status==="pause" || !liveEmbedUrl(data?.live?.video,location.origin))return;
    // Only spend the verification budget while staff can view the monitor.
    // Failure changes this card, never the round controls or public Live state.
    let remaining=15000,started=null,timer;
    const schedule=()=>{
      clearTimeout(timer);
      if(started!==null){remaining=Math.max(0,remaining-(performance.now()-started));started=null;}
      if(playerFreshness.current!=="checking")return;
      if(document.visibilityState!=='visible'||navigator.onLine===false||playerFault.current||playerEnded.current||playerBroadcast.current==='recorded')return;
      if(remaining<=0){playerFreshness.current="failed";setVideoFreshness({generation:playerGeneration,state:"failed"});return;}
      started=performance.now();timer=setTimeout(schedule,remaining);
    };
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',schedule);window.addEventListener('offline',schedule);
    schedule();
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);window.removeEventListener('online',schedule);window.removeEventListener('offline',schedule)};
  },[playerGeneration,freshnessState]);
  useAutoLivePause({
    live: data?.live,
    state: videoState,
    broadcast,
    lastMessage: lastVideoMessage,
    connected,
    request,
    refresh,
  });
  const drawing = data?.drawing,
    id = drawing?.id??0,
    unfinished = drawing?.resultOne === "none",
    evidence = drawing?.tilted_video,
    pendingEvidence = evidence && evidence.status !== "complete",
    canUse = !!session && !!data && connected && !busy;
  const pendingResult=!!drawing?.result_publish_at;
  const pendingTilted=pendingResult&&drawing?.result_pending_reason==='an_sao';
  const publishSeconds=Math.max(0,Math.ceil((Date.parse(drawing?.result_publish_at||'')-now-offset.current)/1000))||0;
  const state = pendingResult ? 'publishing' : unfinished
    ? drawing.status === "active"
      ? "open"
      : drawing.draw_started_at
        ? "drawn"
        : "closed"
    : "done";
  const remaining =
    Math.max(
      0,
      Math.ceil(
        (Date.parse(drawing?.betting_deadline_at || "") -
          (now + offset.current)) /
          1000,
      ),
    ) || 0;
  const manualSeconds = Math.max(
    0,
    Math.ceil(
      (Date.parse(drawing?.auto_result_at || "") - (now + offset.current)) / 1000,
    ),
  ) || 0;
  const videoURL = liveEmbedUrl(data?.live?.video, location.origin);
  const liveAlert = videoURL
    ? liveWarning({
        state: videoState,
        broadcast,
        lastMessage: lastVideoMessage.current,
        started: videoStarted.current,
        stateSince: videoStateSince.current,
        now,
        publicStatus: data?.live?.video_status,
      })
    : null;
  const livePaused = data?.live?.video_status === "pause";
  const liveWarningText = livePaused
    ? data?.live?.auto_pause_reason === "ended"
      ? "တိုက်ရိုက် ပြီးဆုံးသွားလို့ ရပ်ထားပါတယ်။"
      : data?.live?.auto_pause_reason === "not_live"
        ? "လက်ရှိဗီဒီယိုသည် တိုက်ရိုက်မဟုတ်သဖြင့် ရပ်ထားပါတယ်။"
        : "တိုက်ရိုက် ရပ်ထားပါတယ်။"
    : t[liveAlert];
  const definiteLiveAlert=["livePaused","liveError","liveEnded","liveStopped","notLive"].includes(liveAlert);
  const freshnessNotice=videoURL&&!livePaused&&!definiteLiveAlert&&freshnessState!=="ready";
  const monitorAlert=freshnessNotice?(freshnessState==="failed"?"liveUnverified":"liveChecking"):liveAlert;
  const monitorWarningText=freshnessNotice?(freshnessState==="failed"
    ?"လက်ရှိတိုက်ရိုက်ကို အတည်မပြုနိုင်သေးပါ။ အောက်က ပြန်ဖွင့်မည် ကို နှိပ်ပြီး ပြန်စစ်ပေးပါ။"
    :"လက်ရှိတိုက်ရိုက်ထုတ်လွှင့်မှုနှင့် ချိတ်ဆက်နေပါတယ်။"):liveWarningText;
  const autoNext =
    !!drawing?.ended_at &&
    !drawing.cancel_reason &&
    !drawing.game_paused &&
    !drawing.closing_requested &&
    drawing.operation !== "break";
  const nextSeconds = Math.max(
    0,
    Math.ceil(
      (Date.parse(drawing?.ended_at || "") + 10000 - now - offset.current) /
        1000,
    ),
  );
  const reminder = roundReminder(drawing, Date.now() + offset.current);
  useEffect(() => {
    if (
      !sound ||
      busy ||
      !connected ||
      Date.now() - lastGood.current > 6500 ||
      !reminder ||
      reminderPlayed.current.has(reminder.key) ||
      (reminder.kind === "draw" &&
        startedLocally.current === Number(drawing?.id)) ||
      completedLocally.current === Number(drawing?.id)
    )
      return;
    reminderPlayed.current.add(reminder.key);
    if (reminderPlayed.current.size > 300)
      reminderPlayed.current = new Set([reminder.key]);
    void playSound("reminder");
  }, [reminder?.key, sound, connected, busy, playSound]);
  useEffect(() => {
    if (drawing && (drawing.resultOne !== "none" || drawing.game_paused || drawing.result_publish_at))
      audio.current?.pause();
  }, [drawing?.id, drawing?.resultOne, drawing?.game_paused,drawing?.result_publish_at]);
  async function operate(path, body, {onAccepted}={}) {
    if(actionFlight.current)return false;
    actionFlight.current=true;pendingAction.current=null;setOperation({path,body,phase:"sending"});
    const generation=sessionEpoch.current;
    stateRead.current++;stateFlight.current?.abort.abort();
    setConnected(false);
    setBusy(true);
    setNotice(null);
    try {
      const response=await request(path, { method: "POST", body });
      if(generation!==sessionEpoch.current)return false;
      if (path === "/round/draw")
        startedLocally.current = Number(body.drawing_id);
      if (path === "/round/result" || path === "/round/cancel") {
        completedLocally.current = Number(body.drawing_id);
        audio.current?.pause();
      }
      onAccepted?.(response);
      setOperation({path,body,phase:"accepted"});
      announce(actionSuccess(path,body,response));
      await refresh({force:true});
      if(path === "/round/cancel" && body.reason === "an_sao")setAux("evidence");
      return true;
    } catch (error) {
      if(generation!==sessionEpoch.current)return false;
      setOperation({path,body,phase:'checking'});
      if(uncertainAction(error)){
        pendingAction.current={path,body};
        announce('ဆာဗာအဖြေ မရသေးသဖြင့် ဆောင်ရွက်ပြီး/မပြီး အတည်မပြုနိုင်သေးပါ။ ထပ်မပို့ဘဲ အခြေအနေကို ပြန်စစ်ပေးပါ။',true,{persistent:true,uncertain:true});
      }else announce(error.message,true);
      await refresh({force:true});
      return false;
    } finally {
      actionFlight.current=false;setOperation(null);
      setBusy(false);
    }
  }
  function ask(label, action, extra = {}, help) {
    if (action === "start" || action === "restart") {
      if (streamDraft.dirty) {
        setAux("settings");
        announce("Live လင့်ခ်အသစ် မသိမ်းရသေးပါ။ လင့်ခ်ကို အရင်သိမ်းပြီးမှ ပွဲစတင်ပေးပါ။", true);
        return;
      }
      if (Number.isSafeInteger(data?.live?.revision) && data.live.revision > 0)
        extra = {...extra, expected_live_video: data.live.video || "", expected_live_revision: data.live.revision};
    }
    setConfirmation({ label, action, extra, help, drawingId: id });
  }
  async function logout(){
    if(actionFlight.current||busy)return;
    actionFlight.current=true;
    const generation=sessionEpoch.current;
    stateRead.current++;stateFlight.current?.abort.abort();setConnected(false);setBusy(true);setLogoutError("");
    try{
      await request('/logout',{method:'POST',body:{}});
      if(generation===sessionEpoch.current)clearSession();
    }catch(error){
      if(error.status===401){clearSession();return}
      if(generation!==sessionEpoch.current)return;
      try{
        const current=await request('/session');
        if(generation!==sessionEpoch.current)return;
        csrf.current=current.csrf;
        setLogoutError("အကောင့်မှ မထွက်ရသေးပါ။ ခဏစောင့်ပြီး ပြန်ထွက်ပေးပါ။");
        await refresh({force:true});
      }catch(check){
        if(check.status!==401&&generation===sessionEpoch.current){
          setLogoutError("အကောင့်ထွက်ပြီး/မပြီး အတည်မပြုနိုင်သေးပါ။ ချိတ်ဆက်မှု ပြန်ရလျှင် ပြန်ထွက်ပေးပါ။");
          await refresh({force:true});
        }
      }
    }finally{actionFlight.current=false;setBusy(false)}
  }
  async function confirm() {
    const item = confirmation;
    setConfirmation(null);
    if (item.action === "logout") {
      await logout();
      return;
    }
    if (item.action === "upload") {
      await upload(item.drawingId);
      return;
    }
    if ((item.action === "start" || item.action === "restart") && streamDraft.dirty) {
      setAux("settings");
      announce("Live လင့်ခ်အသစ် မသိမ်းရသေးပါ။ လင့်ခ်ကို အရင်သိမ်းပြီးမှ ပွဲစတင်ပေးပါ။", true);
      return;
    }
    await operate("/round/" + item.action, {
      drawing_id: item.drawingId,
      ...item.extra,
    });
  }
  const cameraActiveChanged=useCallback(active=>{
    setCameraActive(active);
    if(active){fileRead.current++;fileProbe.current?.abort();setFileChecking(false);setFileError("")}
  },[]);
  const cameraClipChanged=useCallback(value=>{
    fileRead.current++;fileProbe.current?.abort();setFileChecking(false);setFileError("");setFile(value);setRecorded(!!value);
  },[]);
  async function selectVideo(event){
    const input=event.currentTarget,item=input.files?.[0],read=++fileRead.current;
    fileProbe.current?.abort();setFile(null);setRecorded(false);setFileError("");
    if(!item){setFileChecking(false);return}
    const abort=new AbortController();fileProbe.current=abort;setFileChecking(true);
    try{await validateStaffVideo(item,{signal:abort.signal});if(read===fileRead.current&&!abort.signal.aborted)setFile(item)}
    catch(error){if(read===fileRead.current&&!abort.signal.aborted){setFileError(error.message);input.value=""}}
    finally{if(read===fileRead.current){fileProbe.current=null;setFileChecking(false)}}
  }
  async function upload(drawingId) {
    if (!file||busy) return;
    const generation=sessionEpoch.current;
    pendingAction.current=null;
    setBusy(true);
    setProgress(0);
    setNotice(null);
    try {
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(
          "POST",
          API + (recorded ? "/replay-recording/" : "/replay/") + drawingId,
        );
        xhr.withCredentials = true;
        xhr.setRequestHeader(
          "Content-Type",
          recorded ? file.type.split(";")[0] : "video/mp4",
        );
        xhr.setRequestHeader("X-Live-Staff-CSRF", csrf.current);
        xhr.timeout = recorded ? 180000 : 120000;
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable)
            setProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => {
          let result;
          try {
            result = JSON.parse(xhr.responseText);
          } catch {
            result = {};
          }
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(Object.assign(new Error(result.detail || t.error),{status:xhr.status}));
        };
        xhr.onerror = () => reject(new Error(t.error));
        xhr.ontimeout = () => reject(new Error(t.error));
        xhr.send(file);
      });
      if(generation!==sessionEpoch.current)return;
      setFile(null);
      announce(actionSuccess("/video",{drawing_id:drawingId}));
      await refresh({force:true});
    } catch (error) {
      if(generation!==sessionEpoch.current)return;
      if(uncertainAction(error)){
        pendingAction.current={path:'/video',body:{drawing_id:drawingId}};
        announce('ဗီဒီယိုကို လက်ခံပြီး/မပြီး အတည်မပြုနိုင်သေးပါ။ ထပ်မပို့မီ အခြေအနေ ပြန်စစ်ပေးပါ။',true,{persistent:true,uncertain:true});
        await refresh({force:true});
      }else announce(error.message,true);
    } finally {
      setBusy(false);
    }
  }
  const noticeBox = notice && (
    <div
      data-operation-notice={notice.error ? "error" : "success"}
      className={`notice ${notice.error ? "error" : "success"}`}
      role={notice.error ? "alert" : "status"}
    >
      {notice.error ? <AlertTriangle size={19} /> : <Check size={19} />}
      <span>{notice.key ? t[notice.key] : notice.text}{notice.clipboardText&&<small>{notice.clipboardText}</small>}</span>
      {notice.uncertain&&<button className="notice-recheck" data-live-action-recheck disabled={busy} onClick={()=>void refresh({force:true})}>အခြေအနေပြန်စစ်မည်</button>}
      <button onClick={() => setNotice(null)} aria-label="အသိပေးစာပိတ်မည်">
        ×
      </button>
    </div>
  );
  if (!loaded)
    return (
      <main className="login">
        <section className="session-recovery" aria-busy={!startupError}>
          <Radio size={28} aria-hidden="true"/>
          <h1>ဝင်ထားသောအကောင့်ကို စစ်ဆေးနေပါသည်</h1>
          <p role={startupError?"alert":"status"}>{startupError||t.checking}</p>
          {startupError&&<><p className="help">အကောင့်မှ မထွက်သေးပါ။ ချိတ်ဆက်မှု ပြန်ရလျှင် အလိုအလျောက် ဆက်ဖွင့်ပေးပါမယ်။</p><button className="primary" data-live-session-retry onClick={()=>setSessionAttempt(value=>value+1)}><RefreshCw size={17}/>ယခုပြန်စစ်မည်</button></>}
        </section>
      </main>
    );
  if (!session)
    return (
      <main className="login">
        <form
          className="login-card"
          onSubmit={async (event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            setBusy(true);
            setNotice(null);
            try {
              const value = await request("/login", {
                method: "POST",
                body: {
                  username: fields.get("username"),
                  password: fields.get("password"),
                },
              });
              csrf.current = value.csrf;
              alerts.enable();
              setSession(value.staff);
            } catch (error) {
              announce(error.message, true);
            } finally {
              setBusy(false);
            }
          }}
        >
          <img
            className="brand"
            src={`${import.meta.env.BASE_URL}logo.png`}
            alt="ဂလုံးဂလုံး"
          />
          <div className="eyebrow">ဂလုံးဂလုံး • ပွဲထိန်းချုပ်ရေး</div>
          <h1>{t.login}</h1>

          {noticeBox}
          <label>
            {t.username}
            <input
              name="username"
              autoComplete="username"
              required
              maxLength={80}
            />
          </label>
          <label>
            {t.password}
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={200}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? t.busy : t.enter}
            <ChevronRight size={20} />
          </button>
        </form>
      </main>
    );
  return (
    <div className="staff-shell" data-round-state={state}>

      <header>
        <div className="heading">
          <img
            className="brand"
            src={`${import.meta.env.BASE_URL}logo.png`}
            alt="ဂလုံးဂလုံး"
          />
          <h1>ပွဲထိန်းချုပ်ရေး</h1>
        </div>
        <div className="header-actions">
          <AlertToggle alerts={alerts}/>
          <button
            className="quiet icon-only"
            disabled={busy}
            title={t.out}
            aria-label={t.out}
            onClick={() => ask(t.logout, "logout")}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="workspace">
        <div className="connection">
          <span className={connected ? "online-dot" : "offline-dot"} />
          <span>
            {connected ? t.connect : t.checking} · {session.name}
          </span>
          {notice && !aux ? (
            noticeBox
          ) : null}
        </div>
        {!connected && data && (
          <div className="connection-error" role="alert">
            {t.offline}
            <button onClick={refresh}>{t.retry}</button>
          </div>
        )}
        {logoutError&&<div className="connection-error" data-live-logout-error role="alert"><span>{logoutError}</span><button disabled={busy} onClick={()=>void logout()}>ပြန်ထွက်မည်</button></div>}
        {drawing ? (
          <>
            <section className={`round-banner ${state}`}>
              <div>
                <span>{t.round}</span>
                <strong>#{id}</strong>
              </div>
              <h2>
                <span className="status-dot" />
                {drawing.game_paused ? t.modePaused : pendingTilted?t.tiltedSaved:t[state]}
              </h2>
              {state === "open" && (
                <time>
                  {String(Math.floor(remaining / 60)).padStart(2, "0")}:
                  {String(remaining % 60).padStart(2, "0")}
                </time>
              )}
            </section>
            {drawing.total_bet >= 30000 && drawing.status === "closed" && drawing.resultOne === "none" && (
              <section className="round-banner high-bet" data-high-bet role="status">
                <div>
                  <span>လောင်းကြေး</span>
                  <strong>{Number(drawing.total_bet).toLocaleString("en-US")} Ks</strong>
                </div>
                <h2>30,000 ကျော်သွားပါပြီ — Manual result ပေးနိုင်ပါသည်</h2>
                <time>{manualSeconds}s</time>
              </section>
            )}
            <div className="dashboard-grid">
              <section className="panel dice-panel"><h2>Animal Dice</h2><div className="dice-preview"><AnimalDiceBox drawing={drawing} previousResults={data?.previous_results || []}/></div></section>
              <section className="panel operations">
                <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", gap:8}}>
                  <h2>{t.actions}</h2>
                  <button
                    type="button"
                    className="quiet"
                    data-live-betting-pause
                    disabled={pauseBusy}
                    onClick={() => void setBettingPaused(!data?.betting_paused)}
                  >
                    {data?.betting_paused ? "လောင်းကြေး ပြန်ဖွင့်မည်" : "လောင်းကြေး ရပ်မည်"}
                  </button>
                </div>
                <div className="primary-actions">
                  {pendingResult && <div className="result-wait-guide" data-result-pending>
                    <div className="result-wait-heading" role="status"><Radio size={17}/><span>{pendingTilted?'အံစောင်းကို သိမ်းဆည်းပြီးပါပြီ':t.resultSaved}</span><b>{publishSeconds}<small>{t.seconds}</small></b></div>
                    {pendingTilted && <p className="result-wait-next">မစောင့်ဘဲ ဗီဒီယို ရိုက်ပို့နိုင်ပါပြီ။</p>}
                    <details key={`${drawing.id}:${pendingTilted}`}><summary>ကစားသူဘက်မှာ ဘယ်အချိန်ပြမလဲ?</summary><p>{pendingTilted?t.tiltedViewingHelp:t.resultViewingHelp}</p></details>
                  </div>}
                  {autoNext && (
                    <div className="auto-next" role="status">
                      <RefreshCw size={18} />
                      <span>
                        {t.autoNext} <strong>{nextSeconds}</strong> {t.seconds}
                      </span>
                    </div>
                  )}
                  {!unfinished && !pendingEvidence && !autoNext && (
                    <button
                      className="primary"
                      disabled={!canUse}
                      onClick={() => ask(t.restart, "restart")}
                    >
                      <Play size={20} />
                      {t.restart}
                    </button>
                  )}
                  {unfinished && drawing.status === "active" && (
                    <button
                      className="primary amber"
                      disabled={!canUse}
                      onClick={() => ask(t.close, "close")}
                    >
                      <Square size={20} />
                      {t.close}
                    </button>
                  )}
                  {unfinished &&
                    !pendingResult &&
                    drawing.status === "closed" &&
                    !drawing.draw_started_at && (
                      <button
                        className={`primary ${reminder?.kind === "draw" ? "reminder-due" : ""}`}
                        data-reminder={
                          reminder?.kind === "draw" ? "draw" : undefined
                        }
                        disabled={!canUse}
                        onClick={() => ask(t.draw, "draw")}
                      >
                        {reminder?.kind === "draw" ? (
                          <Bell size={20} />
                        ) : (
                          <Play size={20} />
                        )}
                        {t.draw}
                      </button>
                    )}
                  {pendingEvidence && (
                    <button
                      className="primary"
                      disabled={!canUse}
                      onClick={() => setAux("evidence")}
                    >
                      <Upload size={20} />
                      {evidence.status === "waiting" ? t.upload : evidence.status === "queued" ? t.videoSaved : t.showing}
                    </button>
                  )}
                </div>
                {unfinished && !pendingResult && (drawing.draw_started_at || (drawing.status === "closed" && drawing.auto_result_at)) ? (
                  <ResultPicker
                    {...{
                      t:
                        reminder?.kind === "result"
                          ? { ...t, choose: "ရလဒ် ပို့ပေးပါ" }
                          : t,
                      lang,
                      selected,
                      setSelected,
                      canUse,
                      busy,
                      ask,
                    }}
                  />
                ) : (
                  <p className="operation-hint">
                    {pendingResult?null:pendingEvidence
                      ? evidence.status === "waiting"
                        ? t.waitingHelp
                        : evidence.status === "queued" ? t.videoQueuedHelp : t.showingHelp
                      : state === "open"
                        ? t.closeHelp
                        : state === "closed"
                          ? t.resultHelp
                          : ""}
                  </p>
                )}
                <div className="bottom-actions">
                  {unfinished && !pendingResult && (
                    <div className="secondary-actions">
                      <button
                        className="warning"
                        disabled={!canUse}
                        onClick={() =>
                          ask(
                            t.tilted,
                            "cancel",
                            { reason: "an_sao" },
                            t.tiltedHelp,
                          )
                        }
                      >
                        <AlertTriangle size={17} />
                        {t.tilted}
                      </button>
                      <button
                        className="quiet"
                        disabled={!canUse || !!drawing.draw_started_at}
                        onClick={() =>
                          ask(
                            t.cancelRound,
                            "cancel",
                            { reason: "manual" },
                            t.manualHelp,
                          )
                        }
                      >
                        {t.cancelRound}
                      </button>
                    </div>
                  )}
                  <button
                    className="quiet finish"
                    disabled={
                      !canUse ||
                      drawing.closing_requested ||
                      drawing.game_paused
                    }
                    onClick={() => ask(t.finish, "finish", {}, t.finishHelp)}
                  >
                    <Square size={15} />
                    {t.finish}
                  </button>
                </div>
              </section>
            </div>
          </>
        ) : data ? (
          <div className="dashboard-grid" data-live-first-round>
            <section className="panel"><h2>Automated Round</h2><p className="operation-hint">Round automation is running without live video.</p></section>
            <section className="panel operations">
              <h2>ပွဲစဉ်အသစ် စတင်ရန်</h2>
              <p className="operation-hint">ပထမဆုံးပွဲ မစတင်ရသေးပါ။ တိုက်ရိုက်လင့်ခ်ကို စစ်ဆေးပြီး အဆင်သင့်ဖြစ်ပါက ပွဲစတင်ပေးပါ။</p>
              <div className="primary-actions"><button className="primary" disabled={!canUse} onClick={()=>ask('ပွဲစတင်မည်','restart')}><Play size={20}/>ပွဲစတင်မည်</button></div>
            </section>
          </div>
        ) : (
          <section className="panel">
            <p>{t.checking}</p>
            <button onClick={refresh}>{t.retry}</button>
          </section>
        )}
        <footer className="utility-bar">
          <button className="quiet" aria-label={t.events} onClick={() => setAux("history")}>
            <History size={17} />
            <span className="utility-long">{t.events}</span><span className="utility-short">မှတ်တမ်း</span>
          </button>
          <button className="quiet" onClick={() => setAux("settings")}>
            <Settings size={17} />
            ဆက်တင်များ
          </button>
        </footer>
      </main>
      <dialog
        ref={auxDialog}
        className="aux-dialog"
        aria-labelledby="aux-title"
        onCancel={closeAux}
      >
        <div className="aux-heading">
          <h2 id="aux-title">
            {aux === "history"
              ? t.events
              : aux === "evidence"
                ? "အံစောင်းဗီဒီယို"
                : "ဆက်တင်များ"}
          </h2>
          <button
            className="quiet icon-only"
            aria-label="ပိတ်မည်"
            onClick={closeAux}
          >
            <X size={20} />
          </button>
        </div>
        {aux && notice && (
          <div className="aux-feedback">{noticeBox}</div>
        )}
        <div className="aux-content">
          {aux === "history" && data && <StaffHistory request={request} filters={historyFilters} onFiltersChange={setHistoryFilters}/>}
          {aux === "evidence" && pendingEvidence ? (
            <section className="panel evidence">
              <h2>
                <Video size={21} />
                {evidence.status === "waiting" ? t.waiting : evidence.status === "queued" ? t.videoSaved : t.showing}
              </h2>
              <p className="help">
                {evidence.status === "waiting" ? t.waitingHelp : evidence.status === "queued" ? t.videoQueuedHelp : t.showingHelp}
              </p>
              {evidence.status === "waiting" ? (
                <>
                  <CameraRecorder
                    roundId={id}
                    busy={busy}
                    onActive={cameraActiveChanged}
                    onClip={cameraClipChanged}
                  />
                  <details className="camera-fallback">
                    <summary>ကင်မရာမရလျှင် အရန်နည်းဖြင့် ပို့မည်</summary>
                    <label className="upload-picker">
                      {" "}
                      <Upload size={25} />
                      <strong>{t.selectFile}</strong>
                      <span>{t.fileHelp}</span>
                      <input
                        type="file"
                        accept="video/mp4,.mp4"
                        disabled={!canUse}
                        onChange={selectVideo}
                      />
                    </label>
                  </details>
                  {fileChecking&&<p className="help" role="status">ဗီဒီယိုဖိုင်ကို စစ်ဆေးနေပါသည်…</p>}
                  {fileError&&<p className="video-file-error" data-live-file-error role="alert">{fileError}</p>}
                  {file && !cameraActive && (
                    <>
                      <p className="file-name">{file.name}</p>
                      <video
                        key={clip}
                        src={clip}
                        controls
                        playsInline
                        preload="metadata"
                        aria-label={t.preview}
                      />
                    </>
                  )}
                  {busy && file && (
                    <progress max="100" value={progress}>
                      {progress}%
                    </progress>
                  )}
                </>
              ) : evidence.status === "queued" ? (
                <p className="evidence-timer" data-video-queued role="status">{publishSeconds} {t.seconds}</p>
              ) : (
                <>
                  <video
                    src={evidence.url}
                    controls
                    playsInline
                    preload="metadata"
                  />
                  <p className="evidence-timer">
                    {Math.max(
                      0,
                      Math.ceil(
                        (Date.parse(evidence.show_until_at) -
                          (now + offset.current)) /
                          1000,
                      ),
                    ) || 0}{" "}
                    {t.seconds}
                  </p>
                </>
              )}
            </section>
          ) : aux === "evidence" ? (
            <p className="help">
              ဗီဒီယိုပြပြီးပါပြီ။ နောက်ပွဲအခြေအနေကို ပင်မစာမျက်နှာမှာ
              ကြည့်နိုင်ပါပြီ။
            </p>
          ) : null}
        </div>
        {aux === "evidence" &&
          pendingEvidence &&
          evidence.status === "waiting" &&
          file &&
          !cameraActive && (
            <div className="aux-footer">
              <button
                className="primary"
                disabled={!canUse}
                onClick={() =>
                  recorded
                    ? upload(id)
                    : ask(t.upload, "upload", {}, t.clipConfirm)
                }
              >
                <Upload size={19} />
                {recorded ? "ရိုက်ထားသော ဗီဒီယိုကို ပို့မည်" : t.upload}
              </button>
              {busy && (
                <p className="help" role="status">
                  {progress < 100
                    ? `ပို့နေပါသည်… ${progress}%`
                    : "ကစားသူများ ကြည့်နိုင်ရန် ပြင်ဆင်နေပါသည်…"}
                </p>
              )}
            </div>
          )}
      </dialog>
      <dialog
        aria-labelledby="confirm-title"
        ref={dialog}
        onCancel={() => setConfirmation(null)}
      >
        <div className="dialog-content">
          <span className="eyebrow">
            {t.round} #{confirmation?.drawingId}
          </span>
          <h2 id="confirm-title">{confirmation?.label}</h2>
          <p>{confirmation?.help || confirmationHelp(confirmation?.action)}</p>
          <div className="button-row">
            <button ref={cancelButton} onClick={() => setConfirmation(null)}>
              {t.back}
            </button>
            <button
              className="primary"
              onClick={confirm}
              disabled={busy||(!connected && confirmation?.action !== "logout")}
            >
              {confirmationVerb(confirmation?.action,confirmation?.extra)}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
