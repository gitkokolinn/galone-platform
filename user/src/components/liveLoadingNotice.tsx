export type LiveLoadingState = "connecting" | "buffering" | "checking";

export default function LiveLoadingNotice({ t, state = "connecting" }: {
  t: (key: string) => string;
  state?: LiveLoadingState;
}) {
  const key = state === "checking" ? "player_live_checking" : `player_${state}`;
  return <div data-player-cover data-live-loading-state={state} data-live-checking={state === "checking" || undefined} className="live-player-cover absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 overflow-auto bg-[#09090b] px-4 py-3 text-center text-white">
    <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-[var(--gold)]/20 border-t-[var(--gold)] motion-safe:animate-spin"/>
    <p role="status" data-live-message-line data-live-loading-message className="text-[var(--gold)]">{t(key)}</p>
  </div>;
}
