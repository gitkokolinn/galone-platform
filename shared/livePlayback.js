// YouTube's duration/currentTime describe its media timeline, not camera latency.
// Correct accumulated DVR/buffering drift only for a confirmed, playing Live.
export function createLiveEdgeSync(now = Date.now) {
  let live = false, state, duration, durationAt = 0, lastSeek = -Infinity;
  return {
    observe(info) {
      if (!info || typeof info !== 'object') return null;
      const reported = info.videoData?.isLive ?? info.videoData?.liveBroadcastDetails?.isLiveNow;
      if (typeof reported === 'boolean') live = reported;
      if (typeof info.playerState === 'number') state = info.playerState;
      if (Number.isFinite(info.duration) && info.duration > 0) {
        duration = info.duration;
        durationAt = now();
      }
      const at = now(), position = info.currentTime;
      if (!live || state !== 1 || !Number.isFinite(position) || position < 0 ||
          !Number.isFinite(duration) || at - durationAt > 5000 ||
          duration - position <= 6 || position > duration || at - lastSeek < 15000) return null;
      lastSeek = at;
      return Math.max(0, duration - 2);
    },
  };
}
