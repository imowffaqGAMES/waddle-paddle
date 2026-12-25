// All sounds are made here from simple tones and noise. No sound files needed.
import { dipMusic, startMusic, switchMusic } from '/music.js';
import { hiss, tone } from '/tones.js';

const SAVED = 'penguin-float-sound', SAVED_MUSIC = 'penguin-float-music';

// Bubbles: short tones that rise, which is what makes them sound wet. Only
// paddling uses them. The first one comes at once, so a tap feels quick.
function bubbles(c, out, at, count, gain) {
  for (let i = 0; i < count; i++) {
    const from = 260 + Math.random() * 480;
    tone(c, out, at + (i ? i * 0.045 + Math.random() * 0.03 : 0), {
      from, to: from * (1.6 + Math.random() * 0.6), time: 0.06 + Math.random() * 0.05, gain: gain * (0.7 + Math.random() * 0.3),
    });
  }
}

const tune = (c, out, at, notes, gap, options) => notes.forEach((from, i) => tone(c, out, at + i * gap, { from, ...options }));

export const SOUNDS = {
  paddle(c, o, t) { bubbles(c, o, t, 4, 0.4); },
  together(c, o, t) { bubbles(c, o, t, 7, 0.45); },
  swing(c, o, t) { hiss(c, o, t, { from: 600, to: 2600, time: 0.18, gain: 1.6, q: 1.2 }); },
  hit(c, o, t) {
    tone(c, o, t, { from: 520, to: 170, time: 0.2, gain: 0.6 });
    tone(c, o, t, { from: 1100, to: 600, time: 0.07, gain: 0.25, type: 'triangle' });
    tune(c, o, t + 0.16, [1320, 1660, 1980, 1660], 0.09, { time: 0.12, gain: 0.1 });
  },
  calm(c, o, t) {
    tone(c, o, t, { from: 420, to: 150, time: 0.2, gain: 0.6 });
    tone(c, o, t + 0.16, { from: 360, to: 620, time: 0.22, gain: 0.2, type: 'triangle' });
  },
  // Catching, throwing and giving away fish. Dry sounds: bubbles are for paddling.
  catch(c, o, t) { tune(c, o, t, [660, 990], 0.08, { time: 0.13, gain: 0.24, type: 'triangle' }); },
  stretch(c, o, t) { tone(c, o, t, { from: 150, to: 330, time: 0.22, gain: 0.16, type: 'sawtooth', cutoff: 700 }); },
  throw(c, o, t) { hiss(c, o, t, { from: 500, to: 2200, time: 0.24, gain: 1.1, q: 1.4 }); },
  slap(c, o, t) {
    hiss(c, o, t, { from: 2600, to: 500, time: 0.12, gain: 1.8, q: 0.7 });
    tone(c, o, t, { from: 300, to: 110, time: 0.16, gain: 0.5 });
    tune(c, o, t + 0.16, [1320, 1660, 1980, 1660], 0.09, { time: 0.12, gain: 0.1 });
  },
  yum(c, o, t) { tune(c, o, t, [260, 220, 260], 0.12, { to: 180, time: 0.1, gain: 0.35, type: 'triangle' }); },
  gift(c, o, t) { tune(c, o, t, [784, 988, 1319], 0.09, { time: 0.16, gain: 0.2, type: 'triangle' }); },
  wear(c, o, t) { tune(c, o, t, [659, 880, 1109, 1319], 0.07, { time: 0.18, gain: 0.2, type: 'triangle' }); },
  dive(c, o, t) { hiss(c, o, t, { from: 900, to: 350, time: 0.3, gain: 0.6, q: 0.8 }); },
  plop(c, o, t) { hiss(c, o, t, { from: 1100, to: 300, time: 0.22, gain: 0.8, q: 0.8 }); },
  miss(c, o, t) { tone(c, o, t, { from: 330, to: 165, time: 0.26, gain: 0.22, type: 'square', cutoff: 1200 }); },
  growl(c, o, t) {
    for (let i = 0; i < 7; i++) {
      tone(c, o, t + i * 0.075, { from: 175 - i * 9, to: 120 - i * 5, time: 0.1, gain: 0.4, type: 'sawtooth', cutoff: 900 });
    }
  },
  bump(c, o, t) {
    tone(c, o, t, { from: 230, to: 95, time: 0.14, gain: 0.45 });
    hiss(c, o, t, { from: 700, to: 300, time: 0.1, gain: 0.3 });
  },
  mauled(c, o, t) {
    SOUNDS.growl(c, o, t);
    tone(c, o, t + 0.1, { from: 420, to: 110, time: 0.3, gain: 0.5 });
    hiss(c, o, t + 0.12, { from: 1400, to: 250, time: 0.5, gain: 0.7, q: 0.7 });
    tune(c, o, t + 0.45, [1320, 1660, 1980, 1660, 1320], 0.1, { time: 0.13, gain: 0.1 });
  },
  win(c, o, t) {
    tune(c, o, t, [523, 659, 784, 1047], 0.13, { time: 0.24, gain: 0.26, type: 'triangle' });
    tune(c, o, t + 0.56, [784, 1047], 0.13, { time: 0.45, gain: 0.26, type: 'triangle' });
  },
  second(c, o, t) { tune(c, o, t, [440, 392, 330], 0.2, { time: 0.32, gain: 0.26, type: 'triangle' }); },
  count(c, o, t) { tone(c, o, t, { from: 587, time: 0.15, gain: 0.3, type: 'triangle' }); },
  go(c, o, t) { tone(c, o, t, { from: 1175, time: 0.4, gain: 0.3, type: 'triangle' }); },
  tap(c, o, t) { tone(c, o, t, { from: 640, to: 860, time: 0.07, gain: 0.2, type: 'triangle' }); },
};

const BUZZ = { hit: 60, bump: 25, mauled: [120, 60, 200], growl: 80, slap: [80, 40, 120], catch: 20 };

let context = null, output = null;
let effectsOn = true, musicOn = true;
try {
  effectsOn = localStorage.getItem(SAVED) !== 'off';
  // Somebody who muted everything before there were two buttons stays muted.
  musicOn = (localStorage.getItem(SAVED_MUSIC) ?? localStorage.getItem(SAVED)) !== 'off';
  localStorage.setItem(SAVED_MUSIC, musicOn ? 'on' : 'off');
} catch { /* private mode */ }
switchMusic(musicOn);
const lastPlayed = {};

// Phones only allow sound after a touch, so this runs on every tap.
export function wakeSound() {
  if (!effectsOn && !musicOn) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    context = new Context();
    output = context.createGain();
    output.gain.value = 0.7;
    // Keeps many sounds at once from crackling.
    output.connect(context.createDynamicsCompressor()).connect(context.destination);
    startMusic(context, output);
  }
  if (context.state !== 'running') context.resume().catch(() => {});
}

export function playSound(name, volume = 1, buzz = false) {
  if (!effectsOn || volume < 0.03) return;
  const now = performance.now();
  if (!SOUNDS[name]) return;
  if (now - (lastPlayed[name] ?? -1000) < 45) return; // not twice at once
  lastPlayed[name] = now;
  if (buzz && BUZZ[name]) navigator.vibrate?.(BUZZ[name]);
  if (context?.state !== 'running') return;
  if (name === 'win' || name === 'second') dipMusic(2.2);
  const level = context.createGain();
  level.gain.value = volume;
  level.connect(output);
  SOUNDS[name](context, level, context.currentTime + 0.005);
  setTimeout(() => level.disconnect(), 2500);
}

// A hand-drawn music note, crossed out when the music is off.
const note = (loud) => `<svg viewBox="0 0 40 40" width="32" height="32" fill="none" stroke="#1b2036" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14.4 28.6 L15.2 9.8 L31.4 6.6 L30.8 25.2 M15 16 L31 12.6"/>
  <path fill="#ffd23f" d="M14.6 28.4 Q13.8 33.4 9.2 33 Q4.6 32 6.2 28.2 Q9 24.4 14.6 28.4 Z M30.8 25 Q30.2 30 25.6 29.6 Q21 28.6 22.6 24.8 Q25.4 21.2 30.8 25 Z"/>
  ${loud ? '' : '<path stroke="#ff3b4e" stroke-width="4.4" d="M5.4 6.6 L34.8 34.4"/>'}
</svg>`;

// A hand-drawn speaker, with waves when the sound is on and a cross when it's off.
const speaker = (loud) => `<svg viewBox="0 0 40 40" width="32" height="32" fill="none" stroke="#1b2036" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
  <path fill="#ffd23f" d="M5 15.5 L12.5 14.6 L21 7.4 L20.2 32.8 L12 25.6 L5.6 25 Z"/>
  ${loud ? '<path d="M26 15.2 Q30 20.4 25.6 25.6 M30.4 10.4 Q38 20.6 30 30.4"/>' : '<path stroke="#ff3b4e" d="M26.4 15 L35.4 25.6 M35.8 14.6 L26 25.2"/>'}
</svg>`;

export function setupSoundButtons(effects, music) {
  const show = () => {
    effects.innerHTML = speaker(effectsOn);
    effects.setAttribute('aria-label', effectsOn ? 'Turn sound effects off' : 'Turn sound effects on');
    music.innerHTML = note(musicOn);
    music.setAttribute('aria-label', musicOn ? 'Turn music off' : 'Turn music on');
  };
  const changed = (button) => {
    try {
      localStorage.setItem(SAVED, effectsOn ? 'on' : 'off');
      localStorage.setItem(SAVED_MUSIC, musicOn ? 'on' : 'off');
    } catch { /* private mode */ }
    show();
    button.blur(); // so the space bar keeps paddling
    if (effectsOn || musicOn) wakeSound(); else context?.suspend();
  };
  effects.onclick = () => { effectsOn = !effectsOn; changed(effects); playSound('tap'); };
  music.onclick = () => { musicOn = !musicOn; switchMusic(musicOn); changed(music); playSound('tap'); };
  show();
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(type, wakeSound, { capture: true, passive: true });
}

// Silent while the phone is locked or the game is in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) context?.suspend();
  else if (context) wakeSound();
});
