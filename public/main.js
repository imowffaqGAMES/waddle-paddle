import * as Phaser from '/phaser.js';
import { actionFor, createWorld, penguinPosition, press, step, STEP, TUNING } from '/shared/sim.js';
import { createTrack, GAP } from '/shared/track.js';
import {
  COLORS, TEAMS, createBearView, createFloatView, createWarning, drawRiver, drawShore, drawStar,
  drawWater,
} from '/art.js';
import { hideAll, setupMenu, showLeave, showLobby, showMenu, showNotice } from '/menu.js';
import { Net } from '/net.js';
import { sketch, strokes } from '/pencil.js';
import { musicForRace } from '/music.js';
import { playSound, setupSoundButtons } from '/sound.js';

const FONT = '"Chalkboard SE", "Comic Sans MS", "Comic Neue", casual, "Trebuchet MS", sans-serif';
const STROKE_TIME = TUNING.paddleCooldown; // the oar swing always matches the paddling speed

// Camera. A smaller view width means more zoomed in.
const VIEW_WIDTH = 500;   // how much of the map fits across the screen
const LOOK_AHEAD = 0.25;  // seconds the camera looks ahead of the float
const CATCH_UP = 4;       // how quickly the camera follows
const SWING_TIME = 0.34;  // how long the whacking animation lasts
const WARN_DISTANCE = 950; // angry bears closer than this get a red arrow

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  // net is null when playing alone on this phone. Otherwise the match runs on
  // the server. This phone steers one penguin (team) or a whole float (race).
  init({ net, npcs }) {
    this.net = net;
    this.npcs = npcs;
    this.me = net ? net.play.float : 0;
    this.sides = net ? net.play.sides : ['left', 'right'];
    this.team = TEAMS[this.me];
  }

  create() {
    this.world = this.net ? this.net.sample().world : createWorld({ npcs: this.npcs });
    this.leftover = 0;
    this.track = this.world.track ?? createTrack(this.world.seed);
    this.startIn = this.net ? 0 : 3; // rooms get their countdown from the server

    // "arena" holds everything that lives in game units. Moving and scaling it
    // works as the camera, while the buttons stay in place on the screen.
    this.arena = this.add.container(0, 0);
    this.scenery = [...drawRiver(this, this.track), ...drawWater(this, this.track), ...drawShore(this, this.track)];
    this.arena.add(this.scenery);
    this.camera = { x: this.world.floats[this.me].x, y: this.world.floats[this.me].y };
    this.effects = this.add.container(0, 0);
    this.arena.add(this.effects);
    this.bearViews = this.world.bears.map(() => createBearView(this));
    this.floatViews = this.world.floats.map((f, i) => createFloatView(this, TEAMS[i], this.world.seed + i * 17));
    this.arena.add([...this.bearViews, ...this.floatViews].map(view => view.root));
    this.warnings = this.world.bears.map(() => createWarning(this));
    this.enemyArrows = this.world.floats.map((f, i) => createWarning(this, TEAMS[i].left).setVisible(false));
    this.pops = {};
    this.foamAt = 0;
    // Shows which penguin is yours at the start of a match on two phones.
    this.youLabel = this.add.text(0, 0, 'YOU', {
      fontFamily: FONT, fontSize: 40, fontStyle: 'bold', color: '#ffd23f', stroke: '#1b2036', strokeThickness: 10,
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

    this.endPanel = this.createEndPanel();

    this.input.on('pointerdown', (pointer) => {
      if (this.world.over) {
        const { x, y, width, height } = this.endPanel.button;
        if (Math.abs(pointer.x - x) < width / 2 && Math.abs(pointer.y - y) < height / 2) this.playAgain();
        return;
      }
      if (pointer.y < this.buttonTop) return;
      this.press(this.sides.length === 1 ? this.sides[0] : pointer.x < this.scale.width / 2 ? 'left' : 'right');
    });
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
    if (this.world.over) { // came back after the match had ended
      this.showEndPanel();
    }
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
    const root = this.add.container(0, 0, [shape, title, info, again]).setVisible(false).setAlpha(0);
    return { root, shape, title, info, again, ready: false, button: { x: 0, y: 0, width: 0, height: 0 } };
  }

  layoutEndPanel(w, h, u) {
    const p = this.endPanel;
    const button = p.button = { x: w / 2, y: h * 0.72, width: 250 * u, height: 84 * u };
    const left = button.x - button.width / 2, top = button.y - button.height / 2;
    const line = 5 * u, depth = 8 * u, round = 26 * u;
    p.shape.clear();
    p.shape.fillStyle(COLORS.ink, 0.55).fillRect(-20, -20, w + 40, h + 40);
    p.shape.fillStyle(COLORS.ink).fillRoundedRect(left - line, top - line, button.width + line * 2, button.height + depth + line * 2, round + line);
    p.shape.fillStyle(0x23935a).fillRoundedRect(left, top + depth, button.width, button.height, round);
    p.shape.fillStyle(0x3ccf7f).fillRoundedRect(left, top, button.width, button.height, round);
    p.title.setFontSize(56 * u).setStroke('#1b2036', 14 * u).setPosition(w / 2, h * 0.17);
    p.info.setFontSize(22 * u).setStroke('#1b2036', 7 * u).setPosition(w / 2, h * 0.275);
    p.again.setFontSize(30 * u).setStroke('#1b2036', 8 * u).setPosition(button.x, button.y);
  }

  showEndPanel() {
    const seconds = Math.floor(this.world.endedAt);
    const time = `${seconds} second${seconds === 1 ? '' : 's'}`;
    const { winner, places } = this.world;
    const place = places.indexOf(this.me), alone = places.length === 1;
    this.endPanel.title.setText(alone ? 'FINISH!' : ['YOU WIN!', '2ND PLACE', '3RD PLACE', '4TH PLACE'][place]);
    this.endPanel.info.setText(place === 0
      ? `${alone ? 'You made it!' : 'First to the finish!'}\nYour time: ${time}`
      : `The ${TEAMS[winner].name} float finished first!\nTheir time: ${time}`);
    for (const arrow of this.enemyArrows) arrow.setVisible(false);
    this.title.setVisible(false);
    showLeave(true, this.net ? 'CHANGE' : 'MENU');
    for (const b of Object.values(this.buttons)) b.root.setVisible(false);
    this.endPanel.root.setVisible(true);
    // A short pause first, so fast tapping doesn't skip this screen.
    this.tweens.add({
      targets: this.endPanel.root, alpha: 1, delay: 700, duration: 250,
      onComplete: () => { this.endPanel.ready = true; },
    });
  }

  playAgain() {
    if (!this.endPanel.ready) return;
    playSound('tap');
    if (this.net) this.net.again();
    else { showLeave(false); this.scene.restart({ net: null, npcs: this.npcs }); }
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
    this.zoom = w / VIEW_WIDTH;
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
    this.drawButtons();
  }

  // The buttons show what a tap does right now.
  drawButtons() {
    const now = this.world.time, u = this.unit;
    const { radius, depth, line } = this.buttonSize;
    for (const b of Object.values(this.buttons)) {
      const action = actionFor(this.world, this.me, b.side);
      if (action === 'none') continue;
      const p = this.world.floats[this.me].penguins[b.side];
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
    const f = this.world.floats[this.me];
    const amount = 1 - Math.exp(-CATCH_UP * seconds);
    let x = f.x + f.vx * LOOK_AHEAD, y = f.y + f.vy * LOOK_AHEAD;
    // Lean towards the closest enemy, so a fight fits on the screen.
    const away = other => Math.hypot(other.x - f.x, other.y - f.y);
    const enemies = this.world.floats.filter(other => other !== f);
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
      else if (before !== now || !this.counting) { showNotice(now, 'First to the finish wins!'); playSound('count'); }
      this.counting = this.startIn > 0;
      this.world.floats.forEach((f, i) => this.drawFloat(f, i));
      this.drawBears();
      this.drawRace();
      return;
    }

    let events;
    if (this.net && !this.net.buffer.length) return; // just left the room
    if (this.net) {
      ({ world: this.world, events } = this.net.sample());
    } else {
      // The rules always run in equal small steps, whatever the screen speed.
      this.leftover += Math.min(delta / 1000, 0.1);
      while (this.leftover >= STEP) {
        step(this.world);
        this.leftover -= STEP;
      }
      events = this.world.events.splice(0);
    }
    for (const event of events) this.showEvent(event);
    this.followFloat(Math.min(delta / 1000, 0.1));
    this.world.floats.forEach((f, i) => this.drawFloat(f, i));
    this.drawBears();
    if (!this.world.over) this.drawButtons();
    this.drawRace();
    this.drawFoam();
    this.drawYou();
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
      this.effects.add(foam);
      this.tweens.add({ targets: foam, scale: 1.7, alpha: 0, duration: 700, onComplete: () => foam.destroy() });
    }
  }

  drawYou() {
    const f = this.world.floats[this.me];
    const show = !!this.net && !this.world.over && this.world.time < 4;
    this.youLabel.setVisible(show);
    if (!show) return;
    const at = this.sides.length === 1 ? penguinPosition(f, this.sides[0]) : { x: f.x, y: f.y + 30 };
    this.youLabel.setPosition(at.x, at.y + 74 + Math.sin(this.time.now / 130) * 6);
  }

  // 1 in the middle of the screen, 0 far away. Far sounds are quieter.
  nearness(place) {
    return Phaser.Math.Clamp(1 - Math.hypot(place.x - this.camera.x, place.y - this.camera.y) / 1000, 0, 1);
  }

  soundFor(event) {
    if (event.type === 'over') {
      musicForRace(false);
      playSound(this.world.winner === this.me ? 'win' : 'second');
      return;
    }
    const name = { wake: 'growl', clash: 'bump' }[event.type] ?? event.type;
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
    const g = this.raceBar, u = this.unit, { floats, over } = this.world;
    g.clear().setVisible(!over);
    if (over) return;
    const width = this.scale.width * 0.56, left = (this.scale.width - width) / 2, y = 24 * u;
    g.fillStyle(COLORS.ink).fillRoundedRect(left - 7 * u, y - 7 * u, width + 14 * u, 14 * u, 7 * u);
    g.fillStyle(0xffffff).fillRoundedRect(left - 3 * u, y - 3 * u, width + 6 * u, 6 * u, 3 * u);
    const end = left + width;
    for (let i = 0; i < 4; i++) {
      g.fillStyle(i % 2 ? 0xffffff : COLORS.ink).fillRect(end + (i % 2) * 6 * u - 6 * u, y - 12 * u + (i >> 1) * 12 * u, 6 * u, 12 * u);
      g.fillStyle(i % 2 ? COLORS.ink : 0xffffff).fillRect(end + (i % 2) * 6 * u - 6 * u, y - 6 * u + (i >> 1) * 12 * u, 6 * u, 6 * u);
    }
    const start = this.track.startAt, line = this.track.finish;
    const order = floats.map((f, i) => i).filter(i => i !== this.me).concat(this.me); // my dot on top
    for (const i of order) {
      const part = Phaser.Math.Clamp((floats[i].progress / GAP - start) / (line - start), 0, 1);
      g.fillStyle(COLORS.ink).fillCircle(left + width * part, y, 11 * u);
      g.fillStyle(TEAMS[i].left).fillCircle(left + width * part, y, 7.5 * u);
    }
    const ahead = floats.filter(f => f.progress > floats[this.me].progress).length;
    if (floats.length === 1) return;
    const text = `${['1st', '2nd', '3rd', '4th'][ahead]} place`;
    if (this.title.text !== text) this.title.setText(text);
  }

  drawFloat(f, index) {
    const now = this.world.time;
    const { root, penguins } = this.floatViews[index];
    // Smooths movement on screens that are faster than 60 frames a second.
    root.setPosition(f.x + f.vx * this.leftover, f.y + f.vy * this.leftover);
    root.setRotation(f.angle + f.spin * this.leftover);

    for (const side of ['left', 'right']) {
      const p = penguins[side], state = f.penguins[side];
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
      p.flipper.setRotation(w < 1 ? 0 : angle * 0.7);
      p.root.setScale(1, t < 1 ? 1 - Math.sin(t * Math.PI) * 0.08 : 1);
      p.root.setRotation(dizzy ? Math.sin(now * 7) * 0.2 : 0);

      p.dizzyEyes.setVisible(dizzy);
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
      if (i !== this.me) this.pointTo(this.enemyArrows[i], f, area, !this.world.over, 1.5);
    });

    this.world.bears.forEach((bear, i) => {
      const { root, calm, angry } = this.bearViews[i];
      const chasing = bear.chasing >= 0;
      const bob = Math.sin(this.world.time * (chasing ? 9 : 3) + i * 2);
      root.setPosition(bear.x + bear.vx * this.leftover, bear.y + bear.vy * this.leftover + bob * 3);
      root.setRotation(bob * (chasing ? 0.07 : 0.03));
      calm.setVisible(!chasing);
      angry.setVisible(chasing);

      // The closer the bear, the bigger the arrow.
      const distance = Math.hypot(bear.x - this.camera.x, bear.y - this.camera.y);
      const wanted = !this.world.over && chasing && distance < WARN_DISTANCE;
      this.pointTo(this.warnings[i], bear, area, wanted, Phaser.Math.Linear(1.6, 0.8, distance / WARN_DISTANCE));
    });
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
      if (mine) this.cameras.main.shake(140, 0.006);
      this.popText(event.x, event.y - 75, 'GRRR!', 'bear');
    } else if (event.type === 'mauled') {
      this.starBurst(f.x, f.y);
      this.splash(f.x, f.y, 18, 170);
      if (mine) this.cameras.main.shake(260, 0.012);
      this.popText(f.x, f.y - 120, 'BEAR HIT!', 'bear');
    } else if (event.type === 'over') {
      this.showEndPanel();
      if (this.world.winner === this.me) this.confetti();
    } else if (event.type === 'swing') {
      this.floatViews[event.float].penguins[event.side].swing = { start: this.world.time, angle: event.angle };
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
    this.effects.add(g);
    g.setScale(0.3);
    this.tweens.add({ targets: g, scale: 1.2, alpha: 0, duration: 650, ease: 'Quad.out', onComplete: () => g.destroy() });
  }

  splash(x, y, count, reach) {
    for (let i = 0; i < count; i++) {
      const drop = sketch(this, { x, y }).fillStyle(0xffffff).fillEllipse(0, 0, 9 + Math.random() * 8, 7 + Math.random() * 8);
      const a = Math.random() * Math.PI * 2, d = reach * (0.4 + Math.random() * 0.6);
      this.effects.add(drop);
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
      fontFamily: FONT, fontSize: 46, fontStyle: 'bold', color: '#ffffff', stroke: '#1b2036', strokeThickness: 10,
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
  ? `You are the ${net.play.sides[0] === 'left' ? 'orange' : 'purple'} penguin!`
  : `The ${TEAMS[net.play.float].name} float is yours!`}\nFirst to the finish wins!`;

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
  create: () => net.createRoom(),
  join: code => net.joinRoom(code),
  solo(npcs) { hideAll(); game.scene.start('game', { net: null, npcs }); },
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
