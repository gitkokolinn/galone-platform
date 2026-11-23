import { FaCompress, FaExpand, FaEye, FaSync } from 'react-icons/fa';

type Props = {
 playing: boolean; viewers: number; liveLabel: string; viewersLabel: string;
 canReload: boolean; reloadLabel: string; fullscreenLabel: string;
 fullscreen: boolean; onReload: () => void; onFullscreen: () => void;
 exitLabel: string;
};

export function LiveFullscreenExit({label,text,onExit,inline=false}:{label:string;text:string;onExit:()=>void;inline?:boolean}){
 return <button type="button" data-live-exit-fullscreen onClick={onExit} aria-label={label} title={label} className="live-exit-fullscreen" style={inline?{position:'static'}:undefined}><FaCompress aria-hidden="true"/><span>{text}</span></button>;
}

export default function LiveChrome(props: Props) {
 return <><div data-live-rail className="absolute inset-y-0 left-0 z-50 flex w-16 flex-col items-center justify-between text-white">
  {props.playing ? <div data-live-badges className="mt-2 flex w-full flex-col items-center gap-1 text-[10px] leading-4">
   <span data-live-indicator className="flex items-center gap-1 whitespace-nowrap rounded-full bg-red-500/15 px-1 py-0.5 font-bold"><span aria-hidden="true" className="h-1 w-1 rounded-full bg-red-400"/>{props.liveLabel}</span>
   <span data-live-viewers className="flex items-center gap-1 rounded bg-white/5 px-1" aria-label={`${props.viewers} ${props.viewersLabel}`}><FaEye aria-hidden="true" className="h-3 w-3 text-white/70"/><span className="tabular-nums">{props.viewers}</span></span>
  </div>:<span/>}
  <div data-live-tools className="flex flex-col items-center text-white/90">
   {props.canReload && <button type="button" onClick={props.onReload} aria-label={props.reloadLabel} title={props.reloadLabel} className="live-control-button flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"><FaSync aria-hidden="true" className="h-3.5 w-3.5"/></button>}
   {!props.fullscreen&&<button type="button" onClick={props.onFullscreen} aria-label={props.fullscreenLabel} title={props.fullscreenLabel} aria-pressed={false} className="live-control-button flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"><FaExpand aria-hidden="true" className="h-3.5 w-3.5"/></button>}
  </div>
 </div>
 {props.fullscreen&&<LiveFullscreenExit label={props.fullscreenLabel} text={props.exitLabel} onExit={props.onFullscreen}/>}
 </>;
}
