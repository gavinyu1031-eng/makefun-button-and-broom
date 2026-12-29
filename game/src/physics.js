// Curling physics: sliding friction, curl (the sideways bend that gives
// the sport its name), sweeping, and stone-on-stone collisions.
// Pure functions over plain stone objects, so the AI can simulate
// candidate shots with exactly the physics the player sees.

import { SHEET, STONE_R, PHYSICS, powerToSpeed } from './config.js';
import { clamp } from './rng.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0,          // -1 (curls left) .. +1 (curls right), set at delivery
    state: 'rest',    // 'ready' | 'sliding' | 'rest' | 'out'
    angle: 0,         // handle rotation, purely visual
    touched: false,   // has this delivered stone hit another stone?
    crossedHog: false,
    trail: [],        // recent positions, for the brush-trail ribbon
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function stoneSpeed(s) {
  return Math.hypot(s.vx, s.vy);
}

export function distToTee(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return s.state !== 'out' && distToTee(s) <= SHEET.houseR + STONE_R;
}

// Deliver a stone: angle is direction of travel (radians, 0 = +x),
// power 0..100, spin -1..+1.
export function deliver(stone, angle, power, spin) {
  const speed = powerToSpeed(power);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = clamp(spin, -1, 1);
  stone.state = 'sliding';
  stone.touched = false;
  stone.crossedHog = false;
  stone.trail = [{ x: stone.x, y: stone.y }];
}

// Advance every sliding stone by dt seconds.
// sweep: 0..1 how hard the sweepers are working on `sweptStone`.
// onClack(strength, x, y): optional collision callback for sound/particles.
export function stepPhysics(stones, dt, sweep = 0, sweptStone = null, onClack = null) {
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) stepOnce(stones, h, sweep, sweptStone, onClack);
}

function stepOnce(stones, dt, sweep, sweptStone, onClack) {
  for (const s of stones) {
    if (s.state !== 'sliding') continue;
    const speed = stoneSpeed(s);
    if (speed <= 0) { s.state = 'rest'; continue; }

    const swept = s === sweptStone ? sweep : 0;
    const friction = PHYSICS.friction +
      (PHYSICS.sweptFriction - PHYSICS.friction) * swept;
    const ux = s.vx / speed;
    const uy = s.vy / speed;

    // Curl: lateral acceleration, stronger as the stone slows, and
    // straightened out by sweeping. Sign: positive spin bends right
    // of the direction of travel (toward +y when heading +x).
    const curl = clamp(
      (s.spin * PHYSICS.curlK) / (speed + 1.15),
      -PHYSICS.curlCap, PHYSICS.curlCap,
    ) * (1 - 0.55 * swept);
    const ax = -friction * ux - curl * uy;
    const ay = -friction * uy + curl * ux;

    s.vx += ax * dt;
    s.vy += ay * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 1.6;

    if (s.x - STONE_R > SHEET.hogX) s.crossedHog = true;

    if (stoneSpeed(s) < PHYSICS.stopSpeed) {
      s.vx = 0; s.vy = 0; s.state = 'rest';
    }
  }

  collide(stones, onClack);
  retireOutStones(stones);
}

// Equal-mass elastic collisions with a touch of energy loss.
function collide(stones, onClack) {
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.state === 'out') continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.state === 'out') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minD = STONE_R * 2;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      // Separate the overlap so stones never interpenetrate.
      const push = (minD - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along >= 0) continue; // already separating
      const impulse = (-(1 + PHYSICS.restitution) / 2) * along;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A struck stone inherits a whisper of the striker's handle.
      if (a.state === 'sliding' && b.state !== 'sliding') b.spin = a.spin * 0.35;
      if (b.state === 'sliding' && a.state !== 'sliding') a.spin = b.spin * 0.35;
      a.touched = true; b.touched = true;
      if (a.state === 'rest' && stoneSpeed(a) > 0.01) a.state = 'sliding';
      if (b.state === 'rest' && stoneSpeed(b) > 0.01) b.state = 'sliding';
      if (onClack) onClack(Math.min(1, Math.abs(along) / 3), (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  }
}

// Stones that leave the sheet are removed: past the back line, across a
// side line, or back behind the near end.
function retireOutStones(stones) {
  for (const s of stones) {
    if (s.state === 'out') continue;
    if (s.x - STONE_R > SHEET.backX ||
        Math.abs(s.y) - STONE_R > SHEET.halfWidth ||
        s.x + STONE_R < SHEET.x0) {
      s.state = 'out';
      s.vx = 0; s.vy = 0;
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.state === 'sliding' && stoneSpeed(s) > 0);
}

// Run a cloned position to rest. Used by the AI and the aim preview.
export function simulateToRest(stones, sweep = 0, sweptStone = null) {
  let t = 0;
  const dt = 1 / 120;
  while (anyMoving(stones) && t < PHYSICS.maxSlideTime) {
    stepPhysics(stones, dt, sweep, sweptStone, null);
    t += dt;
  }
  for (const s of stones) {
    if (s.state === 'sliding') { s.state = 'rest'; s.vx = 0; s.vy = 0; }
  }
  return stones;
}

// Hog-line rule: a delivered stone that stops short of the far hog line
// without touching another stone is removed.
export function applyHogRule(stone) {
  if (stone.state === 'rest' && !stone.crossedHog && !stone.touched &&
      stone.x + STONE_R <= SHEET.hogX) {
    stone.state = 'out';
    return true;
  }
  return false;
}

// Who is counting right now, and how many?
// Returns { team: 0|1|-1, count, shotStone } — team -1 = blank / nobody in.
export function counting(stones) {
  const inPlay = stones.filter(inHouse)
    .sort((a, b) => distToTee(a) - distToTee(b));
  if (inPlay.length === 0) return { team: -1, count: 0, shotStone: null };
  const team = inPlay[0].team;
  let count = 0;
  for (const s of inPlay) {
    if (s.team !== team) break;
    count++;
  }
  return { team, count, shotStone: inPlay[0] };
}

// The stones currently counting, closest first (for highlight rings).
export function countingStones(stones) {
  const { team, count } = counting(stones);
  if (team === -1) return [];
  return stones.filter(inHouse)
    .sort((a, b) => distToTee(a) - distToTee(b))
    .slice(0, count);
}
