import {useEffect, useRef, useState} from 'react';
import {DICE_HOLD_AT, diceClock, type DiceTiming} from '../utils/diceClock';
import {translate} from '../i18n';

const ANIMAL_ORDER = ['ကျား', 'ဆင်', 'ငါး', 'လိပ်', 'ပုဇွန်', 'ကြက်'];
const ANIMAL_KEYS = ['tiger', 'elephant', 'fish', 'tortoise', 'shrimp', 'chicken'];

type DiceApi = {
  newRound: (results?: number[]) => void;
  setTime: (seconds: number) => void;
  getTime: () => number;
  setResults: (results: number[]) => void;
  setPrevious?: (names: string[]) => boolean;
  hold: (seconds: number | null) => void;
  setActive?: (active: boolean) => void;
  setSessionClock?: (seconds: number | null) => void;
};

type DiceDrawing = DiceTiming & {id: number; server_time?: string | null};

// The scene is nudged back onto the server clock only when it has drifted further than this.
const DRIFT_SECONDS = 0.3;

/**
 * The supplied Animal Dice Stage, running all the time like a video. The scene clock is a pure function of the
 * server's round timing (see utils/diceClock.ts): it counts up while betting is open, waits just before the fast
 * spin until the server publishes the result, then plays the drop and reveal from the server's `ended_at`.
 * The server stays the only source of the result; the scene never decides one.
 */
export default function AnimalDiceStage({drawing, results, previousResults = []}: {drawing: DiceDrawing | null | undefined; results: string[]; previousResults?: string[]}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({drawing, results, previousResults});
  const sync = useRef({round: null as number | null, applied: '', seenAt: undefined as number | undefined, offset: 0, previousKey: '', wasKnown: false});
  const lastResult = useRef<string[]>([]);
  const activeRef = useRef(true), onScreenRef = useRef(true), appliedActive = useRef<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [minimum, setMinimum] = useState(false);

  const tick = () => {
    const api = (frame.current?.contentWindow as (Window & {AnimalDice?: DiceApi}) | null)?.AnimalDice;
    const {drawing: current, results: published, previousResults: previous} = latest.current;
    if (!api || !current) return;
    if (appliedActive.current !== activeRef.current) {
      api.setActive?.(activeRef.current);
      appliedActive.current = activeRef.current;
    }
    const state = sync.current;

    // A new round starts a fresh idle spin; nothing from the previous round's dice carries over.
    if (state.round !== current.id) {
      state.round = current.id;
      state.applied = '';
      state.seenAt = undefined;
      state.previousKey = '';
      state.wasKnown = false;
      api.newRound();
    }

    const indices = published.map(animal => ANIMAL_ORDER.indexOf(animal));
    const known = indices.length === 3 && indices.every(index => index >= 0);
    if (known) { lastResult.current = published.slice(); state.wasKnown = true; }
    const prior = lastResult.current.length === 3 ? lastResult.current : previous;
    const previousKeys = prior.map(animal => ANIMAL_KEYS[ANIMAL_ORDER.indexOf(animal)]).filter(Boolean);
    const previousKey = previousKeys.join(',');
    if (!known && previousKeys.length === 3 && (state.wasKnown || state.previousKey !== previousKey)) {
      api.setPrevious?.(previousKeys);
      state.previousKey = previousKey;
      state.wasKnown = false;
    }
    const serverNow = Date.now() + state.offset;
    const sessionStart = Date.parse(current.session_started_at || current.created_at || '');
    api.setSessionClock?.(Number.isFinite(sessionStart) ? Math.max(0, (serverNow - sessionStart) / 1000) : null);

    if (known) {
      if (state.seenAt === undefined) state.seenAt = serverNow;
      const key = indices.join(',');
      if (state.applied !== key) { api.setResults(indices); state.applied = key; }
      api.hold(null);
    } else {
      state.applied = '';
      state.seenAt = undefined;
      api.hold(DICE_HOLD_AT);
    }

    const seconds = diceClock(current, known, serverNow, state.seenAt);
    if (seconds !== null && Math.abs(api.getTime() - seconds) > DRIFT_SECONDS) api.setTime(seconds);
  };

  // Anchor the server clock the moment a payload arrives, not on the next poll.
  useEffect(() => {
    const serverTime = drawing?.server_time ? Date.parse(drawing.server_time) : NaN;
    if (Number.isFinite(serverTime)) sync.current.offset = serverTime - Date.now();
  }, [drawing?.server_time]);

  useEffect(() => {
    latest.current = {drawing, results, previousResults};
    tick();
  });

  useEffect(() => {
  const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setMinimum(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const node = frame.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      onScreenRef.current = Boolean(entries[0]?.isIntersecting);
      activeRef.current = onScreenRef.current && !document.hidden;
    }, {threshold: 0.01});
    observer.observe(node);
    const onVisibility = () => { activeRef.current = onScreenRef.current && !document.hidden; };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);
  // Respect the OS accessibility preference. The supplied stage is an
  // animation, so users who request reduced motion must not pay for its
  // physics/WebGL loop (and automation browsers run with that preference).
  const reducedMotion = typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.webdriver === true);
  if (reducedMotion) return null;
  const loading = !loaded || !minimum;

  return <div className="relative h-full w-full" data-animal-dice-frame style={{containerType: 'size'}}>
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
      <div data-animal-dice-ratio className="relative max-h-full max-w-full" style={{height: 'min(100cqh, calc(100cqw * 717 / 512))', width: 'auto', aspectRatio: '512 / 717'}}>
        {loading && <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#09090b] text-white" role="status">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" aria-hidden="true" />
          <span className="text-xs text-white/70">{translate('loading')}</span>
        </div>}
        <iframe
    ref={frame}
    src="/animal-dice-stage.html"
    title="Animal dice"
    onLoad={() => {
      const doc = frame.current?.contentDocument;
      if (doc) {
        const style = doc.createElement('style');
        style.textContent = [
          '.controls,.note,.livebug{display:none!important}',
          'html,body{height:100%!important;padding:0!important;gap:0!important;overflow:hidden!important}',
          'body{display:flex!important;flex-direction:column!important}',
          'main{display:flex!important;flex-direction:column!important;height:100%!important;min-height:0!important}',
          '.feedbar{position:absolute!important;right:14px!important;left:auto!important;top:12px!important;z-index:7!important;display:flex!important;padding:0!important;margin:0!important;pointer-events:none}',
          '.feedbar .hud{display:flex!important;align-items:center!important;gap:0!important}',
          '.feedbar .slots,.feedbar .livebug{display:none!important}',
          '.stage{width:100%!important;height:100%!important;min-height:0!important;flex:1 1 auto!important;aspect-ratio:auto!important;border:0!important;border-radius:0!important;margin:0!important}',
          '.feedbar{display:none!important}',
        ].join('');
        doc.head.appendChild(style);
      }
      // A freshly loaded scene knows nothing about the round yet.
      sync.current.round = null;
      appliedActive.current = null;
      setLoaded(true);
      tick();
    }}
    allow="autoplay; fullscreen"
    className="pointer-events-none h-full w-full border-0"
    data-animal-dice-stage
  />
      </div>
    </div>
  </div>;}