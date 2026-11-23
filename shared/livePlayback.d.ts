export function readLiveStatus(info: unknown): boolean | undefined;
export function createLiveEdgeSync(now?: () => number): {
  observe(info: unknown, options?: {allowSeek?: boolean}): number | null;
  isCurrent(): boolean;
  hasFreshFrame(): boolean;
  requestFresh(): void;
};
