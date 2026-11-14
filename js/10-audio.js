/*
 * Flying Fish Catcher · 10-audio.js
 * All sound is synthesised with the Web Audio API (no audio files, nothing to license or download):
 *   - background music: a D-major island shanty that follows the game. Betting is a calm harbour
 *     groove (Rhodes, marimba, accordion tune); once the haul starts, drums, bass and steel pans
 *     come in, and new layers join at 2x, 5x and 10x. A crash ducks it with a falling sting.
 *   - ocean ambience: rolling waves that swell and break left to right, foam fizz, water lapping
 *     at the hull, wind, gulls, hull creaks, rigging and a distant ship's bell.
 *   - game cues: ship's horn when the haul starts, countdown ticks, milestone chimes at
 *     2x/5x/10x/25x/50x/100x, coins on a cash-out, plus every effect the scene uses (sfx.*).
 * Public: soundOn, musicOn, unlockAudio(), applyAudioLevels(), setMusic(on), sfx.*
 */
'use strict';

/* ================= engine ================= */
let AC = null, master = null, sfxBus = null, musicBus = null, ambBus = null, verbIn = null, noiseBuf = null;
let soundOn = true, musicOn = (() => { try { return localStorage.getItem('ffc-music') !== 'off'; } catch (e) { return true; } })();
const MUSIC_LEVEL = 0.3, MASTER_LEVEL = 0.55;
function makeImpulse(sec, decay) {
  const len = Math.floor(AC.sampleRate * sec), buf = AC.createBuffer(2, len, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return buf;
}
function unlockAudio() {
  if (!soundOn) return;
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.2; comp.connect(AC.destination);
      master = AC.createGain(); master.gain.value = MASTER_LEVEL; master.connect(comp);
      const verb = AC.createConvolver(); verb.buffer = makeImpulse(2.8, 3.2); const verbOut = AC.createGain(); verbOut.gain.value = 0.34; verb.connect(verbOut); verbOut.connect(master);
      verbIn = AC.createGain(); verbIn.gain.value = 1; verbIn.connect(verb);
      sfxBus = AC.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
      const sfxSend = AC.createGain(); sfxSend.gain.value = 0.22; sfxBus.connect(sfxSend); sfxSend.connect(verbIn);
      musicBus = AC.createGain(); musicBus.gain.value = musicOn ? MUSIC_LEVEL : 0; musicBus.connect(master);
      const musSend = AC.createGain(); musSend.gain.value = 0.32; musicBus.connect(musSend); musSend.connect(verbIn);
      ambBus = AC.createGain(); ambBus.gain.value = 0.6; ambBus.connect(master);
      const ambSend = AC.createGain(); ambSend.gain.value = 0.15; ambBus.connect(ambSend); ambSend.connect(verbIn);
      const len = AC.sampleRate * 3; noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      startAmbience(); startMusic();
    }
    if (AC.state === 'suspended') AC.resume().catch(() => {});
    applyAudioLevels();
  } catch (e) { AC = null; }
}
function applyAudioLevels() {
  if (!AC) return;
  const t = AC.currentTime;
  for (const [p, v, k] of [[master.gain, soundOn ? MASTER_LEVEL : 0, 0.05], [musicBus.gain, musicOn ? MUSIC_LEVEL : 0, 0.2]]) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(v, t, k); }
}
const audioReady = () => soundOn && AC && AC.state === 'running';
/* route a node to a bus, optionally panned (-1 left .. 1 right) */
function outTo(node, bus, p) {
  if (p && AC.createStereoPanner) { const s = AC.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p)); node.connect(s); s.connect(bus); }
  else node.connect(bus);
}

/* one oscillator voice with a quick attack and exponential decay */
function tone(f0, f1, dur, type, vol, delay, bus, at, p) {
  if (!audioReady()) return;
  const t = (at != null ? at : AC.currentTime) + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); outTo(g, bus || sfxBus, p); o.start(t); o.stop(t + dur + 0.05);
}
/* filtered noise burst */
function hiss(dur, vol, f0, f1, type, delay, bus, at, q, p) {
  if (!audioReady()) return;
  const t = (at != null ? at : AC.currentTime) + (delay || 0), src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = noiseBuf; f.type = type || 'lowpass'; f.Q.value = q || 0.8;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 || f0), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); outTo(g, bus || sfxBus, p); src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}
function droplets(n, vol, delay) { for (let i = 0; i < n; i++) { const f = 1400 + Math.random() * 2200; tone(f, f * 1.6, 0.05, 'sine', vol, (delay || 0) + Math.random() * 0.35, sfxBus, null, Math.random() * 1.2 - 0.6); } }
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* ================= instruments ================= */
function marimba(m, at, vol, bus, p) { const f = hz(m); tone(f, f, 0.55, 'sine', vol, 0, bus || musicBus, at, p); tone(f * 4, f * 4, 0.07, 'sine', vol * 0.28, 0, bus || musicBus, at, p); tone(f * 9.2, f * 9.2, 0.02, 'sine', vol * 0.08, 0, bus || musicBus, at, p); }
function rhodes(m, at, vol, dur, p) {
  if (!audioReady()) return;
  const f = hz(m), g = AC.createGain(), trem = AC.createOscillator(), tg = AC.createGain();
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(vol * 0.35, at + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  trem.frequency.value = 4.6; tg.gain.value = vol * 0.18; trem.connect(tg); tg.connect(g.gain);
  for (const [mul, v, type] of [[1, 1, 'sine'], [2, 0.22, 'sine'], [1.002, 0.5, 'triangle']]) { const o = AC.createOscillator(), og = AC.createGain(); o.type = type; o.frequency.value = f * mul; og.gain.value = v; o.connect(og); og.connect(g); o.start(at); o.stop(at + dur + 0.05); }
  trem.start(at); trem.stop(at + dur + 0.05); outTo(g, musicBus, p);
}
function steelPan(m, at, vol, p) { const f = hz(m); tone(f, f, 0.75, 'sine', vol, 0, musicBus, at, p); tone(f * 2.01, f * 2.01, 0.38, 'sine', vol * 0.32, 0, musicBus, at, p); tone(f * 3.9, f * 3.9, 0.12, 'sine', vol * 0.12, 0, musicBus, at, p); }
/* reedy accordion: detuned saws through a soft filter, with bellows vibrato */
function accordion(m, at, dur, vol, p) {
  if (!audioReady()) return;
  const f = hz(m), lp = AC.createBiquadFilter(), g = AC.createGain(), vib = AC.createOscillator(), vg = AC.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 2000; lp.Q.value = 0.6;
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.05); g.gain.setValueAtTime(vol, at + Math.max(0.06, dur - 0.08)); g.gain.linearRampToValueAtTime(0.0001, at + dur);
  vib.frequency.value = 5.4; vg.gain.value = 7; vib.connect(vg);
  for (const [mul, det, type, v] of [[1, -7, 'sawtooth', 0.5], [1, 7, 'sawtooth', 0.5], [0.5, 0, 'square', 0.25]]) { const o = AC.createOscillator(), og = AC.createGain(); o.type = type; o.frequency.value = f * mul; o.detune.value = det; vg.connect(o.detune); og.gain.value = v; o.connect(og); og.connect(lp); o.start(at); o.stop(at + dur + 0.05); }
  vib.start(at); vib.stop(at + dur + 0.05); lp.connect(g); outTo(g, musicBus, p);
}
function bassNote(m, at, vol, dur) {
  if (!audioReady()) return;
  const f = hz(m - 24), lp = AC.createBiquadFilter(), g = AC.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, at); lp.frequency.exponentialRampToValueAtTime(260, at + 0.2);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + (dur || 0.45));
  for (const [type, v] of [['sine', 1], ['triangle', 0.45]]) { const o = AC.createOscillator(), og = AC.createGain(); o.type = type; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start(at); o.stop(at + (dur || 0.45) + 0.05); }
  lp.connect(g); g.connect(musicBus);
}
function padChord(ch, at, dur, vol, bright) {
  if (!audioReady()) return;
  const f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(500 + bright * 1400, at); f.frequency.linearRampToValueAtTime(700 + bright * 2200, at + dur * 0.6);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, at + dur);
  f.connect(g); g.connect(musicBus);
  for (const m of ch) for (const d of [-8, 8]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); o.start(at); o.stop(at + dur + 0.05); }
}
function kick(at, vol) { tone(150, 42, 0.28, 'sine', vol, 0, musicBus, at); hiss(0.015, vol * 0.25, 4000, 2000, 'bandpass', 0, musicBus, at); }
function clap(at, vol) { for (let i = 0; i < 3; i++) hiss(0.03, vol * (i === 2 ? 1 : 0.6), 1600, 1200, 'bandpass', i * 0.011, musicBus, at, 1.2); hiss(0.18, vol * 0.35, 1400, 900, 'bandpass', 0.033, musicBus, at, 0.9); }
function hat(at, vol, open, p) { hiss(open ? 0.2 : 0.035, vol, 9500, 7500, 'highpass', 0, musicBus, at, 0.7, p); }
function tom(at, m, vol) { const f = hz(m); tone(f * 1.4, f, 0.3, 'sine', vol, 0, musicBus, at, -0.2); }

/* ================= sound effects ================= */
const sfx = {
  shoot() { tone(150, 40, 0.28, 'sine', 0.5); hiss(0.25, 0.25, 3200, 700, 'bandpass'); tone(900, 380, 0.32, 'sawtooth', 0.025, 0.04); hiss(0.5, 0.06, 1200, 300, 'lowpass', 0.05); },
  hit() { tone(300, 110, 0.14, 'triangle', 0.3); hiss(0.06, 0.2, 2500, 900, 'bandpass'); tone(1800, 2600, 0.16, 'sine', 0.05, 0.04); },
  land() { hiss(0.16, 0.22, 900, 260); tone(140, 70, 0.12, 'sine', 0.25); marimba(84, null, 0.07, sfxBus); marimba(91, (AC ? AC.currentTime : 0) + 0.08, 0.06, sfxBus); },
  plip() { tone(1200, 380, 0.1, 'sine', 0.1); hiss(0.08, 0.05, 1800, 600); },
  splash(v) { const k = v || 0.15, p = Math.random() * 1.2 - 0.6; hiss(0.42, k * 1.2, 2600, 380, 'lowpass', 0, sfxBus, null, 0.8, p); hiss(0.2, k * 0.6, 5000, 2500, 'bandpass', 0.03, sfxBus, null, 0.8, p); droplets(4, k * 0.25, 0.08); },
  splashBig() { hiss(1.3, 0.5, 3000, 180); tone(80, 38, 0.8, 'sine', 0.4); hiss(0.6, 0.25, 6000, 2000, 'bandpass', 0.1); droplets(10, 0.05, 0.25); hiss(1.6, 0.08, 7000, 3000, 'highpass', 0.4); },
  cast() { hiss(0.35, 0.12, 600, 3400, 'bandpass'); for (let i = 0; i < 6; i++) tone(2800, 2600, 0.015, 'square', 0.02, 0.05 + i * 0.03); tone(1500, 600, 0.12, 'sine', 0.05, 0.55); },
  reel() { for (let i = 0; i < 14; i++) { tone(2600 - i * 20, 2400 - i * 20, 0.018, 'square', 0.03, i * 0.05, sfxBus, null, 0.35); hiss(0.02, 0.04, 4000, 3000, 'bandpass', i * 0.05, sfxBus, null, 0.8, 0.35); } },
  chomp() { hiss(0.08, 0.35, 1400, 500, 'bandpass'); hiss(0.08, 0.3, 1100, 400, 'bandpass', 0.09); tone(170, 55, 0.18, 'sawtooth', 0.18); },
  whale() { tone(320, 180, 1.8, 'sine', 0.12, 0, sfxBus, null, -0.3); tone(240, 300, 1.4, 'sine', 0.07, 0.5, sfxBus, null, -0.3); tone(180, 140, 1.2, 'sine', 0.05, 1.3, sfxBus, null, -0.3); },
  dolphin() { for (let i = 0; i < 3; i++) { tone(3000 + i * 300, 5200, 0.1, 'sine', 0.05, i * 0.17, sfxBus, null, 0.4); tone(5200, 3400, 0.12, 'sine', 0.04, i * 0.17 + 0.1, sfxBus, null, 0.4); } for (let i = 0; i < 6; i++) hiss(0.01, 0.06, 6000, 6000, 'highpass', 0.6 + i * 0.03); },
  // a stake going down: a clacky chip on the felt
  chip() { tone(900, 620, 0.05, 'sine', 0.12); hiss(0.03, 0.08, 3200, 2200, 'bandpass', 0, sfxBus, null, 2); tone(2400, 2300, 0.04, 'sine', 0.04, 0.035); },
  // a cash-out: rising marimba run and a shower of coins
  cash() {
    const t = AC ? AC.currentTime : 0;
    [76, 81, 85, 88].forEach((m, i) => marimba(m, t + i * 0.06, 0.09, sfxBus, -0.3 + i * 0.2));
    for (let i = 0; i < 9; i++) { const f = 3200 + Math.random() * 2600; tone(f, f * 1.01, 0.22, 'sine', 0.028, 0.2 + i * 0.045 + Math.random() * 0.02, sfxBus, null, Math.random() * 1.4 - 0.7); }
    hiss(0.5, 0.04, 9000, 7000, 'highpass', 0.15);
  },
  clank() { for (const f of [520, 1347, 2210]) tone(f, f * 0.98, 0.45, 'sine', 0.06, 0, sfxBus, null, 0.5); hiss(0.12, 0.2, 3200, 1800, 'bandpass', 0, sfxBus, null, 0.8, 0.5); },
  siren() { for (let i = 0; i < 2; i++) { tone(660, 990, 0.36, 'triangle', 0.08, i * 0.4); tone(990, 660, 0.04, 'triangle', 0.05, i * 0.4 + 0.36); } },
  beep() { tone(1900, 1900, 0.05, 'sine', 0.07); tone(3800, 3800, 0.03, 'sine', 0.02); },
  boom() { hiss(2.6, 1, 1600, 40); tone(110, 22, 2, 'sine', 0.9); tone(55, 28, 2.4, 'sine', 0.5, 0.05); hiss(0.5, 0.35, 5000, 900, 'highpass'); hiss(1.8, 0.3, 900, 160, 'lowpass', 0.35); droplets(14, 0.04, 0.7); hiss(2.2, 0.08, 6000, 1500, 'highpass', 0.9); },
  // the trawler's horn as the haul starts: a low fifth that swells and droops
  horn() {
    if (!audioReady()) return;
    const t = AC.currentTime, lp = AC.createBiquadFilter(), g = AC.createGain(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.18); g.gain.setValueAtTime(0.16, t + 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    for (const f of [98, 147, 196.5]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.2); o.frequency.linearRampToValueAtTime(f * 0.985, t + 1.6); o.connect(lp); o.start(t); o.stop(t + 1.75); }
    lp.connect(g); outTo(g, sfxBus, 0.45);
  },
  // last seconds of betting
  tick(last) { tone(last ? 1320 : 990, last ? 1320 : 990, 0.06, 'triangle', last ? 0.07 : 0.045); hiss(0.015, 0.04, 3000, 2500, 'bandpass'); },
  // the multiplier passed a milestone
  milestone(level) {
    const t = AC ? AC.currentTime : 0, base = [74, 76, 79, 81, 83, 86][Math.min(5, level)];
    [0, 4, 7, 12].forEach((d, i) => marimba(base + d, t + i * 0.07, 0.075, sfxBus, -0.4 + i * 0.27));
    hiss(0.9, 0.03, 9000, 6000, 'highpass', 0.1);
  },
};

/* ================= ocean ambience ================= */
function ambLoop(type, freq, q, vol, lfoRate, lfoDepth, p) {
  const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); g.gain.value = vol;
  if (lfoRate) { const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = lfoRate; lg.gain.value = lfoDepth; lfo.connect(lg); lg.connect(g.gain); lfo.start(); }
  src.connect(f); f.connect(g); outTo(g, ambBus, p); src.start(0, Math.random() * 2);
}
function startAmbience() {
  ambLoop('lowpass', 260, 0.7, 0.05, 1 / 9, 0.02, 0);        // deep sea rumble
  ambLoop('bandpass', 650, 0.6, 0.012, 1 / 13, 0.008, -0.3); // wind over the water
  ambLoop('highpass', 5200, 0.5, 0.004, 1 / 7, 0.003, 0.3);  // distant spray
}
/* one wave: swells, breaks and rolls across, then foam fizzes out */
function seaWave(at) {
  if (!audioReady()) return;
  const dur = 3 + Math.random() * 2, p0 = Math.random() * 1.4 - 0.7, src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  src.buffer = noiseBuf; f.type = 'lowpass'; f.Q.value = 0.5;
  f.frequency.setValueAtTime(220, at); f.frequency.exponentialRampToValueAtTime(1300 + Math.random() * 600, at + dur * 0.45); f.frequency.exponentialRampToValueAtTime(260, at + dur);
  const v = 0.05 + Math.random() * 0.04;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f); f.connect(g);
  if (AC.createStereoPanner) { const s = AC.createStereoPanner(); s.pan.setValueAtTime(p0, at); s.pan.linearRampToValueAtTime(-p0 * 0.6, at + dur); g.connect(s); s.connect(ambBus); } else g.connect(ambBus);
  src.start(at, Math.random() * 2); src.stop(at + dur + 0.1);
  hiss(1.6, v * 0.35, 7000, 3500, 'highpass', dur * 0.45, ambBus, at, 0.6, p0 * 0.5); // foam
}
function lap(at) { hiss(0.22, 0.03, 700, 300, 'lowpass', 0, ambBus, at, 1.2, 0.45); }
function gull(at) {
  if (!audioReady()) return;
  const p = Math.random() * 1.6 - 0.8, n = 2 + ((Math.random() * 3) | 0), base = 1500 + Math.random() * 500;
  for (let i = 0; i < n; i++) {
    const t = at + i * (0.28 + Math.random() * 0.08), o = AC.createOscillator(), g = AC.createGain(), bp = AC.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(base * 1.15, t); o.frequency.linearRampToValueAtTime(base * 1.45, t + 0.06); o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.24);
    bp.type = 'bandpass'; bp.frequency.value = base * 1.6; bp.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(bp); bp.connect(g); outTo(g, ambBus, p); o.start(t); o.stop(t + 0.3);
  }
}
function creak(at) {
  if (!audioReady()) return;
  const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(), t = at;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + 0.4); o.frequency.linearRampToValueAtTime(80, t + 0.8);
  f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 6;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
  o.connect(f); f.connect(g); outTo(g, ambBus, 0.5); o.start(t); o.stop(t + 0.9);
}
function rigging(at) { for (let i = 0; i < 2; i++) { const f = 2600 + Math.random() * 1800; tone(f, f, 0.5, 'sine', 0.012, i * 0.12, ambBus, at, 0.55); } }
function bell(at) { for (let i = 0; i < 2; i++) for (const [mul, v, d] of [[1, 0.035, 2.6], [2.76, 0.014, 1.6], [5.4, 0.006, 0.8]]) tone(880 * mul, 880 * mul, d, 'sine', v, i * 0.7, ambBus, at, 0.6); }

/* ================= background music ================= */
// D major island shanty, 8 bars: D Bm G A | G D Em A
const BPM = 96, STEP = 60 / BPM / 4;
const CHORDS = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64], [55, 59, 62], [62, 66, 69], [52, 55, 59], [57, 61, 64]];
const ARP = [0, 1, 2, 1, 3, 2, 1, 2];
// accordion tune over the 8 bars (eighth notes, -1 = rest, 0 = hold)
const SHANTY = [
  [69, 0, 74, 0, 74, 76, 78, 0], [78, 0, 76, 74, 71, 0, 0, -1], [71, 0, 74, 0, 74, 76, 74, 71], [69, 0, 0, -1, 73, 0, 76, 0],
  [74, 0, 71, 0, 67, 71, 74, 0], [78, 0, 76, 0, 74, 0, 0, -1], [71, 0, 74, 76, 79, 0, 76, 74], [73, 0, 0, 0, 0, -1, -1, -1],
];
const MOTIFS = [[74, -1, 76, 78, -1, 76, 74, -1], [78, -1, 81, -1, 78, 76, 74, -1], [69, 71, 74, -1, 76, -1, 74, -1], [81, -1, 78, 76, 78, -1, -1, -1]];
const CHIME_AT = [2, 5, 10, 25, 50, 100];
const mus = { started: false, step: 0, next: 0, level: 0.3, lastPhase: '', motif: null, ambT: 0, waveT: 0, lapT: 0, bellT: 40, mile: 0, tickAt: -1 };

/* how busy the music is: 0.3 calm (betting) .. 1 (high multiplier) */
function scheduleStep(i, at) {
  const bar = Math.floor(i / 16) % 8, s = i % 16, ch = CHORDS[bar], L = mus.level, run = L > 0.5;
  // harbour groove (always): Rhodes chord stabs, marimba arpeggio, soft bass
  if (s === 0 || (s === 10 && !run)) for (const m of ch) rhodes(m, at, 0.022, STEP * (s === 0 ? 9 : 6), (m % 3 - 1) * 0.25);
  if (s % 2 === 0 && (run || s % 4 === 0 || bar % 2 === 1)) { const k = ARP[(s / 2) % 8], m = k < 3 ? ch[k] + 12 : ch[0] + 24; marimba(m, at, 0.035 + 0.02 * L, musicBus, s % 4 === 0 ? -0.35 : 0.35); }
  if (s === 0) bassNote(ch[0], at, run ? 0.2 : 0.14, run ? 0.4 : 0.9);
  if (run) { if (s === 6) bassNote(ch[0] + 7, at, 0.11); if (s === 8) bassNote(ch[0], at, 0.16); if (s === 11 && L > 0.7) bassNote(ch[0] + 12, at, 0.08, 0.2); if (s === 14) bassNote(ch[0] + 5, at, 0.09, 0.2); }
  // shaker on eighths, sixteenths once it's hot
  if (s % 2 === 0 || L > 0.72) hiss(0.04, s % 4 === 2 ? 0.045 : 0.022, 9000, 7000, 'highpass', 0, musicBus, at, 0.8, 0.2);
  // the haul: drums come in
  if (run) {
    if (s === 0 || s === 8 || (s === 14 && L > 0.8)) kick(at, 0.24);
    if (s === 4 || s === 12) clap(at, 0.06 + 0.03 * L);
    if (s % 2 === 1 && L > 0.6) hat(at, 0.02, false, -0.25);
    if ((s === 6 || s === 14) && L > 0.8) hat(at, 0.03, true, 0.3);
    if (s === 3 || s === 11) tone(240, 200, 0.12, 'sine', 0.06, 0, musicBus, at, -0.3); // conga
    if (bar % 4 === 3 && s >= 12 && L > 0.75) tom(at, [55, 52, 50, 47][s - 12], 0.14);  // fill into the next phrase
  }
  // warm pad as it heats up (from about 2x)
  if (s === 0 && L > 0.66) padChord(ch, at, STEP * 16, 0.01 + 0.014 * (L - 0.66), L);
  // the tune: accordion shanty while betting and early on; steel pans take over when it's hot
  const n = SHANTY[bar][Math.floor(s / 2)];
  if (s % 2 === 0 && n > 0 && L < 0.85) { let len = 1; for (let j = Math.floor(s / 2) + 1; j < 8 && SHANTY[bar][j] === 0; j++) len++; accordion(n, at, STEP * 2 * len - 0.02, 0.016 + 0.01 * L, -0.15); }
  if (s === 0) mus.motif = L > 0.7 && (bar % 2 === 1 || L > 0.9) && Math.random() < 0.5 + L * 0.35 ? MOTIFS[(Math.random() * MOTIFS.length) | 0] : null;
  if (mus.motif && s % 2 === 0) { const m = mus.motif[s / 2]; if (m > 0) { steelPan(m, at, 0.05 + 0.03 * L, 0.3); if (L > 0.92) steelPan(m + 12, at, 0.018, -0.3); } }
}
function musicTick() {
  if (!AC || AC.state !== 'running') return;
  const now = AC.currentTime;
  const ph = typeof game !== 'undefined' ? game.phase : 'waiting';
  const mult = typeof game !== 'undefined' ? game.mult : 1;
  const target = ph === 'running' ? Math.min(1, 0.58 + Math.log10(Math.max(1, mult)) * 0.42) : ph === 'crashed' ? 0.25 : 0.32;
  mus.level += (target - mus.level) * (ph === 'running' ? 0.06 : 0.03);
  if (ph !== mus.lastPhase) {
    if (ph === 'running' && mus.lastPhase) { sfx.horn(); mus.mile = 0; }
    else if (!mus.lastPhase) mus.mile = CHIME_AT.filter((m) => mult >= m).length; // joined mid-round: no burst of old chimes
    if (ph === 'crashed' && musicOn) {
      // duck the music and play a falling minor sting
      musicBus.gain.cancelScheduledValues(now); musicBus.gain.setValueAtTime(musicBus.gain.value, now);
      musicBus.gain.linearRampToValueAtTime(0.05, now + 0.15); musicBus.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + 4);
      [74, 70, 67, 62].forEach((m, i) => { tone(hz(m), hz(m), 0.6, 'triangle', 0.05, i * 0.15, sfxBus); tone(hz(m - 12), hz(m - 12), 0.6, 'sine', 0.04, i * 0.15, sfxBus); });
    }
    mus.lastPhase = ph;
  }
  // milestone chimes while the haul is on
  if (ph === 'running') while (mus.mile < CHIME_AT.length && mult >= CHIME_AT[mus.mile]) { sfx.milestone(mus.mile); mus.mile++; }
  // countdown ticks in the last 3 seconds of betting
  if (ph === 'waiting' && typeof bettingLeft === 'function' && typeof live !== 'undefined' && live.online) {
    const left = bettingLeft(), sec = Math.ceil(left);
    if (left > 0 && sec <= 3 && sec !== mus.tickAt) { mus.tickAt = sec; sfx.tick(sec === 1); }
    if (sec > 3) mus.tickAt = -1;
  }
  if (mus.next < now - 0.2) { const skip = Math.ceil((now - mus.next) / STEP); mus.step += skip; mus.next += skip * STEP; } // tab was asleep: don't burst missed notes
  while (mus.next < now + 0.15) { if (musicOn) scheduleStep(mus.step, Math.max(mus.next, now)); mus.step++; mus.next += STEP; }
  // ambience: waves, water at the hull, and now and then a gull, a creak, the rigging or the bell
  const dt = 0.025;
  if ((mus.waveT -= dt) <= 0) { mus.waveT = 3.5 + Math.random() * 4; seaWave(now + 0.05); }
  if ((mus.lapT -= dt) <= 0) { mus.lapT = 1.1 + Math.random() * 1.6; lap(now + 0.05); }
  if ((mus.ambT -= dt) <= 0) { mus.ambT = 5 + Math.random() * 10; const r = Math.random(); if (r < 0.5) gull(now + 0.05); else if (r < 0.8) creak(now + 0.05); else rigging(now + 0.05); }
  if ((mus.bellT -= dt) <= 0) { mus.bellT = 45 + Math.random() * 40; bell(now + 0.05); }
}
function startMusic() {
  if (mus.started) return; mus.started = true; mus.next = AC.currentTime + 0.2; mus.ambT = 3; mus.waveT = 0.5; mus.lapT = 1;
  setInterval(musicTick, 25);
}
function setMusic(on) {
  musicOn = on; try { localStorage.setItem('ffc-music', on ? 'on' : 'off'); } catch (e) { /* storage unavailable */ }
  if (on) unlockAudio(); applyAudioLevels();
}
