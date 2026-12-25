import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import WebSocket from 'ws';
import { attachRooms } from './rooms.js';

const SECOND = 40; // a short "second" keeps the tests quick

async function start(t) {
  const server = http.createServer();
  const { rooms } = attachRooms(server, { second: SECOND, address: 'http://test' });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const phones = [];
  t.after(() => { phones.forEach(p => p.socket.terminate()); server.close(); });

  async function phone(first, options) {
    const socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/play`, options);
    const me = {
      socket, all: [],
      send: message => socket.send(JSON.stringify(message)),
      // Waits for a message that matches, including ones that already arrived.
      async get(match) {
        for (let i = 0; i < 300; i++) {
          const found = me.all.findIndex(match);
          if (found >= 0) return me.all.splice(0, found + 1).at(-1);
          await new Promise(r => setTimeout(r, 10));
        }
        throw new Error('message never arrived');
      },
      phase: name => me.get(m => m.t === 'room' && m.phase === name),
    };
    phones.push(me);
    socket.on('message', data => me.all.push(JSON.parse(data)));
    await once(socket, 'open');
    me.send(first);
    return me;
  }
  return { phone, rooms };
}

async function pair(t, { settings, begin = true } = {}) {
  const { phone, rooms } = await start(t);
  const a = await phone({ t: 'create' });
  const seatA = await a.get(m => m.t === 'joined');
  const b = await phone({ t: 'join', code: seatA.code });
  const seatB = await b.get(m => m.t === 'joined');
  if (settings) a.send({ t: 'settings', ...settings });
  if (begin) a.send({ t: 'start' });
  return { phone, rooms, a, b, seatA, seatB, room: rooms.get(seatA.code) };
}

// Puts all floats just past the line, after a whole lap.
function finishRace(room) {
  const { points, lap } = room.world.track, line = points[1];
  for (const f of room.world.floats) Object.assign(f, { x: line.x, y: line.y, at: 1, progress: lap + line.along });
}

test('two phones get different ducks and the same match', async (t) => {
  const { a, b, seatA } = await pair(t);
  assert.match(seatA.code, /^\d{4}$/);
  assert.deepEqual((await a.get(m => m.t === 'match')).you, { float: 0, sides: ['left'] });
  assert.deepEqual((await b.get(m => m.t === 'match')).you, { float: 0, sides: ['right'] });
  await a.phase('playing'); await b.phase('playing');
  const one = await a.get(m => m.t === 'state');
  const same = await b.get(m => m.t === 'state' && m.world.time >= one.world.time);
  assert.deepEqual(same.world, one.world);
});

test('each phone moves only its own duck, and both see it', async (t) => {
  const { a, b } = await pair(t);
  await a.phase('playing'); await b.phase('playing');
  b.send({ t: 'press', side: 'left' }); // pretending to be the teammate must not work
  for (const p of [a, b]) {
    const m = await p.get(x => x.t === 'state' && x.world.events.some(e => e.type === 'paddle' && e.float === 0));
    assert.equal(m.world.events.find(e => e.type === 'paddle' && e.float === 0).side, 'right');
  }
});

test('wrong codes, full rooms and nonsense are handled', async (t) => {
  const { phone, seatA } = await pair(t);
  const lost = await phone({ t: 'join', code: '0000' });
  assert.match((await lost.get(m => m.t === 'error')).message, /no room/);
  const third = await phone({ t: 'join', code: seatA.code });
  assert.match((await third.get(m => m.t === 'error')).message, /full/);
  third.socket.send('not json'); third.send(null); third.send({ t: 'press' });
  third.send({ t: 'create' });
  assert.ok((await third.get(m => m.t === 'joined')).code);
});

test('losing a phone pauses the match and coming back continues it', async (t) => {
  const { phone, a, b, seatB, room } = await pair(t);
  await a.phase('playing');
  b.socket.terminate();
  await a.phase('paused');
  const frozen = room.world.time;
  await new Promise(r => setTimeout(r, 100));
  assert.equal(room.world.time, frozen);
  const back = await phone({ t: 'rejoin', code: seatB.code, token: seatB.token });
  const match = await back.get(m => m.t === 'match');
  assert.equal(match.id, 1);
  assert.deepEqual(match.you, { float: 0, sides: ['right'] });
  await a.phase('playing');
  assert.equal(room.match, 1);
});

test('play again starts a new match for both', async (t) => {
  const { a, b, room } = await pair(t);
  await a.phase('playing');
  finishRace(room);
  await a.phase('over'); await b.phase('over');
  b.send({ t: 'again' });
  assert.equal((await a.get(m => m.t === 'match')).id, 2);
  assert.equal((await b.get(m => m.t === 'match')).world.over, false);
});

test('leaving frees the seat, and an empty room closes', async (t) => {
  const { phone, rooms, a, b, seatA } = await pair(t);
  await a.phase('playing');
  b.send({ t: 'leave' });
  await a.phase('waiting');
  const c = await phone({ t: 'join', code: seatA.code });
  await c.get(m => m.t === 'joined');
  c.send({ t: 'start' });
  assert.deepEqual((await c.get(m => m.t === 'match')).you, { float: 0, sides: ['right'] });
  await a.phase('playing');
  a.send({ t: 'leave' }); c.send({ t: 'leave' });
  for (let i = 0; i < 50 && rooms.size; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(rooms.size, 0);
});

test('other websites cannot connect', async (t) => {
  const { phone } = await start(t);
  await assert.rejects(phone({ t: 'create' }, { origin: 'http://evil.example' }));
});

const status = (p, match) => p.get(m => m.t === 'room' && match(m));

test('a room waits for START, and the choices reach both phones', async (t) => {
  const { a, b, room } = await pair(t, { begin: false });
  assert.equal((await status(b, m => m.phones === 2)).canStart, true);
  b.send({ t: 'settings', npcs: 3 });
  assert.equal((await status(a, m => m.npcs === 3)).mode, 'team');
  a.send({ t: 'settings', mode: 'race' });
  const race = await status(b, m => m.mode === 'race');
  assert.equal(race.npcs, 2); // two people leave space for two
  assert.equal(race.maxNpcs, 2);
  for (const bad of [{ npcs: 9 }, { npcs: -1 }, { npcs: 'x' }, { mode: 'constructor' }]) a.send({ t: 'settings', ...bad });
  b.send({ t: 'settings', npcs: 0 });
  assert.equal((await status(a, m => m.npcs === 0)).mode, 'race');
  assert.equal(room.phase, 'waiting');
});

test('one phone alone cannot start', async (t) => {
  const { phone, rooms } = await start(t);
  const a = await phone({ t: 'create' });
  const { code } = await a.get(m => m.t === 'joined');
  a.send({ t: 'start' }); a.send({ t: 'settings', npcs: 2 });
  await status(a, m => m.npcs === 2);
  assert.equal(rooms.get(code).phase, 'waiting');
});

test('race: everyone steers their own float with both ducks', async (t) => {
  const { a, b, room } = await pair(t, { settings: { mode: 'race', npcs: 2 } });
  assert.deepEqual((await a.get(m => m.t === 'match')).you, { float: 0, sides: ['left', 'right'] });
  const match = await b.get(m => m.t === 'match');
  assert.deepEqual(match.you, { float: 1, sides: ['left', 'right'] });
  assert.equal(match.world.floats.length, 4);
  assert.deepEqual(room.world.floats.map(f => !!f.npc), [false, false, true, true]);
  await b.phase('playing');
  for (const side of ['left', 'right']) {
    b.send({ t: 'press', side });
    await a.get(m => m.t === 'state' && m.world.events.some(e => e.type === 'paddle' && e.float === 1 && e.side === side));
  }
  b.send({ t: 'press' }); b.send({ t: 'press', side: 'middle' });
  assert.equal(room.world.floats[0].ducks.left.lastStroke, -10); // nobody moved the other float
});

test('race: four phones fill all floats, and a leaver is replaced by the computer', async (t) => {
  const { phone, a, b, seatA, room } = await pair(t, { settings: { mode: 'race', npcs: 2 }, begin: false });
  await status(b, m => m.mode === 'race');
  const c = await phone({ t: 'join', code: seatA.code }), d = await phone({ t: 'join', code: seatA.code });
  const full = await status(a, m => m.phones === 4);
  assert.deepEqual([full.npcs, full.maxNpcs, full.teamFits], [0, 0, false]);
  const e = await phone({ t: 'join', code: seatA.code });
  assert.match((await e.get(m => m.t === 'error')).message, /full/);
  a.send({ t: 'settings', mode: 'team' }); a.send({ t: 'start' });
  assert.equal((await d.get(m => m.t === 'match')).you.float, 3);
  assert.equal(room.mode, 'race');
  await a.phase('playing');
  c.send({ t: 'leave' });
  await status(a, m => m.phones === 3);
  assert.equal(room.phase, 'playing');
  assert.ok(room.world.floats[2].npc);
  e.send({ t: 'join', code: seatA.code });
  assert.match((await e.get(m => m.t === 'error')).message, /racing right now/);
});

test('after a match, both phones can go back and choose again', async (t) => {
  const { a, b, room } = await pair(t);
  await a.phase('playing');
  finishRace(room);
  await a.phase('over'); await b.phase('over');
  b.send({ t: 'lobby' });
  await a.phase('waiting');
  a.send({ t: 'settings', mode: 'race' }); a.send({ t: 'start' });
  assert.equal((await b.get(m => m.t === 'match')).you.float, 1);
});

test('either phone can throw the fish of their float, and both see it fly', async (t) => {
  const { a, b, room } = await pair(t, { settings: { npcs: 0 } });
  await a.phase('playing'); await b.phase('playing');
  const f = room.world.floats[0], bear = room.world.bears[0];
  Object.assign(bear, { x: f.x + 300, y: f.y, vx: 0, vy: 0 });
  b.send({ t: 'throw', angle: 0, power: 0.6 }); // nothing to throw yet
  await new Promise(r => setTimeout(r, 100));
  assert.equal(room.world.throws.length, 0);
  f.fish = true;
  await a.get(m => m.t === 'state' && m.world.floats[0].fish);
  b.send({ t: 'throw' }); b.send({ t: 'throw', angle: 0, power: 0.6 });
  for (const p of [a, b]) await p.get(m => m.t === 'state' && m.world.throws.length === 1 && !m.world.floats[0].fish);
  const m = await a.get(x => x.t === 'state' && x.world.events.some(e => e.type === 'yum' || e.type === 'gift'));
  assert.ok(m);
});

test('when both people have finished, the computer float is played faster to the end', async (t) => {
  const { a, b, room } = await pair(t, { settings: { mode: 'race', npcs: 1 } });
  await a.phase('playing');
  const { world } = room, { points, lap, lapPoints } = world.track, line = points[1], late = points[lapPoints - 60];
  world.floats.slice(0, 2).forEach(f => Object.assign(f, { x: line.x, y: line.y, at: 1, progress: lap + line.along }));
  Object.assign(world.floats[2], { x: late.x, y: late.y, angle: late.angle, at: lapPoints - 60, progress: late.along });
  const middle = await b.get(m => m.t === 'state' && m.world.floats[1].finishedAt > 0);
  assert.equal(middle.world.over, false);
  await a.phase('over'); await b.phase('over');
  assert.equal(world.places.length, 3);
  assert.equal(world.places[2], 2);
  assert.ok(world.floats[2].finishedAt > 0);
});

test('names: everybody sees them, and strange ones are cleaned', async (t) => {
  const { phone, rooms } = await start(t);
  const a = await phone({ t: 'create', name: '  Ann\n\u202e  Marie the very long  ' });
  const { code, token } = await a.get(m => m.t === 'joined');
  const b = await phone({ t: 'join', code, name: 'Bob' });
  const { players } = await a.get(m => m.t === 'room' && m.phones === 2);
  assert.deepEqual(players, ['Ann Marie th', 'Bob']);
  a.send({ t: 'start' });
  assert.deepEqual((await b.get(m => m.t === 'match')).names, ['Ann Marie th & Bob', '']);
  await a.phase('playing');
  const again = await phone({ t: 'rejoin', code, token }); // keeps the name
  assert.equal((await again.get(m => m.t === 'match')).names[0], 'Ann Marie th & Bob');
  const c = await phone({ t: 'create', name: { evil: 1 } }); // not a name at all
  assert.deepEqual((await c.get(m => m.t === 'room')).players, ['']);
  assert.equal(rooms.size, 2);
});

test('the map is chosen in the waiting room, and everybody gets it', async (t) => {
  const { a, b, room } = await pair(t, { settings: { map: 'desert', mode: 'race' } });
  assert.equal((await b.get(m => m.t === 'room' && m.map === 'desert')).mode, 'race');
  assert.equal((await b.get(m => m.t === 'match')).world.map, 'desert');
  assert.equal(room.world.map, 'desert');
  assert.ok(room.world.track.crossing);
  a.send({ t: 'settings', map: 'sea' }); // not during a race
  await a.phase('playing');
  assert.equal(room.map, 'desert');
});

test('maps that do not exist are ignored', async (t) => {
  const { a, room } = await pair(t, { begin: false });
  for (const map of ['moon', '__proto__', 5, null]) a.send({ t: 'settings', map });
  a.send({ t: 'settings', npcs: 2 });
  assert.equal((await a.get(m => m.t === 'room' && m.npcs === 2)).map, 'ice');
  assert.equal(room.map, 'ice');
});
