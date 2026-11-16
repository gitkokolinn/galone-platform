// Shared by streamer.tsx and streamerPreview.tsx so the preview can never drift from the real streamer:
// same animations, same feed item shape.

export interface Transaction {
  id: string;
  type: "bet" | "recharge" | "withdraw" | "notification";
  username?: string;
  message?: string;
  amount: number;
  timestamp: number;
}

export const animalEmojis = ["🐔", "🐟", "🐯", "🐘", "🐢", "🦐"];

export const KEYFRAMES = `
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes scaleIn {
  from { opacity: 0; transform: scale(0.85); }
  to   { opacity: 1; transform: scale(1); }
}
@keyframes barShrink {
  from { transform: scaleX(1); }
  to   { transform: scaleX(0); }
}
@keyframes softPulse {
  0%,100% { opacity: 1; }
  50%     { opacity: 0.5; }
}
@keyframes closedFadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes closedFloat {
  0%,100% { transform: translateY(0px); }
  50%     { transform: translateY(-6px); }
}
@keyframes starTwinkle {
  0%,100% { opacity: 0.15; transform: scale(1); }
  50%     { opacity: 0.5;  transform: scale(1.2); }
}
@keyframes goldShimmer {
  0%   { background-position: -200% center; }
  100% { background-position: 200% center; }
}
@keyframes winGlow {
  0%,100% { box-shadow: 0 0 12px rgba(74,222,128,0.15), 0 0 24px rgba(74,222,128,0.05); }
  50%     { box-shadow: 0 0 20px rgba(74,222,128,0.3),  0 0 40px rgba(74,222,128,0.1); }
}
@keyframes coinSpin {
  0%   { transform: rotateY(0deg); }
  100% { transform: rotateY(360deg); }
}
@keyframes loseShake {
  0%,100% { transform: translateX(0); }
  20%     { transform: translateX(-3px); }
  40%     { transform: translateX(3px); }
  60%     { transform: translateX(-2px); }
  80%     { transform: translateX(2px); }
}
@keyframes resumePulse {
  0%,100% { transform: scale(1); opacity: 1; }
  50%     { transform: scale(1.08); opacity: 0.85; }
}
@keyframes curtainOpenLeft {
  0% { transform: translateX(0%); }
  100% { transform: translateX(-100%); }
}
@keyframes curtainOpenRight {
  0% { transform: translateX(0%); }
  100% { transform: translateX(100%); }
}
@keyframes curtainReveal {
  0% { opacity: 0; transform: scale(0.95); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes preparingPulse {
  0%,100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.1); }
}
@keyframes preparingSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes loadingPulse {
  0%,100% { transform: scale(1); opacity: 0.5; }
  50% { transform: scale(1.2); opacity: 1; }
}
@keyframes loadingSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes loadingFade {
  0% { opacity: 0; transform: scale(0.9); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes dotBounce {
  0%,80%,100% { transform: scale(0); opacity: 0.3; }
  40% { transform: scale(1); opacity: 1; }
}
/* Phones: box-shadow / background-position animations repaint every frame -> keep them static */
@media (hover: none) and (pointer: coarse) {
  @keyframes winGlow {
    0%,100% { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
    50%     { box-shadow: 0 0 14px rgba(74,222,128,0.2); }
  }
  @keyframes goldShimmer {
    0%,100% { background-position: 0% center; }
  }
}

`;

let _injected = false;
export function injectKeyframes() {
  if (_injected || typeof document === "undefined") return;
  _injected = true;
  const el = document.createElement("style");
  el.textContent = KEYFRAMES;
  document.head.appendChild(el);
}

