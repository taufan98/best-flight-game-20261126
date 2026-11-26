// Seeded random numbers and smooth value noise. The whole archipelago is built
// from one seed, so the same seed always draws the same islands — the screenshot
// scenes and a fresh game agree on the world.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A deterministic 2D hash: the same (x, z) always returns the same 0..1 value,
// with no stored table, so terrain can be sampled anywhere, any time.
export function hash2(x, z, seed) {
  let h = (x * 374761393 + z * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 100000) / 100000;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

// Smooth value noise in 2D, built from the hash above. `octaves` stacks finer
// layers on top of each other; each layer contributes half as much as the last.
export function valueNoise(x, z, seed, octaves) {
  let total = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    const gx = Math.floor(x * freq);
    const gz = Math.floor(z * freq);
    const fx = smooth(x * freq - gx);
    const fz = smooth(z * freq - gz);
    const a = hash2(gx, gz, seed + o * 101);
    const b = hash2(gx + 1, gz, seed + o * 101);
    const c = hash2(gx, gz + 1, seed + o * 101);
    const d = hash2(gx + 1, gz + 1, seed + o * 101);
    const top = a + (b - a) * fx;
    const bottom = c + (d - c) * fx;
    total += (top + (bottom - top) * fz) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return total / norm;
}

// Pick `count` points spread over a disc, far enough apart to feel placed by
// hand, using the seeded random stream. Used for clouds and sea birds.
export function scatterPoints(rng, count, radius, minGap) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < count * 40) {
    guard += 1;
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * radius;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    let ok = true;
    for (const p of points) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < minGap * minGap) {
        ok = false;
        break;
      }
    }
    if (ok) points.push({ x, z });
  }
  return points;
}
