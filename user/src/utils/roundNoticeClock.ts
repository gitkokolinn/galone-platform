export const ROUND_NOTICE_MS = 10_000;

// Cancellation status and its later result payload describe the same notice.
// Keep one deadline per round, including after it has expired, so a refresh or
// a delayed payload cannot start another ten-second presentation.
export function createRoundNoticeClock(now: () => number = () => Date.now()) {
  const deadlines = new Map<number, number>();
  const deadlineForRound = (roundId: number): number => {
    const existing = deadlines.get(roundId);
    if (existing !== undefined) return existing;
    const deadline = now() + ROUND_NOTICE_MS;
    deadlines.set(roundId, deadline);
    if (deadlines.size > 50) deadlines.delete(deadlines.keys().next().value!);
    return deadline;
  };
  // Reading presentation state must not start a notice before its effect runs.
  deadlineForRound.hasExpired = (roundId: number): boolean => {
    const value = deadlines.get(roundId);
    return value !== undefined && value <= now();
  };
  return deadlineForRound;
}
