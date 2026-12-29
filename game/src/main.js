// Button & Broom — game state machine and turn flow.
// A complete curling match: ends, hammer, alternating stones, draws,
// guards, takeouts, sweeping, end scoring, extra end if tied, and a
// rival skip (ai.js) that reads the house and picks its shot.

import { SHEET, TEAMS, DIFFICULTIES, STONES_PER_TEAM } from './config.js';
import {
  makeStone, deliver, stepPhysics, anyMoving, counting, applyHogRule,
  stoneSpeed, cloneStones,
} from './physics.js';
import { chooseShot, suggestShot } from './ai.js';
import { drawScene, screenToWorld } from './render.js';
import { attachInput, hitButton } from './input.js';
import { audio } from './audio.js';
import { stageShot } from './shots.js';
import { makeRng, clamp } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || 20261228);

const game = {
  phase: 'title', // title | aim | sliding | aiThink | aiAim | endScore | matchEnd
  stones: [],
  particles: [],
  buttons: [],
  mouse: { x: 640, y: 400, down: false },
  keys: new Set(),
  scrubSpeed: 0,
  end: 1,
  endsTotal: 8,
  extraEnd: false,
  score: [0, 0],
  endScores: [],
  hammer: 0,
  turnTeam: 0,
  stonesLeft: [STONES_PER_TEAM, STONES_PER_TEAM],
  thrownThisEnd: 0,
  difficultyIndex: 1,
  spin: 0.75,
  power: 33,
  aimAngle: 0,
  aimPath: null,
  charging: false,
  chargeDir: 1,
  sweep: 0,
  slidingStone: null,
  aiSweep: false,
  aiTimer: 0,
  aiShot: null,
  countingNow: { team: -1, count: 0 },
  statusTitle: 'Welcome to the club',
  statusLine: 'Pick a rival and a match length, then slide out.',
  lastEndResult: { end: 1, team: -1, count: 0 },
  showHelp: false,
  paused: false,
  muted: false,
  banner: null,
  stagedTrail: false,
  frozen: false,
  shotLabel: '',
};

function say(title, line) {
  game.statusTitle = title;
  game.statusLine = line;
  if (statusEl) statusEl.textContent = `${title}. ${line}`;
}

function banner(text, dur = 2.2) {
  game.banner = { text, dur, until: performance.now() / 1000 + dur };
}

function restingStones() {
  return game.stones.filter((s) => s.state === 'rest');
}

function newMatch() {
  game.score = [0, 0];
  game.endScores = [];
  game.end = 1;
  game.extraEnd = false;
  game.hammer = rng() < 0.5 ? 0 : 1;
  game.particles = [];
  startEnd();
  banner(game.hammer === 0 ? 'YOU HOLD THE HAMMER' : 'TEAL HOLDS THE HAMMER');
}

function startEnd() {
  game.stones = [];
  game.stonesLeft = [STONES_PER_TEAM, STONES_PER_TEAM];
  game.thrownThisEnd = 0;
  game.slidingStone = null;
  game.aimPath = null;
  game.turnTeam = 1 - game.hammer; // non-hammer throws first
  beginTurn();
}

function beginTurn() {
  const ready = makeStone(game.turnTeam, SHEET.hackX, 0);
  ready.state = 'ready';
  game.stones.push(ready);
  game.sweep = 0;
  game.aiSweep = false;
  const team = TEAMS[game.turnTeam];
  const stoneNo = STONES_PER_TEAM - game.stonesLeft[game.turnTeam] + 1;
  if (game.turnTeam === 0) {
    game.phase = 'aim';
    game.aimAngle = 0;
    const hint = suggestShot(restingStones(), 0, rng);
    game.hint = hint;
    say(`AMBER TO PLAY — STONE ${stoneNo} OF 8`,
      `${hint.why} Skip suggests: ${hint.label.toLowerCase()} (HINT sets it up).`);
  } else {
    game.phase = 'aiThink';
    game.aiTimer = 0.85;
    game.aiShot = null;
    say(`TEAL TO PLAY — STONE ${stoneNo} OF 8`,
      'The rival skip is reading the house…');
  }
  void team;
}

function throwStone(angle, power, spin, label) {
  const stone = game.stones.find((s) => s.state === 'ready');
  if (!stone) return;
  deliver(stone, angle, power, spin);
  game.slidingStone = stone;
  game.stonesLeft[game.turnTeam]--;
  game.thrownThisEnd++;
  game.shotLabel = label || '';
  game.aimPath = null;
  game.phase = 'sliding';
  game.sweep = 0;
  audio.release();
  const team = TEAMS[game.turnTeam];
  if (label) banner(`${team.name}: ${label.toUpperCase()}`);
  say(`${team.name} STONE AWAY${label ? ` — ${label.toUpperCase()}` : ''}`,
    game.turnTeam === 0
      ? 'SWEEP! Scrub the mouse or hold S — farther and straighter. Hold F to fast-forward.'
      : 'Watch the line…');
}

function settleShot() {
  const stone = game.slidingStone;
  game.slidingStone = null;
  game.sweep = 0;
  audio.setRumble(0);
  audio.setSweep(0);
  let note = '';
  if (stone && applyHogRule(stone)) {
    note = ' Hog-line violation — stone removed.';
    banner('HOG LINE! STONE REMOVED');
  } else if (stone && stone.state === 'out') {
    note = ' Through the house and out.';
  }
  const c = counting(game.stones);
  game.countingNow = c;
  if (game.thrownThisEnd >= STONES_PER_TEAM * 2) {
    finishEnd();
    return;
  }
  game.turnTeam = 1 - game.turnTeam;
  beginTurn();
  if (note) game.statusLine += note;
}

function finishEnd() {
  const c = counting(game.stones);
  game.countingNow = c;
  game.lastEndResult = { end: game.end, team: c.team, count: c.count };
  game.endScores[game.end - 1] = [0, 0];
  if (c.team !== -1) {
    game.score[c.team] += c.count;
    game.endScores[game.end - 1][c.team] = c.count;
    game.hammer = 1 - c.team; // scorer gives up the hammer
    audio.cheer(c.count >= 3);
  }
  game.phase = 'endScore';
  say(`END ${game.end} COMPLETE`,
    c.team === -1 ? 'Blank end.' : `${TEAMS[c.team].name} scores ${c.count}.`);
}

function nextEndOrResult() {
  if (game.end >= game.endsTotal) {
    if (game.score[0] === game.score[1]) {
      game.endsTotal++;
      game.extraEnd = true;
      game.end++;
      banner('TIED — EXTRA END!');
      startEnd();
      return;
    }
    game.phase = 'matchEnd';
    audio.fanfare(game.score[0] > game.score[1]);
    say('MATCH COMPLETE', `Amber ${game.score[0]} — ${game.score[1]} Teal.`);
    return;
  }
  game.end++;
  startEnd();
}

// Aim preview: simulate the delivery (with collisions) and keep the
// thrown stone's path until it stops or makes contact.
function computeAimPath(angle, power, spin) {
  const sim = cloneStones(restingStones());
  const probe = makeStone(game.turnTeam, SHEET.hackX, 0);
  probe.state = 'rest';
  sim.push(probe);
  deliver(probe, angle, power, spin);
  const path = [{ x: probe.x, y: probe.y }];
  let t = 0;
  const dt = 1 / 60;
  while (anyMoving(sim) && t < 20) {
    stepPhysics(sim, dt, 0, null, null);
    t += dt;
    if (path.length === 0 || Math.hypot(probe.x - path[path.length - 1].x,
      probe.y - path[path.length - 1].y) > 0.14) {
      path.push({ x: probe.x, y: probe.y });
    }
    if (probe.touched && t > 0.5) break;
    if (probe.state === 'out') break;
  }
  path.push({ x: probe.x, y: probe.y });
  return path;
}

function spawnBrushSpray(stone, intensity) {
  for (let i = 0; i < 3; i++) {
    game.particles.push({
      x: stone.x + 0.3 + (rng() - 0.5) * 0.25,
      y: stone.y + (rng() - 0.5) * 0.8,
      vx: -0.4 - rng() * 0.5,
      vy: (rng() - 0.5) * 0.9,
      life: 0.35 + rng() * 0.4,
      maxLife: 0.75,
      size: 1.2 + rng() * 2.4 * intensity,
      color: rng() > 0.35 ? '#ffffff' : '#bfe4f7',
    });
  }
}

function spawnClackSparks(x, y, strength) {
  const n = Math.floor(4 + strength * 10);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const v = 0.4 + rng() * 1.1 * strength;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.3 + rng() * 0.35,
      maxLife: 0.65,
      size: 1 + rng() * 2,
      color: '#e8f6ff',
    });
  }
}

function update(dt) {
  game.countingNow = counting(game.stones);
  // Particles always drift (even on frozen screenshot scenes they hold).
  if (!game.frozen) {
    for (const p of game.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
  }
  if (game.paused || game.frozen) return;

  if (game.phase === 'aim') {
    if (game.charging) {
      game.power += game.chargeDir * dt * 52;
      if (game.power >= 100) { game.power = 100; game.chargeDir = -1; }
      if (game.power <= 2) { game.power = 2; game.chargeDir = 1; }
    }
    game.aimPath = computeAimPath(game.aimAngle, game.power, game.spin);
  } else if (game.phase === 'aiThink') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0 && !game.aiShot) {
      const diff = DIFFICULTIES[game.difficultyIndex];
      game.aiShot = chooseShot(restingStones(), 1, diff, rng, game.stonesLeft[1]);
      game.phase = 'aiAim';
      game.aiTimer = 0.85;
      game.aimPath = computeAimPath(game.aiShot.angle, game.aiShot.power, game.aiShot.spin);
      say('TEAL HAS THE CALL', `The skip signals: ${game.aiShot.label.toLowerCase()}.`);
    }
  } else if (game.phase === 'aiAim') {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0 && game.aiShot) {
      const shot = game.aiShot;
      game.aiSweep = ['draw', 'guard', 'freeze'].includes(shot.kind);
      game.aiShotKind = shot.kind;
      throwStone(shot.angle, shot.power, shot.spin, shot.label);
      game.aiShot = null;
    }
  } else if (game.phase === 'sliding') {
    const stone = game.slidingStone;
    // Sweeping: player's scrub / held keys, or the rival's sweepers.
    let target = 0;
    if (game.turnTeam === 0) {
      const scrub = clamp((game.scrubSpeed - 260) / 1500, 0, 1);
      const keys = (game.keys.has('s') || game.keys.has('j') || game.keys.has('k')) ? 0.85 : 0;
      target = Math.max(scrub, keys);
    } else if (game.aiSweep && stone && !stone.touched) {
      // The rival sweepers judge the weight: they only work when the
      // stone is tracking short of where it needs to finish.
      const v = stoneSpeed(stone);
      const stopX = stone.x + (v * v) / (2 * 0.62);
      const wantX = game.aiShotKind === 'guard' ? SHEET.hogX + 1.2 : SHEET.teeX - 0.6;
      if (v > 0.4 && stopX < wantX) target = 0.8;
    }
    game.sweep += (target - game.sweep) * Math.min(1, dt * 9);
    game.scrubSpeed *= Math.pow(0.02, dt); // scrub energy decays fast

    const timeScale = (game.keys.has('f') || game.mouse.down) ? 2.6 : 1;
    stepPhysics(game.stones, dt * timeScale, game.sweep, stone, (strength, x, y) => {
      audio.clack(strength);
      spawnClackSparks(x, y, strength);
    });
    if (stone) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 220) stone.trail.shift();
      if (game.sweep > 0.18 && stoneSpeed(stone) > 0.3) {
        spawnBrushSpray(stone, game.sweep);
      }
    }
    const fastest = Math.max(0, ...game.stones.map(stoneSpeed));
    audio.setRumble(fastest);
    audio.setSweep(game.sweep * clamp(fastest, 0, 1));
    if (!anyMoving(game.stones)) settleShot();
  }
}

// ---- Input handling -------------------------------------------------

function pressButton(id) {
  audio.unlock();
  audio.uiClick();
  if (id === 'help') game.showHelp = true;
  else if (id === 'closeHelp') game.showHelp = false;
  else if (id === 'sound') { game.muted = audio.toggleMute(); }
  else if (id === 'spinLeft') game.spin = game.spin < -0.1 ? 0 : -0.75;
  else if (id === 'spinRight') game.spin = game.spin > 0.1 ? 0 : 0.75;
  else if (id === 'spinNone') game.spin = 0;
  else if (id === 'hint' && game.phase === 'aim') {
    const hint = suggestShot(restingStones(), 0, rng);
    game.aimAngle = hint.angle;
    game.power = Math.round(hint.power);
    game.spin = hint.spin;
    banner(`SKIP: ${hint.label.toUpperCase()}`);
    say('AMBER TO PLAY', `${hint.why} Line and weight set — hold to charge, or ENTER to deliver.`);
  } else if (id.startsWith('diff')) {
    game.difficultyIndex = Number(id.slice(4));
  } else if (id.startsWith('ends')) {
    game.endsTotal = Number(id.slice(4));
  } else if (id === 'start') {
    game.showHelp = false;
    newMatch();
  } else if (id === 'nextEnd') {
    nextEndOrResult();
  } else if (id === 'rematch') {
    newMatch();
  } else if (id === 'toTitle') {
    game.phase = 'title';
    game.stones = [];
    say('Welcome to the club', 'Pick a rival and a match length, then slide out.');
  }
}

attachInput(canvas, game, {
  onMove(p) {
    if (game.phase === 'aim' && !game.charging) {
      const w = screenToWorld(p.x, p.y);
      if (w.x > SHEET.hackX + 0.6) {
        game.aimAngle = clamp(Math.atan2(w.y, w.x - SHEET.hackX), -0.095, 0.095);
      }
    }
  },
  onDown(p) {
    audio.unlock();
    const id = hitButton(game, p);
    if (id) { pressButton(id); return; }
    if (game.showHelp) { game.showHelp = false; return; }
    if (game.phase === 'aim') {
      game.charging = true;
      game.chargeDir = 1;
      game.power = 4;
    }
  },
  onUp() {
    if (game.phase === 'aim' && game.charging) {
      game.charging = false;
      throwStone(game.aimAngle, game.power, game.spin, '');
    }
  },
  onKey(key, down) {
    const k = key.toLowerCase();
    if (down) {
      audio.unlock();
      if (k === 'h') game.showHelp = !game.showHelp;
      else if (k === 'm') game.muted = audio.toggleMute();
      else if (k === 'p' || k === 'escape') game.paused = !game.paused;
      else if (k === 'r' && game.phase !== 'title') newMatch();
      else if (game.phase === 'title' && (k === 'enter' || k === ' ')) newMatch();
      else if (game.phase === 'endScore' && k === 'enter') nextEndOrResult();
      else if (game.phase === 'matchEnd' && k === 'enter') newMatch();
      else if (game.phase === 'aim') {
        if (k === 'a' || k === 'q') game.spin = game.spin < -0.1 ? 0 : -0.75;
        else if (k === 'd' || k === 'e') game.spin = game.spin > 0.1 ? 0 : 0.75;
        else if (k === 'w') game.spin = 0;
        else if (k === 'arrowleft') game.aimAngle = clamp(game.aimAngle - 0.0022, -0.095, 0.095);
        else if (k === 'arrowright') game.aimAngle = clamp(game.aimAngle + 0.0022, -0.095, 0.095);
        else if (k === 'arrowup') game.power = clamp(game.power + 1.5, 2, 100);
        else if (k === 'arrowdown') game.power = clamp(game.power - 1.5, 2, 100);
        else if (k === 'enter') throwStone(game.aimAngle, game.power, game.spin, '');
        else if (k === ' ') {
          game.charging = true;
          game.chargeDir = 1;
          game.power = 4;
        }
      }
    } else if (k === ' ' && game.phase === 'aim' && game.charging) {
      game.charging = false;
      throwStone(game.aimAngle, game.power, game.spin, '');
    }
  },
});

// Fit the 1280x800 stage into the window, letterboxed.
function resize() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging for the entry dossier (real scenes, frozen).
const shot = params.get('shot');
if (shot) {
  stageShot(game, shot, Number(params.get('seed')) || 20261228);
  if (shot === 'aim') {
    game.aimPath = computeAimPath(game.aimAngle, game.power, game.spin);
  }
  game.countingNow = counting(game.stones);
} else {
  // A few stones on the ice behind the title screen.
  stageShot(game, 'title', 20261228);
  game.frozen = false;
  game.phase = 'title';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawScene(ctx, game, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated playtesting.
window.__curling = { game, newMatch, throwStone, pressButton };
