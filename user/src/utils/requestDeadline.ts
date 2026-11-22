// Deadline remains independent of component lifetime: an expired request must
// render its error state, while unmounting must never update that component.
export function requestSignal(lifetime?: AbortSignal, ms = 12000): AbortSignal {
  const deadline = AbortSignal.timeout(ms);
  return lifetime ? AbortSignal.any([lifetime, deadline]) : deadline;
}
