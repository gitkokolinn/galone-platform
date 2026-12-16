// Keep the staff preview on the same server clock as the player animation.
// These values mirror user/src/utils/diceClock.ts and api round timings.
export const DICE_RESULT_AT = 171;
export const DICE_HOLD_AT = 169.9;
export const DICE_END_AT = 195;
export const AUTO_RESULT_MS = 5000;

const ms = value => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function diceClock(timing, resultKnown, serverNow, resultSeenAt) {
  if (resultKnown) {
    const base = ms(timing?.ended_at) ?? resultSeenAt;
    if (base === undefined) return null;
    return Math.min(DICE_END_AT, Math.max(DICE_HOLD_AT, DICE_RESULT_AT + (serverNow - base) / 1000));
  }
  const closed = ms(timing?.closed_at);
  const deadline = ms(timing?.betting_deadline_at);
  const expected = ms(timing?.auto_result_at) ?? (closed !== undefined
    ? closed + AUTO_RESULT_MS
    : deadline !== undefined ? deadline + AUTO_RESULT_MS : undefined);
  if (expected === undefined) return null;
  return Math.min(DICE_HOLD_AT, Math.max(0, DICE_RESULT_AT - (expected - serverNow) / 1000));
}
