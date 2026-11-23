export const LIVE_REVEAL_GRACE_MS=1500;
// Replays can make the phone pause an otherwise healthy YouTube player. Do
// not fight the native video, and never use this path to restart a stopped feed.
export function canAutoResumeLive({covered,playing,visible,online,elapsed}:{covered:boolean;playing:boolean;visible:boolean;online:boolean;elapsed:number}){
 return !covered&&!playing&&visible&&online&&elapsed>=1000;
}
export function keepWarmLiveFrame({covered,eligible,phase,expired,online,blocked}:{covered:boolean;eligible:boolean;phase:string;expired:boolean;online:boolean;blocked:boolean}){
 return !covered&&eligible&&['connecting','buffering'].includes(phase)&&!expired&&online&&!blocked;
}
