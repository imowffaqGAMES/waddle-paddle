// The two building blocks of every sound and of the song.

// A tone that slides from one pitch to another.
export function tone(c, out, at, { from, to = from, time, gain, type = 'sine', cutoff }) {
  const osc = c.createOscillator(), vol = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + time);
  vol.gain.setValueAtTime(0.0001, at);
  vol.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, at + time);
  let last = osc;
  if (cutoff) {
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    last = osc.connect(filter);
  }
  last.connect(vol).connect(out);
  osc.start(at);
  osc.stop(at + time + 0.02);
}

const noises = new WeakMap();
function noiseBuffer(c) {
  if (!noises.has(c)) {
    const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(c, buffer);
  }
  return noises.get(c);
}

// Water and air: noise pushed through a moving filter.
export function hiss(c, out, at, { from, to, time, gain, q = 1 }) {
  const source = c.createBufferSource(), filter = c.createBiquadFilter(), vol = c.createGain();
  source.buffer = noiseBuffer(c);
  source.loop = true;
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + time);
  vol.gain.setValueAtTime(0.0001, at);
  vol.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, at + time);
  source.connect(filter).connect(vol).connect(out);
  source.start(at, Math.random() * 0.5);
  source.stop(at + time + 0.02);
}
