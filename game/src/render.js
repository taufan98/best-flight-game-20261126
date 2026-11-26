// The view: a pseudo-3D chase camera behind the Kestrel, the sky, the sea,
// the islands, the runway, the rings and every instrument on the HUD.
// Projection is a plain pinhole camera: world → camera space (yaw, pitch,
// roll) → screen. Nothing here loads anything; every pixel is drawn.
import { VIEW, WORLD, RINGS, STRIPS, PALETTE } from './config.js';
import { clamp, lerp, wrapAngle } from './physics.js';
import { drawPlane } from './plane.js';
import { mulberry32, scatterPoints } from './noise.js';
import { groundHeight } from './terrain.js';

const FOCAL = (VIEW.height / 2) / Math.tan((VIEW.fov * Math.PI) / 360);

function terrainColour(h, slope, dist) {
  let base;
  if (h < 4) base = [232, 210, 154]; // sand
  else if (h < 34) base = [93, 155, 74]; // grass
  else if (h < 85) base = [47, 107, 52]; // forest
  else base = [138, 127, 114]; // rock
  const shade = clamp(1 - slope * 0.9, 0.72, 1.08);
  const fog = clamp(dist / 5200, 0, 0.62);
  const r = Math.round(lerp(base[0] * shade, 214, fog));
  const g = Math.round(lerp(base[1] * shade, 222, fog));
  const b = Math.round(lerp(base[2] * shade, 236, fog));
  return `rgb(${r},${g},${b})`;
}

// The camera keeps its own smoothed heading/pitch/roll so the view never
// snaps when the plane banks hard.
export function freshCamera() {
  return { x: 0, y: 20, z: 0, heading: 0, pitch: 0, roll: 0, f: FOCAL };
}

export function updateCamera(cam, p, dt) {
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  const tx = p.x - fx * 17;
  const tz = p.z - fz * 17;
  const ty = p.y + 4.2 + p.pitch * 6;
  cam.x = lerp(cam.x, tx, 1 - Math.exp(-dt * 6));
  cam.y = lerp(cam.y, ty, 1 - Math.exp(-dt * 6));
  cam.z = lerp(cam.z, tz, 1 - Math.exp(-dt * 6));
  cam.heading = wrapAngle(cam.heading + wrapAngle(p.heading - cam.heading) * (1 - Math.exp(-dt * 5)));
  cam.pitch = lerp(cam.pitch, p.pitch * 0.85, 1 - Math.exp(-dt * 4));
  cam.roll = lerp(cam.roll, p.roll * 0.7, 1 - Math.exp(-dt * 4));
}

// Project a world point into screen space. Returns null behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const ch = Math.cos(cam.heading);
  const sh = Math.sin(cam.heading);
  const x1 = dx * ch - dz * sh;
  const z1 = dx * sh + dz * ch;
  const cp = Math.cos(cam.pitch);
  const sp = Math.sin(cam.pitch);
  const y2 = dy * cp - z1 * sp;
  const z2 = dy * sp + z1 * cp;
  const cr = Math.cos(cam.roll);
  const sr = Math.sin(cam.roll);
  const x3 = x1 * cr + y2 * sr;
  const y3 = -x1 * sr + y2 * cr;
  if (z2 < 1.2) return null;
  return {
    x: VIEW.width / 2 + (x3 / z2) * cam.f,
    y: VIEW.height / 2 - (y3 / z2) * cam.f,
    d: z2,
  };
}

function drawSky(ctx, cam, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(0.78, PALETTE.skyHorizon);
  g.addColorStop(1, '#f7c98a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Low late-afternoon sun to the west, with a warm glow around it.
  const sun = project(cam, cam.x - 8000, 900, cam.z - 2500);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.35, 'rgba(255,214,140,0.5)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // The sea: everything below the horizon line, tilted with the bank.
  const horizonY = VIEW.height / 2 + Math.tan(cam.pitch) * cam.f;
  ctx.save();
  ctx.translate(VIEW.width / 2, horizonY);
  ctx.rotate(cam.roll);
  ctx.translate(-VIEW.width / 2, -horizonY);
  const sea = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
  sea.addColorStop(0, PALETTE.seaShallow);
  sea.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = sea;
  ctx.fillRect(-80, horizonY, VIEW.width + 160, VIEW.height - horizonY + 80);
  // Sun glint: a bright path on the water toward the sun.
  if (sun) {
    ctx.fillStyle = 'rgba(255,240,190,0.28)';
    ctx.beginPath();
    ctx.moveTo(sun.x - 26, horizonY);
    ctx.lineTo(sun.x + 26, horizonY);
    ctx.lineTo(sun.x + 90, VIEW.height);
    ctx.lineTo(sun.x - 90, VIEW.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTerrain(ctx, cam, mesh) {
  const { n, cell, half, heights } = mesh;
  const quads = [];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const w = n + 1;
      const h00 = heights[j * w + i];
      const h10 = heights[j * w + i + 1];
      const h01 = heights[(j + 1) * w + i];
      const h11 = heights[(j + 1) * w + i + 1];
      if (h00 <= 0 && h10 <= 0 && h01 <= 0 && h11 <= 0) continue;
      const cx = -half + (i + 0.5) * cell;
      const cz = -half + (j + 0.5) * cell;
      const dx = cx - cam.x;
      const dz = cz - cam.z;
      quads.push({ i, j, d: dx * dx + dz * dz, h: (h00 + h10 + h01 + h11) / 4 });
    }
  }
  quads.sort((a, b) => b.d - a.d);
  for (const q of quads) {
    const w = n + 1;
    const x0 = -half + q.i * cell;
    const z0 = -half + q.j * cell;
    const h00 = heights[q.j * w + q.i];
    const h10 = heights[q.j * w + q.i + 1];
    const h01 = heights[(q.j + 1) * w + q.i];
    const h11 = heights[(q.j + 1) * w + q.i + 1];
    const p00 = project(cam, x0, Math.max(0.4, h00), z0);
    const p10 = project(cam, x0 + cell, Math.max(0.4, h10), z0);
    const p11 = project(cam, x0 + cell, Math.max(0.4, h11), z0 + cell);
    const p01 = project(cam, x0, Math.max(0.4, h01), z0 + cell);
    // A corner nearer than a few metres to the lens explodes to wild screen
    // coordinates and paints a slab across the sky: skip such a quad whole.
    // (It sits under or beside the camera, never in the view that matters.)
    const pts = [p00, p10, p11, p01];
    if (pts.some((p) => !p || p.d < 6)) continue;
    // Off-screen quads are still drawn (clamped) so the terrain never gaps
    // at the screen edge.
    const cl = (v) => Math.max(-2600, Math.min(2600, v));
    const slope = Math.abs(h10 - h00) / cell + Math.abs(h01 - h00) / cell;
    ctx.fillStyle = terrainColour(q.h, slope, Math.sqrt(q.d));
    ctx.beginPath();
    ctx.moveTo(cl(p00.x), cl(p00.y));
    ctx.lineTo(cl(p10.x), cl(p10.y));
    ctx.lineTo(cl(p11.x), cl(p11.y));
    ctx.lineTo(cl(p01.x), cl(p01.y));
    ctx.closePath();
    ctx.fill();
  }
}

function drawRunway(ctx, cam, t) {
  const r = WORLD.runway;
  const hw = r.width / 2;
  // The strip in short segments: a segment whose near end sits behind the
  // camera is skipped whole, so the runway never draws a wild polygon from
  // a missing corner to the screen's origin.
  for (let z = r.zStart; z < r.zEnd; z += 80) {
    const z2 = Math.min(z + 80, r.zEnd);
    const corners = [
      project(cam, r.x - hw, r.height + 0.3, z),
      project(cam, r.x + hw, r.height + 0.3, z),
      project(cam, r.x + hw, r.height + 0.3, z2),
      project(cam, r.x - hw, r.height + 0.3, z2),
    ];
    if (!corners.every(Boolean)) continue;
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fill();
  }
    // Centreline dashes.
    ctx.strokeStyle = '#f2f2ea';
    ctx.lineWidth = 2;
    for (let z = r.zStart + 40; z < r.zEnd - 20; z += 80) {
      const a = project(cam, r.x, r.height + 0.5, z);
      const b = project(cam, r.x, r.height + 0.5, z + 40);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    // Threshold bars at both ends.
    ctx.fillStyle = '#f2f2ea';
    for (const zend of [r.zStart + 12, r.zEnd - 12]) {
      for (const off of [-11, -4, 4, 11]) {
        const a = project(cam, r.x + off - 2.5, r.height + 0.5, zend - 8);
        const b = project(cam, r.x + off + 2.5, r.height + 0.5, zend - 8);
        const c = project(cam, r.x + off + 2.5, r.height + 0.5, zend + 8);
        const d = project(cam, r.x + off - 2.5, r.height + 0.5, zend + 8);
        if (a && b && c && d) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  // Windsock beside the runway, orange cone pointing into the wind.
  const sock = project(cam, r.x + 42, r.height + 14, r.zStart + 90);
  if (sock) {
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y + 14);
    ctx.lineTo(sock.x, sock.y - 6);
    ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y - 6);
    ctx.lineTo(sock.x + 16 + Math.sin(t * 2) * 2, sock.y - 3);
    ctx.lineTo(sock.x, sock.y + 1);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRing(ctx, cam, ring, state, t) {
  const c = project(cam, ring.x, ring.y, ring.z);
  if (!c || c.d < 12) return; // too close to the lens: it would fill the sky
  // The ring faces the camera: its plane holds the up vector and the
  // horizontal direction across the view, so it reads as a hoop from anywhere.
  const scale = cam.f / c.d;
  const rx = ring.r * scale;
  const ry = ring.r * scale;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.globalAlpha = state === 'done' ? 0.35 : 0.95;
  ctx.fillStyle = state === 'next' ? 'rgba(255,201,60,0.14)' : 'rgba(89,194,232,0.10)';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = state === 'next' ? 7 : 4;
  ctx.strokeStyle = state === 'next' ? PALETTE.ringNext : state === 'done' ? PALETTE.ringDone : PALETTE.ringFar;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Inner chevrons point the way through.
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.35, -ry * 0.2);
  ctx.lineTo(0, ry * 0.25);
  ctx.lineTo(rx * 0.35, -ry * 0.2);
  ctx.stroke();
  ctx.restore();
  // A light column under the next ring so it can be found from far away.
  if (state === 'next') {
    const base = project(cam, ring.x, 0, ring.z);
    if (base) {
      ctx.strokeStyle = 'rgba(255,201,60,0.5)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawStrips(ctx, cam, nextStrip) {
  for (const s of STRIPS) {
    const hw = s.width / 2;
    const ax = Math.sin(s.heading); // along the strip, in (x, z)
    const az = Math.cos(s.heading);
    const cx2 = Math.cos(s.heading); // across the strip
    const cz2 = -Math.sin(s.heading);
    const corners = [
      project(cam, s.x - ax * (s.len / 2) - cx2 * hw, 8, s.z - az * (s.len / 2) - cz2 * hw),
      project(cam, s.x + ax * (s.len / 2) - cx2 * hw, 8, s.z + az * (s.len / 2) - cz2 * hw),
      project(cam, s.x + ax * (s.len / 2) + cx2 * hw, 8, s.z + az * (s.len / 2) + cz2 * hw),
      project(cam, s.x - ax * (s.len / 2) + cx2 * hw, 8, s.z - az * (s.len / 2) + cz2 * hw),
    ];
    if (corners.every(Boolean)) {
      ctx.fillStyle = '#7a6a4a';
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();
    }
    if (nextStrip === s) {
      const top = project(cam, s.x, 190, s.z);
      const base = project(cam, s.x, 8, s.z);
      if (top && base) {
        ctx.strokeStyle = 'rgba(126,231,135,0.65)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 9]);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

// Clouds are placed once, from the seed, and drift slowly with the clock.
export function makeClouds(seed) {
  const rng = mulberry32(seed ^ 0x5f3759df);
  const pts = scatterPoints(rng, 46, 2900, 260);
  return pts.map((p) => ({ x: p.x, z: p.z, y: 300 + rng() * 190, s: 60 + rng() * 90, drift: rng() * 6 }));
}

function drawClouds(ctx, cam, clouds, t) {
  const items = [];
  for (const c of clouds) {
    const x = c.x + Math.sin(t * 0.01 + c.drift) * 40;
    const p = project(cam, x, c.y, c.z);
    if (p) items.push({ p, s: (c.s * cam.f) / p.d, d: p.d });
  }
  items.sort((a, b) => b.d - a.d);
  for (const { p, s } of items) {
    if (s < 4) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s, s * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - s * 0.55, p.y + s * 0.1, s * 0.6, s * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + s * 0.55, p.y + s * 0.08, s * 0.65, s * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- HUD -----------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,28,46,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(234,246,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function hudText(ctx, x, y, size, text, colour, align = 'left', weight = '700') {
  ctx.fillStyle = colour || PALETTE.hud;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function bar(ctx, x, y, w, h, frac, colour, label) {
  ctx.fillStyle = 'rgba(8,28,46,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4);
  ctx.fill();
  hudText(ctx, x, y - 6, 12, label, PALETTE.hudDim, 'left', '600');
}

function drawHud(ctx, p, view) {
  const W = VIEW.width;
  const H = VIEW.height;
  const kts = Math.round(p.speed * 1.944);
  const ft = Math.round(p.y * 3.281);
  const hdg = Math.round(((p.heading * 180) / Math.PI + 360) % 360);
  const vsFpm = Math.round(p.verticalSpeed * 196.85);

  // Top-left flight data.
  panel(ctx, 16, 14, 300, 96);
  hudText(ctx, 30, 44, 26, `${kts}`, PALETTE.hud, 'left');
  hudText(ctx, 30, 66, 12, 'KIAS', PALETTE.hudDim, 'left', '600');
  hudText(ctx, 130, 44, 26, `${ft}`, PALETTE.hud, 'left');
  hudText(ctx, 130, 66, 12, 'ALT FT', PALETTE.hudDim, 'left', '600');
  hudText(ctx, 228, 44, 26, `${String(hdg).padStart(3, '0')}°`, PALETTE.hud, 'left');
  hudText(ctx, 228, 66, 12, 'HDG', PALETTE.hudDim, 'left', '600');
  hudText(ctx, 30, 96, 13, `VS ${vsFpm >= 0 ? '+' : ''}${vsFpm} FPM`, vsFpm < -800 ? PALETTE.warn : PALETTE.hudDim, 'left', '600');

  // Compass tape across the top.
  ctx.save();
  ctx.beginPath();
  ctx.rect(W / 2 - 190, 14, 380, 30);
  ctx.clip();
  for (let d = -180; d <= 180; d += 15) {
    const deg = (hdg + d + 360) % 360;
    const x = W / 2 + d * 3.4;
    const major = deg % 90 === 0;
    ctx.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, major ? 34 : 28);
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : 'W';
      hudText(ctx, x, 42, 12, label, PALETTE.hud, 'center', '700');
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.ringNext;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 14);
  ctx.lineTo(W / 2 + 6, 14);
  ctx.lineTo(W / 2, 24);
  ctx.closePath();
  ctx.fill();

  // Right-hand systems: throttle, fuel, damage.
  panel(ctx, W - 216, 14, 200, 96);
  bar(ctx, W - 200, 44, 168, 10, p.throttle, '#59c2e8', `THR ${Math.round(p.throttle * 100)}%`);
  bar(ctx, W - 200, 72, 168, 10, p.fuel / 100, p.fuel < 20 ? PALETTE.warn : '#7ee787', `FUEL ${Math.round(p.fuel)}%`);
  bar(ctx, W - 200, 100, 168, 10, p.damage / 100, p.damage > 60 ? PALETTE.warn : '#ffc93c', `DMG ${Math.round(p.damage)}%`);

  // Attitude indicator, bottom-left: a little artificial horizon.
  const ax = 78;
  const ay = H - 78;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, 52, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#7fb2dd';
  ctx.fillRect(ax - 60, ay - 60, 120, 120);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(-p.roll);
  ctx.translate(0, p.pitch * 90);
  ctx.fillStyle = '#5d9b4a';
  ctx.fillRect(-60, 0, 120, 70);
  ctx.fillStyle = '#eaf6ff';
  ctx.fillRect(-60, -2, 120, 4);
  ctx.restore();
  ctx.strokeStyle = PALETTE.hud;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath(); // fixed aircraft symbol
  ctx.moveTo(ax - 20, ay);
  ctx.lineTo(ax + 20, ay);
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax, ay + 8);
  ctx.stroke();
  ctx.restore();
  hudText(ctx, ax, ay + 72, 12, 'ATTITUDE', PALETTE.hudDim, 'center', '600');

  // Mission line, bottom centre, with timer and score.
  panel(ctx, W / 2 - 260, H - 64, 520, 48);
  hudText(ctx, W / 2, H - 40, 15, view.objective, PALETTE.hud, 'center', '700');
  hudText(ctx, W / 2, H - 22, 12, `${view.timer}   ·   SCORE ${view.score}`, PALETTE.hudDim, 'center', '600');

  // Warnings.
  if (view.warning) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(view.t * 7);
    hudText(ctx, W / 2, 150, 30, view.warning, PALETTE.warn, 'center', '800');
    ctx.restore();
  }
  // Transient message.
  if (view.message && view.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(view.messageT, 0, 1);
    hudText(ctx, W / 2, 110, 24, view.message, PALETTE.ringNext, 'center', '800');
    ctx.restore();
  }

  // Next-target arrow at the screen edge.
  if (view.targetArrow) {
    const { x, y, label } = view.targetArrow;
    ctx.fillStyle = PALETTE.ringNext;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20344a';
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('➤', x, y + 1);
    hudText(ctx, x, y + 30, 12, label, PALETTE.hud, 'center', '700');
  }
}

// Whitecaps: fixed points on the open water, so the sea has texture instead
// of one flat fill. Only where the ground is below sea level.
export function makeWhitecaps(seed) {
  const rng = mulberry32(seed ^ 0x3c6ef372);
  const pts = scatterPoints(rng, 260, 3100, 90);
  return pts.filter((p) => groundHeight(p.x, p.z, seed) <= 0).map((p) => ({ ...p, len: 8 + rng() * 22 }));
}

function drawWhitecaps(ctx, cam, whitecaps) {
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  for (const w of whitecaps) {
    const a = project(cam, w.x, 0.6, w.z);
    if (!a || a.d > 2600) continue;
    const s = clamp((w.len * cam.f) / a.d, 2, 26);
    ctx.beginPath();
    ctx.moveTo(a.x - s / 2, a.y);
    ctx.lineTo(a.x + s / 2, a.y);
    ctx.stroke();
  }
}

// One frame: sky, sea, terrain, runway, strips, rings, clouds, plane, HUD.
export function renderFrame(ctx, game, t) {
  const { plane, mesh, cam, clouds, whitecaps, mission, view } = game;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawSky(ctx, cam, t);
  drawWhitecaps(ctx, cam, whitecaps);
  drawTerrain(ctx, cam, mesh);
  drawRunway(ctx, cam, t);
  const nextStrip = mission.id === 'courier' ? mission.nextStrip : null;
  drawStrips(ctx, cam, nextStrip);
  if (mission.id === 'rings') {
    RINGS.forEach((ring, i) => {
      drawRing(ctx, cam, ring, i < mission.ringIndex ? 'done' : i === mission.ringIndex ? 'next' : 'far', t);
    });
  }
  drawClouds(ctx, cam, clouds, t);
  // The plane sits just below centre, banked with its roll.
  drawPlane(ctx, VIEW.width / 2, VIEW.height / 2 + 92, plane.roll, plane.pitch, 1.05, t, plane.throttle);
  if (view.showHud) drawHud(ctx, plane, view);
}
