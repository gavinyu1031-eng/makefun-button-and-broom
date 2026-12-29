// Button & Broom — shared constants: sheet geometry, teams, tuning, palette.
// World units are metres on a compressed sheet: x runs hack -> house,
// y runs across the sheet. The renderer maps world -> 1280x800 canvas.

export const VIEW = { w: 1280, h: 800 };

export const SHEET = {
  x0: 0,            // near end of the ice
  x1: 16.6,         // far end of the ice
  halfWidth: 2.375, // side lines at y = +/- halfWidth
  hackX: 1.15,      // where stones are delivered from
  hogX: 8.1,        // far hog line: a stone must fully cross it
  teeX: 13.2,       // centre of the house (the button / tee)
  backX: 15.05,     // back line: stones fully past it are out
  houseR: 1.83,     // outer ring radius (12-foot)
  rings: [1.83, 1.22, 0.61, 0.15],
};

export const STONE_R = 0.165;
export const STONES_PER_TEAM = 8;

export const TEAMS = [
  {
    id: 0, name: 'AMBER', short: 'AMB', who: 'You',
    main: '#f5a623', dark: '#b96f06', light: '#ffd27a', ink: '#4a2c00',
  },
  {
    id: 1, name: 'TEAL', short: 'TEA', who: 'Rival',
    main: '#12b5a5', dark: '#067a6f', light: '#7fe8db', ink: '#00332e',
  },
];

export const DIFFICULTIES = [
  { id: 'rookie', label: 'ROOKIE', angleErr: 0.011, powerErr: 0.055, blurb: 'A friendly club rival. Loose weight, honest mistakes.' },
  { id: 'club', label: 'CLUB', angleErr: 0.0055, powerErr: 0.028, blurb: 'A steady league skip. Punishes a sloppy guard.' },
  { id: 'skip', label: 'SKIP', angleErr: 0.0022, powerErr: 0.012, blurb: 'A championship skip. Near-perfect draws and peels.' },
];

export const END_CHOICES = [4, 8];

// Delivery weight: power 0..100 maps to release speed (m/s).
export const POWER = { minSpeed: 1.9, maxSpeed: 8.2 };
export function powerToSpeed(power) {
  return POWER.minSpeed + (POWER.maxSpeed - POWER.minSpeed) * (power / 100);
}
export function speedToPower(speed) {
  return ((speed - POWER.minSpeed) / (POWER.maxSpeed - POWER.minSpeed)) * 100;
}

// Weight markers drawn on the power meter.
export const WEIGHT_MARKS = [
  { power: 20, label: 'GUARD' },
  { power: 31, label: 'DRAW' },
  { power: 53, label: 'HIT' },
  { power: 76, label: 'PEEL' },
];

export const PHYSICS = {
  friction: 0.62,        // m/s^2 deceleration on unswept ice
  sweptFriction: 0.44,   // while the sweepers are working hard
  curlK: 0.15,          // lateral accel = spin * curlK / (speed + 1.15)
  curlCap: 0.12,
  restitution: 0.93,     // stone-on-stone bounciness
  stopSpeed: 0.06,      // below this a stone is at rest
  maxSlideTime: 26,      // safety cap, seconds
};

export const PALETTE = {
  arena: '#0d1626',
  arenaDeep: '#081020',
  board: '#173a5e',
  boardTrim: '#f5a623',
  iceHi: '#eef6fb',
  iceMid: '#dcebf5',
  iceLo: '#c3d9ea',
  line: '#7d99b4',
  lineStrong: '#4c6c8c',
  hogRed: '#d64550',
  ringBlue: '#2f6fb2',
  ringRed: '#d64550',
  ringWhite: '#f4f9fc',
  ink: '#12263c',
  panel: 'rgba(10, 24, 42, 0.92)',
  panelEdge: 'rgba(140, 190, 230, 0.35)',
  text: '#eaf3fb',
  muted: '#9db8cf',
  gold: '#ffc94d',
};

export const FONT = {
  display: '"Avenir Next", "Segoe UI", system-ui, sans-serif',
  body: '"Avenir Next", "Segoe UI", system-ui, sans-serif',
};
