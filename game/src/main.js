// Skycourier: Island Hopper — the game itself. Owns the canvas, the loop, the
// screens (title, flying, paused, crashed, complete) and the wiring between
// input, physics, missions, sound and the renderer.
import { VIEW, MISSIONS } from './config.js';
import { mulberry32 } from './noise.js';
import { buildTerrain } from './terrain.js';
import { freshPlane, stepPlane, clamp } from './physics.js';
import { freshMission, stepMission, objectiveText, nextTarget } from './missions.js';
import { freshCamera, updateCamera, renderFrame, makeClouds, makeWhitecaps, project } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const audio = createAudio();
const input = createInput(canvas);

const game = {
  seed: 7,
  plane: freshPlane(),
  mesh: buildTerrain(7),
  cam: freshCamera(),
  clouds: makeClouds(7),
  whitecaps: makeWhitecaps(7),
  mission: freshMission('rings'),
  screen: 'title',
  view: {
    showHud: true,
    objective: '',
    timer: '00:00',
    score: 0,
    message: '',
    messageT: 0,
    warning: '',
    targetArrow: null,
    t: 0,
  },
  best: { rings: null, courier: null, landing: null },
  newMission(id) {
    return freshMission(id);
  },
  reset(seed) {
    this.seed = seed;
    this.plane = freshPlane();
    this.mesh = buildTerrain(seed);
    this.clouds = makeClouds(seed);
    this.whitecaps = makeWhitecaps(seed);
    this.cam = freshCamera();
    this.cam.x = this.plane.x;
    this.cam.y = this.plane.y + 4;
    this.cam.z = this.plane.z - 17;
  },
};

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function startMission(id) {
  game.mission = freshMission(id);
  game.plane = freshPlane();
  game.cam = freshCamera();
  game.cam.x = game.plane.x;
  game.cam.y = game.plane.y + 4;
  game.cam.z = game.plane.z - 17;
  game.screen = 'play';
  audio.start();
}

function targetArrow() {
  const target = nextTarget(game.mission, game.plane);
  if (!target || game.mission.done) return null;
  const p = project(game.cam, target.x, target.y, target.z);
  if (p && p.x > 60 && p.x < VIEW.width - 60 && p.y > 60 && p.y < VIEW.height - 120) {
    return null; // On screen already: the ring itself is the guide.
  }
  // Clamp the arrow to the screen edge, pointing at the target.
  let x = p ? p.x : VIEW.width / 2;
  let y = p ? p.y : 90;
  if (!p) {
    // Behind the camera: point at the edge in the turn direction.
    const dx = target.x - game.plane.x;
    const dz = target.z - game.plane.z;
    const want = Math.atan2(dx, dz);
    let err = want - game.plane.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    x = err > 0 ? VIEW.width - 40 : 40;
    y = 90;
  }
  x = clamp(x, 40, VIEW.width - 40);
  y = clamp(y, 150, VIEW.height - 140); // clear of the top-left flight panel
  return { x, y, label: target.label };
}

function refreshView(t) {
  const v = game.view;
  const m = game.mission;
  const p = game.plane;
  v.t = t;
  v.objective = objectiveText(m);
  v.timer = formatTime(m.elapsed);
  v.score = m.score;
  v.message = m.message;
  v.messageT = m.messageT;
  v.warning = '';
  if (p.fuel < 20 && p.fuel > 0) v.warning = 'LOW FUEL';
  else if (p.fuel <= 0) v.warning = 'FUEL EMPTY';
  else if (p.airborne && p.speed < 24) v.warning = 'STALL — NOSE DOWN, THROTTLE UP';
  else if (p.airborne && p.y < 40 && Math.abs(p.verticalSpeed) > 6) v.warning = 'PULL UP';
  v.targetArrow = game.screen === 'play' ? targetArrow() : null;
}

function drawTitle(t) {
  renderFrame(ctx, game, t);
  ctx.fillStyle = 'rgba(8,28,46,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '800 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('SKYCOURIER', VIEW.width / 2, 150);
  ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffc93c';
  ctx.fillText('— ISLAND HOPPER —', VIEW.width / 2, 190);
  ctx.font = '400 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#d6e8f5';
  ctx.fillText('Fly the Kestrel K-7 around a sunny archipelago. Rings, parcels, landings —', VIEW.width / 2, 232);
  ctx.fillText('mind the fuel, mind the throttle, and grease every touchdown.', VIEW.width / 2, 256);

  const cards = [
    { key: '1', title: 'RING RUN', blurb: 'Thread all 8 sky rings in order', best: game.best.rings },
    { key: '2', title: 'ISLAND COURIER', blurb: 'Parcels to 3 island strips, then land home', best: game.best.courier },
    { key: '3', title: 'SUNSET LANDING', blurb: 'Take off, fly the circuit, land on runway 36', best: game.best.landing },
  ];
  cards.forEach((c, i) => {
    const x = 220 + i * 280;
    const y = 310;
    ctx.fillStyle = 'rgba(8,28,46,0.62)';
    ctx.beginPath();
    ctx.roundRect(x, y, 250, 132, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(234,246,255,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffc93c';
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`[${c.key}] ${c.title}`, x + 125, y + 40);
    ctx.fillStyle = '#d6e8f5';
    ctx.font = '400 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(c.blurb, x + 125, y + 70);
    ctx.fillStyle = '#9fc6e2';
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(c.best === null ? 'Not flown yet' : `Best score ${c.best}`, x + 125, y + 102);
  });

  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('W/S or ↑/↓ pitch · A/D or ←/→ bank · Shift/Ctrl throttle · mouse steers, wheel throttles', VIEW.width / 2, 500);
  ctx.fillText('P pause · R restart · M mute · 1/2/3 pick a mission', VIEW.width / 2, 526);
  ctx.fillStyle = '#9fc6e2';
  ctx.font = '400 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Press 1, 2 or 3 — or click a card — to fly.', VIEW.width / 2, 566);
}

function drawEnd(t, crashed) {
  renderFrame(ctx, game, t);
  ctx.fillStyle = crashed ? 'rgba(60,10,8,0.5)' : 'rgba(8,40,28,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = crashed ? '#ff8a75' : '#7ee787';
  ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(crashed ? 'CRASHED' : 'MISSION COMPLETE', VIEW.width / 2, 260);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
  const m = game.mission;
  const title = MISSIONS[m.id].title;
  ctx.fillText(`${title} — score ${m.score} · time ${formatTime(m.elapsed)}`, VIEW.width / 2, 310);
  if (!crashed && m.done) {
    ctx.fillStyle = '#ffc93c';
    ctx.font = '400 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('A fine sortie. Press R to fly it again, or 1/2/3 for another mission.', VIEW.width / 2, 350);
  } else {
    ctx.fillStyle = '#d6e8f5';
    ctx.font = '400 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('The Kestrel is being patched up. Press R to try again.', VIEW.width / 2, 350);
  }
}

let last = performance.now();
let warnBeepAt = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (game.screen === 'title') {
    if (input.pressed('1')) startMission('rings');
    else if (input.pressed('2')) startMission('courier');
    else if (input.pressed('3')) startMission('landing');
    // Slow scenic drift behind the menu.
    game.plane.heading += dt * 0.05;
    game.plane.y = 140 + Math.sin(t * 0.1) * 6;
    updateCamera(game.cam, game.plane, dt);
    refreshView(t);
    drawTitle(t);
    requestAnimationFrame(frame);
    return;
  }

  if (input.pressed('p')) {
    game.screen = game.screen === 'pause' ? 'play' : 'pause';
  }
  if (input.pressed('m')) audio.toggleMute();
  if (input.pressed('r')) {
    startMission(game.mission.id);
  }
  if (input.pressed('1')) startMission('rings');
  if (input.pressed('2')) startMission('courier');
  if (input.pressed('3')) startMission('landing');

  if (game.screen === 'pause') {
    refreshView(t);
    renderFrame(ctx, game, t);
    ctx.fillStyle = 'rgba(8,28,46,0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf6ff';
    ctx.font = '800 48px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '400 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · M to mute', VIEW.width / 2, VIEW.height / 2 + 40);
    requestAnimationFrame(frame);
    return;
  }

  if (game.screen === 'play') {
    const controls = input.read(game.plane.throttle);
    const event = stepPlane(game.plane, controls, dt, game.mesh, game.seed);
    const cues = stepMission(game.mission, game.plane, event, dt, game.mesh);
    for (const cue of cues) {
      if (cue === 'ring') audio.ring();
      else if (cue === 'deliver') audio.deliver();
      else if (cue === 'touchdown') audio.touchdown();
      else if (cue === 'crash') audio.crash();
    }
    audio.update(game.plane.throttle, game.plane.speed, game.plane.airborne);
    updateCamera(game.cam, game.plane, dt);
    refreshView(t);
    if (game.view.warning && now - warnBeepAt > 900) {
      warnBeepAt = now;
      audio.warn();
    }
    if (game.mission.done) {
      const best = game.best[game.mission.id];
      if (best === null || game.mission.score > best) game.best[game.mission.id] = game.mission.score;
      game.screen = game.plane.crashed ? 'crashed' : 'complete';
    }
    renderFrame(ctx, game, t);
  } else {
    // Crashed / complete: hold the last frame behind the end card.
    renderFrame(ctx, game, t);
    drawEnd(t, game.screen === 'crashed');
  }
  requestAnimationFrame(frame);
}

// Click a mission card on the title screen.
canvas.addEventListener('click', (e) => {
  if (game.screen !== 'title') return;
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW.height;
  const ids = ['rings', 'courier', 'landing'];
  ids.forEach((id, i) => {
    const cx = 220 + i * 280;
    if (x >= cx && x <= cx + 250 && y >= 310 && y <= 442) startMission(id);
  });
  audio.start();
});

// Screenshot mode: ?shot=cover|rings|landing|title stages a deterministic
// scene and draws one frame, so a headless browser captures the real game.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || 7);
  game.reset(seed);
  stageShot(shot, game);
  refreshView(1.5);
  if (game.screen === 'title') drawTitle(1.5);
  else renderFrame(ctx, game, 1.5);
} else {
  // A gentle orbit behind the menu so the title screen already shows the
  // islands, the sea and the runway.
  game.plane.x = 700;
  game.plane.z = -400;
  game.plane.y = 170;
  game.plane.heading = 2.4;
  updateCamera(game.cam, game.plane, 1);
  requestAnimationFrame(frame);
}
