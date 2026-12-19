import type {ReactNode} from 'react';
import {FaCog, FaCompress, FaExpand, FaPause, FaVolumeUp} from 'react-icons/fa';
import {translate} from '../i18n';

// Width of the video frame as a percentage of the live pane it sits in. Change this to make it wider or narrower.
const FRAME_WIDTH_PERCENT = 60;

/**
 * Presents the dice stage like an embedded video: a centred frame (full pane height, narrower width), a transparent shield that swallows every
 * pointer event, and a player control bar. Only the fullscreen button works; the other buttons are disabled decoration.
 */
export default function DiceVideoFrame({children, fullscreen = false, onToggleFullscreen}: {children: ReactNode; fullscreen?: boolean; onToggleFullscreen?: () => void}) {
  const blocked = (event: {preventDefault: () => void}) => event.preventDefault();
  return <div data-dice-stage className="absolute inset-0 flex items-center justify-center bg-[#09090b]" style={{containerType: 'size'}}>
    <div
      data-dice-video
      className="relative select-none overflow-hidden bg-black"
      style={{width: fullscreen ? '100%' : `${FRAME_WIDTH_PERCENT}cqw`, height: '100%'}}
    >
      <div className="absolute inset-0">{children}</div>
      <div
        data-dice-video-shield
        className="absolute inset-0 z-20"
        onContextMenu={blocked}
        onDragStart={blocked}
        onDoubleClick={blocked}
      />
      <div data-dice-video-controls className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-2 pb-1 pt-6 text-white" style={{background: 'linear-gradient(to top, rgba(0,0,0,.72), rgba(0,0,0,0))'}}>
        <div aria-hidden="true" className="relative mb-1 h-[3px] w-full rounded-full bg-white/30">
          <div className="absolute inset-y-0 left-0 w-full rounded-full bg-red-500" />
          <div className="absolute -right-[1px] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-red-500" />
        </div>
        <div className="flex items-center gap-3">
          <button type="button" disabled tabIndex={-1} aria-hidden="true" className="cursor-not-allowed opacity-60"><FaPause size={13} /></button>
          <button type="button" disabled tabIndex={-1} aria-hidden="true" className="cursor-not-allowed opacity-60"><FaVolumeUp size={14} /></button>
          <span aria-hidden="true" className="flex items-center gap-1 text-[10px] font-semibold opacity-70"><span className="h-1.5 w-1.5 rounded-full bg-red-500" />{translate('live')}</span>
          <span className="flex-1" />
          <button type="button" disabled tabIndex={-1} aria-hidden="true" className="cursor-not-allowed opacity-60"><FaCog size={14} /></button>
          {onToggleFullscreen
            ? <button
                type="button"
                data-dice-video-fullscreen
                onClick={onToggleFullscreen}
                aria-pressed={fullscreen}
                aria-label={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
                title={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
                className="pointer-events-auto -m-1.5 cursor-pointer p-1.5 text-white"
              >{fullscreen ? <FaCompress size={13} /> : <FaExpand size={13} />}</button>
            : <button type="button" disabled tabIndex={-1} aria-hidden="true" className="cursor-not-allowed opacity-60"><FaExpand size={13} /></button>}
        </div>
      </div>
    </div>
  </div>;
}