// Skycourier: Island Hopper — shared tuning constants and mission definitions.
// Everything in this file is original: the archipelago, the Kestrel K-7 courier
// plane, the three missions and every number below were chosen for this game.
export const VIEW = { width: 1280, height: 720, fov: 68 };

export const WORLD = {
  // Playable water: islands live inside this square, in metres.
  halfSize: 3200,
  cell: 200,
  seaLevel: 0,
  // Home runway: a flattened strip on the biggest island, along +z.
  runway: { x: 0, zStart: 620, zEnd: 1420, width: 34, height: 14 },
};

// The eight rings of the Ring Run, in the order they must be flown, with the
// height (metres above sea level) each one hangs at.
export const RINGS = [
  { x: 260, z: 900, y: 150, r: 20 },
  { x: 900, z: 300, y: 180, r: 20 },
  { x: 1500, z: -600, y: 210, r: 18 },
  { x: 800, z: -1500, y: 190, r: 18 },
  { x: -500, z: -1700, y: 220, r: 20 },
  { x: -1400, z: -700, y: 170, r: 18 },
  { x: -1200, z: 500, y: 160, r: 20 },
  { x: -450, z: 1100, y: 140, r: 20 },
];

// The three courier strips: small grass airstrips on the satellite islands.
export const STRIPS = [
  { name: 'Coral Strip', x: 1450, z: -650, heading: 0.5, len: 320, width: 22 },
  { name: 'Palm Strip', x: -1350, z: -750, heading: -0.4, len: 300, width: 22 },
  { name: 'Lagoon Strip', x: -1150, z: 550, heading: 1.1, len: 300, width: 22 },
];

export const PLANE = {
  name: 'Kestrel K-7',
  minSpeed: 20, // m/s: below this the wing stops flying
  maxSpeed: 78, // m/s at full throttle, level
  cruiseSpeed: 46,
  climbRate: 9, // m/s at full throttle, nose up
  turnRate: 0.55, // rad/s at full bank
  maxBank: 0.9, // rad
  maxPitch: 0.42, // rad
  fuelCapacity: 100,
  fuelBurn: 0.16, // % per second at full throttle
  damageOnHardTouch: 34,
  safeTouchVs: 4.5, // m/s vertical speed that still counts as a landing
};

export const MISSIONS = {
  rings: {
    id: 'rings',
    key: '1',
    title: 'RING RUN',
    blurb: 'Thread all 8 sky rings in order. Smooth turns beat fast ones.',
    par: 240,
  },
  courier: {
    id: 'courier',
    key: '2',
    title: 'ISLAND COURIER',
    blurb: 'Drop a parcel on each of the 3 island strips, then land back home.',
    par: 420,
  },
  landing: {
    id: 'landing',
    key: '3',
    title: 'SUNSET LANDING',
    blurb: 'Take off, circle the home island, and grease a landing on runway 36.',
    par: 300,
  },
};

// Colours for the whole game: one warm late-afternoon palette, used by the sky,
// the sea, the terrain and the HUD so everything reads as one place.
export const PALETTE = {
  skyTop: '#2e6fb0',
  skyMid: '#7fb2dd',
  skyHorizon: '#ffd9a0',
  sun: '#fff3c4',
  seaDeep: '#14507e',
  seaShallow: '#2f8f9e',
  sand: '#e8d29a',
  grass: '#5d9b4a',
  forest: '#2f6b34',
  rock: '#8a7f72',
  ringNext: '#ffc93c',
  ringDone: '#7ee787',
  ringFar: '#59c2e8',
  hud: '#eaf6ff',
  hudDim: '#9fc6e2',
  warn: '#ff5d47',
};
