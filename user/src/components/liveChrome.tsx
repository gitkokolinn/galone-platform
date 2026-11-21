import { FaCompress, FaExpand, FaEye, FaSync } from 'react-icons/fa';

type Props = {
 playing: boolean; viewers: number; liveLabel: string; viewersLabel: string;
 canReload: boolean; reloadLabel: string; fullscreenLabel: string;
 fullscreen: boolean; onReload: () => void; onFullscreen: () => void;
};

export default function LiveChrome(props: Props) {
 return <>
  {props.playing && <div data-live-badges className="absolute left-2 top-2 z-20 flex items-center gap-2 rounded-full bg-black/65 px-2 py-1 text-[10px] leading-none text-white">
   <span className="flex items-center gap-1 font-bold"><span aria-hidden="true" className="h-1 w-1 rounded-full bg-red-400"/>{props.liveLabel}</span>
   <span className="flex items-center gap-1 border-l border-white/20 pl-2" aria-label={`${props.viewers} ${props.viewersLabel}`}><FaEye aria-hidden="true" className="h-3 w-3 text-white/70"/><span className="tabular-nums">{props.viewers}</span></span>
  </div>}
  <div data-live-tools className="absolute bottom-1 right-1 z-20 flex items-center rounded-full bg-black/55 text-white/90">
   {props.canReload && <button type="button" onClick={props.onReload} aria-label={props.reloadLabel} title={props.reloadLabel} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><FaSync aria-hidden="true" className="h-3.5 w-3.5"/></button>}
   <button type="button" onClick={props.onFullscreen} aria-label={props.fullscreenLabel} title={props.fullscreenLabel} aria-pressed={props.fullscreen} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">{props.fullscreen?<FaCompress aria-hidden="true" className="h-3.5 w-3.5"/>:<FaExpand aria-hidden="true" className="h-3.5 w-3.5"/>}</button>
  </div>
 </>;
}
