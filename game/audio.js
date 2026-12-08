// audio.js — tiny WebAudio sounds, made on the spot: no audio files, no
// network. Everything is guarded so a missing AudioContext never breaks play.

let actx = null;

// Start (or resume) the audio context. Call from a user gesture.
export function initAudio() {
  try {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
    }
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* audio is optional */ }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!actx) return;
  try {
    const t = actx.currentTime;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch (e) { /* ignore */ }
}

function noiseBurst(dur, vol, filterFreq) {
  if (!actx) return;
  try {
    const t = actx.currentTime;
    const len = Math.floor(actx.sampleRate * dur);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = actx.createBufferSource();
    src.buffer = buf;
    const f = actx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq || 900;
    f.Q.value = 0.8;
    const g = actx.createGain();
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(actx.destination);
    src.start(t);
  } catch (e) { /* ignore */ }
}

// A kicked ball.
export function playKick() { tone(190, 0.09, 'square', 0.14, 90); }

// A pass that finds its man: a soft tick.
export function playPass() { tone(520, 0.06, 'sine', 0.09, 640); }

// The referee's whistle: two short blasts.
export function playWhistle() {
  tone(2350, 0.16, 'square', 0.07);
  setTimeout(() => tone(2350, 0.28, 'square', 0.07), 200);
}

// The crowd erupts.
export function playCheer() { noiseBurst(1.4, 0.28, 850); tone(660, 0.5, 'sine', 0.05, 880); }

// A thunder shot: low rumble plus a crack.
export function playThunder() {
  noiseBurst(0.7, 0.34, 220);
  tone(68, 0.55, 'sawtooth', 0.18, 38);
}
