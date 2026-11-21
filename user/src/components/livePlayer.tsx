import useLiveSafety from "../utils/useLiveSafety";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import { FaPlay, FaRedo, FaPauseCircle, FaWifi, FaExclamationTriangle } from "react-icons/fa";
import { translate, useLanguage } from "../i18n";
import { liveEmbedUrl, livePlayerOrigin } from "../utils/liveEmbed";
type Phase =
  | "connecting"
  | "buffering"
  | "playing"
  | "blocked"
  | "paused"
  | "ended"
  | "error";
type Props = {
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
}: Props) {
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
  useEffect(()=>{onPlayingChange?.(phase==='playing'&&!safety.checking&&!safety.reason)},[phase,safety.checking,safety.reason,onPlayingChange]);
  const lastState = useRef<number | null>(null),
    ready = useRef(false),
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
  const clearReveal = useCallback(() => {
    if (reveal.current !== null) {
      clearTimeout(reveal.current);
      reveal.current = null;
    }
  }, []);
  useEffect(() => {
    ready.current = false;
    lastState.current = null;
    setPhase(embedSrc?"connecting":"error");
    clearReveal();
    if(!embedSrc)return;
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
      if (data.event === "onReady" && !ready.current) {
        ready.current = true;
        send("command", "mute");
        send("command", "playVideo");
      }
      if (data.event === "onError") {
        ready.current = true;
        clearReveal();
        setPhase("error");
        return;
      }
      if (data.event === "onAutoplayBlocked") {
        ready.current = true;
        clearReveal();
        setPhase("blocked");
        return;
      }
      const state =
        data.event === "onStateChange"
          ? data.info
          : ["infoDelivery", "initialDelivery"].includes(data.event)
            ? data.info?.playerState
            : undefined;
      if (typeof state !== "number" || state === lastState.current) return;
      lastState.current = state;
      clearReveal();
      if (state === 1)
        reveal.current = setTimeout(() => {
          reveal.current = null;
          setPhase("playing");
        }, 300);
      else if (state === 3) setPhase("buffering");
      else if (state === 2) setPhase("paused");
      else if (state === 0) setPhase("ended");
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
  }, [src, embedSrc, reload, reloadToken, iframeRef, send, listen, clearReveal]);
  useEffect(() => {
    if (phase !== "connecting" && phase !== "buffering") return;
    const timer = setTimeout(
      () =>
        setPhase((current) =>
          current === "connecting" || current === "buffering"
            ? "blocked"
            : current,
        ),
      12000,
    );
    return () => clearTimeout(timer);
  }, [phase]);
  const load = () => {
    if (!livePlayerOrigin(iframeRef.current?.src || "")) return;
    ready.current = false;
    lastState.current = null;
    clearReveal();
    setPhase("connecting");
    listen();
    onFrameLoad();
  };
  const play = () => {
    lastState.current = null;
    setPhase("connecting");
    send("command", "playVideo");
  };
  const retry = () => {
    clearReveal();
    setPhase("connecting");
    setReload((value) => value + 1);
  };
  const waiting = phase === "connecting" || phase === "buffering",
    watchId = embedSrc.split("/embed/")[1]?.split("?")[0] || "",
    watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(watchId)}`;
  if (safety.reason)
    return (
      <div
        data-live-auto-stopped={safety.reason}
        role="status"
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#09090b] px-5 text-center text-white"
      >
        <span aria-hidden="true" className="text-3xl">
          <FaPauseCircle/>
        </span>
        <div className="max-w-xl space-y-1.5">
          <p className="text-sm font-semibold leading-loose text-[var(--gold)]">
            {t(
              safety.reason === "ended"
                ? "player_live_ended_stopped"
                : "player_not_live_stopped",
            )}
          </p>
          <p className="text-xs leading-loose text-white/70">
            {t("player_live_restore_help")}
          </p>
        </div>
      </div>
    );
  return (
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
        title={title}
        referrerPolicy="strict-origin-when-cross-origin"
        tabIndex={-1}
        className="pointer-events-none absolute inset-0 h-full w-full border-0 shadow-none outline-none"
        style={{border:0,outline:0,boxShadow:'none',visibility:phase==='playing'&&!safety.checking?'visible':'hidden'}}
        src={embedSrc}
        allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        onLoad={load}
      />}
      {(phase !== "playing" || safety.checking) && (
        <div
          data-player-cover
          className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#09090b] px-5 py-4 text-center text-white"
        >
          {waiting || safety.checking ? (
            <>
              <span
                aria-hidden="true"
                className="h-8 w-8 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"
              />
              <p
                role="status"
                className="max-w-sm text-sm font-semibold leading-relaxed text-[var(--gold)]"
              >
                {t(
                  safety.checking
                    ? "player_live_checking"
                    : phase === "buffering"
                      ? "player_buffering"
                      : "player_connecting",
                )}
              </p>
            </>
          ) : (
            <>
              <span aria-hidden="true" className="text-2xl text-[var(--gold)]">{phase==='error'?<FaExclamationTriangle/>:<FaWifi/>}</span>
              <p role="status" className="max-w-sm text-sm leading-relaxed text-white/85">
                {t(
                  phase === "error"
                    ? "player_error"
                    : phase === "ended"
                      ? "player_ended"
                      : "player_tap_help",
                )}
              </p>
              {phase !== "ended" && (
                <button
                  type="button"
                  onClick={phase === "error" ? retry : play}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--gold)]/40 bg-[var(--gold)]/10 px-4 py-2 text-xs font-bold text-[var(--gold)]"
                >
                  {phase === "error" ? (
                    <FaRedo aria-hidden="true" />
                  ) : (
                    <FaPlay aria-hidden="true" />
                  )}
                  {t(phase === "error" ? "retry" : "player_start")}
                </button>
              )}
              {watchId&&<a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-xs text-white/75 underline"
              >
                {t("player_open_youtube")}
              </a>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
