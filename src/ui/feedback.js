// Retour sensoriel : sons synthétisés (Web Audio, aucun fichier) et vibrations.
let ctx = null;
let enabled = { sound: false, haptics: true };
export function configureFeedback(settings) { enabled = { sound: settings.sound, haptics: settings.haptics }; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, { at = 0, dur = 0.12, type = 'sine', gain = 0.08 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
// Gamme pentatonique : chaque chiffre a sa note, toujours harmonieuse.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

export const feedback = {
  tap() { if (enabled.sound) tone(1400, { dur: 0.03, gain: 0.025, type: 'triangle' }); },
  place(d) {
    if (enabled.sound) tone(PENTA[d - 1], { dur: 0.16, gain: 0.06, type: 'triangle' });
    vibrate(8);
  },
  note() { if (enabled.sound) tone(1800, { dur: 0.04, gain: 0.02 }); vibrate(4); },
  error() {
    if (enabled.sound) { tone(180, { dur: 0.22, type: 'sawtooth', gain: 0.05 }); tone(140, { at: 0.08, dur: 0.25, type: 'sawtooth', gain: 0.04 }); }
    vibrate([30, 40, 30]);
  },
  complete() {
    if (enabled.sound) [0, 2, 4].forEach((k, n) => tone(PENTA[k + 2], { at: n * 0.07, dur: 0.22, type: 'triangle', gain: 0.05 }));
    vibrate(15);
  },
  win() {
    if (enabled.sound) [0, 2, 4, 5, 7, 8].forEach((k, n) => tone(PENTA[k], { at: n * 0.09, dur: 0.5, type: 'triangle', gain: 0.06 }));
    vibrate([20, 60, 20, 60, 60]);
  },
  lose() {
    if (enabled.sound) [4, 2, 0].forEach((k, n) => tone(PENTA[k] / 2, { at: n * 0.14, dur: 0.35, type: 'sine', gain: 0.06 }));
    vibrate([60, 80, 120]);
  },
};
function vibrate(p) {
  if (enabled.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch { /* ignore */ } }
}
