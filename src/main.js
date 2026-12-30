import './style.css';
import { Arena, COLORS, POWERS, mass } from './engine.js';
import { ArenaView } from './scene.js';
import { GameAudio } from './audio.js';
import { showHomeScreenTip } from './home-screen.js';

const $ = id => document.getElementById(id);
const canvas = $('game'), boostButton = $('boost'), pauseButton = $('pause');
const saveKey = 'snake-clash-round-3d';
const appStorage = window.snakeClashAppStorage;
function read(key) {
  if (appStorage) return appStorage[key] ?? null;
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, data) {
  if (appStorage) {
    appStorage[key] = data;
    window.webkit.messageHandlers.snakeStorage.postMessage({ key, data });
    return;
  }
  try {
    if (data === null) localStorage.removeItem(key);
    else localStorage.setItem(key, data);
  } catch { /* Play continues if browser storage is unavailable. */ }
}

const arena = new Arena();
const saved = read(saveKey);
let mode = saved && arena.restore(saved) ? 'paused' : 'ready';
let colorIndex = Number(read('snake-clash-color'));
if (!COLORS[colorIndex]) colorIndex = 0;
arena.player.color = COLORS[colorIndex][1];
let best = Math.max(0, Number(read('snake-clash-best')) || 0, arena.score);
const audio = new GameAudio(read('snake-clash-muted') === 'true');
let view, unavailable = false, angle = arena.player.angle, steering = null, boostPointer = null;
let noticeUntil = 0, nextSave = 0, lastFrame = 0, hudAt = 0, dirty = true;
const keys = new Set();
const directions = new Map([
  ['w', [0, -1]], ['arrowup', [0, -1]], ['s', [0, 1]], ['arrowdown', [0, 1]],
  ['a', [-1, 0]], ['arrowleft', [-1, 0]], ['d', [1, 0]], ['arrowright', [1, 0]]
]);

function updateBest() {
  if (arena.score <= best) return;
  best = arena.score;
  write('snake-clash-best', String(best));
}

function save() {
  updateBest();
  if (mode === 'playing' || mode === 'paused') write(saveKey, arena.serialize());
  nextSave = arena.time + 10;
}

function updateMenu() {
  const playing = mode === 'playing';
  $('overlay').hidden = playing;
  $('hud').hidden = !playing;
  pauseButton.hidden = !playing;
  $('picker').hidden = mode === 'paused' || unavailable;
  $('new-game').hidden = mode !== 'paused' || unavailable;
  $('best').textContent = best.toLocaleString();
  $('play').disabled = unavailable || !view;
  $('play').textContent = unavailable ? 'Arena unavailable' : !view ? 'Loading arena…'
    : mode === 'paused' ? 'Resume game' : mode === 'over' ? 'Play again' : 'Start game';
  if (unavailable) {
    $('title').textContent = 'Can’t open the arena';
    $('description').textContent = 'Try opening Snake Clash in a browser with WebGL 2 enabled.';
  } else if (mode === 'paused') {
    $('title').textContent = 'Game paused';
    $('description').textContent = 'Your current round is ready to resume.';
  } else if (mode === 'over') {
    $('title').textContent = 'Round over';
    $('description').textContent = `${arena.score.toLocaleString()} points · ${arena.eaten} snakes eaten`;
  } else {
    $('title').innerHTML = 'Small snake.<br><em>Big appetite.</em>';
    $('description').textContent = 'Eat smaller snakes, scoop up the gold, and grow big enough to take on the arena.';
  }
  dirty = true;
}

function resetInput() {
  keys.clear();
  steering = null;
  boostPointer = null;
  $('joystick').hidden = true;
  boostButton.classList.remove('held');
}

function start(fresh) {
  if (!view || unavailable) return;
  resetInput();
  if (fresh) {
    arena.reset();
    view.bursts.length = 0;
    $('notice').textContent = '';
    noticeUntil = 0;
  }
  arena.player.color = COLORS[colorIndex][1];
  angle = arena.player.angle;
  mode = 'playing';
  lastFrame = 0;
  save();
  updateMenu();
  updateHUD();
  audio.sync(true);
  canvas.focus({ preventScroll: true });
}
function pause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  resetInput();
  save();
  audio.sync(false);
  updateMenu();
  $('play').focus({ preventScroll: true });
}
function updateHUD() {
  $('score').textContent = arena.score.toLocaleString();
  $('energy').style.transform = `scaleX(${arena.energy})`;
  const power = arena.player.power;
  const effect = $('effect');
  effect.textContent = (power ? `${POWERS[power.kind].name} · ${Math.ceil(power.remaining)}s` : '') +
    (arena.player.slowed > 0 ? (power ? ' · Slowed' : 'Slowed') : '');
  effect.hidden = !effect.textContent;
  const top = arena.snakes.filter(s => s.alive).sort((a, b) => mass(b) - mass(a)).slice(0, 4);
  $('leaders').replaceChildren(...top.map(snake => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    const size = document.createElement('span');
    name.textContent = snake.name;
    size.textContent = Math.floor(mass(snake));
    row.append(name, size);
    return row;
  }));
}
function notice(message) {
  $('notice').textContent = message;
  noticeUntil = arena.time + 3;
}

function handleEvents(ateFood, time) {
  const events = arena.events.splice(0);
  if (arena.over) {
    updateBest();
    write(saveKey, null);
    mode = 'over';
    resetInput();
    audio.sync(false);
    audio.play('death');
    updateMenu();
    $('play').focus({ preventScroll: true });
    return;
  }
  let cue;
  for (const event of events) {
    if (event.type === 'eat') {
      view.burst(event.x, event.y, time);
      notice(`${event.name} dropped ${event.count} yellow balls!`);
      cue ??= 'snake';
    } else if (event.type === 'power') {
      notice(`${POWERS[event.kind].name} activated`);
      cue = `power-${event.kind}`;
    } else if (event.type === 'shieldBreak') {
      notice('Shield popped. Make your escape!');
      cue = 'shield-break';
    }
  }
  if (cue) audio.play(cue);
  else if (ateFood) audio.playDot();
}

function frame(timestamp) {
  requestAnimationFrame(frame);
  if (!view || unavailable) return;
  const time = timestamp / 1000;
  const elapsed = lastFrame ? time - lastFrame : 0;
  lastFrame = time;
  if (mode === 'playing') {
    let x = 0, y = 0;
    for (const key of keys) {
      const direction = directions.get(key);
      if (direction) { x += direction[0]; y += direction[1]; }
    }
    if (x || y) angle = Math.atan2(y, x);
    let ateFood = false;
    arena.update(elapsed, { angle, boost: boostPointer !== null || keys.has(' '), onFood: () => { ateFood = true; } });
    handleEvents(ateFood, time);
    if (mode === 'playing' && arena.time >= nextSave) save();
    if (noticeUntil && arena.time > noticeUntil) {
      $('notice').textContent = '';
      noticeUntil = 0;
    }
    if (time - hudAt > .12) { updateHUD(); hudAt = time; }
    dirty = true;
  }
  if (dirty || mode === 'ready') {
    view.draw(arena, time, mode !== 'playing');
    dirty = false;
  }
}

function selectColor(index) {
  colorIndex = index;
  arena.player.color = COLORS[index][1];
  write('snake-clash-color', String(index));
  $('selected-name').textContent = `Snake color · ${COLORS[index][0]}`;
  [...$('colors').children].forEach((button, position) => {
    button.setAttribute('aria-pressed', String(position === index));
    button.textContent = position === index ? '✓' : '';
  });
  dirty = true;
}
for (const [index, [name, color]] of COLORS.entries()) {
  const button = document.createElement('button');
  button.className = 'swatch';
  button.style.backgroundColor = color;
  button.setAttribute('aria-label', name);
  button.onclick = () => selectColor(index);
  $('colors').append(button);
}
selectColor(colorIndex);
for (const item of Object.values(POWERS)) {
  const row = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = `${item.symbol} ${item.name} · ${item.duration}s`;
  row.append(name, document.createTextNode(` — ${item.detail}`));
  $('powers').append(row);
}

$('play').onclick = () => start(mode !== 'paused');
pauseButton.onclick = pause;
$('new-game').onclick = () => $('restart-dialog').showModal();
$('restart').onclick = () => { $('restart-dialog').close(); start(true); };
$('help').onclick = () => { pause(); $('help-dialog').showModal(); };
const homeScreenTip = $('home-screen-tip');
homeScreenTip.hidden = !!appStorage || !showHomeScreenTip(navigator, matchMedia('(display-mode: standalone)').matches);
homeScreenTip.onclick = () => $('home-screen-dialog').showModal();
document.querySelectorAll('[data-close]').forEach(button => { button.onclick = () => button.closest('dialog').close(); });
function updateMute() {
  $('sound').textContent = audio.muted ? '♩' : '♪';
  $('sound').setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound');
  $('sound').setAttribute('aria-pressed', String(audio.muted));
}
$('sound').onclick = () => {
  audio.muted = !audio.muted;
  write('snake-clash-muted', String(audio.muted));
  audio.sync(mode === 'playing');
  updateMute();
};
updateMute();

canvas.addEventListener('pointerdown', event => {
  if (mode !== 'playing' || event.pointerType === 'mouse' || steering) return;
  steering = { id: event.pointerId, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
  const bounds = canvas.getBoundingClientRect();
  const joystick = $('joystick');
  joystick.style.left = `${event.clientX - bounds.left}px`;
  joystick.style.top = `${event.clientY - bounds.top}px`;
  joystick.firstElementChild.style.transform = '';
  joystick.hidden = false;
});
canvas.addEventListener('pointermove', event => {
  if (mode !== 'playing') return;
  if (event.pointerType === 'mouse') {
    const bounds = canvas.getBoundingClientRect();
    const dx = event.clientX - bounds.left - bounds.width / 2;
    const dy = event.clientY - bounds.top - bounds.height / 2;
    if (Math.hypot(dx, dy) > 6) angle = Math.atan2(dy * 1.14, dx);
  } else if (steering?.id === event.pointerId) {
    const x = event.clientX - steering.x, y = event.clientY - steering.y;
    const distance = Math.hypot(x, y);
    if (distance > 5) angle = Math.atan2(y * 1.14, x);
    const scale = distance > 0 ? Math.min(1, 29 / distance) : 0;
    $('joystick').firstElementChild.style.transform = `translate(${x * scale}px,${y * scale}px)`;
  }
});
boostButton.addEventListener('pointerdown', event => {
  if (mode !== 'playing' || boostPointer !== null || event.button !== 0) return;
  boostPointer = event.pointerId;
  boostButton.setPointerCapture(event.pointerId);
  boostButton.classList.add('held');
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(name, event => {
    if (steering?.id === event.pointerId) { steering = null; $('joystick').hidden = true; }
  });
  boostButton.addEventListener(name, event => {
    if (boostPointer === event.pointerId) { boostPointer = null; boostButton.classList.remove('held'); }
  });
}
window.addEventListener('keydown', event => {
  if (mode !== 'playing') return;
  const key = event.key.toLowerCase();
  if (key === 'escape' || key === 'p') { if (!event.repeat) pause(); return; }
  if (key === ' ' || directions.has(key)) { event.preventDefault(); keys.add(key); }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', save);
window.addEventListener('snakeclash-background', pause);
new ResizeObserver(() => { dirty = true; }).observe(canvas);

updateMenu();
requestAnimationFrame(() => {
  try {
    view = new ArenaView(canvas, $('labels'));
  } catch (error) {
    console.error(error);
    unavailable = true;
  }
  updateMenu();
  requestAnimationFrame(frame);
});

if (import.meta.env.MODE !== 'ipad' && import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register(new URL('./sw.js', document.baseURI)).catch(console.warn);
} else if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (const registration of registrations) {
      if (registration.scope === new URL('./', document.baseURI).href) registration.unregister();
    }
  }).catch(() => {});
}
