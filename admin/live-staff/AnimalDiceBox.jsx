import {useEffect, useRef, useState} from "react";
import {DICE_HOLD_AT, diceClock} from "./diceTiming";

const ANIMALS = ["ကျား", "ဆင်", "ငါး", "လိပ်", "ပုဇွန်", "ကြက်"];
const ANIMAL_KEYS = ['tiger', 'elephant', 'fish', 'tortoise', 'shrimp', 'chicken'];
const DRIFT_SECONDS = 0.3;

/**
 * The same supplied Animal Dice Box stage the player sees, driven by the
 * live-staff state's server clock and published result. It is only a preview;
 * staff actions still go through the existing round APIs.
 */
export default function AnimalDiceBox({drawing, previousResults = []}) {
  const frame = useRef(null);
  const latest = useRef({drawing, previousResults});
  const sync = useRef({round: null, applied: "", seenAt: undefined, offset: 0, previousKey: "", wasKnown: false});
  const lastResult = useRef([]);
  const [loaded, setLoaded] = useState(false);
  const [minimum, setMinimum] = useState(false);

  const tick = () => {
    const api = frame.current?.contentWindow?.AnimalDice;
    const current = latest.current.drawing;
    const previous = latest.current.previousResults;
    if (!api || !current) return;
    const state = sync.current;

    if (state.round !== current.id) {
      state.round = current.id;
      state.applied = "";
      state.seenAt = undefined;
      state.previousKey = "";
      state.wasKnown = false;
      api.newRound();
    }

    const published = current.betting_state?.results || [];
    const indices = published.map(animal => ANIMALS.indexOf(animal));
    const known = indices.length === 3 && indices.every(index => index >= 0);
    if (known) { lastResult.current = published.slice(); state.wasKnown = true; }
    const prior = lastResult.current.length === 3 ? lastResult.current : previous;
    const previousKeys = prior.map(animal => ANIMAL_KEYS[ANIMALS.indexOf(animal)]).filter(Boolean);
    const previousKey = previousKeys.join(',');
    if (!known && previousKeys.length === 3 && (state.wasKnown || state.previousKey !== previousKey)) {
      api.setPrevious?.(previousKeys);
      state.previousKey = previousKey;
      state.wasKnown = false;
    }
    const serverNow = Date.now() + state.offset;
    const sessionStart = Date.parse(current.session_started_at || current.created_at || "");
    api.setSessionClock?.(Number.isFinite(sessionStart) ? Math.max(0, (serverNow - sessionStart) / 1000) : null);

    if (known) {
      if (state.seenAt === undefined) state.seenAt = serverNow;
      const key = indices.join(",");
      if (state.applied !== key) {
        api.setResults(indices);
        state.applied = key;
      }
      api.hold(null);
    } else {
      state.applied = "";
      state.seenAt = undefined;
      api.hold(DICE_HOLD_AT);
    }

    const seconds = diceClock(current, known, serverNow, state.seenAt);
    if (seconds !== null && Math.abs(api.getTime() - seconds) > DRIFT_SECONDS) api.setTime(seconds);
  };

  useEffect(() => {
    const serverTime = drawing?.server_time ? Date.parse(drawing.server_time) : NaN;
    if (Number.isFinite(serverTime)) sync.current.offset = serverTime - Date.now();
  }, [drawing?.server_time]);

  useEffect(() => {
    latest.current = {drawing, previousResults};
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

  const reducedMotion = typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.webdriver === true);
  if (reducedMotion) return null;
  const loading = !loaded || !minimum;

  return <div style={{position: "relative", width: "100%", height: "100%"}}>
    {loading && <div role="status" style={{position: "absolute", inset: 0, zIndex: 20, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: "#09090b", color: "#fff"}}>
      <span style={{width: 32, height: 32, borderRadius: "50%", border: "2px solid rgba(255,255,255,.2)", borderTopColor: "#fff", animation: "dice-spin 1s linear infinite"}} />
      <span style={{fontSize: 12, color: "rgba(255,255,255,.7)"}}>ခဏစောင့်ပါ...</span>
    </div>}
    <iframe
    ref={frame}
    src="/animal-dice-stage.html"
    title="Animal dice preview"
    onLoad={() => {
      const doc = frame.current?.contentDocument;
      if (doc) {
        const style = doc.createElement("style");
        style.textContent = [
          ".controls,.note,.livebug{display:none!important}",
          "html,body{height:100%!important;padding:0!important;gap:0!important;overflow:hidden!important}",
          "body{display:flex!important;flex-direction:column!important}",
          "main{display:flex!important;flex-direction:column!important;height:100%!important;min-height:0!important}",
          ".feedbar{position:absolute!important;right:14px!important;left:auto!important;top:12px!important;z-index:7!important;display:flex!important;padding:0!important;margin:0!important;pointer-events:none}",
          ".feedbar .hud{display:flex!important;align-items:center!important;gap:0!important}",
          ".feedbar .slots,.feedbar .livebug{display:none!important}",
          ".stage{width:100%!important;height:100%!important;min-height:0!important;flex:1 1 auto!important;aspect-ratio:auto!important;border:0!important;border-radius:0!important;margin:0!important}",
          ".feedbar{display:none!important}",
        ].join("");
        doc.head.appendChild(style);
      }
      sync.current.round = null;
      setLoaded(true);
      tick();
    }}
    allow="autoplay; fullscreen"
    className="pointer-events-none h-full w-full border-0"
    data-animal-dice-staff-preview
  />
  </div>;
}
