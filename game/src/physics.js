// The Kestrel K-7's flight model: arcade-simple, but with the decisions that
// make flying a game — throttle discipline, banked turns, a stall, fuel that
// runs out, and landings that have to be gentle and on the strip.
import { PLANE, WORLD } from './config.js';
import { terrainHeightAt } from './terrain.js';

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Fresh plane on the home runway, nose pointing down it, engine idling.
export function freshPlane() {
  return {
    x: WORLD.runway.x,
    y: WORLD.runway.height + 2.2,
    z: WORLD.runway.zStart + 60,
    heading: 0, // 0 = along +z, down the runway
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    airborne: false,
    landed: true,
    crashed: false,
    verticalSpeed: 0,
    groundSpeed: 0,
  };
}

// One fixed step of flight. `input` is { pitch: -1..1, roll: -1..1, throttle:
// -1..1 } where pitch +1 is nose up and roll +1 banks right. Returns an event
// string: 'takeoff' | 'landed' | 'crash' | 'stall' | null.
export function stepPlane(p, input, dt, mesh, seed) {
  if (p.crashed) return null;

  // Throttle: the lever moves at a fixed rate; no fuel means no thrust.
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.9, 0, 1);
  const thrust = p.fuel > 0 ? p.throttle : 0;
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * thrust * dt);

  // Speed chases what the throttle can hold, faster when diving, slower
  // when climbing hard.
  const target = PLANE.minSpeed + thrust * (PLANE.maxSpeed - PLANE.minSpeed);
  const climbPenalty = Math.max(0, p.pitch) * 14;
  p.speed = lerp(p.speed, Math.max(PLANE.minSpeed * 0.4, target - climbPenalty), 1 - Math.exp(-dt * 0.7));

  // Bank and pitch follow the stick with a little lag, so the plane feels
  // heavy instead of twitchy. On the ground the plane cannot bank.
  const onGround = p.landed;
  const bankTarget = onGround ? 0 : clamp(input.roll, -1, 1) * PLANE.maxBank;
  const pitchTarget = clamp(input.pitch, -1, 1) * PLANE.maxPitch;
  p.roll = lerp(p.roll, bankTarget, 1 - Math.exp(-dt * 3.2));
  p.pitch = lerp(p.pitch, onGround ? 0 : pitchTarget, 1 - Math.exp(-dt * 2.6));

  // A banked turn: the heading swings in the direction of the bank, harder
  // the faster the plane flies. Banking right (positive roll) turns right:
  // heading grows from north (+z) toward east (+x).
  const turn = Math.sin(p.roll) * PLANE.turnRate * clamp(p.speed / PLANE.cruiseSpeed, 0.3, 1.6);
  p.heading = wrapAngle(p.heading + turn * dt);

  // Vertical speed: the wing lifts with speed and pitch; below flying speed
  // the plane sinks no matter what the stick says.
  const flying = p.speed > PLANE.minSpeed + 2;
  let vs = 0;
  if (flying) {
    vs = Math.sin(p.pitch) * p.speed * 0.9;
    vs += (thrust - 0.55) * 3.2;
  } else if (!onGround) {
    vs = -6 - (PLANE.minSpeed - p.speed) * 0.35;
  }
  p.verticalSpeed = vs;

  // Move.
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  p.x += fx * p.speed * dt;
  p.z += fz * p.speed * dt;
  p.y += vs * dt;
  p.groundSpeed = p.speed;

  // Stay inside the world: the sea goes on, but the map does not.
  const edge = WORLD.halfSize - 120;
  if (Math.abs(p.x) > edge || Math.abs(p.z) > edge) {
    p.heading = wrapAngle(p.heading + Math.PI);
    p.x = clamp(p.x, -edge, edge);
    p.z = clamp(p.z, -edge, edge);
  }

  // Ground contact.
  const ground = terrainHeightAt(mesh, p.x, p.z);
  const gear = 2.2;
  if (p.y <= ground + gear) {
    p.y = ground + gear;
    const onRunway = isOnRunway(p);
    const soft = Math.abs(vs) <= PLANE.safeTouchVs && p.speed < 42 && Math.abs(p.roll) < 0.25;
    if (p.airborne && !onRunway) {
      // Rough ground at speed is a crash; a gentle brush costs damage.
      if (Math.abs(vs) > 7 || p.speed > 45) {
        p.crashed = true;
        p.damage = 100;
        return 'crash';
      }
      p.damage = Math.min(100, p.damage + PLANE.damageOnHardTouch);
      if (p.damage >= 100) {
        p.crashed = true;
        return 'crash';
      }
      return 'bounce';
    }
    if (p.airborne && onRunway) {
      if (soft) {
        p.landed = true;
        p.airborne = false;
        return 'landed';
      }
      p.damage = Math.min(100, p.damage + PLANE.damageOnHardTouch);
      if (p.damage >= 100) {
        p.crashed = true;
        return 'crash';
      }
      return 'bounce';
    }
    // Rolling on the ground: a little drag, but the throttle can still build
    // speed for takeoff. Pull back once fast enough and the plane lifts off.
    if (p.landed && p.speed > 26 && p.pitch > 0.12) {
      p.y += (2 + p.pitch * 10) * dt;
      if (p.y > ground + 6) {
        p.landed = false;
        p.airborne = true;
        return 'takeoff';
      }
    }
    p.speed *= 1 - (thrust < 0.2 ? 0.35 : 0.03) * dt;
    p.landed = true;
    p.airborne = false;
  } else if (p.speed > PLANE.minSpeed && p.y > ground + 6) {
    if (p.landed && p.speed > PLANE.minSpeed + 6) {
      p.landed = false;
      p.airborne = true;
      return 'takeoff';
    }
    p.airborne = true;
    p.landed = false;
  }

  if (!flying && p.airborne && p.y > ground + 8) return 'stall';
  return null;
}

// True when the plane sits over the home runway strip.
export function isOnRunway(p) {
  const r = WORLD.runway;
  return Math.abs(p.x - r.x) <= r.width / 2 + 4 && p.z >= r.zStart - 10 && p.z <= r.zEnd + 10;
}

// True when the plane is low and slow over one of the courier strips.
export function stripBelow(p, strip, mesh) {
  const dx = p.x - strip.x;
  const dz = p.z - strip.z;
  const along = Math.abs(dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading));
  const across = Math.abs(dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading));
  const ground = terrainHeightAt(mesh, p.x, p.z);
  return along < strip.len / 2 && across < strip.width / 2 + 14 && p.y - ground < 42;
}
