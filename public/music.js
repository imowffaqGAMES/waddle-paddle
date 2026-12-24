// The Waddle Paddle song. Every note is written down here and played live, so
// it can speed up when a race starts.
import { hiss, tone } from '/tones.js';

// One line per bar, 8 steps each. A note rings on through the dashes after it,
// and a dot is a pause.
const MELODY = `
  G4 .  E4 G4 C5 -  G4 .
  A4 .  E4 A4 C5 -  A4 .
  A4 C5 .  A4 F4 -  A4 .
  G4 -  B4 .  D5 -  .  .
  G4 .  E4 G4 C5 -  E5 .
  E5 .  D5 C5 A4 -  C5 .
  D5 .  C5 A4 F4 -  A4 .
  G4 B4 D5 B4 C5 -  .  .
  C5 C5 .  A4 C5 -  F5 .
  D5 D5 .  B4 D5 -  G5 .
  E5 .  D5 B4 G4 -  B4 .
  C5 -  .  B4 A4 -  .  .
  A4 .  C5 .  F5 -  E5 .
  D5 .  B4 .  G4 -  B4 .
  C5 .  E5 .  G5 -  E5 .
  D5 -  B4 -  G4 -  .  .
`.trim().split(/\s+/);

// Two chords for every bar.
const CHORDS = `C C  Am Am  F F  G G  C C  Am Am  F F  G C
  F F  G G  Em Em  Am Am  F F  G G  C C  G G`.trim().split(/\s+/);

// [low note, other low note, the three notes of the chord]
const NOTES = {
  C: ['C3', 'G2', 'E4', 'G4', 'C4'], F: ['F2', 'C3', 'F4', 'A3', 'C4'], G: ['G2', 'D3', 'D4', 'G3', 'B3'],
  Am: ['A2', 'E3', 'E4', 'A3', 'C4'], Em: ['E2', 'B2', 'E4', 'G3', 'B3'],
};

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = name => 440 * 2 ** ((STEPS[name[0]] - 9 + (Number(name[1]) - 4) * 12) / 12);

export const SONG_STEPS = MELODY.length;

// Plays everything that starts on this step. beat = seconds per beat (2 steps).
export function playStep(c, out, at, step, beat) {
  const place = step % SONG_STEPS, inBar = place % 8;
  const second = Math.floor(step / SONG_STEPS) % 2 === 1; // every other time round sounds different

  // The tune: a wooden xylophone, and a little flute the second time.
  const name = MELODY[place];
  if (name !== '-' && name !== '.') {
    const from = pitch(name), held = MELODY[place + 1] === '-';
    if (second) {
      tone(c, out, at, { from, time: beat * (held ? 1.2 : 0.65), gain: 0.34, type: 'triangle' });
      tone(c, out, at, { from: from * 2, time: beat * 0.4, gain: 0.06 });
    } else {
      tone(c, out, at, { from, time: held ? 0.5 : 0.32, gain: 0.42 });
      tone(c, out, at, { from: from * 4, time: 0.07, gain: 0.12 });
    }
  }

  // The waddle: low note, chord, other low note, chord.
  const [low, other, ...chord] = NOTES[CHORDS[Math.floor(place / 4)]];
  if (inBar % 4 === 0) {
    const changes = CHORDS[Math.floor(place / 8) * 2] !== CHORDS[Math.floor(place / 8) * 2 + 1];
    tone(c, out, at, { from: pitch(inBar === 0 || changes ? low : other), time: beat * 0.8, gain: 0.5, type: 'triangle' });
    tone(c, out, at, { from: 120, to: 50, time: 0.1, gain: 0.35 });
  }
  if (inBar % 4 === 2) {
    for (const note of chord) tone(c, out, at, { from: pitch(note), time: 0.16, gain: 0.1, type: 'triangle' });
    hiss(c, out, at, { from: 5000, to: 3500, time: 0.06, gain: 0.12 });
  }
  if (inBar % 2 === 1) hiss(c, out, at, { from: 7500, to: 6500, time: 0.03, gain: 0.06 });
  if (place % 32 === 31) tone(c, out, at, { from: 900, time: 0.06, gain: 0.15 }); // tock!
}

const VOLUME = 0.42; // quieter than the other sounds
const CALM = 60 / 112, RACE = 60 / 138;
let beat = CALM, volume = null, context = null, on = true;

export function musicForRace(racing) { beat = racing ? RACE : CALM; }

export function switchMusic(wanted) {
  on = wanted;
  if (!volume) return;
  volume.gain.cancelScheduledValues(context.currentTime);
  volume.gain.setTargetAtTime(on ? VOLUME : 0, context.currentTime, 0.03);
}

// Makes room for the winning and losing tunes.
export function dipMusic(seconds) {
  if (!volume || !on) return;
  const now = context.currentTime;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setTargetAtTime(0.0001, now, 0.05);
  volume.gain.setTargetAtTime(VOLUME, now + seconds, 0.4);
}

// Starts the song. It repeats for ever, and stands still while it is off.
export function startMusic(c, out) {
  context = c;
  volume = c.createGain();
  volume.gain.value = on ? VOLUME : 0;
  volume.connect(out);
  let step = 0, next = 0;
  setInterval(() => {
    if (!on || c.state !== 'running') return;
    if (next < c.currentTime) next = c.currentTime + 0.06; // just started, or the phone was busy
    // Write a little ahead, so a slow moment can't be heard.
    while (next < c.currentTime + 0.3) {
      playStep(c, volume, next, step, beat);
      next += beat * (step % 2 ? 0.42 : 0.58); // a slightly swinging walk
      step++;
    }
  }, 60);
}
