import type {ReactNode} from 'react';
import {FaCompress, FaExpand} from 'react-icons/fa';
import {translate} from '../i18n';

// Width of the video frame as a percentage of the live pane it sits in. Change this to make it wider or narrower.
const FRAME_WIDTH_PERCENT = 100;

/**
 * Presents the dice stage like an embedded frame: a centred frame (full pane height, narrower width), a transparent shield that swallows every
 * pointer event, and only the fullscreen control.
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
      {onToggleFullscreen && <div data-dice-video-controls className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-end px-2 pb-1 pt-6 text-white" style={{background: 'linear-gradient(to top, rgba(0,0,0,.55), rgba(0,0,0,0))'}}>
        <button
          type="button"
          data-dice-video-fullscreen
          onClick={onToggleFullscreen}
          aria-pressed={fullscreen}
          aria-label={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
          title={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
          className="pointer-events-auto -m-1.5 cursor-pointer p-1.5 text-white"
        >{fullscreen ? <FaCompress size={13} /> : <FaExpand size={13} />}</button>
      </div>}
    </div>
  </div>;
}