import * as Phaser from '/phaser.js';
import { actionFor, canThrow, createWorld, hurry, duckPosition, press, step, STEP, throwFish, tryThrow, TUNING } from '/shared/sim.js';
import { createTrack, pointAhead } from '/shared/track.js';
import {
  COLORS, TEAMS, createBearView, createFloatView, createWarning, drawStar,
} from '/art.js';
import { createAim, createFan, createFish, createGuide, createItem, createSwimmer, createSwimmingFish, createThrower } from '/critters.js';
import { drawBridge } from '/bridge.js';
import { drawRiver, drawShore, drawWater } from '/river.js';
import { theme, useTheme } from '/themes.js';
import { hideAll, myName, setupMenu, showLeave, showLobby, showMenu, showNotice } from '/menu.js';
import { Net } from '/net.js';
import { sketch, strokes } from '/pencil.js';
import { musicForRace } from '/music.js';
import { playSound, setupSoundButtons } from '/sound.js';
import { createBubble, lineFor } from '/talk.js';

const FONT = '"Chalkboard SE", "Comic Sans MS", "Comic Neue", casual, "Trebuchet MS", sans-serif';
const STROKE_TIME = TUNING.paddleCooldown; // the oar swing always matches the paddling speed

const THROW_SIZE = 43;    // radius of the THROW button on a normal phone
const SLING_LEAST = 14, SLING_MOST = 95; // how far to pull for the weakest and strongest throw
const ARC = 110;          // how high a fish flies

// Camera. The zoom makes a float exactly as big as the THROW button.
const LOOK_AHEAD = 0.25;  // seconds the camera looks ahead of the float
const CATCH_UP = 4;       // how quickly the camera follows
const SWING_TIME = 0.34;  // how long the whacking animation lasts
const WARN_DISTANCE = 1100; // angry bears closer than this get a red arrow

const PLACES = ['1st', '2nd', '3rd', '4th'];
const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  // net is null when playing alone on this phone. Otherwise the match runs on
  // the server. This phone steers one duck (team) or a whole float (race).
  init({ net, npcs, map }) {
    this.net = net;
    this.npcs = npcs;
    this.map = map;
    this.me = net ? net.play.float : 0;
    this.sides = net ? net.play.sides : ['left', 'right'];
    this.team = TEAMS[this.me];
  }

  create() {
    this.world = this.net ? this.net.sample().world : createWorld({ npcs: this.npcs, map: this.map });
    useTheme(this.world.map); // colours and animals
    this.cameras.main.setBackgroundColor(theme.ground);
    this.leftover = 0;
    this.track = this.world.track ??= createTrack(this.world.seed, this.world.map);
    this.startIn = this.net ? 0 : 3; // rooms get their countdown from the server

    // "arena" holds everything that lives in game units. Moving and scaling it
    // works as the camera, while the buttons stay in place on the screen.
    this.arena = this.add.container(0, 0);
    this.scenery = [...drawRiver(this, this.track), ...drawWater(this, this.track), ...drawShore(this, this.track)];
    this.arena.add(this.scenery);
    this.camera = { x: this.world.floats[this.me].x, y: this.world.floats[this.me].y };
    this.fanViews = this.track.fans.map((fan, i) => createFan(this, i));
    this.swimmerViews = this.world.swimmers.map(s => ({ ...createSwimmer(this, s.mood), deep: 0 }));
    this.loose = { fish: new Map(), items: new Map(), throws: new Map() }; // things that come and go
    // Everything that moves is either below the bridge or on it.
    this.low = this.add.container(0, 0);
    this.bridge = drawBridge(this, this.track);
    this.high = this.add.container(0, 0);
    this.arena.add([this.low, this.bridge, this.high]);
    this.effects = this.add.container(0, 0);
    this.highEffects = this.add.container(0, 0);
    this.effects.rank = this.highEffects.rank = 3;
    this.low.add(this.effects);
    this.high.add(this.highEffects);
    this.guideViews = this.track.guides.map(() => createGuide(this, true));
    this.thrower = createThrower(this);
    this.thrower.root.setScale(1.25).setPosition(this.track.island.x, this.track.island.y - 10);
    this.putOn(this.thrower.root, 0, 0);
    this.warned = false;
    this.slow = false;
    this.helper = { ...createGuide(this, true), x: 0, y: 0, there: 0, deck: 0 };
    for (const { root } of [...this.fanViews, ...this.guideViews]) this.putOn(root, 0, 0);
    for (const { root } of this.swimmerViews) this.putOn(root, 0, 1);
    this.bearViews = this.world.bears.map(bear => createBearView(this, bear.mood));
    this.floatViews = this.world.floats.map((f, i) => createFloatView(this, TEAMS[i], this.world.seed + i * 17));
    this.aim = createAim(this).setVisible(false);
    this.sling = null;
    this.slingView = this.add.graphics();
    this.slingFish = createFish(this, 1.1).setVisible(false);
    this.arena.add([this.aim, this.slingView, this.slingFish]);
    this.bubbles = [];
    this.nextWord = 0;
    this.catches = 0;
    this.closing = false;
    this.lastTick = 0;
    this.warnings = this.world.bears.map(() => createWarning(this));
    this.enemyArrows = this.world.floats.map((f, i) => createWarning(this, TEAMS[i].left).setVisible(false));
    this.pops = {};
    this.foamAt = 0;
    // Shows which duck is yours at the start of a match on two phones.
    // Everybody's name, below their float.
    this.nameTags = this.world.floats.map(() => this.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: 34, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036', strokeThickness: 8,
    }).setOrigin(0.5).setVisible(false));
    this.arena.add(this.nameTags);
    this.youLabel = this.add.text(0, 0, 'YOU', {
      fontFamily: FONT, fontSize: 52, fontStyle: 'bold', color: '#ffd23f', stroke: '#1b2036', strokeThickness: 10,
    }).setOrigin(0.5).setVisible(false);
    this.arena.add(this.youLabel);

    this.title = this.add.text(0, 0, '', {
      fontFamily: FONT, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036', align: 'center',
    }).setOrigin(0.5);

    this.raceBar = sketch(this);
    this.buttons = {};
    for (const side of this.sides) {
      this.buttons[side] = this.createButton(side, this.sides.length === 1 ? 'SPACE' : side === 'left' ? 'A' : 'L');
    }

    this.throwButton = this.createThrowButton();

    this.endPanel = this.createEndPanel();

    this.input.on('pointerdown', (pointer) => {
      if (this.world.over) {
        const { x, y, width, height } = this.endPanel.button;
        if (Math.abs(pointer.x - x) < width / 2 && Math.abs(pointer.y - y) < height / 2) this.playAgain();
        return;
      }
      if (this.world.floats[this.me].finishedAt) return;
      if (this.startSling(pointer)) return;
      if (pointer.y < this.buttonTop) return;
      this.press(this.sides.length === 1 ? this.sides[0] : pointer.x < this.scale.width / 2 ? 'left' : 'right');
    });
    this.input.on('pointermove', (pointer) => {
      if (this.sling?.id === pointer.id) Object.assign(this.sling, { x: pointer.x, y: pointer.y });
    });
    for (const name of ['pointerup', 'pointerupoutside']) this.input.on(name, (pointer) => { if (this.sling?.id === pointer.id) this.letGo(); });
    this.input.keyboard.on('keydown', (event) => {
      if (event.repeat) return;
      if (event.code === 'Space' || event.code === 'Enter') {
        if (this.world.over) this.playAgain();
        else if (this.sides.length === 1) this.press(this.sides[0]);
      }
      if (this.sides.length === 1) return;
      if (event.code === 'KeyA' || event.code === 'ArrowLeft') this.press('left');
      if (event.code === 'KeyL' || event.code === 'ArrowRight') this.press('right');
    });

    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => { this.scale.off('resize', this.layout, this); musicForRace(false); });
  }

  createEndPanel() {
    const text = (message, color) => this.add.text(0, 0, message, {
      fontFamily: FONT, fontStyle: 'bold', color, stroke: '#1b2036', align: 'center',
    }).setOrigin(0.5);
    const shape = sketch(this);
    const title = text('', '#ffd23f');
    const info = text('', '#ffffff');
    const again = text('PLAY AGAIN', '#ffffff');
    const rows = this.world.floats.map(() => ({ place: text('', '#ffffff'), name: text('', '#ffffff').setOrigin(0, 0.5), time: text('', '#ffffff').setOrigin(1, 0.5) }));
    const root = this.add.container(0, 0, [shape, title, info, again, ...rows.flatMap(r => [r.place, r.name, r.time])]).setVisible(false).setAlpha(0);
    return { root, shape, title, info, again, rows, look: '', ready: false, button: { x: 0, y: 0, width: 0, height: 0 } };
  }

  layoutEndPanel(w, h, u) {
    const p = this.endPanel;
    const button = p.button = { x: w / 2, y: h * 0.76, width: 250 * u, height: 84 * u };
    const left = button.x - button.width / 2, top = button.y - button.height / 2;
    const line = 5 * u, depth = 8 * u, round = 26 * u;
    p.shape.clear();
    p.shape.fillStyle(COLORS.ink, this.world.over ? 0.55 : 0.3).fillRect(-20, -20, w + 40, h + 40);
    // The leaderboard.
    const wide = Math.min(w - 32 * u, 340 * u), x = (w - wide) / 2, high = 50 * u, first = h * 0.29;
    p.rows.forEach((row, i) => {
      const y = first + i * (high + 8 * u), mine = p.order?.[i] === this.me, medal = [0xffd23f, 0xdfe5f0, 0xe0a070][i] ?? 0x8b93a8;
      p.shape.fillStyle(COLORS.ink).fillRoundedRect(x - 4 * u, y - 4 * u, wide + 8 * u, high + 8 * u, 18 * u);
      p.shape.fillStyle(mine ? 0x2f9bca : 0x3d4668).fillRoundedRect(x, y, wide, high, 14 * u);
      p.shape.fillStyle(COLORS.ink).fillCircle(x + 27 * u, y + high / 2, 19 * u).fillStyle(medal).fillCircle(x + 27 * u, y + high / 2, 15 * u);
      if (p.order) p.shape.fillStyle(COLORS.ink).fillCircle(x + 64 * u, y + high / 2, 13 * u).fillStyle(TEAMS[p.order[i]].left).fillCircle(x + 64 * u, y + high / 2, 9 * u);
      row.place.setFontSize(19 * u).setStroke('#1b2036', 5 * u).setPosition(x + 27 * u, y + high / 2);
      row.time.setFontSize(19 * u).setStroke('#1b2036', 5 * u).setPosition(x + wide - 14 * u, y + high / 2);
      // Long names are made smaller until they fit.
      row.name.setFontSize(19 * u).setStroke('#1b2036', 5 * u).setPosition(x + 84 * u, y + high / 2);
      row.name.setScale(Math.min(1, (wide - 108 * u - row.time.width) / (row.name.width || 1)));
    });
    p.again.setVisible(this.world.over);
    if (!this.world.over) return this.layoutPanelText(w, h, u);
    p.shape.fillStyle(COLORS.ink).fillRoundedRect(left - line, top - line, button.width + line * 2, button.height + depth + line * 2, round + line);
    p.shape.fillStyle(0x23935a).fillRoundedRect(left, top + depth, button.width, button.height, round);
    p.shape.fillStyle(0x3ccf7f).fillRoundedRect(left, top, button.width, button.height, round);
    this.layoutPanelText(w, h, u);
  }

  layoutPanelText(w, h, u) {
    const p = this.endPanel, { button } = p;
    p.title.setFontSize(50 * u).setStroke('#1b2036', 14 * u).setPosition(w / 2, h * 0.14);
    p.info.setFontSize(19 * u).setStroke('#1b2036', 6 * u).setPosition(w / 2, h * 0.225);
    p.again.setFontSize(30 * u).setStroke('#1b2036', 8 * u).setPosition(button.x, button.y);
  }

  // The leaderboard. It opens when you finish and fills up while the others are
  // still racing; when the race is over there is a button to play again.
  drawBoard() {
    const { world, endPanel: p } = this, { floats, places, over, endedAt } = world, me = floats[this.me];
    if (!over && !me.finishedAt) return;
    if (!p.root.visible) {
      this.sling = null;
      for (const arrow of [...this.enemyArrows, ...this.warnings]) arrow.setVisible(false);
      this.title.setVisible(false);
      for (const b of [...Object.values(this.buttons), this.throwButton]) b.root.setVisible(false);
      this.aim.setVisible(false);
      p.root.setVisible(true);
      this.tweens.add({ targets: p.root, alpha: 1, delay: 500, duration: 250 });
    }
    const racing = floats.map((f, i) => i).filter(i => !places.includes(i)).sort((a, b) => floats[b].progress - floats[a].progress);
    const order = [...places, ...racing], look = `${order}${over}${places.length}`;
    if (p.look === look) return;
    p.look = look;
    p.order = order;
    const mine = order.indexOf(this.me);
    p.title.setText(!me.finishedAt ? (endedAt >= TUNING.timeLimit ? 'TIME\'S UP!' : 'RACE OVER!') : floats.length === 1 ? 'FINISH!' : mine === 0 ? 'YOU WIN!' : `${PLACES[mine].toUpperCase()} PLACE!`);
    p.info.setText(over ? 'LEADERBOARD' : 'The others are still racing...');
    order.forEach((i, row) => {
      const f = floats[i];
      p.rows[row].place.setText(row + 1);
      p.rows[row].name.setText(`${this.nameOf(i)}${i === this.me ? ' (you)' : ''}`);
      p.rows[row].time.setText(f.finishedAt ? clock(f.finishedAt) : over ? 'not finished' : 'racing...');
    });
    this.layoutEndPanel(this.scale.width, this.scale.height, this.unit);
    if (over && !this.closing) {
      this.closing = true;
      showLeave(true, this.net ? 'CHANGE' : 'MENU');
      // A short pause first, so fast tapping doesn't skip this screen.
      this.time.delayedCall(900, () => { p.ready = true; });
    }
  }

  playAgain() {
    if (!this.endPanel.ready) return;
    playSound('tap');
    if (this.net) this.net.again();
    else { showLeave(false); this.scene.restart({ net: null, npcs: this.npcs, map: this.map }); }
  }

  createButton(side, key) {
    const root = this.add.container(0, 0);
    const shape = sketch(this);
    const label = this.add.text(0, 0, 'PADDLE', { fontFamily: FONT, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036' }).setOrigin(0.5);
    root.add([shape, label]);
    let hint = null;
    if (!this.sys.game.device.input.touch) {
      hint = this.add.text(0, 0, `or press ${key}`, { fontFamily: FONT, color: '#ffffff' }).setOrigin(0.5);
      root.add(hint);
    }
    return { root, shape, label, hint, side, look: '' };
  }

  // Only there while the float carries a fish.
  createThrowButton() {
    const shape = sketch(this), fish = createFish(this);
    const label = this.add.text(0, 0, 'THROW', { fontFamily: FONT, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036' }).setOrigin(0.5);
    const root = this.add.container(0, 0, [shape, fish, label]).setVisible(false);
    return { root, shape, fish, label, radius: 0 };
  }

  // Puts a drawing below the bridge or on it. Higher ranks are drawn on top.
  putOn(root, deck, rank) {
    const layer = deck === 1 ? this.high : this.low;
    if (root.parentContainer === layer) return;
    root.rank = rank;
    layer.add(root);
    layer.sort('rank');
  }

  // What a float is called: the names of its people, or else its colour.
  written(i) { return (this.net ? this.net.names[i] : i === this.me ? myName() : '') || ''; }
  nameOf(i) { const { name } = TEAMS[i]; return this.written(i) || name[0].toUpperCase() + name.slice(1); }

  drawNames() {
    this.nameTags.forEach((tag, i) => {
      const f = this.world.floats[i], name = this.written(i);
      if (tag.text !== name) tag.setText(name);
      tag.setVisible(!!name && !this.world.over && !(i === this.me && this.youLabel.visible)).setPosition(f.x, f.y + 124);
    });
  }

  // The float to look at: mine, or the first one that still races after I have finished.
  watched() {
    const { floats } = this.world, me = floats[this.me];
    if (!me.finishedAt) return me;
    const racing = floats.filter(f => !f.finishedAt).sort((a, b) => b.progress - a.progress);
    return this.world.over ? me : racing[0] ?? me;
  }

  carrying() { return this.world.floats[this.me].fish && !this.world.over; }

  // The fish is thrown like with a slingshot: hold the THROW button (or your own
  // float), pull back, and let go. The fish flies the other way.
  startSling(pointer) {
    if (!this.carrying() || this.startIn > 0 || this.sling) return false;
    const t = this.throwButton, f = this.world.floats[this.me];
    const onButton = Math.hypot(pointer.x - t.root.x, pointer.y - t.root.y) < t.radius * 1.15;
    const x = this.center.x + (f.x - this.camera.x) * this.zoom, y = this.center.y + (f.y - this.camera.y) * this.zoom;
    const onFloat = pointer.y < this.buttonTop && Math.hypot(pointer.x - x, pointer.y - y) < 62 * this.unit;
    if (!onButton && !onFloat) return false;
    this.sling = { id: pointer.id, fromX: pointer.x, fromY: pointer.y, x: pointer.x, y: pointer.y };
    playSound('stretch');
    return true;
  }

  // Direction and strength of the pull, or null when it is too small.
  pull() {
    const { sling } = this;
    const dx = sling.fromX - sling.x, dy = sling.fromY - sling.y, d = Math.hypot(dx, dy) / this.unit;
    return d < SLING_LEAST ? null : { angle: Math.atan2(dy, dx), power: Math.min(1, (d - SLING_LEAST) / (SLING_MOST - SLING_LEAST)) };
  }

  letGo() {
    const pull = this.pull(), f = this.world.floats[this.me];
    this.sling = null;
    if (!this.carrying()) return;
    if (!pull) this.popText(f.x, f.y - 125, 'Pull back and let go!');
    else if (!canThrow(this.world, this.me)) this.popText(f.x, f.y - 125, 'Too dizzy!');
    else if (this.net) this.net.throwFish(pull.angle, pull.power);
    else throwFish(this.world, this.me, pull.angle, pull.power);
  }

  // The rubber band, the fish that is pulled back, and dots where it will fly.
  drawSling() {
    if (this.sling && !this.carrying()) this.sling = null; // thrown by the teammate
    const { slingView: g, slingFish: fish } = this, pull = this.sling && this.pull();
    g.clear();
    fish.setVisible(!!pull);
    this.aim.setVisible(false);
    if (!pull) return;
    const f = this.world.floats[this.me], { angle, power } = pull, now = this.time.now / 1000;
    const c = Math.cos(angle), s = Math.sin(angle), back = 60 + power * 85;
    const x = f.x - c * back, y = f.y - s * back;
    for (const [width, color] of [[17, COLORS.ink], [8, 0xe8433f]]) {
      g.lineStyle(width, color);
      for (const side of [-1, 1]) g.lineBetween(f.x - s * 62 * side, f.y + c * 62 * side, x, y);
    }
    const left = c < 0, shiver = power > 0.9 ? Math.sin(now * 60) * 3 : 0;
    fish.setPosition(x + shiver, y).setRotation(angle + (left ? Math.PI : 0)).setScale(left ? -1.1 : 1.1, 1.1);

    const { path, hit } = tryThrow(this.world, this.me, angle, power), end = path.at(-1);
    path.forEach((p, i) => {
      if (i % 2 || i < 4) return;
      const high = p.y - Math.sin(p.part * Math.PI) * ARC, size = 11 - p.part * 4;
      g.fillStyle(COLORS.ink).fillCircle(p.x, high, size + 4).fillStyle(0xffffff).fillCircle(p.x, high, size);
    });
    this.aim.setVisible(true).setPosition(hit?.thing.x ?? end.x, hit?.thing.y ?? end.y).setRotation(now * 1.6).setAlpha(hit ? 1 : 0.55)
      .setScale(hit ? 1.15 + Math.sin(now * 9) * 0.07 : 0.6);
  }

  // Places everything for the current screen size.
  layout() {
    const { width: w, height: h } = this.scale;
    const u = Math.min(w / 390, h / 700); // 1 "design pixel" on a normal phone
    const single = this.sides.length === 1;
    const radius = single ? Math.min(100 * u, w * 0.28) : Math.min(84 * u, w * 0.22);
    const depth = 9 * u, line = 5 * u;
    const centerY = h - radius - 26 * u;
    this.buttonTop = centerY - radius - 16 * u;

    this.layoutEndPanel(w, h, u);
    this.unit = u;
    this.title.setFontSize(22 * u).setStroke('#1b2036', 6 * u).setPosition(w / 2, 52 * u);

    // The float sits in the middle of the space above the buttons.
    this.zoom = THROW_SIZE * u / TUNING.floatRadius;
    this.center = { x: w / 2, y: (this.buttonTop + 50 * u) / 2 };
    this.arena.setScale(this.zoom);
    this.placeCamera();

    for (const b of Object.values(this.buttons)) {
      const fromEdge = radius + 18 * u;
      b.root.setPosition(single ? w / 2 : b.side === 'left' ? fromEdge : w - fromEdge, centerY);
      b.hint?.setFontSize(14 * u).setPosition(0, 34 * u);
      b.look = ''; // forces a redraw at the new size
    }
    this.buttonSize = { radius, depth, line };

    // Above the gap between the two buttons, or next to the single one.
    const t = this.throwButton, r = t.radius = THROW_SIZE * u;
    t.root.setPosition(single ? Math.min(w - r - 8 * u, w / 2 + radius + r + 6 * u) : w / 2, centerY - (single ? 40 : 96) * u);
    t.shape.clear();
    t.shape.fillStyle(COLORS.ink).fillCircle(0, 0, r + line).fillCircle(0, 6 * u, r + line);
    t.shape.fillStyle(0xcf9410).fillCircle(0, 6 * u, r).fillStyle(0xffc62e).fillCircle(0, 0, r);
    t.fish.setScale(0.72 * u).setPosition(1 * u, -9 * u);
    t.label.setFontSize(16 * u).setStroke('#1b2036', 5 * u).setPosition(0, 19 * u);
    this.drawButtons();
  }

  // The buttons show what a tap does right now.
  drawButtons() {
    const now = this.world.time, u = this.unit;
    const { radius, depth, line } = this.buttonSize;
    for (const b of Object.values(this.buttons)) {
      const action = actionFor(this.world, this.me, b.side);
      if (action === 'none') continue;
      const p = this.world.floats[this.me].ducks[b.side];
      const text = {
        paddle: 'PADDLE', whack: 'WHACK!', wait: 'MISSED!',
        dizzy: `DIZZY\n${Math.ceil(p.dizzyUntil - now)}`,
      }[action];
      b.shape.setScale(action === 'whack' ? 1 + Math.sin(now * 14) * 0.035 : 1);
      if (b.look === text) continue;

      b.look = text;
      const color = { paddle: this.team[b.side], whack: COLORS.bear }[action] ?? 0x8b93a8;
      const dark = Phaser.Display.Color.IntegerToColor(color).darken(25).color;
      b.shape.clear();
      b.shape.fillStyle(COLORS.ink).fillCircle(0, 0, radius + line).fillCircle(0, depth, radius + line);
      b.shape.fillStyle(dark).fillCircle(0, depth, radius);
      b.shape.fillStyle(color).fillCircle(0, 0, radius);
      const r = radius; // pencil strokes that make the button shine
      strokes(b.shape, 0xffffff, 5 * u, 0.35, [
        [-r * 0.72, -r * 0.2, -r * 0.3, -r * 0.72], [-r * 0.6, -r * 0.16, -r * 0.2, -r * 0.62], [r * 0.45, r * 0.62, r * 0.64, r * 0.42],
      ]);
      b.label.setText(text).setFontSize(28 * u).setStroke('#1b2036', 7 * u).setAlign('center');
      b.hint?.setVisible(action === 'paddle' || action === 'whack');
    }
  }

  followFloat(seconds) {
    const f = this.watched();
    const amount = 1 - Math.exp(-CATCH_UP * seconds);
    let x = f.x + f.vx * LOOK_AHEAD, y = f.y + f.vy * LOOK_AHEAD;
    // Lean towards the closest enemy, so a fight fits on the screen.
    const away = other => Math.hypot(other.x - f.x, other.y - f.y);
    const enemies = this.world.floats.filter(other => other !== f && !other.finishedAt);
    if (enemies.length) {
      const enemy = enemies.reduce((a, b) => (away(b) < away(a) ? b : a));
      const lean = 0.35 * Phaser.Math.Clamp((480 - away(enemy)) / 180, 0, 1);
      x += (enemy.x - f.x) * lean;
      y += (enemy.y - f.y) * lean;
    }
    this.camera.x += (x - this.camera.x) * amount;
    this.camera.y += (y - this.camera.y) * amount;
    this.placeCamera();
  }

  placeCamera() {
    this.arena.setPosition(this.center.x - this.camera.x * this.zoom, this.center.y - this.camera.y * this.zoom);
    // Skip drawing scenery that is off the screen, to keep phones fast.
    const reachX = this.scale.width / 2 / this.zoom;
    const reachUp = this.center.y / this.zoom;
    const reachDown = this.scale.height / this.zoom - reachUp;
    for (const item of this.scenery) {
      const dx = item.x - this.camera.x, dy = item.y - this.camera.y;
      const extra = item.reach ?? 150;
      item.setVisible(Math.abs(dx) < reachX + extra && dy < reachDown + extra && dy > -reachUp - extra);
    }
  }

  press(side) {
    if (this.startIn > 0) return;
    const root = this.buttons[side].root;
    this.tweens.killTweensOf(root);
    root.setScale(0.93);
    this.tweens.add({ targets: root, scale: 1, duration: 140, ease: 'Back.out' });
    if (this.net) this.net.press(side);
    else press(this.world, this.me, side);
  }

  update(_time, delta) {
    if (this.startIn > 0) {
      const before = Math.ceil(this.startIn);
      this.startIn -= Math.min(delta / 1000, 0.1);
      const now = Math.ceil(this.startIn);
      if (this.startIn <= 0) { hideAll(); this.sayGo(); }
      else if (before !== now || !this.counting) { showNotice(now, 'Finish before the time is up!'); playSound('count'); }
      this.counting = this.startIn > 0;
      this.world.floats.forEach((f, i) => this.drawFloat(f, i));
      this.drawBears();
      this.drawWildlife();
      this.drawRace();
      return;
    }

    let events;
    if (this.net && !this.net.buffer.length) return; // just left the room
    if (this.net) {
      ({ world: this.world, events } = this.net.sample());
      this.world.track = this.track; // the server doesn't send the map every time
    } else {
      // The rules always run in equal small steps, whatever the screen speed.
      this.leftover += Math.min(delta / 1000, 0.1);
      while (this.leftover >= STEP) {
        for (let n = hurry(this.world); n > 0; n--) step(this.world);
        this.leftover -= STEP;
      }
      events = this.world.events.splice(0);
    }
    for (const event of events) this.showEvent(event);
    this.followFloat(Math.min(delta / 1000, 0.1));
    this.world.floats.forEach((f, i) => this.drawFloat(f, i));
    this.drawBears();
    this.drawWildlife();
    this.drawGuides(Math.min(delta / 1000, 0.1));
    this.drawThrower(Math.min(delta / 1000, 0.1));
    const here = this.world.floats[this.me], slow = this.track.points[here.at].kind === 'slush';
    if (slow && !this.slow && !here.finishedAt) this.popText(here.x, here.y - 125, 'Slow water!');
    this.slow = slow;
    if (!this.world.over && !this.world.floats[this.me].finishedAt) this.drawButtons();
    this.drawRace();
    this.drawBoard();
    this.drawFoam();
    this.drawYou();
    this.drawNames();
  }

  sayGo() {
    musicForRace(true);
    playSound('go');
    const f = this.world.floats[this.me];
    this.popText(f.x, f.y - 135, 'GO!', 'go');
  }

  // Foam behind fast floats.
  drawFoam() {
    if (this.time.now < this.foamAt) return;
    this.foamAt = this.time.now + 75;
    for (const f of this.world.floats) {
      const speed = Math.hypot(f.vx, f.vy);
      if (speed < 130 || this.nearness(f) <= 0) continue;
      const back = 92 / speed, side = (Math.random() - 0.5) * 90 / speed;
      const foam = sketch(this, { x: f.x - f.vx * back - f.vy * side, y: f.y - f.vy * back + f.vx * side });
      foam.fillStyle(0xffffff, 0.55).fillEllipse(0, 0, 18 + Math.random() * 14, 14 + Math.random() * 10);
      (f.deck === 1 ? this.highEffects : this.effects).add(foam);
      this.tweens.add({ targets: foam, scale: 1.7, alpha: 0, duration: 700, onComplete: () => foam.destroy() });
    }
  }

  drawYou() {
    const f = this.world.floats[this.me];
    const show = !!this.net && !this.world.over && this.world.time < 4;
    this.youLabel.setVisible(show);
    if (!show) return;
    const at = this.sides.length === 1 ? duckPosition(f, this.sides[0]) : { x: f.x, y: f.y + 30 };
    this.youLabel.setPosition(at.x, at.y + 74 + Math.sin(this.time.now / 130) * 6);
  }

  // 1 in the middle of the screen, 0 far away. Far sounds are quieter.
  nearness(place) {
    return Phaser.Math.Clamp(1 - Math.hypot(place.x - this.camera.x, place.y - this.camera.y) / 1000, 0, 1);
  }

  soundFor(event) {
    if (event.type === 'over') {
      musicForRace(false);
      if (!this.world.floats[this.me].finishedAt) playSound('second');
      return;
    }
    if (event.type === 'finish') { playSound(event.float !== this.me ? 'count' : event.place === 0 ? 'win' : 'second'); return; }
    if (event.type === 'lost' || hurry(this.world) > 1) return;
    const name = { wake: 'calm', angry: 'growl', clash: 'bump' }[event.type] ?? event.type;
    const mine = event.float === this.me || event.by === this.me;
    if (name === 'together' && !mine) return;
    const place = event.x === undefined ? this.world.floats[event.float] : event;
    playSound(name, mine ? 1 : this.nearness(place) * 0.6, mine);
  }

  confetti() {
    const { width: w, height: h } = this.scale, u = this.unit;
    const colors = TEAMS.flatMap(team => [team.left, team.right]);
    for (let i = 0; i < 45; i++) {
      const piece = sketch(this, { x: Math.random() * w, y: -30 * u });
      piece.fillStyle(colors[i % colors.length]).fillRect(-6 * u, -4 * u, 12 * u, 8 * u);
      this.tweens.add({
        targets: piece, y: h + 30 * u, x: piece.x + (Math.random() - 0.5) * 140 * u, angle: (Math.random() - 0.5) * 1400,
        delay: Math.random() * 1300, duration: 2000 + Math.random() * 1500, onComplete: () => piece.destroy(),
      });
    }
  }

  // The bar at the top: how far everybody is, and who is ahead.
  drawRace() {
    const g = this.raceBar, u = this.unit, { floats, over, time } = this.world, done = over || floats[this.me].finishedAt > 0;
    g.clear().setVisible(!done);
    if (done) return;
    const width = this.scale.width * 0.56, left = (this.scale.width - width) / 2, y = 24 * u;
    g.fillStyle(COLORS.ink).fillRoundedRect(left - 7 * u, y - 7 * u, width + 14 * u, 14 * u, 7 * u);
    g.fillStyle(0xffffff).fillRoundedRect(left - 3 * u, y - 3 * u, width + 6 * u, 6 * u, 3 * u);
    const end = left + width;
    for (let i = 0; i < 4; i++) {
      g.fillStyle(i % 2 ? 0xffffff : COLORS.ink).fillRect(end + (i % 2) * 6 * u - 6 * u, y - 12 * u + (i >> 1) * 12 * u, 6 * u, 12 * u);
      g.fillStyle(i % 2 ? COLORS.ink : 0xffffff).fillRect(end + (i % 2) * 6 * u - 6 * u, y - 6 * u + (i >> 1) * 12 * u, 6 * u, 6 * u);
    }
    const { finish, points, startAt, lap } = this.track, start = points[startAt].along - lap;
    const order = floats.map((f, i) => i).filter(i => i !== this.me).concat(this.me); // my dot on top
    for (const i of order) {
      const part = Phaser.Math.Clamp((floats[i].progress - start) / (finish - start), 0, 1);
      g.fillStyle(COLORS.ink).fillCircle(left + width * part, y, 11 * u);
      g.fillStyle(TEAMS[i].left).fillCircle(left + width * part, y, 7.5 * u);
    }
    const ahead = floats.filter(f => f.progress > floats[this.me].progress).length;
    const left2 = Math.max(0, Math.ceil(TUNING.timeLimit - time)), late = left2 <= 30;
    const text = `${floats.length === 1 ? '' : `${PLACES[ahead]} place   `}${clock(left2)}`;
    if (this.title.text !== text) this.title.setText(text).setColor(late ? '#ff6b57' : '#ffffff');
    if (left2 <= 10 && left2 !== this.lastTick && left2 > 0) playSound('count');
    this.lastTick = left2;
  }

  drawFloat(f, index) {
    const now = this.world.time;
    const { root, ducks, fish } = this.floatViews[index];
    this.putOn(root, f.deck, 5);
    root.setAlpha(f.finishedAt && !this.world.over ? 0.6 : 1);
    // Smooths movement on screens that are faster than 60 frames a second.
    root.setPosition(f.x + f.vx * this.leftover, f.y + f.vy * this.leftover);
    root.setRotation(f.angle + f.spin * this.leftover);
    fish.setVisible(f.fish && !(index === this.me && this.sling && this.pull())).setRotation(Math.sin(now * 9) * 0.16);

    for (const side of ['left', 'right']) {
      const p = ducks[side], state = f.ducks[side];
      const dizzy = state.dizzyUntil > now, safe = !dizzy && state.safeUntil > now;

      const t = (now - state.lastStroke) / STROKE_TIME;
      // Oar reaches forward, sweeps back, then returns to rest.
      const sweep = t < 1 ? Math.cos(t * Math.PI) * Math.sin(Math.min(1, t * 4) * Math.PI / 2) : 0;
      const rest = t < 1 ? 0 : -Math.max(0, 1 - (t - 1) * 3);
      let angle = -p.sign * (sweep + rest) * 0.7, reach = 1;
      const w = p.swing ? (now - p.swing.start) / SWING_TIME : 1;
      if (w < 1 && !dizzy) {
        // Whack: pull the oar back, smash it towards the enemy, return.
        const aim = Phaser.Math.Angle.Wrap(p.swing.angle - f.angle - (p.sign > 0 ? 0 : Math.PI));
        const hit = TUNING.whackWindup / SWING_TIME;
        angle = w < hit ? aim - 1.7 * (1 - (w / hit) ** 2) : aim * Math.min(1, (1 - w) * 3);
        reach = 1.35;
      }
      p.oar.setRotation(angle).setScale(reach);
      p.wing.setRotation(w < 1 ? 0 : angle * 0.7);
      p.root.setScale(1, t < 1 ? 1 - Math.sin(t * Math.PI) * 0.08 : 1);
      p.root.setRotation(dizzy ? Math.sin(now * 7) * 0.2 : 0);

      p.dizzyEyes.setVisible(dizzy);
      for (const kind of ['hat', 'glasses', 'boots']) p.wear[kind].setVisible(state[kind]);
      p.stars.forEach((star, i) => {
        const a = now * 4 + i * Math.PI / 2;
        star.setVisible(dizzy).setPosition(Math.cos(a) * 40, -44 + Math.sin(a) * 14).setRotation(a);
      });
      // Blinks faster when the protection is about to end.
      p.shield.setVisible(safe).setAlpha(0.6 + 0.4 * Math.sin(now * (state.safeUntil - now < 1 ? 25 : 8)));
    }
  }

  drawBears() {
    const { width: w } = this.scale;
    const u = this.unit;
    // The part of the screen that is not covered by the buttons.
    const area = { left: 26 * u, right: w - 26 * u, top: 88 * u, bottom: this.buttonTop };

    this.world.floats.forEach((f, i) => {
      if (i !== this.me) this.pointTo(this.enemyArrows[i], f, area, !this.world.over && !f.finishedAt && !this.world.floats[this.me].finishedAt, 1.5);
    });

    this.world.bears.forEach((bear, i) => {
      const { root, eyes, calm, angry, dizzy, fish, stars, propeller } = this.bearViews[i];
      this.putOn(root, bear.deck, 4);
      if (!this.onScreen(bear, 200)) root.setVisible(false); else root.setVisible(true);
      const dazed = bear.chasing >= 0 && bear.wake > 0, chasing = bear.chasing >= 0 && !dazed, fed = bear.fed > 0;
      const bob = Math.sin(this.world.time * (chasing ? 9 : 3) + i * 2);
      root.setPosition(bear.x + bear.vx * this.leftover, bear.y + bear.vy * this.leftover + bob * 3);
      root.setRotation(dazed ? Math.sin(this.world.time * 7) * 0.2 : bob * (chasing ? 0.07 : 0.03));
      calm.setVisible(!chasing && !fed);
      dizzy.setVisible(dazed);
      const look = this.closestFloat(bear), way = Math.atan2(look.y - bear.y, look.x - bear.x), blink = (this.world.time + i * 1.7) % 3.6 < 0.13;
      eyes.setPosition(Math.cos(way) * 4, -12 + Math.sin(way) * 3).setScale(1, blink ? 0.15 : 1);
      propeller.setScale(Math.cos(this.world.time * (chasing ? 30 : 9)), 1);
      fish.setVisible(fed);
      stars.forEach((star, k) => {
        const a = this.world.time * 4 + k * Math.PI / 2;
        star.setVisible(dazed).setPosition(Math.cos(a) * 50, -50 + Math.sin(a) * 16).setRotation(a);
      });
      angry.setVisible(chasing);

      // The closer the bear, the bigger the arrow.
      const distance = Math.hypot(bear.x - this.camera.x, bear.y - this.camera.y);
      const wanted = !this.world.over && !this.world.floats[this.me].finishedAt && chasing && distance < WARN_DISTANCE;
      this.pointTo(this.warnings[i], bear, area, wanted, Phaser.Math.Linear(1.6, 0.8, distance / WARN_DISTANCE));
    });
  }

  drawWildlife() {
    const { world } = this, now = this.time.now / 1000;

    this.fanViews.forEach(({ root, arms, tail, lids, mood }, i) => {
      const fan = this.track.fans[i], seen = this.onScreen(fan);
      root.setVisible(seen);
      if (!seen) return;
      if (mood === 'dozer') {
        const asleep = this.isAsleep(i);
        lids.setVisible(asleep);
        if (asleep) { // nods off, arms down
          root.setPosition(fan.x, fan.y).setScale(1, 0.95 + Math.sin(now * 1.6 + i) * 0.03).setRotation(0.13 + Math.sin(now * 0.8 + i) * 0.06);
          arms.forEach((arm, k) => arm.setRotation(k ? 1.7 : -1.7));
          return;
        }
      }
      const beat = now * (mood === 'loud' ? 9 : 7) + i * 1.3, hop = Math.abs(Math.sin(beat / 2));
      root.setPosition(fan.x, fan.y - hop * (mood === 'loud' ? 14 : 24)).setScale(1, 0.94 + hop * 0.08);
      root.setRotation(mood === 'dancer' ? Math.sin(beat / 2) * 0.24 : 0);
      arms.forEach((arm, k) => arm.setRotation(Math.sin(beat + k * 2) * 0.4));
      tail.setRotation(Math.sin(beat) * 0.2);
    });

    world.swimmers.forEach((s, i) => {
      const view = this.swimmerViews[i], bob = Math.sin(now * 2 + i);
      view.deep += ((s.under ? 1 : 0) - view.deep) * 0.14;
      this.putOn(view.root, s.deck, 1);
      view.root.setPosition(s.x, s.y + bob * 4).setRotation(bob * 0.09).setScale(1 - view.deep * 0.45).setAlpha(1 - view.deep).setVisible(view.deep < 0.97 && this.onScreen(s));
    });

    this.keepUp(this.loose.fish, world.fish, f => createSwimmingFish(this, f.mood), ({ root, ring, fish }, f) => {
      root.setPosition(f.x, f.y);
      // The proud one jumps out of the water to show off.
      const jump = f.mood === 'proud' ? Math.max(0, Math.sin(now * 2.4 + f.id)) : 0;
      fish.y = -jump * 46;
      fish.wing.setRotation(Math.sin(now * (f.mood === 'scared' || jump ? 24 : 9) + f.id) * 0.5);
      const left = Math.cos(f.heading) < 0; // never upside down
      fish.setRotation(f.heading + (left ? Math.PI : 0) + Math.sin(now * 8 + f.id) * 0.14).setScale(left ? -1.1 : 1.1, 1.1);
      ring.setScale(0.95 + Math.sin(now * 4 + f.id) * 0.1);
    });
    this.keepUp(this.loose.items, world.items, item => createItem(this, item.kind), ({ root, ring }, item) => {
      root.setPosition(item.x, item.y + Math.sin(now * 3) * 5).setRotation(Math.sin(now * 2) * 0.12);
      ring.setScale(1 + Math.sin(now * 5) * 0.06);
    });
    this.keepUp(this.loose.throws, world.throws, () => ({ root: createFish(this, 1.2) }), ({ root }, f) => {
      root.setPosition(f.x, f.y - Math.sin(f.part * Math.PI) * ARC).setRotation(f.part * 12);
      root.wing.setRotation(Math.sin(now * 40) * 0.7);
    });

    this.drawSling();
    this.throwButton.root.setVisible(this.carrying()).setAlpha(this.sling ? 0.6 : 1).setScale(this.sling ? 0.9 : 1 + Math.sin(now * 7) * 0.03);
    this.drawTalk();
  }

  // Guides on the snow point the way. When you are lost, one swims up to you
  // and shows where to go.
  drawGuides(seconds) {
    const now = this.time.now / 1000, { track, helper: h } = this, f = this.world.floats[this.me];
    this.guideViews.forEach(({ root, sign }, i) => {
      const guide = track.guides[i], seen = this.onScreen(guide, 200);
      root.setVisible(seen);
      if (!seen) return;
      const hop = Math.abs(Math.sin(now * 4 + i));
      root.setPosition(guide.x, guide.y - hop * 9);
      sign.setRotation(guide.angle + Math.sin(now * 5 + i) * 0.07).setPosition(Math.cos(guide.angle) * hop * 10, -96 + Math.sin(guide.angle) * hop * 10);
    });

    const wanted = f.lost && !this.world.over;
    const to = pointAhead(track, f.at, 7), way = Math.atan2(to.y - f.y, to.x - f.x);
    const x = f.x + Math.cos(way) * 235, y = f.y + Math.sin(way) * 235;
    if (wanted && h.there < 0.02) Object.assign(h, { x, y, turn: way }); // pops up from under the water
    const follow = 1 - Math.exp(-3 * seconds);
    if (wanted) { h.x += (x - h.x) * follow; h.y += (y - h.y) * follow; h.turn += Phaser.Math.Angle.Wrap(way - h.turn) * follow; }
    h.there += ((wanted ? 1 : 0) - h.there) * (1 - Math.exp(-5 * seconds));
    this.putOn(h.root, f.deck, 7);
    h.root.setVisible(h.there > 0.03).setAlpha(h.there).setScale(0.5 + h.there * 0.65).setPosition(h.x, h.y + Math.sin(now * 5) * 5 + (1 - h.there) * 40);
    h.sign.setRotation(h.turn ?? 0);

    // Look through the bridge when the float is below it.
    const look = this.watched(), c = track.crossing;
    const under = c && look.deck === -1 && Math.hypot(look.x - c.x, look.y - c.y) < 680;
    this.bridge.alpha += ((under ? 0.3 : 1) - this.bridge.alpha) * (1 - Math.exp(-9 * seconds));
  }

  // Effects belong to the closest float, below the bridge or on it.
  effectsAt(place) { return this.closestFloat(place).deck === 1 ? this.highEffects : this.effects; }

  // The platypus on the island: its arm goes back while it aims.
  drawThrower(seconds) {
    const { target } = this.world.thrower, t = this.thrower, seen = this.onScreen(this.track.island, 200), aims = target >= 0 && !this.world.over;
    t.root.setVisible(seen);
    if (aims && target === this.me && !this.warned) this.popText(this.world.floats[this.me].x, this.world.floats[this.me].y - 125, 'Watch out!');
    this.warned = aims && target === this.me;
    if (!seen) return;
    t.arm.rotation += ((aims ? 0.75 : 0) - t.arm.rotation) * (1 - Math.exp(-(aims ? 6 : 16) * seconds));
    t.fish.setVisible(aims);
    t.root.setRotation(aims ? Math.sin(this.time.now / 45) * 0.04 : Math.sin(this.time.now / 500) * 0.04);
  }

  closestFloat(place) {
    return this.world.floats.reduce((a, b) => (Math.hypot(b.x - place.x, b.y - place.y) < Math.hypot(a.x - place.x, a.y - place.y) ? b : a));
  }

  // The dozing fan wakes up when a float comes by.
  isAsleep(i) {
    const fan = this.track.fans[i], f = this.closestFloat(fan);
    return Math.hypot(f.x - fan.x, f.y - fan.y) > 430;
  }

  // Now and then one of the animals on the screen says something.
  drawTalk() {
    const { world } = this, now = this.time.now / 1000;
    if (now > this.nextWord && !world.over && !world.floats[this.me].finishedAt) {
      this.nextWord = now + 0.9 + Math.random() * 0.9;
      const near = [];
      const add = (key, animal, mood, at, high) => {
        const place = at();
        const y = place && this.center.y + (place.y - this.camera.y) * this.zoom;
        if (place && y > 150 * this.unit && y < this.buttonTop && this.onScreen(place, -60) && !this.bubbles.some(b => b.key === key)) near.push({ key, animal, mood, at, high });
      };
      world.bears.forEach((bear, i) => {
        if (bear.fed > 0 || (bear.chasing >= 0 && bear.wake > 0)) return;
        add(`b${i}`, 'bear', bear.chasing >= 0 ? 'angry' : bear.mood, () => this.world.bears[i], 62);
      });
      world.swimmers.forEach((s, i) => { if (!s.under) add(`s${i}`, 'swimmer', s.mood, () => (this.world.swimmers[i].under ? null : this.world.swimmers[i]), 70); });
      this.track.fans.forEach((fan, i) => add(`f${i}`, 'fan', this.fanViews[i].mood === 'dozer' && this.isAsleep(i) ? 'asleep' : this.fanViews[i].mood, () => fan, 78));
      add('thrower', 'thrower', 'naughty', () => this.track.island, 100);
      this.track.guides.forEach((guide, i) => add(`g${i}`, 'guide', i === this.track.guides.bridge ? 'bridge' : 'way', () => guide, 140));
      if (this.helper.there > 0.8) add('help', 'guide', 'lost', () => (this.helper.there > 0.3 ? this.helper : null), 155);
      for (const fish of world.fish) add(`w${fish.id}`, 'fish', fish.mood, () => this.world.fish.find(f => f.id === fish.id), 60);
      if (near.length && this.bubbles.length < 2) {
        const who = near.find(n => n.mood === 'lost') ?? near[Math.floor(Math.random() * near.length)];
        const root = createBubble(this, lineFor(who.animal, who.mood), FONT);
        this.arena.add(root);
        this.bubbles.push({ ...who, root, born: now });
      }
    }
    this.bubbles = this.bubbles.filter(({ root, at, high, born }) => {
      const place = at(), age = now - born;
      if (!place || age > 1.9 || world.over) { root.destroy(); return false; }
      root.setPosition(place.x, place.y - high).setScale(Math.min(1, age * 7) * Math.min(1, (1.9 - age) * 7));
      return true;
    });
  }

  onScreen(place, extra = 110) {
    const x = this.center.x + (place.x - this.camera.x) * this.zoom, y = this.center.y + (place.y - this.camera.y) * this.zoom, e = extra * this.zoom;
    return x > -e && y > -e && x < this.scale.width + e && y < this.scale.height + e;
  }

  // Makes a drawing for everything new in the list, and removes what is gone.
  keepUp(views, list, make, draw) {
    const gone = new Set(views.keys());
    for (const thing of list) {
      gone.delete(thing.id);
      if (!views.has(thing.id)) {
        const view = make(thing);
        views.set(thing.id, view);
      }
      this.putOn(views.get(thing.id).root, thing.deck, thing.part === undefined ? 2 : 6);
      draw(views.get(thing.id), thing);
    }
    for (const id of gone) { views.get(id).root.destroy(); views.delete(id); }
  }

  // Puts an arrow at the screen edge when the target can't be seen.
  pointTo(arrow, target, area, wanted, scale) {
    const dx = target.x - this.camera.x, dy = target.y - this.camera.y;
    const x = this.center.x + dx * this.zoom, y = this.center.y + dy * this.zoom;
    const seen = x > 0 && x < this.scale.width && y > 0 && y < area.bottom + 30 * this.unit;
    arrow.setVisible(wanted && !seen);
    arrow.setPosition(Phaser.Math.Clamp(x, area.left, area.right), Phaser.Math.Clamp(y, area.top, area.bottom));
    arrow.setRotation(Math.atan2(dy, dx)).setScale(this.unit * scale);
  }

  showEvent(event) {
    this.soundFor(event);
    if (hurry(this.world) > 1 && !['finish', 'over'].includes(event.type)) return; // too quick to follow
    const f = this.world.floats[event.float];
    const mine = event.float === this.me;
    if (event.type === 'paddle') {
      const sign = event.side === 'left' ? -1 : 1;
      const x = f.x + Math.cos(f.angle) * 122 * sign - Math.sin(f.angle) * 30;
      const y = f.y + Math.sin(f.angle) * 122 * sign + Math.cos(f.angle) * 30;
      this.ripple(x, y, 34);
      this.splash(x, y, 5, 45);
    } else if (event.type === 'together') {
      this.ripple(f.x, f.y, 150);
      if (mine) this.popText(f.x, f.y - 120, 'Together!');
    } else if (event.type === 'wake') {
      this.splash(event.x, event.y, 12, 110);
      this.starBurst(event.x, event.y);
      if (mine) this.cameras.main.shake(140, 0.006);
      this.popText(event.x, event.y - 75, 'BONK!', 'bear');
    } else if (event.type === 'angry') {
      this.popText(event.x, event.y - 75, 'GRRR!', 'bear');
    } else if (event.type === 'catch') {
      this.splash(f.x, f.y, 9, 120);
      if (mine) this.popText(f.x, f.y - 125, this.catches++ < 2 ? 'Pull THROW back!' : 'Got a fish!');
    } else if (event.type === 'slap') {
      this.starBurst(event.x, event.y);
      this.splash(event.x, event.y, 16, 160);
      if (mine) this.cameras.main.shake(260, 0.012);
      this.popText(event.x, event.y - 110, 'FISH SLAP!', 'hit');
    } else if (event.type === 'yum') {
      this.splash(event.x, event.y, 8, 90);
      this.popText(event.x, event.y - 75, 'YUM!', 'bear');
    } else if (event.type === 'gift') {
      this.popText(event.x, event.y - 85, 'Thank you!', 'gift');
    } else if (event.type === 'wear') {
      if (mine) this.popText(f.x, f.y - 120, { hat: 'Nice hat!', glasses: 'Cool glasses!', boots: 'Nice boots!' }[event.kind]);
    } else if (event.type === 'plop') {
      if (event.wet) { this.ripple(event.x, event.y, 70); this.splash(event.x, event.y, 8, 90); }
      this.popText(event.x, event.y - 60, event.wet ? 'Splash!' : 'Oops!', 'gift');
    } else if (event.type === 'dive') {
      if (this.onScreen(event)) { this.ripple(event.x, event.y, 70); this.splash(event.x, event.y, 6, 70); }
    } else if (event.type === 'mauled') {
      this.starBurst(f.x, f.y);
      this.splash(f.x, f.y, 18, 170);
      if (mine) this.cameras.main.shake(260, 0.012);
      this.popText(f.x, f.y - 120, `${theme.big.toUpperCase()} HIT!`, 'bear');
    } else if (event.type === 'finish') {
      this.splash(f.x, f.y, 14, 150);
      if (mine && event.place === 0) this.confetti();
      if (!mine) this.popText(f.x, f.y - 125, `${this.nameOf(event.float)}: ${PLACES[event.place]}!`, 'enemy');
    } else if (event.type === 'lost') {
      if (mine) this.popText(f.x, f.y - 125, 'Wrong way?');
    } else if (event.type === 'swing') {
      this.floatViews[event.float].ducks[event.side].swing = { start: this.world.time, angle: event.angle };
    } else if (event.type === 'hit') {
      this.starBurst(event.x, event.y);
      this.cameras.main.shake(180, 0.01);
      this.popText(event.x, event.y - 60, 'BONK!', 'hit');
    } else if (event.type === 'calm') {
      this.starBurst(event.x, event.y);
      this.splash(event.x, event.y, 10, 100);
      if (event.by === this.me) this.cameras.main.shake(140, 0.006);
      this.popText(event.x, event.y - 75, 'BONK!', 'hit');
    } else if (event.type === 'miss') {
      this.popText(f.x, f.y - 115, 'Miss!', mine ? 'main' : 'enemy');
    } else if (event.type === 'clash') {
      this.splash(event.x, event.y, 8, 70);
    } else if (event.type === 'bump') {
      this.splash(event.x, event.y, 9, 70);
      if (mine) this.cameras.main.shake(120, 0.004);
    }
  }

  ripple(x, y, size) {
    const g = sketch(this, { x, y });
    g.lineStyle(5, 0xffffff, 0.7).strokeCircle(0, 0, size);
    this.effectsAt({ x, y }).add(g);
    g.setScale(0.3);
    this.tweens.add({ targets: g, scale: 1.2, alpha: 0, duration: 650, ease: 'Quad.out', onComplete: () => g.destroy() });
  }

  splash(x, y, count, reach) {
    const layer = this.effectsAt({ x, y });
    for (let i = 0; i < count; i++) {
      const drop = sketch(this, { x, y }).fillStyle(0xffffff).fillEllipse(0, 0, 9 + Math.random() * 8, 7 + Math.random() * 8);
      const a = Math.random() * Math.PI * 2, d = reach * (0.4 + Math.random() * 0.6);
      layer.add(drop);
      this.tweens.add({
        targets: drop, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.4,
        duration: 350 + Math.random() * 200, ease: 'Quad.out', onComplete: () => drop.destroy(),
      });
    }
  }

  starBurst(x, y) {
    for (let i = 0; i < 8; i++) {
      const star = drawStar(sketch(this, { x, y }), 13);
      const a = (i / 8) * Math.PI * 2;
      this.arena.add(star);
      this.tweens.add({
        targets: star, x: x + Math.cos(a) * 105, y: y + Math.sin(a) * 105, alpha: 0, angle: 180,
        duration: 550, ease: 'Quad.out', onComplete: () => star.destroy(),
      });
    }
  }

  // A new text replaces the previous one of the same kind.
  popText(x, y, message, kind = 'main') {
    this.pops[kind]?.destroy();
    const text = this.add.text(x, y, message, {
      fontFamily: FONT, fontSize: 58, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036', strokeThickness: 13,
    }).setOrigin(0.5);
    this.arena.add(text);
    this.pops[kind] = text;
    this.tweens.add({ targets: text, y: y - 50, alpha: 0, duration: 700, ease: 'Quad.in', onComplete: () => text.destroy() });
  }
}

// Draw at the phone's real pixel density so everything looks sharp.
const parent = document.getElementById('game');
const density = () => Math.min(window.devicePixelRatio || 1, 3);
const size = () => ({ width: Math.round(parent.clientWidth * density()), height: Math.round(parent.clientHeight * density()) });

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent,
  ...size(),
  backgroundColor: COLORS.snow,
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / density() },
  input: { activePointers: 5 }, // several fingers at once
  audio: { noAudio: true },     // sounds are made in sound.js
});

game.scene.add('game', GameScene);

// ---------- menu and rooms ----------
const stopGame = () => { if (game.scene.isActive('game')) game.scene.stop('game'); };
const whoAmI = () => `${net.play.sides.length === 1
  ? `You are the ${net.play.sides[0] === 'left' ? 'orange' : 'purple'} duck!`
  : `The ${TEAMS[net.play.float].name} float is yours!`}\nFinish before the time is up!`;

let phaseBefore = '';
const net = new Net({
  joined: () => {},
  match: () => { hideAll(); showLeave(false); game.scene.start('game', { net }); },
  room(status) {
    const { phase, count } = status;
    if (phase === 'waiting') { stopGame(); showLobby(net.seat, status); }
    if (phase === 'countdown') { showNotice(count, whoAmI()); playSound('count'); }
    if (phase === 'playing') {
      musicForRace(true);
      hideAll();
      showLeave(false);
      if (phaseBefore === 'countdown') game.scene.getScene('game').sayGo();
    }
    if (phase === 'paused') showNotice('PAUSED', `Waiting for a phone to come back…\nRoom code ${net.seat.code}`, true);
    if (phase === 'over') { hideAll(); showLeave(true, 'CHANGE'); }
    phaseBefore = phase;
  },
  error(message) { stopGame(); showMenu(message); },
  offline(retrying) {
    if (retrying) showNotice('OOPS!', 'Connection lost. Trying again…', true);
    else showMenu('Can\'t reach the game. Is it running on the computer?');
  },
});

setupSoundButtons(document.getElementById('sound'), document.getElementById('music'));

function leaveGame() { net.leave(); stopGame(); showMenu(); }

setupMenu({
  create: () => net.createRoom(myName()),
  join: code => net.joinRoom(code, myName()),
  solo(npcs, map) { hideAll(); game.scene.start('game', { net: null, npcs, map }); },
  settings: choice => net.settings(choice),
  start: () => net.start(),
  leave: leaveGame,
  // After a match in a room: back to the waiting room, to choose again.
  corner() { if (net.online && phaseBefore === 'over') net.lobby(); else leaveGame(); },
});
for (const button of document.querySelectorAll('.screen button, #corner')) button.addEventListener('click', () => playSound('tap'));
if (!net.resume()) showMenu();

new ResizeObserver(() => {
  const { width, height } = size();
  if (!width || !height || !game.isBooted) return;
  game.scale.setZoom(1 / density());
  game.scale.resize(width, height);
}).observe(parent);

document.addEventListener('contextmenu', (event) => event.preventDefault());
