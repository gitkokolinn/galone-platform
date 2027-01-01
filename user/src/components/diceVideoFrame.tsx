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
      {onToggleFullscreen && <div
        data-dice-video-controls
        className={`pointer-events-none absolute inset-x-0 z-40 flex justify-end text-white ${fullscreen ? 'top-0 px-3 pt-3 pb-10' : 'bottom-0 px-2 pb-2 pt-8'}`}
        style={{background: fullscreen
          ? 'linear-gradient(to bottom, rgba(0,0,0,.6), rgba(0,0,0,0))'
          : 'linear-gradient(to top, rgba(0,0,0,.6), rgba(0,0,0,0))'}}
      >
        <button
          type="button"
          data-dice-video-fullscreen
          onClick={onToggleFullscreen}
          aria-pressed={fullscreen}
          aria-label={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
          title={translate(fullscreen ? 'exit_fullscreen' : 'fullscreen')}
          className={`pointer-events-auto flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--gold)]/60 bg-black/70 text-white shadow-lg shadow-black/40 backdrop-blur transition hover:bg-black/90 hover:text-[var(--gold)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)] ${fullscreen ? 'px-3.5 py-2 text-xs font-bold' : 'h-10 w-10'}`}
        >
          {fullscreen ? <FaCompress size={13} /> : <FaExpand size={13} />}
          {fullscreen && <span>{translate('exit_fullscreen_short')}</span>}
        </button>
      </div>}
    </div>
  </div>;
}