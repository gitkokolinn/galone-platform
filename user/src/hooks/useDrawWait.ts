import { useState, useCallback, useEffect, useRef } from 'react';

// "Waiting for the draw" state shown in the stream flag after betting closes.
//   waiting  -> betting closed, staff have not pressed [အလုံးစဆွဲမည်] yet
//   drawing  -> staff pressed the button (timer keeps counting, never resets)
//   delayed  -> 30 s after the press and still no result
// The timer always counts UP from the moment betting closed. anchorMs is that moment on THIS device's
// clock; it is derived from the server's elapsed_sec (not from the device clock) so a wrong phone clock
// cannot break the timer.

export type DrawWaitPhase = 'waiting' | 'drawing' | 'delayed';

export interface DrawWaitState {
  drawingId: number | null;
  phase: DrawWaitPhase;
  anchorMs: number;
}

const MAX_PLAUSIBLE_MS = 6 * 60 * 60 * 1000;

const toAnchor = (msg: any, now: number): number => {
  if (typeof msg.elapsed_sec === 'number' && isFinite(msg.elapsed_sec) && msg.elapsed_sec >= 0) {
    return now - msg.elapsed_sec * 1000;
  }
  if (typeof msg.closed_at === 'number' && msg.closed_at > 0) {
    const a = msg.closed_at * 1000;
    if (a <= now && now - a < MAX_PLAUSIBLE_MS) return a;
  }
  return now;
};

const asId = (v: any): number | null => (v === undefined || v === null || isNaN(Number(v)) ? null : Number(v));

// Events that end the wait (new round, result, cancel, end of day, banner cleared)
const CLEARING = new Set([
  'betting_opened', 'results_announced', 'results_with_status',
  'drawing_cancelled', 'result_delay_cleared', 'closed_for_today',
]);

export const useDrawWait = () => {
  const [drawWait, setDrawWait] = useState<DrawWaitState | null>(null);

  const handleDrawWaitMessage = useCallback((m: any) => {
    const now = Date.now();
    const id = asId(m.drawing_id);

    if (CLEARING.has(m.type)) {
      setDrawWait(null);
      return;
    }

    switch (m.type) {
      case 'betting_closed':
        // keep an existing clock for the same round (duplicate events must not restart it)
        setDrawWait(prev =>
          prev && id !== null && prev.drawingId === id
            ? prev
            : { drawingId: id, phase: 'waiting', anchorMs: toAnchor(m, now) }
        );
        break;
      case 'draw_started':
        setDrawWait(prev => {
          const same = prev && (id === null || prev.drawingId === id);
          return {
            drawingId: id ?? prev?.drawingId ?? null,
            phase: same && prev!.phase === 'delayed' ? 'delayed' : 'drawing',
            anchorMs: same ? prev!.anchorMs : toAnchor(m, now),
          };
        });
        break;
      case 'result_delayed':
        setDrawWait(prev => {
          const same = prev && (id === null || prev.drawingId === id);
          return {
            drawingId: id ?? prev?.drawingId ?? null,
            phase: 'delayed',
            anchorMs: same ? prev!.anchorMs : toAnchor(m, now),
          };
        });
        break;
      case 'draw_wait': {
        // snapshot sent on connect / reconnect: the server's view is the truth
        const phase: DrawWaitPhase =
          m.phase === 'delayed' || m.phase === 'drawing' ? m.phase : 'waiting';
        setDrawWait({ drawingId: id, phase, anchorMs: toAnchor(m, now) });
        break;
      }
      default:
        break;
    }
  }, []);

  return { drawWait, handleDrawWaitMessage };
};

// 'betting_closed' is what a long_refund (game paused) maps to: plain closed state, no waiting flag
const HIDE_STATUSES = ['betting_open', 'results_announced', 'cancelled_refund', 'closed_for_today', 'betting_closed'];
export const useDrawWaitView = (
  drawWait: DrawWaitState | null | undefined,
  drawingStatus: string | undefined,
  drawingId: number | null | undefined
): DrawWaitState | null => {
  const fallback = useRef<{ id: number | null; anchorMs: number } | null>(null);
  const id = drawingId ?? null;

  if (drawingStatus && HIDE_STATUSES.includes(drawingStatus)) {
    fallback.current = null;
    return null;
  }
  if (drawWait) {
    fallback.current = null;
    return drawWait;
  }
  if (drawingStatus === 'betting_closed_no_results') {
    if (!fallback.current || fallback.current.id !== id) {
      fallback.current = { id, anchorMs: Date.now() };
    }
    return { drawingId: id, phase: 'waiting', anchorMs: fallback.current.anchorMs };
  }
  fallback.current = null;
  return null;
};

// Seconds elapsed since anchorMs, ticking on its own (so only the component that calls it re-renders)
export const useElapsedSeconds = (anchorMs: number | null | undefined): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (anchorMs == null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [anchorMs]);
  return anchorMs == null ? 0 : Math.max(0, Math.floor((now - anchorMs) / 1000));
};

export const formatElapsed = (totalSeconds: number): string => {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

