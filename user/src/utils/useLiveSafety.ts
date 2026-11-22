import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";
import { livePlayerOrigin } from "./liveEmbed";
export default function useLiveSafety(
  frameRef: RefObject<HTMLIFrameElement | null>,
  src: string,
  generation: string,
) {
  const [reason, setReason] = useState<"ended" | "not_live" | null>(null),
    [checking, setChecking] = useState(false);
  useLayoutEffect(() => {
    setReason(null);
    setChecking(false);
    let state: number | undefined,
      nonLive = false,
      blocked = false,
      candidate: string | null = null,
      samples = 0,
      last = 0,
      timer: ReturnType<typeof setTimeout> | undefined;
    const expected = src.split("/embed/")[1]?.split("?")[0];
    const reset = () => {
      clearTimeout(timer);
      candidate = null;
      samples = 0;
      setChecking(false);
    };
    const onMessage = (event: MessageEvent) => {
      const frame = frameRef.current;
      if (
        blocked ||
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
      const info = data.info,
        video = info?.videoData;
      if (video?.video_id && video.video_id !== expected) return;
      const update =
        data.event === "onStateChange"
          ? info
          : ["infoDelivery", "initialDelivery"].includes(data.event)
            ? info?.playerState
            : undefined;
      if (typeof update === "number") state = update;
      if (
        video?.isLive === false ||
        video?.liveBroadcastDetails?.isLiveNow === false
      )
        nonLive = true;
      else if (
        video?.isLive === true ||
        video?.liveBroadcastDetails?.isLiveNow === true
      )
        nonLive = false;
      const next =
        state === 0 ? "ended" : state === 1 && nonLive ? "not_live" : null;
      if (!next) {
        reset();
        return;
      }
      last = Date.now();
      if (candidate === next) {
        samples++;
        return;
      }
      reset();
      candidate = next;
      samples = 1;
      setChecking(true);
      timer = setTimeout(() => {
        const stillEnded = candidate === "ended" && state === 0;
        const stillRecorded =
          candidate === "not_live" &&
          state === 1 &&
          nonLive &&
          samples >= 2 &&
          Date.now() - last < 2500;
        if (stillEnded || stillRecorded) {
          blocked = true;
          setReason(candidate as "ended" | "not_live");
        } else reset();
      }, 3000);
    };
    window.addEventListener("message", onMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [frameRef, src, generation]);
  return { reason, checking };
}
