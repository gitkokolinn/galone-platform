import {useCallback, useEffect, useRef, useState} from 'react';
import type {CSSProperties, RefObject} from 'react';

type FullscreenDocument = Document & {webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void};
type FullscreenElement = HTMLElement & {webkitRequestFullscreen?: () => Promise<void> | void};

const fullscreenElement = () => {
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
};

// Used when the browser has no Fullscreen API for this element (for example iPhone Safari): the element covers the page instead.
const PAGE_FILL: CSSProperties = {position: 'fixed', inset: 0, zIndex: 100, width: '100vw', height: '100dvh'};

/**
 * Takes `target` fullscreen. Everything inside it comes along, so putting the video and the activity feed under one
 * element makes both go fullscreen together. `onEnter` / `onExit` fire however fullscreen starts or ends (button, Esc key,
 * browser gesture).
 */
export default function useLiveFullscreen(target: RefObject<HTMLElement | null>, handlers: {onEnter?: () => void; onExit?: () => void} = {}) {
  const [native, setNative] = useState(false);
  const [pageFill, setPageFill] = useState(false);
  const active = native || pageFill;
  const latest = useRef(handlers);
  const wasActive = useRef(false);

  useEffect(() => { latest.current = handlers; });

  useEffect(() => {
    if (active === wasActive.current) return;
    wasActive.current = active;
    (active ? latest.current.onEnter : latest.current.onExit)?.();
  }, [active]);

  useEffect(() => {
    const sync = () => setNative(!!target.current && fullscreenElement() === target.current);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [target]);

  useEffect(() => {
    if (!pageFill) return;
    const root = document.documentElement, previous = root.style.overflow;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPageFill(false); };
    root.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); root.style.overflow = previous; };
  }, [pageFill]);

  const toggle = useCallback(() => {
    const element = target.current as FullscreenElement | null;
    if (!element) return;
    if (pageFill) { setPageFill(false); return; }
    const doc = document as FullscreenDocument;
    if (fullscreenElement()) {
      const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
      void Promise.resolve(exit?.call(doc)).catch(() => {});
      return;
    }
    const request = element.requestFullscreen ?? element.webkitRequestFullscreen;
    if (!request) { setPageFill(true); return; }
    void Promise.resolve(request.call(element)).catch(() => setPageFill(true));
  }, [target, pageFill]);

  return {active, toggle, pageFillStyle: pageFill ? PAGE_FILL : undefined};
}