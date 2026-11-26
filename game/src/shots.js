// Screenshot scenes: ?shot=cover|rings|landing|title&seed=N. Each scene plays
// the real game forward from a fresh world for a fixed number of steps, flown
// by a small autopilot that steers at the next objective and holds altitude,
// so the frame is what a short real flight looks like — and the same seed
// always gives the same frame. No screenshot is drawn by hand.
import { VIEW } from './config.js';
import { stepPlane } from './physics.js';
import { stepMission, nextTarget } from './missions.js';

const STEP = 1 / 60;
const SHOTS = {
  // Cover: closing on ring 1 at its own altitude, the gold ring ahead.
  cover: { mission: 'rings', seconds: 24, seed: 7 },
  // Rings: the moment the plane threads a ring.
  rings: { mission: 'rings', seconds: 47, seed: 7 },
  // Landing: short final over the runway, gear down, HUD lit.
  landing: { mission: 'landing', seconds: 14, seed: 11 },
  // Title: the menu over a slow scenic orbit of the home island.
  title: { mission: 'rings', seconds: 8, seed: 3 },
};

// The last turn direction the autopilot chose. When the target sits almost
// exactly behind the plane the shortest turn is ambiguous and flips every
// step, averaging to no turn at all — so past ~150° of error the autopilot
// holds its last direction until the error shrinks again.
let lastRollSign = 1;

// Steer at the next objective: bank toward the bearing, hold altitude, keep
// the throttle at cruise. Aim at a point past the target, not at the target
// itself: chasing the point makes the plane orbit it forever, while aiming
// past it holds a straight approach line through it. Slow down when close so
// the turn stays tight.
export function autopilot(plane, target, dt) {
  const dx = target.x - plane.x;
  const dy = target.y - plane.y;
  const dz = target.z - plane.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const lead = 160;
  const ax = target.x + (dx / Math.max(1, dist)) * lead;
  const az = target.z + (dz / Math.max(1, dist)) * lead;
  const wantHeading = Math.atan2(ax - plane.x, az - plane.z);
  let err = wantHeading - plane.heading;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  let roll;
  if (Math.abs(err) > 2.6) {
    roll = lastRollSign;
  } else {
    roll = Math.max(-1, Math.min(1, err * 1.6));
    if (roll !== 0) lastRollSign = Math.sign(roll);
  }
  const altErr = target.y - plane.y;
  const pitch = Math.max(-0.5, Math.min(0.5, altErr * 0.02));
  const wantSpeed = dist < 150 ? 36 : 46;
  const throttle = plane.speed < wantSpeed - 3 ? 1 : plane.speed > wantSpeed + 3 ? -1 : 0;
  return { pitch, roll, throttle };
}

function playForward(game, seconds, targetFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const target = targetFn(game);
    const input = target ? autopilot(game.plane, target, STEP) : { pitch: 0, roll: 0, throttle: 0.4 };
    const event = stepPlane(game.plane, input, STEP, game.mesh, game.seed);
    stepMission(game.mission, game.plane, event, STEP, game.mesh);
    game.cam.x = game.plane.x - Math.sin(game.plane.heading) * 17;
    game.cam.z = game.plane.z - Math.cos(game.plane.heading) * 17;
    game.cam.y = game.plane.y + 4.2;
    game.cam.heading = game.plane.heading;
    game.cam.pitch = game.plane.pitch * 0.85;
    game.cam.roll = game.plane.roll * 0.7;
    if (game.mission.done || game.plane.crashed) break;
  }
}

// Put `game` into the named scene and return which screen to draw over it.
export function stageShot(name, game) {
  const shot = SHOTS[name] || SHOTS.cover;
  game.reset(shot.seed);
  game.mission = game.newMission(shot.mission);
  game.view.showHud = true;
  if (name === 'title') {
    game.screen = 'title';
    // A gentle straight climb-out toward the far island, so the menu sits
    // over a level horizon, the sea and the runway behind the plane.
    playForward(game, shot.seconds, () => ({ x: 0, y: 130, z: 2500 }));
    game.screen = 'title';
    game.view.showHud = false;
    return;
  }
  if (name === 'landing') {
    // Start already airborne over the sea north of the strip, on final for
    // runway 36, so the scene ends with the runway filling the view ahead.
    game.plane.y = 70;
    game.plane.z = 250;
    game.plane.x = 60;
    game.plane.heading = 0;
    game.plane.speed = 44;
    game.plane.throttle = 0.45;
    game.plane.airborne = true;
    game.plane.landed = false;
    game.mission.tookOff = true;
    game.mission.waypointsDone = 2;
    playForward(game, shot.seconds, () => ({ x: 0, y: 35, z: 1000 }));
    game.screen = 'play';
    return;
  }
  game.screen = 'play';
  playForward(game, shot.seconds, (g) => nextTarget(g.mission, g.plane));
}

export function shotNames() {
  return Object.keys(SHOTS);
}

export function viewSize() {
  return VIEW;
}
