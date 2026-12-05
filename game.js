const $ = id => document.getElementById(id);
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
const screens = { login: $('loginScreen'), game: $('gameScreen') };

const CONFIG = {
  width: 900, height: 560,
  track: { cx: 450, cy: 280, rx: 330, ry: 205, innerX: 220, innerY: 105 },
  car: { acceleration: 190, braking: 300, maxSpeed: 260, reverseSpeed: 70, steering: 2.4 }
};
const state = {
  playerName: 'RACER', level: 1, running: false, paused: false, finished: false,
  car: { x: 450, y: 470, angle: -Math.PI / 2, speed: 0 },
  elapsed: 0, lastStamp: 0, frames: [], ghost: [], checkpoints: 0,
  bestTimes: { 1: null, 2: null }, keys: {}, stageShift: 0, countdown: 0
};

function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toFixed(1).padStart(4, '0');
  return `${String(minutes).padStart(2, '0')}:${remainder}`;
}

function showScreen(screen) {
  screens.login.classList.toggle('hidden', screen !== 'login');
  screens.game.classList.toggle('hidden', screen !== 'game');
}

function onTrack(x, y) {
  const t = CONFIG.track;
  const outer = ((x - t.cx) / t.rx) ** 2 + ((y - t.cy) / t.ry) ** 2;
  const inner = ((x - t.cx) / t.innerX) ** 2 + ((y - t.cy) / t.innerY) ** 2;
  return outer < 1 && inner > 1;
}

function bindEvents() {
  $('loginForm').addEventListener('submit', event => {
    event.preventDefault();
    state.playerName = $('playerName').value.trim() || 'RACER';
    $('racerLabel').textContent = state.playerName.toUpperCase();
    showScreen('game');
    draw();
  });
  $('logoutBtn').addEventListener('click', () => {
    state.running = false;
    showScreen('login');
  });
  $('startBtn').addEventListener('click', startRun);
  $('restartBtn').addEventListener('click', () => state.finished || state.running || state.paused ? startRun() : showReady());
  $('nextLevelBtn').addEventListener('click', () => { state.level = 2; state.ghost = []; state.bestTimes[2] = null; updateHud(); showReady(); });
}

function showReady() {
  state.running = false;
  state.finished = false;
  state.paused = false;
  $('overlay').classList.remove('hidden');
  $('overlayTitle').textContent = state.level === 1 ? 'Level 1: Warm-up' : 'Level 2: Shifting Circuit';
  $('overlayText').textContent = state.level === 1
    ? 'Complete the circuit. Your driving line will be recorded as an echo for the next run.'
    : 'The track shifts and the countdown is shorter. Beat your recorded echo before time runs out.';
  $('startBtn').textContent = 'START RACE →';
  $('nextLevelBtn').classList.add('hidden');
  draw();
}

function startRun() {
  state.car = { x: 450, y: 470, angle: -Math.PI / 2, speed: 0 };
  state.elapsed = 0;
  state.frames = [];
  state.checkpoints = 0;
  state.finished = false;
  state.running = true;
  state.paused = false;
  state.countdown = state.level === 2 ? 38 : 75;
  state.lastStamp = performance.now();
  $('overlay').classList.add('hidden');
  $('echoStatus').textContent = state.ghost.length ? 'ECHO ACTIVE' : 'RECORDING RUN';
  $('echoHelp').textContent = state.ghost.length ? 'A translucent car shows your previous run.' : 'This run is being recorded.';
  updateHud();
  requestAnimationFrame(loop);
}

function updateHud() {
  $('levelStat').textContent = String(state.level).padStart(2, '0');
  $('timeStat').textContent = formatTime(state.level === 2 ? state.countdown : state.elapsed);
  $('bestStat').textContent = formatTime(state.bestTimes[state.level]);
  $('checkpointStat').textContent = `${state.checkpoints} / 3`;
}

function loop(stamp) {
  if (!state.running || state.paused) return;
  const dt = Math.min((stamp - state.lastStamp) / 1000, 0.035);
  state.lastStamp = stamp;
  state.elapsed += dt;
  if (state.level === 2) state.countdown -= dt;
  const keys = state.keys;
  const car = state.car;
  const accel = keys.w || keys.arrowup;
  const brake = keys.s || keys.arrowdown;
  if (accel) car.speed = Math.min(car.speed + CONFIG.car.acceleration * dt, CONFIG.car.maxSpeed);
  else car.speed *= Math.pow(0.985, dt * 60);
  if (brake) car.speed = Math.max(car.speed - CONFIG.car.braking * dt, -CONFIG.car.reverseSpeed);
  if (keys.a || keys.arrowleft) car.angle -= CONFIG.car.steering * dt * (0.35 + Math.abs(car.speed) / 180);
  if (keys.d || keys.arrowright) car.angle += CONFIG.car.steering * dt * (0.35 + Math.abs(car.speed) / 180);
  const nx = car.x + Math.cos(car.angle) * car.speed * dt;
  const ny = car.y + Math.sin(car.angle) * car.speed * dt;
  if (onTrack(nx, ny)) { car.x = nx; car.y = ny; } else car.speed *= 0.82;
  state.frames.push({ x: car.x, y: car.y, angle: car.angle });
  updateHud(); draw();
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', event => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  state.keys[event.key.toLowerCase()] = true;
  if (event.code === 'Space' && state.running) {
    state.paused = !state.paused;
    if (!state.paused) { state.lastStamp = performance.now(); requestAnimationFrame(loop); }
  }
});
window.addEventListener('keyup', event => { state.keys[event.key.toLowerCase()] = false; });

function draw() {
  ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);
  ctx.fillStyle = '#17251f';
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  ctx.strokeStyle = '#24372c';
  ctx.lineWidth = 1;
  for (let x = 0; x < CONFIG.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CONFIG.height); ctx.stroke(); }
  for (let y = 0; y < CONFIG.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CONFIG.width, y); ctx.stroke(); }
  const t = CONFIG.track;
  ctx.fillStyle = '#303b43'; ctx.beginPath(); ctx.ellipse(t.cx, t.cy, t.rx, t.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17251f'; ctx.beginPath(); ctx.ellipse(t.cx, t.cy, t.innerX, t.innerY, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d8e0d8'; ctx.lineWidth = 4; ctx.setLineDash([15, 13]);
  ctx.beginPath(); ctx.ellipse(t.cx, t.cy, (t.rx + t.innerX) / 2, (t.ry + t.innerY) / 2, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#43e0d0'; ctx.fillRect(424, 455, 52, 7);
  ctx.fillStyle = '#dce8e0'; ctx.font = '12px Inter';
  ctx.fillText(state.level === 1 ? 'LEVEL 01 · PRACTICE CIRCUIT' : 'LEVEL 02 · SHIFTING CIRCUIT', 22, 28);
  drawCar(state.car.x, state.car.y, state.car.angle, '#ff9c50', 1);
}

function drawCar(x, y, angle, color, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha = alpha;
  ctx.fillStyle = '#080c10';
  ctx.fillRect(-13, -9, 8, 5); ctx.fillRect(7, -9, 8, 5); ctx.fillRect(-13, 5, 8, 5); ctx.fillRect(7, 5, 8, 5);
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(-17, -8, 34, 16, 5); ctx.fill();
  ctx.fillStyle = '#d9f5f2'; ctx.fillRect(3, -5, 8, 10);
  ctx.restore();
}

bindEvents();
showReady();
