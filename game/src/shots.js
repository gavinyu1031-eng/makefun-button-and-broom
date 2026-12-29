// Deterministic screenshot staging (?shot=cover|title|aim|score).
// Each scene is a real position set up on the real sheet and rendered
// by the real renderer — the same scenes a player reaches in a match,
// frozen at a photogenic moment so the cover shows the whole game:
// sheet from above, house, both teams' stones, brush trail, and the
// end / hammer / score HUD.

import { SHEET } from './config.js';
import { makeStone } from './physics.js';
import { makeRng } from './rng.js';

function place(game, team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.state = 'rest';
  s.angle = angle;
  game.stones.push(s);
  return s;
}

function brushTrail(game, stone, rng) {
  // The scrubbed-ice ribbon behind the sliding stone, plus spray.
  stone.trail = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    stone.trail.push({
      x: stone.x - (1 - t) * 4.4,
      y: stone.y + Math.sin(t * 2.6) * 0.16 * (1 - t) + (1 - t) * 0.34,
    });
  }
  for (let i = 0; i < 90; i++) {
    const t = rng();
    game.particles.push({
      x: stone.x - t * 4.2 + (rng() - 0.5) * 0.2,
      y: stone.y + (rng() - 0.5) * 0.85 + t * 0.3,
      vx: 0, vy: 0,
      life: 0.4 + rng() * 0.6,
      maxLife: 1,
      size: 1.4 + rng() * 2.6,
      color: rng() > 0.4 ? '#ffffff' : '#bfe4f7',
    });
  }
}

export function stageShot(game, name, seed) {
  const rng = makeRng(seed);
  game.stones = [];
  game.particles = [];
  game.stagedTrail = false;
  game.frozen = true;

  if (name === 'title') {
    game.phase = 'title';
    game.end = 1; game.endsTotal = 8;
    game.score = [0, 0];
    game.hammer = 0;
    game.stonesLeft = [8, 8];
    place(game, 0, SHEET.teeX - 0.3, 0.4, 0.7);
    place(game, 1, SHEET.teeX + 0.55, -0.5, 2.1);
    place(game, 0, SHEET.hogX + 1.6, 0.15, 1.2);
    place(game, 1, SHEET.teeX - 1.15, -0.85, 0.2);
    game.statusTitle = 'Welcome to the club';
    game.statusLine = 'Pick a rival and a match length, then slide out.';
    return;
  }

  if (name === 'aim') {
    game.phase = 'aim';
    game.end = 2; game.endsTotal = 8;
    game.score = [1, 0];
    game.endScores = [[1, 0]];
    game.hammer = 1;
    game.turnTeam = 0;
    game.stonesLeft = [6, 6];
    place(game, 1, SHEET.teeX + 0.25, -0.35, 2.4);   // teal shot stone
    place(game, 0, SHEET.teeX - 0.85, 0.7, 0.9);
    place(game, 1, SHEET.hogX + 1.7, 0.1, 1.7);      // teal guard
    place(game, 0, SHEET.teeX + 1.05, 0.55, 0.1);
    const ready = place(game, 0, SHEET.hackX, 0, 0);
    ready.state = 'ready';
    game.spin = 0.75;
    game.power = 32;
    game.aimAngle = -0.038;
    game.statusTitle = 'AMBER TO PLAY — DRAW TO THE BUTTON';
    game.statusLine = 'Teal counts 1 behind a guard. Curl around it: handle right, draw weight.';
    return;
  }

  if (name === 'score') {
    game.phase = 'endScore';
    game.end = 4; game.endsTotal = 8;
    game.score = [4, 2];
    game.endScores = [[1, 0], [0, 2], [1, 0], [2, 0]];
    game.hammer = 1;
    game.turnTeam = 0;
    game.stonesLeft = [0, 0];
    game.lastEndResult = { end: 4, team: 0, count: 2 };
    place(game, 0, SHEET.teeX - 0.18, 0.22, 0.8);
    place(game, 0, SHEET.teeX + 0.62, -0.55, 2.2);
    place(game, 1, SHEET.teeX + 1.25, 0.7, 1.4);
    place(game, 1, SHEET.hogX + 1.5, -0.2, 0.5);
    place(game, 0, SHEET.teeX - 1.5, -0.9, 2.9);
    game.statusTitle = 'END 4 COMPLETE';
    game.statusLine = 'Amber counts two. Teal takes the hammer.';
    return;
  }

  // Default: the cover — mid-end, amber drawing in under full sweep.
  game.phase = 'sliding';
  game.end = 3; game.endsTotal = 8;
  game.score = [2, 1];
  game.endScores = [[2, 0], [0, 1]];
  game.hammer = 0;
  game.turnTeam = 0;
  game.stonesLeft = [3, 3];
  place(game, 0, SHEET.teeX - 0.28, 0.32, 0.7);    // amber counting
  place(game, 1, SHEET.teeX + 0.5, -0.62, 2.3);    // teal close behind
  place(game, 0, SHEET.teeX - 1.05, -0.8, 1.5);
  place(game, 1, SHEET.teeX + 1.3, 0.85, 0.3);
  place(game, 1, SHEET.hogX + 1.9, 0.18, 1.9);     // teal centre guard
  place(game, 0, SHEET.hogX + 1.15, -0.72, 2.7);   // amber corner guard
  place(game, 1, SHEET.teeX - 1.7, 1.15, 1.1);
  const sliding = place(game, 0, 10.45, 0.92, 0.9);
  sliding.state = 'sliding';
  sliding.vx = 1.7;
  sliding.vy = -0.34;
  sliding.spin = 0.75;
  game.slidingStone = sliding;
  game.sweep = 0.92;
  game.power = 34;
  game.spin = 0.75;
  game.stagedTrail = true;
  brushTrail(game, sliding, rng);
  game.statusTitle = 'AMBER DRAWING TO THE BUTTON — SWEEP!';
  game.statusLine = 'End 3 · Amber holds the hammer · scrub the mouse to carry it home.';
}
