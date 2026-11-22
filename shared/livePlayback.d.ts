export function createLiveEdgeSync(now?: () => number): {
  observe(info: unknown): number | null;
};
