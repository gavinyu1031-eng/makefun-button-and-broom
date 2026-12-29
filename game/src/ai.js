// The rival skip. It reads the house, proposes candidate shots — draws,
// guards, freezes, takeouts and peels — simulates each one with the real
// physics, scores the resulting position, and plays the best. Difficulty
// is execution error: a SKIP delivers almost exactly what it planned.

import { SHEET, STONE_R, PHYSICS, speedToPower } from './config.js';
import {
  cloneStones, deliver, simulateToRest, counting, distToTee, inHouse,
  applyHogRule,
} from './physics.js';
import { gauss, clamp } from './rng.js';

// Speed needed to slide `dist` metres and stop, on unswept ice.
function drawSpeed(dist) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0.5, dist));
}

// Solve angle+power to finish near (tx, ty) with the given spin, by
// simulating and correcting the line twice. Returns {angle, power}.
function solveDraw(stones, fromX, fromY, tx, ty, spin, extraSpeed = 0) {
  const dist = Math.hypot(tx - fromX, ty - fromY);
  let angle = Math.atan2(ty - fromY, tx - fromX);
  let speed = drawSpeed(dist) + extraSpeed;
  for (let iter = 0; iter < 3; iter++) {
    const sim = cloneStones(stones);
    const probe = { ...sim[0] };
    // Use a scratch stone at the hack so existing stones stay untouched
    // in the probe runs where we only measure the curl.
    probe.x = fromX; probe.y = fromY; probe.state = 'rest';
    const solo = [probe];
    deliver(probe, angle, speedToPower(speed), spin);
    simulateToRest(solo);
    const errY = ty - probe.y;
    const errAlong = dist - Math.hypot(probe.x - fromX, probe.y - fromY);
    angle += errY / Math.max(4, dist);
    speed += errAlong * PHYSICS.friction / Math.max(1, speed) * 1.6;
    if (Math.abs(errY) < 0.02 && Math.abs(errAlong) < 0.05) break;
  }
  return { angle, power: clamp(speedToPower(speed), 4, 98) };
}

// How good is this position for `team`? Counting stones dominate;
// guards in front of the house and buried stones add quiet value.
export function evaluate(stones, team) {
  const c = counting(stones);
  let score = 0;
  if (c.team === team) score += 3.2 + c.count * 1.5;
  else if (c.team !== -1) score -= 3.2 + c.count * 1.5;

  for (const s of stones) {
    if (s.state === 'out') continue;
    const d = distToTee(s);
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) {
      score += mine * Math.max(0, 1.5 - d * 0.62);
      // Buried behind a guard is worth extra: hard to remove.
      if (isGuarded(stones, s)) score += mine * 0.55;
    } else if (s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR &&
               Math.abs(s.y) < 1.15) {
      score += mine * 0.5; // a guard on the centre line
    }
  }
  return score;
}

function isGuarded(stones, target) {
  return stones.some((g) =>
    g !== target && g.state !== 'out' && g.team === target.team &&
    g.x < target.x - 0.4 && Math.abs(g.y - target.y) < 0.42 &&
    g.x > SHEET.hogX);
}

// Build the candidate list for `team` about to throw from the hack.
// Each candidate: { kind, label, angle, power, spin }.
export function candidateShots(stones, team) {
  const fromX = SHEET.hackX;
  const fromY = 0;
  const tee = SHEET.teeX;
  const c = counting(stones);
  const mineCounting = c.team === team;
  const oppShot = c.team !== -1 && c.team !== team ? c.shotStone : null;
  const out = [];
  const add = (kind, label, tx, ty, spin, extraSpeed = 0) => {
    const { angle, power } = solveDraw(stones, fromX, fromY, tx, ty, spin, extraSpeed);
    out.push({ kind, label, angle, power, spin });
  };

  // Draws: to the button, front of the house, back of the house, and
  // tucked behind any guard of ours.
  add('draw', 'Draw to the button', tee, 0, 0.75);
  add('draw', 'Draw to the button', tee, 0, -0.75);
  add('draw', 'Draw in front', tee - 0.95, 0.35, -0.6);
  add('draw', 'Draw behind', tee + 0.8, -0.3, 0.6);
  for (const g of stones) {
    if (g.team === team && g.state !== 'out' && g.x > SHEET.hogX &&
        g.x < tee - SHEET.houseR && Math.abs(g.y) < 1.2) {
      add('draw', 'Draw behind the guard', g.x + 2.6, g.y * 0.55, g.y > 0 ? -0.8 : 0.8);
    }
  }

  // Guards: centre and corner, protecting a counting stone or setting up.
  add('guard', 'Centre guard', SHEET.hogX + 1.5, 0.12, 0.55);
  add('guard', 'Corner guard', SHEET.hogX + 1.9, 0.95, -0.5);
  add('guard', 'Corner guard', SHEET.hogX + 1.9, -0.95, 0.5);
  if (mineCounting && c.shotStone) {
    add('guard', 'Guard the shot stone',
      Math.max(SHEET.hogX + 0.7, c.shotStone.x - 2.7), c.shotStone.y, 0.5);
  }

  // Takeouts on every opposing stone in or near the house, plus a peel
  // (hit it hard enough that both stones leave) on the shot stone.
  for (const s of stones) {
    if (s.team === team || s.state === 'out') continue;
    if (s.x < SHEET.hogX) continue;
    const dist = Math.hypot(s.x - fromX, s.y - fromY);
    const hitSpeed = drawSpeed(dist) + 1.15;
    const { angle } = solveDraw(stones, fromX, fromY, s.x, s.y, s.y > 0 ? -0.7 : 0.7);
    out.push({
      kind: 'takeout', label: 'Takeout', angle,
      power: clamp(speedToPower(hitSpeed), 10, 98), spin: s.y > 0 ? -0.7 : 0.7,
    });
    if (oppShot && s.id === oppShot.id) {
      out.push({
        kind: 'peel', label: 'Peel it out', angle,
        power: clamp(speedToPower(drawSpeed(dist) + 2.3), 10, 99),
        spin: s.y > 0 ? -0.7 : 0.7,
      });
      // Freeze: draw right up against the shot stone.
      add('freeze', 'Freeze on the shot stone', s.x - STONE_R * 2.05, s.y, 0.65);
    }
  }

  // Hit-and-roll toward the button off the shot stone.
  if (oppShot) {
    const dist = Math.hypot(oppShot.x - fromX, oppShot.y - fromY);
    const { angle } = solveDraw(stones, fromX, fromY,
      oppShot.x, oppShot.y + (oppShot.y > 0 ? -0.14 : 0.14), 0.7);
    out.push({
      kind: 'hitroll', label: 'Hit and roll', angle,
      power: clamp(speedToPower(drawSpeed(dist) + 0.75), 10, 98), spin: 0.7,
    });
  }
  return out;
}

// Pick and "deliver" the rival's shot. `stones` is the live position
// (resting stones only); the thrown stone is added by the caller.
// Returns { kind, label, angle, power, spin } with difficulty error applied.
export function chooseShot(stones, team, difficulty, rng, stonesLeft) {
  const candidates = candidateShots(stones, team);
  const before = evaluate(stones, team);
  let best = null;
  let bestScore = -Infinity;
  for (const cand of candidates) {
    const sim = cloneStones(stones.filter((s) => s.state !== 'out'));
    const thrown = {
      id: -1, team, x: SHEET.hackX, y: 0, vx: 0, vy: 0, spin: 0,
      state: 'rest', angle: 0, touched: false, crossedHog: false, trail: [],
    };
    sim.push(thrown);
    deliver(thrown, cand.angle, cand.power, cand.spin);
    simulateToRest(sim);
    applyHogRule(thrown);
    let score = evaluate(sim, team);
    // Late in the end with the hammer, prefer keeping last-rock drama:
    // a small bonus for shots that leave the house clean for the draw.
    if (stonesLeft <= 1 && cand.kind === 'peel') score += 0.4;
    // Tiny preference for positive, watchable shots over dead guards
    // when the position is otherwise equal.
    if (cand.kind === 'draw' || cand.kind === 'takeout') score += 0.06;
    score += rng() * 0.02;
    if (score > bestScore) { bestScore = score; best = cand; }
  }
  const err = difficulty;
  return {
    ...best,
    angle: best.angle + gauss(rng) * err.angleErr,
    power: clamp(best.power * (1 + gauss(rng) * err.powerErr), 3, 99),
    gain: bestScore - before,
  };
}

// A one-line suggestion for the human player, from the same brain.
export function suggestShot(stones, team, rng) {
  const c = counting(stones);
  const candidates = candidateShots(stones, team);
  let best = null;
  let bestScore = -Infinity;
  for (const cand of candidates) {
    const sim = cloneStones(stones.filter((s) => s.state !== 'out'));
    const thrown = {
      id: -2, team, x: SHEET.hackX, y: 0, vx: 0, vy: 0, spin: 0,
      state: 'rest', angle: 0, touched: false, crossedHog: false, trail: [],
    };
    sim.push(thrown);
    deliver(thrown, cand.angle, cand.power, cand.spin);
    simulateToRest(sim);
    applyHogRule(thrown);
    const score = evaluate(sim, team) + rng() * 0.01;
    if (score > bestScore) { bestScore = score; best = cand; }
  }
  const why = c.team === -1
    ? 'House is empty — get one in the rings.'
    : c.team === team
      ? `You count ${c.count}. Protect it or add another.`
      : `Teal counts ${c.count}. Answer it.`;
  return { ...best, why };
}
