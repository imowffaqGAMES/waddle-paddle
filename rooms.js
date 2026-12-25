// Rooms: players join with a short code, and the match runs here on the
// server. Phones only send taps and draw what the server tells them.
import { randomInt, randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { MAPS } from './shared/courses.js';
import { cleanName } from './shared/names.js';
import { createNpc } from './shared/npc.js';
import { createWorld, MAX_FLOATS, press, step, STEP, throwFish, hurry } from './shared/sim.js';

// team: two phones share one float, one duck each.
// race: every phone has its own float and paddles with both ducks.
const PHONES = { team: 2, race: MAX_FLOATS }; // the most phones in each mode
const SIDES = ['left', 'right'];
const MAX_ROOMS = 40; // so strangers can't overload a small website
const COUNT_FROM = 3;
const SEND_EVERY = 2; // steps between updates: 60 steps a second = 30 updates

// "second" can be shortened by the tests. "address" is what phones should open.
export function attachRooms(server, { address = '', second = 1000 } = {}) {
  const rooms = new Map();
  const wss = new WebSocketServer({ server, path: '/play', maxPayload: 512, verifyClient: sameSite });
  wss.on('error', () => {}); // the web server reports its own errors

  wss.on('connection', (socket) => {
    socket.alive = true;
    socket.on('pong', () => { socket.alive = true; });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => { if (socket.seat) dropped(socket.room, socket.seat, socket); });
    socket.on('message', (data) => {
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message && typeof message === 'object') receive(socket, message);
    });
  });

  // Notices phones that vanished without saying goodbye.
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) { socket.terminate(); continue; }
      socket.alive = false;
      socket.ping();
    }
  }, 3 * second);
  const loop = setInterval(() => { for (const room of rooms.values()) runRoom(room); }, 1000 / 60);
  server.on('close', () => { clearInterval(heartbeat); clearInterval(loop); });

  function receive(socket, message) {
    const { room, seat } = socket;
    if (!room) {
      if (message.t === 'create' && rooms.size >= MAX_ROOMS) return send(socket, { t: 'error', message: 'Too many rooms are open. Try again in a few minutes.' });
      if (message.t === 'create') return sit(socket, createRoom(), 0, message.name);
      if (message.t === 'join') return join(socket, String(message.code), message.name);
      if (message.t === 'rejoin') return rejoin(socket, String(message.code), message.token);
      return;
    }
    if (message.t === 'press' && room.phase === 'playing' && seat.play) {
      const { float, sides } = seat.play;
      const side = sides.length === 1 ? sides[0] : message.side;
      if (sides.includes(side)) press(room.world, float, side);
    }
    if (message.t === 'throw' && room.phase === 'playing' && seat.play) throwFish(room.world, seat.play.float, message.angle, message.power);
    if (message.t === 'settings' && room.phase === 'waiting') change(room, message);
    if (message.t === 'start' && room.phase === 'waiting' && canStart(room)) startMatch(room);
    if (message.t === 'again' && room.phase === 'over') {
      if (everyoneHere(room) && canStart(room)) startMatch(room);
      else backToWaiting(room);
    }
    if (message.t === 'lobby' && room.phase === 'over') backToWaiting(room);
    if (message.t === 'leave') leave(socket, room, seat);
  }

  function leave(socket, room, seat) {
    const { play } = seat;
    socket.room = socket.seat = null;
    Object.assign(seat, { socket: null, token: null, play: null });
    if (room.phase === 'waiting' || room.phase === 'over') tellStatus(room);
    else if (room.mode === 'race' && members(room).length >= 2) {
      // The race goes on, and the computer takes over the empty float.
      room.world.floats[play.float].npc = createNpc();
      if (room.phase === 'paused' && everyoneHere(room)) countDown(room);
      else tellStatus(room);
    } else backToWaiting(room);
    closeIfEmpty(room);
  }

  // Map, mode and number of computer floats, chosen in the waiting room.
  function change(room, { mode, npcs, map }) {
    if (Object.hasOwn(PHONES, mode) && members(room).length <= PHONES[mode]) room.mode = mode;
    if (Number.isInteger(npcs) && npcs >= 0 && npcs <= maxNpcs(room)) room.npcs = npcs;
    if (MAPS.includes(map)) room.map = map;
    tellStatus(room);
  }

  const members = room => room.seats.filter(s => s.token);
  const phonesHere = room => room.seats.filter(s => s.socket);
  const everyoneHere = room => members(room).every(s => s.socket);
  const canStart = room => phonesHere(room).length >= 2 && phonesHere(room).length <= PHONES[room.mode];
  // A room needs two phones, so a race always keeps space for at least two people.
  const maxNpcs = room => MAX_FLOATS - (room.mode === 'team' ? 1 : Math.max(2, members(room).length));
  const npcsNow = room => Math.min(room.npcs, maxNpcs(room));

  function createRoom() {
    let code;
    do code = String(randomInt(1000, 10000)); while (rooms.has(code));
    const room = {
      code, phase: 'waiting', count: 0, timer: null, match: 0, world: null,
      mode: 'team', npcs: 1, map: MAPS[0],
      // play = { float, sides } while a match is on
      seats: Array.from({ length: MAX_FLOATS }, () => ({ socket: null, token: null, play: null, name: '' })),
      last: 0, unsent: 0,
    };
    rooms.set(code, room);
    return room;
  }

  function join(socket, code, name) {
    const room = rooms.get(code);
    if (!room) return send(socket, { t: 'error', message: `There is no room ${code}. Check the code.` });
    // Prefer an empty seat, then the seat of someone who lost connection.
    const calm = room.phase === 'waiting' || room.phase === 'over';
    const space = members(room).length < PHONES[room.mode];
    let index = calm && space ? room.seats.findIndex(s => !s.token) : -1;
    if (index < 0) index = room.seats.findIndex(s => s.token && !s.socket);
    if (index >= 0) return sit(socket, room, index, name);
    send(socket, { t: 'error', message: space ? 'They are racing right now. Try again after this race.'
      : room.mode === 'team' ? 'This room is full. TEAM is for 2 phones.' : 'This room is already full.' });
  }

  function rejoin(socket, code, token) {
    const room = rooms.get(code);
    const index = token && room ? room.seats.findIndex(s => s.token === token) : -1;
    if (index < 0) return send(socket, { t: 'error', message: 'You are no longer in that room. Join again or make a new one.' });
    sit(socket, room, index, room.seats[index].name, true);
  }

  function sit(socket, room, index, name, returning = false) {
    const seat = room.seats[index];
    const old = seat.socket;
    seat.socket = socket;
    seat.name = cleanName(name);
    if (!returning) seat.token = randomUUID();
    if (old) { old.room = old.seat = null; old.terminate(); }
    socket.room = room;
    socket.seat = seat;
    clearTimeout(room.closing);
    send(socket, { t: 'joined', code: room.code, token: seat.token, address });
    if (room.world && seat.play) sendMatch(room, seat);
    if (room.phase === 'paused' && everyoneHere(room)) return countDown(room);
    if (room.phase === 'over' && !returning) return backToWaiting(room);
    tellStatus(room);
  }

  // The names on every float. Two people on one float: "Ann & Bob".
  const floatNames = room => (room.world?.floats ?? []).map((f, i) => members(room).filter(s => s.play?.float === i && s.name).map(s => s.name).join(' & '));
  const sendMatch = (room, seat) => send(seat.socket, { t: 'match', id: room.match, you: seat.play, names: floatNames(room), world: snapshot(room.world) });

  function dropped(room, seat, socket) {
    if (seat.socket !== socket) return;
    seat.socket = null;
    if (room.phase === 'playing' || room.phase === 'countdown') {
      clearInterval(room.timer);
      room.phase = 'paused'; // nobody gets eaten while a phone reconnects
    }
    tellStatus(room);
    closeIfEmpty(room);
  }

  function closeIfEmpty(room) {
    if (room.seats.some(s => s.socket)) return;
    const close = () => { clearInterval(room.timer); rooms.delete(room.code); };
    clearTimeout(room.closing);
    if (room.seats.every(s => !s.token)) close();
    else room.closing = setTimeout(close, 120 * second).unref();
  }

  function backToWaiting(room) {
    clearInterval(room.timer);
    room.phase = 'waiting';
    room.world = null;
    for (const seat of room.seats) seat.play = null;
    tellStatus(room);
  }

  function startMatch(room) {
    // Phones that disappeared from the waiting room lose their seat.
    for (const seat of room.seats) if (!seat.socket) Object.assign(seat, { token: null, play: null });
    const players = phonesHere(room), team = room.mode === 'team';
    players.forEach((seat, i) => { seat.play = team ? { float: 0, sides: [SIDES[i]] } : { float: i, sides: SIDES }; });
    room.world = createWorld({ people: team ? 1 : players.length, npcs: npcsNow(room), map: room.map });
    room.match++;
    for (const seat of players) sendMatch(room, seat);
    countDown(room);
  }

  function countDown(room) {
    clearInterval(room.timer);
    room.phase = 'countdown';
    room.count = COUNT_FROM;
    tellStatus(room);
    room.timer = setInterval(() => {
      room.count--;
      if (room.count <= 0) {
        clearInterval(room.timer);
        room.phase = 'playing';
        room.last = performance.now();
      }
      tellStatus(room);
    }, second);
  }

  function runRoom(room) {
    if (room.phase !== 'playing' && room.phase !== 'over') return;
    const now = performance.now();
    if (now - room.last > 250) room.last = now - 250; // don't race after a hiccup
    while (now - room.last >= STEP * 1000) {
      for (let n = hurry(room.world); n > 0; n--) step(room.world);
      room.last += STEP * 1000;
      room.unsent++;
    }
    if (room.unsent >= SEND_EVERY) {
      room.unsent = 0;
      broadcast(room, { t: 'state', world: snapshot(room.world, room.world.events.splice(0)) });
    }
    if (room.world.over && room.phase === 'playing') { room.phase = 'over'; tellStatus(room); }
  }

  function tellStatus(room) {
    broadcast(room, {
      t: 'room', phase: room.phase, count: room.count, mode: room.mode, map: room.map, npcs: npcsNow(room), maxNpcs: maxNpcs(room),
      names: floatNames(room), players: phonesHere(room).map(s => s.name),
      phones: phonesHere(room).length, canStart: canStart(room), teamFits: members(room).length <= PHONES.team,
    });
  }

  function broadcast(room, message) {
    const text = JSON.stringify(message);
    for (const { socket } of room.seats) if (socket?.readyState === 1) socket.send(text);
  }

  return { rooms };
}

function send(socket, message) {
  if (socket.readyState === 1) socket.send(JSON.stringify(message));
}

// Only pages that came from this server may connect.
function sameSite({ origin, req }) {
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// Everything a phone needs for drawing, with short numbers to keep it small.
const short = (key, value) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value);
function snapshot(world, events = []) {
  const { seed, map, time, over, endedAt, winner, places } = world;
  return JSON.parse(JSON.stringify({
    seed, map, time, over, endedAt, winner, places, events,
    floats: world.floats.map(({ x, y, vx, vy, spin, angle, progress, ducks, fish, at, deck, finishedAt, lost, npc }) => ({
      x, y, vx, vy, spin, angle, progress, ducks, fish, at, deck, finishedAt, lost, npc: !!npc,
    })),
    bears: world.bears.map(({ x, y, vx, vy, chasing, wake, fed, mood, deck }) => ({ x, y, vx, vy, chasing, wake, fed, mood, deck })),
    fish: world.fish.map(({ id, x, y, heading, mood, deck }) => ({ id, x, y, heading, mood, deck })),
    thrower: { target: world.thrower.target, angle: world.thrower.angle },
    throws: world.throws.map(({ id, x, y, part, deck }) => ({ id, x, y, part, deck })),
    items: world.items.map(({ id, kind, x, y, deck }) => ({ id, kind, x, y, deck })),
    swimmers: world.swimmers.map(({ x, y, heading, under, giftAt, mood, deck }) => ({ x, y, heading, under, giftAt, mood, deck })),
    fans: world.fans,
  }, short));
}
