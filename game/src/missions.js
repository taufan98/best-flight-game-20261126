// The three missions: what counts as progress, what it is worth, and when the
// sortie is done. The flight model reports landings and crashes; this module
// watches the rings, the strips and the runway and keeps the score.
import { RINGS, STRIPS, MISSIONS, WORLD } from './config.js';
import { isOnRunway, stripBelow } from './physics.js';

export function freshMission(id) {
  return {
    id,
    ringIndex: 0,
    ringsDone: 0,
    nextStrip: STRIPS[0],
    stripsDone: 0,
    waypointsDone: 0,
    tookOff: false,
    score: 0,
    startTime: 0,
    elapsed: 0,
    done: false,
    failed: false,
    message: '',
    messageT: 0,
  };
}

function say(mission, text, seconds = 2.4) {
  mission.message = text;
  mission.messageT = seconds;
}

// Distance from the plane to a ring centre.
function ringDistance(p, ring) {
  const dx = p.x - ring.x;
  const dy = p.y - ring.y;
  const dz = p.z - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// One tick of mission logic. `events` carries what the flight model reported
// this step ('takeoff' | 'landed' | 'crash' | 'bounce' | 'stall' | null).
// Returns sound cues to play: a list of 'ring' | 'deliver' | 'touchdown' |
// 'crash' | 'complete'.
export function stepMission(mission, p, events, dt, mesh) {
  const cues = [];
  mission.elapsed += dt;
  if (mission.messageT > 0) mission.messageT -= dt;

  if (events === 'crash') {
    mission.failed = true;
    mission.done = true;
    cues.push('crash');
    return cues;
  }
  if (events === 'takeoff' && !mission.tookOff) {
    mission.tookOff = true;
    say(mission, 'AIRBORNE — GEAR UP, HAVE FUN');
  }

  if (mission.id === 'rings') {
    const ring = RINGS[mission.ringIndex];
    if (ring && ringDistance(p, ring) < ring.r) {
      mission.ringIndex += 1;
      mission.ringsDone += 1;
      mission.score += 100;
      cues.push('ring');
      if (mission.ringIndex >= RINGS.length) {
        mission.done = true;
        const bonus = Math.max(0, Math.round((MISSIONS.rings.par - mission.elapsed) * 2));
        mission.score += bonus;
        say(mission, `ALL 8 RINGS — TIME BONUS +${bonus}`, 4);
        cues.push('complete');
      } else {
        say(mission, `RING ${mission.ringIndex} / 8 — +100`);
      }
    }
  } else if (mission.id === 'courier') {
    const strip = mission.nextStrip;
    if (strip && stripBelow(p, strip, mesh)) {
      mission.stripsDone += 1;
      mission.score += 150;
      cues.push('deliver');
      if (mission.stripsDone >= STRIPS.length) {
        mission.nextStrip = null;
        say(mission, 'ALL PARCELS DELIVERED — LAND BACK HOME', 4);
      } else {
        mission.nextStrip = STRIPS[mission.stripsDone];
        say(mission, `PARCEL DELIVERED — +150 · NEXT: ${mission.nextStrip.name}`);
      }
    }
    if (mission.stripsDone >= STRIPS.length && events === 'landed' && isOnRunway(p)) {
      mission.done = true;
      const bonus = Math.max(0, Math.round((MISSIONS.courier.par - mission.elapsed) * 2));
      mission.score += bonus + 200;
      say(mission, `COURIER COMPLETE — LANDING BONUS +${bonus + 200}`, 4);
      cues.push('complete');
    }
  } else if (mission.id === 'landing') {
    // Two beacons mark the circuit: climb out, turn, come back down the
    // runway. They are the same sky rings, reused as waypoints.
    const beacons = [RINGS[1], RINGS[6]];
    const beacon = beacons[mission.waypointsDone];
    if (beacon && mission.tookOff && ringDistance(p, beacon) < beacon.r + 30) {
      mission.waypointsDone += 1;
      mission.score += 75;
      cues.push('ring');
      say(mission, mission.waypointsDone >= 2 ? 'CIRCUIT DONE — LAND ON RUNWAY 36' : 'WAYPOINT 1/2 — KEEP CLIMBING');
    }
    if (events === 'landed' && isOnRunway(p) && mission.tookOff) {
      mission.done = true;
      const softness = Math.max(0, Math.round((4.5 - Math.abs(p.verticalSpeed)) * 60));
      const centre = Math.max(0, Math.round((1 - Math.abs(p.x) / 17) * 100));
      const bonus = softness + centre;
      mission.score += 200 + bonus;
      say(mission, `GREASED IT — TOUCHDOWN +${200 + bonus} (SOFT ${softness} · CENTRE ${centre})`, 4);
      cues.push('touchdown');
      cues.push('complete');
    }
    if (events === 'landed' && isOnRunway(p) && !mission.tookOff) {
      say(mission, 'THROTTLE UP AND TAKE OFF — THEN FLY THE CIRCUIT');
    }
  }

  if (p.fuel <= 0 && !mission.done) say(mission, 'FUEL EMPTY — GLIDING, FIND THE RUNWAY', 1.2);
  return cues;
}

// The one-line objective the HUD shows under the plane.
export function objectiveText(mission) {
  if (mission.done) return mission.failed ? 'SORTIE FAILED' : 'MISSION COMPLETE — PRESS R TO FLY AGAIN';
  if (mission.id === 'rings') return `RING ${Math.min(mission.ringIndex + 1, 8)} / 8 — FLY THROUGH THE GOLD RING`;
  if (mission.id === 'courier') {
    if (mission.stripsDone >= STRIPS.length) return 'PARCELS DONE — LAND ON RUNWAY 36';
    return `DELIVER TO ${mission.nextStrip.name.toUpperCase()} — FLY LOW OVER THE STRIP`;
  }
  if (!mission.tookOff) return 'TAKE OFF FROM RUNWAY 36 — THROTTLE UP, PULL BACK GENTLY';
  if (mission.waypointsDone < 2) return `CIRCUIT WAYPOINT ${mission.waypointsDone + 1} / 2 — FOLLOW THE GOLD RING`;
  return 'CIRCUIT DONE — LAND ON RUNWAY 36, GENTLE AND CENTRED';
}

// Where the next objective is, for the edge arrow: a screen point and label.
export function nextTarget(mission, p) {
  if (mission.id === 'rings' && mission.ringIndex < RINGS.length) {
    const r = RINGS[mission.ringIndex];
    return { x: r.x, y: r.y, z: r.z, label: `RING ${mission.ringIndex + 1}` };
  }
  if (mission.id === 'courier' && mission.nextStrip) {
    return { x: mission.nextStrip.x, y: 60, z: mission.nextStrip.z, label: mission.nextStrip.name.toUpperCase() };
  }
  if (mission.id === 'landing') {
    if (!mission.tookOff) return { x: 0, y: 60, z: 1000, label: 'RUNWAY 36' };
    if (mission.waypointsDone < 2) {
      const b = [RINGS[1], RINGS[6]][mission.waypointsDone];
      return { x: b.x, y: b.y, z: b.z, label: `WAYPOINT ${mission.waypointsDone + 1}` };
    }
    return { x: 0, y: 40, z: 1000, label: 'RUNWAY 36' };
  }
  return null;
}
