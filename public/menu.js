// The menu, the waiting room and the big messages on top of the game.
import { MAPS } from '/shared/courses.js';
import { cleanName } from '/shared/names.js';
import { THEMES } from '/themes.js';

const el = id => document.getElementById(id);
const screens = ['menu', 'setup', 'lobby', 'notice'];

function show(name) {
  for (const id of screens) el(id).hidden = id !== name;
}

const MAX_SOLO = 3;
let room = { mode: 'team', map: MAPS[0], npcs: 1, maxNpcs: 3 }; // what the waiting room shows
let soloNpcs = 1, soloMap = MAPS[0];

const NAME = 'waddle-paddle-name';
export const myName = () => cleanName(el('name').value);

export function setupMenu({ create, join, solo, leave, corner, settings, start }) {
  // The name is kept on this phone, so you write it only once.
  try { el('name').value = localStorage.getItem(NAME) ?? ''; } catch { /* not allowed here */ }
  el('name').onchange = () => { try { localStorage.setItem(NAME, myName()); } catch { /* not allowed here */ } };
  el('name').onkeydown = (event) => { if (event.key === 'Enter') el('name').blur(); };
  setupMaps(el('lobby'), step => settings({ map: nextMap(room.map, step) }));
  setupMaps(el('setup'), (step) => { soloMap = nextMap(soloMap, step); showSetup(); });
  setupNpcs(el('lobby'), change => settings({ npcs: room.npcs + change }));
  setupNpcs(el('setup'), (change) => { soloNpcs += change; showSetup(); });
  el('team').onclick = () => settings({ mode: 'team' });
  el('race').onclick = () => settings({ mode: 'race' });
  el('start').onclick = start;
  el('solo-start').onclick = () => solo(soloNpcs, soloMap);
  el('back').onclick = () => showMenu();
  el('leave').onclick = leave;
  el('corner').onclick = corner;
  el('create').onclick = () => { showError(''); create(); };
  el('solo').onclick = showSetup;
  el('join').onsubmit = (event) => {
    event.preventDefault();
    const code = el('code').value.replace(/\D/g, '');
    if (code.length !== 4) return showError('Type the 4 numbers from the other phone.');
    showError('');
    el('code').blur(); // closes the phone's keyboard
    join(code);
  };
}

// The map chooser: arrows to the map before and after this one.
const nextMap = (map, step) => MAPS[(MAPS.indexOf(map) + step + MAPS.length) % MAPS.length];
function setupMaps(screen, change) {
  const box = screen.querySelector('.maps');
  box.innerHTML = '<button aria-label="Map before">◀</button><p aria-live="polite"><b></b><span></span></p><button aria-label="Next map">▶</button>';
  const [before, after] = box.querySelectorAll('button');
  before.onclick = () => change(-1);
  after.onclick = () => change(1);
}

function showMap(screen, map) {
  const { title, animals, ground, water } = THEMES[map], card = screen.querySelector('.maps p');
  const css = color => `#${color.toString(16).padStart(6, '0')}`;
  card.querySelector('b').textContent = title;
  card.querySelector('span').textContent = animals;
  card.style.background = `linear-gradient(${css(ground)} 0 55%, ${css(water[0])} 55% 100%)`;
}

// The "computer floats" chooser: a minus button, the number and a plus button.
function setupNpcs(screen, change) {
  const box = screen.querySelector('.npcs');
  box.innerHTML = '<button aria-label="One computer float less">−</button><p><b></b><span></span></p><button aria-label="One computer float more">+</button>';
  const [less, more] = box.querySelectorAll('button');
  less.onclick = () => change(-1);
  more.onclick = () => change(1);
}

function showNpcs(screen, count, most) {
  const box = screen.querySelector('.npcs'), [less, more] = box.querySelectorAll('button');
  box.querySelector('b').textContent = count;
  box.querySelector('span').textContent = count === 1 ? 'computer float' : 'computer floats';
  less.disabled = count <= 0;
  more.disabled = count >= most;
}

function showSetup() {
  show('setup');
  showMap(el('setup'), soloMap);
  showNpcs(el('setup'), soloNpcs, MAX_SOLO);
}

export function showMenu(error = '') {
  show('menu');
  showLeave(false);
  showError(error);
}

function showError(text) { el('error').textContent = text; }

export function showLobby({ code, address }, status) {
  room = status;
  const { mode, npcs, maxNpcs, phones, canStart, teamFits, players } = status;
  show('lobby');
  showLeave(false);
  el('room-code').textContent = code;
  el('address').textContent = address || location.origin;
  for (const name of ['team', 'race']) {
    el(name).classList.toggle('chosen', name === mode);
    el(name).setAttribute('aria-pressed', name === mode);
  }
  el('team').disabled = !teamFits;
  el('players').textContent = `Here: ${players.map((name, i) => name || `Player ${i + 1}`).join(', ')}`;
  el('mode-info').textContent = mode === 'team'
    ? 'You two share one float.'
    : 'One float each, 2 to 4 phones.';
  showMap(el('lobby'), status.map);
  showNpcs(el('lobby'), npcs, maxNpcs);
  el('start').disabled = !canStart;
  el('start').textContent = canStart ? `START (${phones} phones)` : phones < 2 ? 'WAITING FOR A PHONE…' : 'WAITING…';
}

// A big message over the game, for example the countdown.
export function showNotice(big, small = '', canLeave = false) {
  show('notice');
  el('notice-big').textContent = big;
  el('notice-small').textContent = small;
  showLeave(canLeave);
}

export function hideAll() { show(null); }
export function showLeave(visible, label = 'MENU') {
  el('corner').hidden = !visible;
  el('corner').textContent = label;
}
