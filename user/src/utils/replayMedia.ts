import {TEST_API_BASE} from '../config';
export type TiltedEvidence={status:'waiting'|'showing'|'complete';url:string|null;duration_ms:number|null;published_at:string|null;show_until_at:string|null};
type EvidenceDrawing={id:number;tilted_video?:TiltedEvidence|null};
// A delayed bootstrap/HTTP response must not undo a newer socket clip state.
export function preferDrawing<T extends EvidenceDrawing>(current:T|null,incoming:T|null):T|null{
 if(!incoming)return null;
 if(!current)return incoming;
 if(incoming.id<current.id)return current;
 if(incoming.id===current.id&&current.tilted_video){
  const rank={waiting:1,showing:2,complete:3};
  if(!incoming.tilted_video||rank[incoming.tilted_video.status]<rank[current.tilted_video.status])return current;
 }
 return incoming;
}
export function uploadedReplayUrl(value:string|null){
 if(!value)return null;
 try{const origin=new URL(TEST_API_BASE).origin,url=new URL(value,origin);
  if(url.origin===origin&&!url.username&&!url.password&&/^\/api\/drawing\/replay-media\/[a-f0-9]{64}\.mp4$/.test(url.pathname))return origin+url.pathname;
 }catch{/* Only the simulator's own recorded clips are allowed. */}
 return null;
}
