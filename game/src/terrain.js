// The archipelago: where the islands rise out of the sea, how high they are,
// and the flat ground the runway and the three strips sit on.
// The height function is pure: it depends only on (x, z) and the seed, so the
// physics, the renderer and the screenshots all agree on the ground.
import { WORLD, STRIPS } from './config.js';
import { valueNoise } from './noise.js';

// Island centres: a big home island in the middle and three smaller ones. Each
// entry is [x, z, radius, peak height]. The falloff is a smooth cosine so the
// shore meets the sea in a beach, not a cliff.
const ISLANDS = [
  [0, 2200, 1600, 120], // Home island, south of the runway
  [1450, -650, 720, 95], // Coral island
  [-1350, -750, 680, 110], // Palm island
  [-1150, 550, 620, 80], // Lagoon island
  [1900, 1500, 520, 60], // Far east rock
  [-2100, 1400, 560, 70], // Far west rock
];

function islandHeight(x, z) {
  let h = 0;
  for (const [cx, cz, r, peak] of ISLANDS) {
    const dx = x - cx;
    const dz = z - cz;
    const d = Math.sqrt(dx * dx + dz * dz) / r;
    if (d >= 1) continue;
    const fall = 0.5 + 0.5 * Math.cos(d * Math.PI);
    h += peak * fall * fall;
  }
  return h;
}

// Distance from (x, z) to the home runway centreline, clamped to the strip.
function runwayBlend(x, z) {
  const r = WORLD.runway;
  const dz = Math.max(r.zStart - z, 0, z - r.zEnd);
  const dx = Math.abs(x - r.x);
  const d = Math.sqrt(dx * dx + dz * dz);
  const edge = r.width / 2 + 90;
  if (d >= edge) return 0;
  const t = 1 - d / edge;
  return t * t;
}

function stripBlend(x, z) {
  let best = 0;
  for (const s of STRIPS) {
    const dx = x - s.x;
    const dz = z - s.z;
    const along = Math.abs(dx * Math.sin(s.heading) + dz * Math.cos(s.heading));
    const across = Math.abs(dx * Math.cos(s.heading) - dz * Math.sin(s.heading));
    const d = Math.max(along - s.len / 2, across - s.width / 2);
    if (d < 60) best = Math.max(best, 1 - Math.max(0, d) / 60);
  }
  return best;
}

// Ground height in metres above sea level. Negative means open water.
export function groundHeight(x, z, seed) {
  const base = islandHeight(x, z);
  if (base <= 0) return -6;
  // Rolling hills on top of the island shape, stronger toward the peaks.
  const hills = valueNoise(x / 420, z / 420, seed, 3);
  let h = base * (0.55 + 0.9 * hills);
  // Flatten the runway and the strips into their islands.
  const rb = runwayBlend(x, z);
  if (rb > 0) h = h * (1 - rb) + WORLD.runway.height * rb;
  const sb = stripBlend(x, z);
  if (sb > 0) {
    // Each strip sits at the island height under its own centre.
    const centre = islandHeight(x, z) * 0.9 + 6;
    h = h * (1 - sb) + centre * sb;
  }
  return h;
}

export function isWater(x, z, seed) {
  return groundHeight(x, z, seed) <= 0;
}

// Build the terrain mesh once per game: a grid of quads over the playable
// square, each quad holding its four corner heights. The renderer draws them
// far-to-near every frame; the physics samples groundHeight directly.
export function buildTerrain(seed) {
  const half = WORLD.halfSize;
  const cell = WORLD.cell;
  const n = Math.round((half * 2) / cell);
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) {
      heights[j * (n + 1) + i] = groundHeight(-half + i * cell, -half + j * cell, seed);
    }
  }
  return { n, cell, half, heights };
}

export function terrainHeightAt(mesh, x, z) {
  const fx = (x + mesh.half) / mesh.cell;
  const fz = (z + mesh.half) / mesh.cell;
  const i = Math.max(0, Math.min(mesh.n - 1, Math.floor(fx)));
  const j = Math.max(0, Math.min(mesh.n - 1, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i));
  const tz = Math.max(0, Math.min(1, fz - j));
  const w = mesh.n + 1;
  const h00 = mesh.heights[j * w + i];
  const h10 = mesh.heights[j * w + i + 1];
  const h01 = mesh.heights[(j + 1) * w + i];
  const h11 = mesh.heights[(j + 1) * w + i + 1];
  const top = h00 + (h10 - h00) * tx;
  const bottom = h01 + (h11 - h01) * tx;
  return top + (bottom - top) * tz;
}
