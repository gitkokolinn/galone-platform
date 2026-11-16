// Iframe telemetry is a player report, not an authoritative YouTube server check.
export function liveWarning({
  state,
  broadcast,
  lastMessage,
  started,
  stateSince = started,
  now,
  publicStatus,
}) {
  if (publicStatus === "pause") return "livePaused";
  if (state === "playerError") return "liveError";
  if (state === "ended") return "liveEnded";
  if (state === "stopped" || state === "blocked") return "liveStopped";
  if (broadcast === "recorded") return "notLive";
  if (now - started < 12000) return null;
  if (!lastMessage || now - lastMessage > 15000) return "liveUnverified";
  if (state === "buffering")
    return now - stateSince >= 10000 ? "liveBuffering" : null;
  if (state !== "playing" || broadcast !== "live") return "liveUnverified";
  return null;
}
export function broadcastReport(info) {
  const details = info?.videoData;
  if (
    details?.isLive === false ||
    details?.liveBroadcastDetails?.isLiveNow === false
  )
    return "recorded";
  if (
    details?.isLive === true ||
    details?.liveBroadcastDetails?.isLiveNow === true
  )
    return "live";
  return null;
}
