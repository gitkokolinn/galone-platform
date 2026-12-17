// Maps the server's round timing onto the Animal Dice stage's own round clock (seconds), so the stage can run all
// the time like a video: it is a pure function of server time, never of "how long this tab has been open".
// That makes late joins, reloads, remounts and a restarted tab all land on the right frame.
//
// Scene clock (see CONFIG.timeline in public/animal-dice-stage.html):
//   0 .. 170   slow face-to-face spin  (betting open / waiting for the result)
//   170        fast spin starts        171 = the moment the server publishes the result
//   175/177/179 dice drop             181 = the reveal, ten seconds after the result is published
//   195        end of the clock

export const DICE_RESULT_AT = 171;
export const DICE_HOLD_AT = 169.9;     // never run into the fast spin while the result is still unknown
export const DICE_END_AT = 195;
// Keep in step with AUTO_MANUAL_WINDOW_SECONDS in api/src/services/roundLifecycle.js: the server settles an
// automatic result this long after betting closes unless staff publish one earlier.
export const AUTO_RESULT_MS = 5000;

export interface DiceTiming {
  created_at?: string | null;
  session_started_at?: string | null;
  betting_deadline_at?: string | null;
  closed_at?: string | null;
  auto_result_at?: string | null;
  ended_at?: string | null;
}

const ms = (value?: string | null) => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * @param serverNow       current server time in ms
 * @param resultKnown     the round's three animals have been published
 * @param resultSeenAt    server-time ms at which this client first saw the result; only used while `ended_at`
 *                        has not arrived yet (the websocket result can beat the REST refresh by a moment)
 * @returns the scene second to show, or null when the round has no usable timing yet
 */
export function diceClock(timing: DiceTiming, resultKnown: boolean, serverNow: number, resultSeenAt?: number): number | null {
  if (resultKnown) {
    const base = ms(timing.ended_at) ?? resultSeenAt;
    if (base === undefined) return null;
    return Math.min(DICE_END_AT, Math.max(DICE_HOLD_AT, DICE_RESULT_AT + (serverNow - base) / 1000));
  }
  const closed = ms(timing.closed_at), deadline = ms(timing.betting_deadline_at);
  const expected = ms(timing.auto_result_at) ?? (closed !== undefined ? closed + AUTO_RESULT_MS : deadline !== undefined ? deadline + AUTO_RESULT_MS : undefined);
  if (expected === undefined) return null;
  return Math.min(DICE_HOLD_AT, Math.max(0, DICE_RESULT_AT - (expected - serverNow) / 1000));
}
