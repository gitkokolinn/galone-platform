export type LiveLoadingState = "connecting" | "buffering" | "checking" | "resuming";

export default function LiveLoadingNotice({ t, state = "connecting" }: {
  t: (key: string) => string;
  state?: LiveLoadingState;
}) {
  if(state === "resuming")return <div data-player-cover data-live-resuming data-live-loading-state="resuming" className="live-player-cover pointer-events-none absolute inset-0 z-40 flex items-end justify-center bg-transparent px-3 py-4 text-center text-white">
    <p role="status" data-live-message-line data-live-loading-message className="flex items-center justify-center gap-2 rounded-full border border-[var(--gold)]/25 bg-[#09090b] px-4 py-2 text-[var(--gold)]"><span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>{t('player_resuming')}</p>
  </div>;
  const key = state === "checking" ? "player_live_checking" : `player_${state}`;
  return <div data-player-cover data-live-loading-state={state} data-live-checking={state === "checking" || undefined} className="live-player-cover absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-4 py-3 text-center text-white">
    <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>
    <p role="status" data-live-message-line data-live-loading-message className="text-[var(--gold)]">{t(key)}</p>
  </div>;
}
