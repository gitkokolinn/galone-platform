export function readLiveStatus(info: unknown): boolean | undefined;
export function createLiveEdgeSync(now?: () => number): {
  observe(info: unknown, options?: {allowSeek?: boolean;allowCatchUp?:boolean}): number | null;
  isCurrent(): boolean;
  hasFreshFrame(): boolean;
  lagSeconds():number;
  needsFreshStart(options?:{allowed?:boolean;lastRestartAt?:number}):boolean;
  requestFresh(): void;
};
