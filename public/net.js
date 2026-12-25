// Talks to the match server: sends taps, receives the match, and reconnects by
// itself when the Wi-Fi hiccups or the phone was locked for a moment.
const DELAY = 0.06;       // draws this far in the past, so movement stays smooth
const SAVED = 'penguin-float-seat';

export class Net {
  // on: { joined, match, room, error, offline }
  constructor(on) {
    this.on = on;
    this.seat = null;     // { code, token, address }
    this.play = null;     // { float, sides }: what this phone steers
    this.names = [];
    this.clearMatch();
  }

  createRoom(name) { this.connect({ t: 'create', name }); }
  joinRoom(code, name) { this.connect({ t: 'join', code, name }); }

  // After a page refresh: go back to the seat this phone had.
  resume() {
    try { this.seat = JSON.parse(sessionStorage.getItem(SAVED)); } catch { this.seat = null; }
    if (!this.seat) return false;
    this.connect(this.comeBack());
    return true;
  }

  comeBack() { return { t: 'rejoin', code: this.seat.code, token: this.seat.token }; }
  press(side) { this.send({ t: 'press', side }); }
  throwFish(angle, power) { this.send({ t: 'throw', angle, power }); }
  settings(choice) { this.send({ t: 'settings', ...choice }); }
  start() { this.send({ t: 'start' }); }
  lobby() { this.send({ t: 'lobby' }); }
  again() { this.send({ t: 'again' }); }

  leave() {
    this.send({ t: 'leave' });
    this.forget();
  }

  forget() {
    clearTimeout(this.retry);
    this.seat = null;
    sessionStorage.removeItem(SAVED);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.clearMatch();
  }

  get online() { return this.socket?.readyState === WebSocket.OPEN; }

  send(message) {
    if (this.online) this.socket.send(JSON.stringify(message));
  }

  connect(first) {
    clearTimeout(this.retry);
    const old = this.socket;
    const socket = this.socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`);
    old?.close();
    socket.onopen = () => socket.send(JSON.stringify(first));
    socket.onmessage = (event) => { if (socket === this.socket) this.receive(JSON.parse(event.data)); };
    socket.onclose = () => {
      if (socket !== this.socket) return; // replaced or left on purpose
      this.socket = null;
      this.on.offline(!!this.seat);
      if (this.seat) this.retry = setTimeout(() => this.connect(this.comeBack()), 1000);
    };
  }

  receive(message) {
    if (message.t === 'joined') {
      const { code, token, address } = message;
      this.seat = { code, token, address };
      sessionStorage.setItem(SAVED, JSON.stringify(this.seat));
      this.on.joined(this.seat);
    } else if (message.t === 'match') {
      this.clearMatch();
      this.play = message.you;
      this.names = message.names; // one for every float
      this.buffer = [message.world];
      this.on.match(message.id);
    } else if (message.t === 'state') {
      this.addState(message.world);
    } else if (message.t === 'room') {
      if (message.names.length) this.names = message.names;
      this.on.room(message);
    } else if (message.t === 'error') {
      this.forget();
      this.on.error(message.message);
    }
  }

  clearMatch() {
    this.buffer = [];
    this.events = [];
    this.offset = null;   // difference between the server's clock and ours
    this.shownTime = 0;
  }

  addState(world) {
    if (!this.buffer.length) return;
    const sample = world.time - performance.now() / 1000;
    if (this.offset === null || Math.abs(sample - this.offset) > 0.3) this.offset = sample;
    // The fastest updates tell the time best; follow slow ones only gently.
    else this.offset = sample > this.offset ? sample : this.offset + (sample - this.offset) * 0.02;
    this.buffer.push(world);
    if (this.buffer.length > 40) this.catchUp();
  }

  // The page was asleep: skip ahead, but keep the news that matters.
  catchUp() {
    const skipped = this.buffer.splice(0, this.buffer.length - 3);
    const missed = [...skipped.slice(1), this.buffer[0]].flatMap(w => w.events);
    this.buffer[0] = { ...this.buffer[0], events: [] };
    this.events.push(...missed.filter(e => e.type === 'over'));
  }

  // The world as it should be drawn right now, plus what just happened in it.
  sample() {
    const { buffer } = this;
    const newest = buffer[buffer.length - 1].time;
    const wanted = this.offset === null ? buffer[0].time : performance.now() / 1000 + this.offset - DELAY;
    const time = this.shownTime = Math.min(newest, Math.max(wanted, this.shownTime, buffer[0].time));
    while (buffer.length > 1 && buffer[1].time <= time) {
      buffer.shift();
      this.events.push(...buffer[0].events);
    }
    const [a, b] = buffer;
    const k = b ? (time - a.time) / (b.time - a.time) : 0;
    const mix = (from, to) => ({
      ...from,
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
      ...(from.angle === undefined ? {} : { angle: from.angle + (to.angle - from.angle) * k }),
    });
    // Fish come and go, so they are matched by their number.
    const mixAll = name => (b ? a[name].map((from) => {
      const to = b[name].find(other => other.id === from.id);
      return to ? { ...mix(from, to), ...(from.part === undefined ? {} : { part: from.part + (to.part - from.part) * k }) } : from;
    }) : a[name]);
    const world = {
      ...a, time,
      floats: b ? a.floats.map((f, i) => mix(f, b.floats[i])) : a.floats,
      bears: b ? a.bears.map((bear, i) => mix(bear, b.bears[i])) : a.bears,
      swimmers: b ? a.swimmers.map((s, i) => mix(s, b.swimmers[i])) : a.swimmers,
      fish: mixAll('fish'), throws: mixAll('throws'),
      events: [],
    };
    return { world, events: this.events.splice(0) };
  }
}
