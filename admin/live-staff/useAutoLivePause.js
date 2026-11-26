import { useEffect } from "react";
// Only definite ended/non-live reports from this staff iframe; never buffering/network failures.
export default function useAutoLivePause({
  live,
  state,
  broadcast,
  lastMessage,
  connected,
  request,
  refresh,
}) {
  const reason =
    state === "ended"
      ? "ended"
      : state === "playing" && broadcast === "recorded"
        ? "not_live"
        : null;
  useEffect(() => {
    if (
      !connected ||
      live?.video_status !== "resume" ||
      !Number.isSafeInteger(live?.revision) ||
      !reason
    )
      return;
    const observation =
      globalThis.crypto?.randomUUID?.() ||
      Date.now().toString(36) + Math.random().toString(36).slice(2);
    let stopped = false,
      timer;
    async function report() {
      if (stopped) return;
      if (reason === "not_live" && Date.now() - lastMessage.current > 6000) {
        timer = setTimeout(report, 3500);
        return;
      }
      try {
        const result = await request("/live-auto-pause", {
          method: "POST",
          body: {
            video: live.video,
            revision: live.revision,
            reason,
            observation,
          },
        });
        if (stopped) return;
        if (result.paused) {
          await refresh({force:true});
          return;
        }
      } catch {
        if (stopped) return;
        await refresh().catch(() => {});
      }
      if (!stopped) timer = setTimeout(report, 3500);
    }
    void report();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [
    live?.video,
    live?.revision,
    live?.video_status,
    reason,
    connected,
    request,
    refresh,
    lastMessage,
  ]);
}
