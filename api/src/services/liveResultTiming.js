// A camera-to-viewer margin; YouTube's iframe API cannot measure camera latency.
// Keep this separate from the ten-second result display and betting deadlines.
export function liveResultDelaySeconds(env = process.env) {
  const value = String(env.LIVE_RESULT_DELAY_SECONDS ?? '').trim();
  if (!value || !/^\d+$/.test(value)) return 30;
  const seconds = Number(value);
  return seconds <= 120 ? seconds : 30;
}
