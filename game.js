const $ = id => document.getElementById(id);
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
const screens = { login: $('loginScreen'), game: $('gameScreen') };
let audioContext = null;

const CONFIG = {
  width: 900, height: 560,
  track: { cx: 450, cy: 280, rx: 330, ry: 205, innerX: 220, innerY: 105 },
  car: { acceleration: 190, braking: 300, maxSpeed: 260, reverseSpeed: 70, steering: 2.4 }
};
const state = {
  playerName: 'RACER', level: 1, running: false, paused: false, finished: false,
  car: { x: 450, y: 470, angle: -Math.PI / 2, speed: 0 },
  elapsed: 0, lastStamp: 0, frames: [], ghost: [], checkpoints: 0,
  bestTimes: { 1: null, 2: null }, keys: {}, countdown: 0,
  storageKey: 'time-trial-echo-v1', lapTimes: [], lastCheckpoint: -1, offTrack: false, levelUnlocked: 1,
  boost: 100, boostActive: false, soundEnabled: false, gateHitAt: -10,
  particles: [], skidMarks: [], stageShift: 0, warning: '', carColor: '#ff9c50', difficulty: 'pro', medals: { 1: '', 2: '' }, distance: 0, rafId: 0, startLights: 0
};

function loadProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(state.storageKey) || '{}');
    state.playerName = profile.playerName || state.playerName;
    state.bestTimes = { ...state.bestTimes, ...(profile.bestTimes || {}) };
    state.ghost = Array.isArray(profile.ghost) ? profile.ghost : [];
    state.levelUnlocked = Math.max(1, Math.min(2, Number(profile.levelUnlocked) || 1));
    state.medals = { ...state.medals, ...(profile.medals || {}) };
    if (['#ff9c50', '#43e0d0', '#b88cff', '#ff5c7a'].includes(profile.carColor)) state.carColor = profile.carColor;
    if (['rookie', 'pro', 'legend'].includes(profile.difficulty)) state.difficulty = profile.difficulty;
    $('playerName').value = state.playerName;
    $('carColor').value = state.carColor;
    $('difficulty').value = state.difficulty;
  } catch { /* A damaged or blocked save should never prevent a race. */ }
}

function saveProfile() {
  try {
    localStorage.setItem(state.storageKey, JSON.stringify({ playerName: state.playerName, bestTimes: state.bestTimes, ghost: state.ghost, levelUnlocked: state.levelUnlocked, carColor: state.carColor, difficulty: state.difficulty, medals: state.medals }));
  } catch { $('echoHelp').textContent = 'Browser storage is unavailable; this session will not be saved.'; }
}

function playTone(frequency, duration = 0.12, type = 'sine') {
  if (!state.soundEnabled) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.045, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch { state.soundEnabled = false; }
}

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
    saveProfile();
    $('racerLabel').textContent = state.playerName.toUpperCase();
    showScreen('game');
    showReady();
    draw();
  });
  $('carColor').addEventListener('change', event => { state.carColor = event.target.value; saveProfile(); draw(); });
  $('difficulty').addEventListener('change', event => { state.difficulty = event.target.value; saveProfile(); });
  $('logoutBtn').addEventListener('click', () => {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = 0;
    state.running = false;
    showScreen('login');
  });
  $('startBtn').addEventListener('click', () => state.paused ? resumeRun() : startRun());
  $('pauseBtn').addEventListener('click', togglePause);
  $('soundBtn').addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    $('soundBtn').textContent = state.soundEnabled ? '♫ SOUND ON' : '♪ SOUND OFF';
    $('soundBtn').setAttribute('aria-pressed', String(state.soundEnabled));
    playTone(660);
  });
  document.querySelectorAll('[data-drive]').forEach(button => {
    const key = button.dataset.drive;
    const press = event => { event.preventDefault(); state.keys[key] = true; button.classList.add('pressed'); };
    const release = event => { event.preventDefault(); state.keys[key] = false; button.classList.remove('pressed'); };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('pointerleave', event => { if (event.buttons === 0) release(event); });
  });
  $('restartBtn').addEventListener('click', () => state.finished || state.running || state.paused ? startRun() : showReady());
  $('nextLevelBtn').addEventListener('click', () => { state.level = 2; state.levelUnlocked = 2; saveProfile(); updateHud(); showReady(); });
  $('shareBtn').addEventListener('click', async () => {
    const result = `Time Trial Echo · Level ${state.level} · ${formatTime(state.elapsed)} · ${state.medals[state.level]} medal`;
    try {
      await navigator.clipboard.writeText(result);
      $('shareBtn').textContent = 'RESULT COPIED';
    } catch {
      $('shareBtn').textContent = 'COPY UNAVAILABLE';
    }
  });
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
  $('shareBtn').classList.add('hidden');
  draw();
}

function startRun() {
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = 0;
  state.car = { x: 450, y: 470, angle: -Math.PI / 2, speed: 0 };
  state.elapsed = 0;
  state.frames = [];
  state.distance = 0;
  state.boost = 100;
  state.boostActive = false;
  state.keys = {};
  state.skidMarks = [];
  state.particles = [];
  state.gateHitAt = -10;
  state.warning = '';
  state.checkpoints = 0;
  state.lastCheckpoint = -1;
  state.lapTimes = [];
  state.finished = false;
  state.running = true;
  state.paused = false;
  const baseTime = state.difficulty === 'rookie' ? 105 : state.difficulty === 'legend' ? 52 : 75;
  state.countdown = state.level === 2 ? Math.round(baseTime * 0.66) : baseTime;
  state.lastStamp = performance.now();
  state.startLights = 3.2;
  $('overlay').classList.add('hidden');
  $('echoStatus').textContent = state.ghost.length ? 'ECHO ACTIVE' : 'RECORDING RUN';
  $('echoHelp').textContent = state.ghost.length ? 'A translucent car shows your previous run.' : 'This run is being recorded.';
  updateHud();
  scheduleLoop();
}

function togglePause() {
  if (!state.running && !state.paused) return;
  if (state.paused) return resumeRun();
  state.paused = true;
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = 0;
  $('overlayTitle').textContent = 'RACE PAUSED';
  $('overlayText').textContent = 'Take a breath. Your timer and echo will wait here.';
  $('startBtn').textContent = 'RESUME RACE →';
  $('overlay').classList.remove('hidden');
  $('pauseBtn').textContent = '▶ RESUME';
}

function resumeRun() {
  state.paused = false;
  $('overlay').classList.add('hidden');
  $('pauseBtn').textContent = 'Ⅱ PAUSE';
  state.lastStamp = performance.now();
  scheduleLoop();
}

function scheduleLoop() { state.rafId = requestAnimationFrame(loop); }

function updateHud() {
  $('levelStat').textContent = String(state.level).padStart(2, '0');
  $('timeStat').textContent = formatTime(state.level === 2 ? state.countdown : state.elapsed);
  $('bestStat').textContent = formatTime(state.bestTimes[state.level]);
  $('checkpointStat').textContent = `${state.checkpoints} / 3`;
  $('recordStat').textContent = formatTime(state.bestTimes[state.level]);
  $('speedStat').textContent = `${Math.round(Math.abs(state.car.speed) * 0.72)} km/h`;
  $('boostStat').textContent = `${Math.round(state.boost)}%`;
  const echoFrame = state.ghost[Math.min(Math.floor(state.elapsed * 60), state.ghost.length - 1)];
  $('echoGapStat').textContent = echoFrame ? `${(Math.hypot(state.car.x - echoFrame.x, state.car.y - echoFrame.y) * 0.25).toFixed(1)} m` : 'NO ECHO';
  $('medalStat').textContent = state.medals[state.level] || '—';
  $('distanceStat').textContent = `${Math.floor(state.distance)} m`;
  const finishApproach = state.checkpoints === 3 && Math.hypot(state.car.x - 450, state.car.y - 470) < 90 ? 0.8 : 0;
  const progress = state.finished && state.bestTimes[state.level] != null ? 100 : Math.min(100, Math.round((state.checkpoints + finishApproach) / 4 * 100));
  $('routeProgress').value = progress / 25;
  $('routePercent').textContent = `${progress}%`;
}

function loop(stamp) {
  state.rafId = 0;
  if (!state.running || state.paused) return;
  const dt = Math.min((stamp - state.lastStamp) / 1000, 0.035);
  state.lastStamp = stamp;
  if (state.startLights > 0) {
    state.startLights = Math.max(0, state.startLights - dt);
    draw();
    if (state.startLights === 0) state.lastStamp = stamp;
    scheduleLoop();
    return;
  }
  state.elapsed += dt;
  if (state.level === 2) state.countdown -= dt;
  const keys = state.keys;
  const car = state.car;
  const paceFactor = state.difficulty === 'rookie' ? 0.82 : state.difficulty === 'legend' ? 1.25 : 1;
  const accel = keys.w || keys.arrowup;
  const brake = keys.s || keys.arrowdown;
  if (accel) car.speed = Math.min(car.speed + CONFIG.car.acceleration * dt, CONFIG.car.maxSpeed);
  else car.speed *= Math.pow(0.985, dt * 60);
  if (brake) car.speed = Math.max(car.speed - CONFIG.car.braking * dt, -CONFIG.car.reverseSpeed);
  const usingBoost = keys.shift && state.boost > 0 && car.speed > 20;
  state.boostActive = usingBoost;
  if (usingBoost) {
    car.speed = Math.min(car.speed + 300 * dt, CONFIG.car.maxSpeed * 1.35);
    state.boost = Math.max(0, state.boost - 32 * dt);
  } else state.boost = Math.min(100, state.boost + 11 * dt);
  if (keys.a || keys.arrowleft) car.angle -= CONFIG.car.steering * dt * (0.35 + Math.abs(car.speed) / 180);
  if (keys.d || keys.arrowright) car.angle += CONFIG.car.steering * dt * (0.35 + Math.abs(car.speed) / 180);
  const previousX = car.x;
  const previousY = car.y;
  const nx = car.x + Math.cos(car.angle) * car.speed * dt;
  const ny = car.y + Math.sin(car.angle) * car.speed * dt;
  if (onTrack(nx, ny)) { car.x = nx; car.y = ny; } else car.speed *= 0.82;
  state.stageShift += dt * paceFactor;
  if (state.level === 2) {
    const gateX = 450 + Math.sin(state.stageShift * 1.2) * 65;
    if (Math.abs(car.x - gateX) < 18 && car.y > 215 && car.y < 340 && state.elapsed - state.gateHitAt > 0.7) {
      state.gateHitAt = state.elapsed;
      car.speed *= state.difficulty === 'rookie' ? 0.72 : state.difficulty === 'legend' ? 0.48 : 0.58;
      state.warning = 'GATE HIT · HOLD YOUR LINE';
      state.particles.push({ x: car.x, y: car.y, life: 0.35, color: '#ff9c50' });
      playTone(115, 0.18, 'sawtooth');
    }
  }
  if (state.startLights > 0) {
    const lit = Math.ceil(state.startLights);
    ctx.fillStyle = '#081019dd'; ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '800 22px Inter'; ctx.fillText('GET READY', CONFIG.width / 2, 210);
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath(); ctx.arc(CONFIG.width / 2 + (index - 1) * 58, 275, 20, 0, Math.PI * 2);
      ctx.fillStyle = index >= 3 - lit ? '#ff9c50' : '#42505c'; ctx.fill();
    }
    ctx.fillStyle = '#43e0d0'; ctx.font = '900 48px "Barlow Condensed"'; ctx.fillText(lit === 0 ? 'GO!' : String(lit), CONFIG.width / 2, 365);
    ctx.textAlign = 'start';
  }
  if (Math.abs(car.speed) > 120 && (keys.a || keys.d || keys.arrowleft || keys.arrowright)) {
    state.skidMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
    if (state.skidMarks.length > 160) state.skidMarks.shift();
  }
  state.skidMarks.forEach(mark => { mark.life -= dt * 0.08; });
  state.skidMarks = state.skidMarks.filter(mark => mark.life > 0);
  state.particles.forEach(p => { p.life -= dt; });
  state.particles = state.particles.filter(p => p.life > 0);
  trackCheckpoint(previousX, previousY, car.x, car.y);
  state.distance += Math.hypot(car.x - previousX, car.y - previousY) * 0.25;
  state.frames.push({ x: car.x, y: car.y, angle: car.angle });
  updateHud(); draw();
  if (state.checkpoints === 3 && Math.hypot(car.x - 450, car.y - 470) < 44 && state.elapsed > 12) { endRun(true); return; }
  if (state.level === 1 && state.elapsed >= state.countdown || state.level === 2 && state.countdown <= 0) { endRun(false); return; }
  scheduleLoop();
}

function trackCheckpoint(x1, y1, x2, y2) {
  const gates = [{ x: 165, y: 280 }, { x: 450, y: 75 }, { x: 735, y: 280 }];
  const gate = gates[state.checkpoints];
  if (gate && distanceToSegment(gate.x, gate.y, x1, y1, x2, y2) < 34) {
    state.checkpoints += 1;
    playTone(420 + state.checkpoints * 130, 0.09);
  }
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const amount = lengthSq ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq)) : 0;
  return Math.hypot(px - (x1 + amount * dx), py - (y1 + amount * dy));
}

function endRun(won) {
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = 0;
  state.running = false;
  state.finished = true;
  if (won) {
    if (state.bestTimes[state.level] == null || state.elapsed < state.bestTimes[state.level]) state.bestTimes[state.level] = state.elapsed;
    state.ghost = state.frames.slice();
    const goldAt = state.level === 1 ? 35 : 27;
    const silverAt = state.level === 1 ? 48 : 34;
    const medal = state.elapsed <= goldAt ? 'GOLD' : state.elapsed <= silverAt ? 'SILVER' : 'BRONZE';
    const medalRank = { BRONZE: 1, SILVER: 2, GOLD: 3 };
    if (!state.medals[state.level] || medalRank[medal] > medalRank[state.medals[state.level]]) state.medals[state.level] = medal;
    if (state.level === 1) state.levelUnlocked = 2;
    playTone(760, 0.25);
    saveProfile();
    $('echoStatus').textContent = 'ECHO RECORDED';
    $('echoHelp').textContent = 'Your latest successful run is now your ghost.';
    $('overlayTitle').textContent = 'TRACK COMPLETE!';
    $('overlayText').textContent = `${medal} MEDAL · ${formatTime(state.elapsed)}. Restart to race against your echo.`;
    $('startBtn').textContent = 'RACE THE ECHO →';
    $('nextLevelBtn').classList.toggle('hidden', state.level !== 1);
    $('shareBtn').classList.remove('hidden');
  } else {
    $('overlayTitle').textContent = 'TIME EXPIRED';
    $('overlayText').textContent = 'You ran out of time. Restart and try a cleaner racing line.';
    $('startBtn').textContent = 'TRY AGAIN →';
  }
  $('overlay').classList.remove('hidden');
  updateHud();
}

window.addEventListener('keydown', event => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  state.keys[event.key.toLowerCase()] = true;
  if ((event.code === 'Space' || event.key.toLowerCase() === 'p') && !event.repeat) togglePause();
});
window.addEventListener('keyup', event => { state.keys[event.key.toLowerCase()] = false; });
window.addEventListener('blur', () => {
  state.keys = {};
  document.querySelectorAll('.touch-controls button').forEach(button => button.classList.remove('pressed'));
  if (state.running && !state.paused) togglePause();
});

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
  state.skidMarks.forEach(mark => {
    ctx.save(); ctx.translate(mark.x, mark.y); ctx.rotate(mark.angle);
    ctx.globalAlpha = Math.min(0.26, mark.life); ctx.fillStyle = '#090d13';
    ctx.fillRect(-11, -6, 4, 3); ctx.fillRect(-11, 3, 4, 3); ctx.restore();
  });
  [[165, 280], [450, 75], [735, 280]].forEach(([x, y], index) => {
    ctx.fillStyle = index < state.checkpoints ? '#43e0d0' : '#ff9c50';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
  });
  if (state.ghost.length) {
    const frame = state.ghost[Math.min(Math.floor(state.elapsed * 60), state.ghost.length - 1)];
    if (frame) drawCar(frame.x, frame.y, frame.angle, '#43e0d0', 0.38);
  }
  if (state.level === 2) {
    const gateX = 450 + Math.sin(state.stageShift * 1.2) * 65;
    ctx.fillStyle = '#ff9c50'; ctx.globalAlpha = 0.7; ctx.fillRect(gateX - 8, 215, 16, 125); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.font = '10px Inter'; ctx.fillText('SHIFT GATE', gateX + 15, 210);
  }
  state.particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 10 * (1 - p.life), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  });
  if (state.warning && state.elapsed - state.gateHitAt < 0.75) {
    ctx.fillStyle = '#ffb36c'; ctx.font = 'bold 12px Inter'; ctx.fillText(state.warning, 22, 50);
  }
  ctx.fillStyle = '#dce8e0'; ctx.font = '12px Inter';
  ctx.fillText(state.level === 1 ? 'LEVEL 01 · PRACTICE CIRCUIT' : 'LEVEL 02 · SHIFTING CIRCUIT', 22, 28);
  if (state.boostActive) drawBoostFlame();
  drawCar(state.car.x, state.car.y, state.car.angle, state.carColor, 1);
}

function drawBoostFlame() {
  ctx.save(); ctx.translate(state.car.x, state.car.y); ctx.rotate(state.car.angle);
  const flicker = 13 + Math.sin(performance.now() / 36) * 5;
  ctx.globalAlpha = 0.85; ctx.fillStyle = '#43e0d0';
  ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-14 - flicker, 0); ctx.lineTo(-14, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffcf70';
  ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(-14 - flicker * 0.58, 0); ctx.lineTo(-14, 2); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawCar(x, y, angle, color, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha = alpha;
  ctx.fillStyle = '#080c10';
  ctx.fillRect(-13, -9, 8, 5); ctx.fillRect(7, -9, 8, 5); ctx.fillRect(-13, 5, 8, 5); ctx.fillRect(7, 5, 8, 5);
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(-17, -8, 34, 16, 5); ctx.fill();
  ctx.fillStyle = '#d9f5f2'; ctx.fillRect(3, -5, 8, 10);
  ctx.restore();
}

loadProfile();
bindEvents();
showReady();
