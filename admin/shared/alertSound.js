export const DEFAULT_ALERT_VOLUME = 1;
export const ALERT_COOLDOWN_MS = 1800;

// Two short rising triplets stay clear on phone and laptop speakers. The
// combined peak stays below full scale, including the brighter bell harmonic.
const notes = [[880, 0], [1175, .20], [1480, .40], [880, .76], [1175, .96], [1480, 1.16]];

export function playAlertSound(context, volume = DEFAULT_ALERT_VOLUME) {
  const level = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_ALERT_VOLUME;
  if (level === 0) return () => {};

  const nodes = [];
  const start = context.currentTime;
  for (const [frequency, offset] of notes) {
    for (const [type, multiplier, amplitude] of [['triangle', 1, .58], ['sine', 2, .12]]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + offset;
      oscillator.type = type;
      oscillator.frequency.value = frequency * multiplier;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level * amplitude, at + .008);
      gain.gain.setValueAtTime(level * amplitude, at + .085);
      gain.gain.exponentialRampToValueAtTime(level * .0001, at + .175);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(at);
      oscillator.stop(at + .18);
      nodes.push([oscillator, gain]);
    }
  }

  return () => {
    for (const [oscillator, gain] of nodes) {
      try { oscillator.stop(); } catch {}
      oscillator.disconnect();
      gain.disconnect();
    }
  };
}
