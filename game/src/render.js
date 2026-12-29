// All drawing for Button & Broom: the arena, pebbled ice, house rings,
// granite stones with coloured handles, sweepers and their brush trail,
// the HUD (end / hammer / score), and the title, help, end-score and
// match-result screens. Canvas 2D, internal resolution 1280x800.

import {
  VIEW, SHEET, STONE_R, TEAMS, DIFFICULTIES, END_CHOICES,
  WEIGHT_MARKS, PALETTE, FONT,
} from './config.js';
import { countingStones, distToTee } from './physics.js';
import { makeRng, clamp } from './rng.js';

// World -> screen transform.
export const SCALE = 66;
export const ORIGIN = { x: 64, y: 384 };
export function sx(x) { return ORIGIN.x + (x + 0.5) * SCALE; }
export function sy(y) { return ORIGIN.y + y * SCALE; }
export function screenToWorld(px, py) {
  return { x: (px - ORIGIN.x) / SCALE - 0.5, y: (py - ORIGIN.y) / SCALE };
}

const pebbles = (() => {
  const rng = makeRng(20261228);
  const pts = [];
  for (let i = 0; i < 2600; i++) {
    pts.push({
      x: SHEET.x0 + rng() * (SHEET.x1 - SHEET.x0),
      y: (rng() * 2 - 1) * SHEET.halfWidth,
      r: 0.6 + rng() * 1.5,
      a: 0.05 + rng() * 0.13,
    });
  }
  return pts;
})();

const crowd = (() => {
  const rng = makeRng(777);
  const dots = [];
  const cols = ['#3d5a80', '#98c1d9', '#e0fbfc', '#ee6c4d', '#f5a623', '#7fb069', '#cdb4db'];
  for (let i = 0; i < 900; i++) {
    dots.push({
      x: rng() * VIEW.w,
      y: 86 + rng() * 66,
      r: 2 + rng() * 2.6,
      c: cols[Math.floor(rng() * cols.length)],
      bob: rng() * Math.PI * 2,
    });
  }
  return dots;
})();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT.body}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawScene(ctx, game, time) {
  game.buttons = [];
  drawArena(ctx, time);
  drawSheet(ctx);
  drawAim(ctx, game, time);
  drawTrails(ctx, game);
  drawStones(ctx, game, time);
  drawSweepers(ctx, game, time);
  drawParticles(ctx, game);
  drawHud(ctx, game);
  drawInfoStrip(ctx, game);
  drawControlBar(ctx, game, time);
  if (game.phase === 'title') drawTitle(ctx, game, time);
  if (game.phase === 'endScore') drawEndScore(ctx, game);
  if (game.phase === 'matchEnd') drawMatchEnd(ctx, game, time);
  if (game.showHelp) drawHelp(ctx, game);
  if (game.paused && game.phase !== 'title') drawPaused(ctx);
  if (game.banner && game.banner.until > time) drawBanner(ctx, game, time);
}

function drawArena(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, PALETTE.arena);
  g.addColorStop(1, PALETTE.arenaDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd stands behind the sheet.
  ctx.fillStyle = '#12233d';
  ctx.fillRect(0, 80, VIEW.w, 78);
  for (const d of crowd) {
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(d.x, d.y + Math.sin(time * 2 + d.bob) * 1.1, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Sponsor banners on the far boards.
  const banners = ['FROSTLINE', 'PEBBLE & CO', 'BUTTON & BROOM', 'NORTH SHEET CLUB'];
  banners.forEach((b, i) => {
    const x = 70 + i * 300;
    ctx.fillStyle = i % 2 ? '#f5a623' : '#eaf3fb';
    rr(ctx, x, 160, 270, 30, 6); ctx.fill();
    text(ctx, b, x + 135, 176, 19, i % 2 ? '#4a2c00' : '#173a5e', 'center', 800);
  });
}

function drawSheet(ctx) {
  const x0 = sx(SHEET.x0 - 0.35);
  const x1 = sx(SHEET.x1 + 0.35);
  const y0 = sy(-SHEET.halfWidth - 0.32);
  const y1 = sy(SHEET.halfWidth + 0.32);
  // Boards.
  ctx.fillStyle = PALETTE.board;
  rr(ctx, x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.boardTrim;
  ctx.lineWidth = 3;
  rr(ctx, x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20, 14); ctx.stroke();
  // Ice.
  const ice = ctx.createLinearGradient(0, y0, 0, y1);
  ice.addColorStop(0, PALETTE.iceHi);
  ice.addColorStop(0.5, PALETTE.iceMid);
  ice.addColorStop(1, PALETTE.iceLo);
  ctx.fillStyle = ice;
  rr(ctx, x0, y0, x1 - x0, y1 - y0, 8); ctx.fill();
  // Pebble texture.
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skate-scratch sheen down the middle.
  const sheen = ctx.createLinearGradient(sx(0), 0, sx(16.6), 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x0, sy(-0.9), x1 - x0, 1.8 * SCALE);

  const line = (x, color, w = 2) => {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(sx(x), sy(-SHEET.halfWidth));
    ctx.lineTo(sx(x), sy(SHEET.halfWidth));
    ctx.stroke();
  };
  // Side lines and centre line.
  ctx.strokeStyle = PALETTE.lineStrong; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sx(SHEET.x0), sy(-SHEET.halfWidth));
  ctx.lineTo(sx(SHEET.x1), sy(-SHEET.halfWidth));
  ctx.moveTo(sx(SHEET.x0), sy(SHEET.halfWidth));
  ctx.lineTo(sx(SHEET.x1), sy(SHEET.halfWidth));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(76,108,140,0.55)'; ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(sx(SHEET.x0), sy(0));
  ctx.lineTo(sx(SHEET.x1), sy(0));
  ctx.stroke();
  ctx.setLineDash([]);
  line(SHEET.hogX, PALETTE.hogRed, 7);           // far hog line
  line(SHEET.backX, PALETTE.lineStrong, 3);      // back line
  line(SHEET.teeX, 'rgba(76,108,140,0.7)', 2);   // tee line
  text(ctx, 'HOG LINE', sx(SHEET.hogX), sy(SHEET.halfWidth) + 16, 13, PALETTE.hogRed, 'center', 800);
  text(ctx, 'BACK LINE', sx(SHEET.backX), sy(SHEET.halfWidth) + 16, 13, PALETTE.lineStrong, 'center', 800);

  // The house: concentric rings around the button.
  const cx = sx(SHEET.teeX);
  const cy = sy(0);
  const ringCols = [PALETTE.ringBlue, PALETTE.ringWhite, PALETTE.ringRed, PALETTE.ringWhite];
  SHEET.rings.forEach((r, i) => {
    ctx.fillStyle = ringCols[i];
    ctx.beginPath();
    ctx.arc(cx, cy, r * SCALE, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,38,60,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  ctx.fillStyle = PALETTE.ringRed;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'THE HOUSE', cx, cy - SHEET.houseR * SCALE - 15, 14, PALETTE.lineStrong, 'center', 800);

  // Hack: the foothold stones are delivered from.
  ctx.fillStyle = '#33475e';
  rr(ctx, sx(SHEET.hackX) - 26, sy(0) - 7, 34, 14, 4); ctx.fill();
  ctx.fillStyle = '#5b7a99';
  rr(ctx, sx(SHEET.hackX) - 26, sy(0) - 7, 10, 14, 4); ctx.fill();
  text(ctx, 'HACK', sx(SHEET.hackX) - 9, sy(0) + 30, 12, PALETTE.lineStrong, 'center', 800);
}

function drawAim(ctx, game, time) {
  if (!game.aimPath || game.aimPath.length < 2) return;
  const team = TEAMS[game.turnTeam];
  ctx.save();
  ctx.strokeStyle = team.main;
  ctx.lineWidth = 5.5;
  ctx.setLineDash([1, 15]);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  game.aimPath.forEach((p, i) => {
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y));
    else ctx.lineTo(sx(p.x), sy(p.y));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // Ghost stone where the preview comes to rest.
  const end = game.aimPath[game.aimPath.length - 1];
  ctx.globalAlpha = 0.55 + Math.sin(time * 5) * 0.15;
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx(end.x), sy(end.y), STONE_R * SCALE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawTrails(ctx, game) {
  // The polished brush trail left behind a swept stone: a bright ribbon
  // of scrubbed ice along the stone's path.
  for (const s of game.stones) {
    if (!s.trail || s.trail.length < 2) continue;
    if (s.state !== 'sliding' && !game.stagedTrail) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let pass = 0; pass < 3; pass++) {
      ctx.strokeStyle = pass === 0
        ? 'rgba(120,190,235,0.35)'
        : pass === 1 ? 'rgba(210,240,255,0.55)' : 'rgba(255,255,255,0.8)';
      ctx.lineWidth = pass === 0 ? 30 : pass === 1 ? 17 : 6;
      ctx.beginPath();
      s.trail.forEach((p, i) => {
        const wob = Math.sin(i * 1.7) * (pass === 2 ? 3.5 : 0);
        if (i === 0) ctx.moveTo(sx(p.x), sy(p.y) + wob);
        else ctx.lineTo(sx(p.x), sy(p.y) + wob);
      });
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawStone(ctx, s, opts = {}) {
  const x = sx(s.x);
  const y = sy(s.y);
  const r = STONE_R * SCALE;
  const team = TEAMS[s.team];
  // Shadow.
  ctx.fillStyle = 'rgba(18,38,60,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, r * 1.02, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r);
  g.addColorStop(0, '#f2f5f7');
  g.addColorStop(0.55, '#c9d2d9');
  g.addColorStop(1, '#8fa0ac');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Striking band in team colour.
  ctx.strokeStyle = team.main;
  ctx.lineWidth = r * 0.34;
  ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  // Handle: a bar across the top, rotated by the stone's turn.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.angle || 0);
  ctx.fillStyle = team.dark;
  rr(ctx, -r * 0.55, -r * 0.14, r * 1.1, r * 0.28, r * 0.13); ctx.fill();
  ctx.fillStyle = team.light;
  rr(ctx, -r * 0.55, -r * 0.14, r * 1.1, r * 0.1, r * 0.05); ctx.fill();
  ctx.restore();
  // Specular dot.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.16, 0, Math.PI * 2); ctx.fill();
  if (opts.counting) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawStones(ctx, game, time) {
  const counting = new Set(countingStones(game.stones).map((s) => s.id));
  const sorted = [...game.stones]
    .filter((s) => s.state !== 'out')
    .sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    drawStone(ctx, s, { counting: counting.has(s.id) });
  }
  // "SHOT" tag over the stone currently lying shot.
  const shot = game.stones
    .filter((s) => s.state !== 'out' && distToTee(s) <= SHEET.houseR + STONE_R)
    .sort((a, b) => distToTee(a) - distToTee(b))[0];
  if (shot && game.phase !== 'title') {
    const x = sx(shot.x);
    const y = sy(shot.y) - STONE_R * SCALE - 16 + Math.sin(time * 3) * 1.5;
    ctx.fillStyle = PALETTE.gold;
    rr(ctx, x - 27, y - 11, 54, 22, 11); ctx.fill();
    text(ctx, 'SHOT', x, y + 1, 14, '#4a2c00', 'center', 900);
  }
  // Ready stone waiting at the hack pulses gently.
  const ready = game.stones.find((s) => s.state === 'ready');
  if (ready) {
    ctx.strokeStyle = TEAMS[ready.team].main;
    ctx.globalAlpha = 0.55 + Math.sin(time * 4) * 0.3;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx(ready.x), sy(ready.y), STONE_R * SCALE + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// Two sweepers flanking the sliding stone, brooms scrubbing the ice
// just ahead of it. Drawn top-down: jacket, head, broom shaft and head.
function drawSweepers(ctx, game, time) {
  const s = game.slidingStone;
  if (!s || (game.sweep <= 0.03 && !game.stagedTrail)) return;
  const team = TEAMS[s.team];
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const ux = s.vx / speed;
  const uy = s.vy / speed;
  const px = -uy;
  const py = ux;
  for (const side of [-1, 1]) {
    const scrub = Math.sin(time * 26 + side * 2.1) * 0.09;
    const bx = s.x + ux * 0.34 + px * side * 0.3;
    const by = s.y + uy * 0.34 + py * side * 0.3;
    const brushX = bx + ux * scrub;
    const brushY = by + uy * scrub;
    const bodyX = s.x + ux * 0.05 + px * side * 0.62;
    const bodyY = s.y + uy * 0.05 + py * side * 0.62;
    // Broom shaft.
    ctx.strokeStyle = '#7a4a21';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx(bodyX), sy(bodyY));
    ctx.lineTo(sx(brushX), sy(brushY));
    ctx.stroke();
    // Brush head.
    ctx.save();
    ctx.translate(sx(brushX), sy(brushY));
    ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = team.main;
    rr(ctx, -5, -17, 10, 34, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = -14; i <= 14; i += 5) ctx.fillRect(3, i, 5, 2.4);
    ctx.restore();
    // Body: jacket capsule + head + legs trailing.
    ctx.strokeStyle = '#26374a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(sx(bodyX), sy(bodyY));
    ctx.lineTo(sx(bodyX - ux * 0.34 + px * side * 0.1), sy(bodyY - uy * 0.34 + py * side * 0.1));
    ctx.moveTo(sx(bodyX), sy(bodyY));
    ctx.lineTo(sx(bodyX - ux * 0.3 - px * side * 0.12), sy(bodyY - uy * 0.3 - py * side * 0.12));
    ctx.stroke();
    const jg = ctx.createRadialGradient(
      sx(bodyX) - 4, sy(bodyY) - 5, 3, sx(bodyX), sy(bodyY), 17);
    jg.addColorStop(0, team.light);
    jg.addColorStop(1, team.dark);
    ctx.fillStyle = jg;
    ctx.beginPath();
    ctx.ellipse(sx(bodyX), sy(bodyY), 16, 13, Math.atan2(uy, ux), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(18,38,60,0.4)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Head with team cap.
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath(); ctx.arc(sx(bodyX + ux * 0.1), sy(bodyY + uy * 0.1), 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(sx(bodyX + ux * 0.1), sy(bodyY + uy * 0.1), 8, Math.atan2(uy, ux) - 1.9, Math.atan2(uy, ux) + 1.9);
    ctx.fill();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = a * 0.9;
    ctx.beginPath();
    ctx.arc(sx(p.x), sy(p.y), p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function hammerIcon(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#8a5a2b';
  rr(ctx, -2.5, -2, 5, 20, 2); ctx.fill();
  ctx.fillStyle = color;
  rr(ctx, -11, -12, 22, 11, 3); ctx.fill();
  ctx.restore();
}

function drawHud(ctx, game) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW.w, 80);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 80, VIEW.w, 3);
  text(ctx, 'BUTTON & BROOM', 24, 30, 22, PALETTE.text, 'left', 900);
  text(ctx, 'CURLING CLUB', 27, 57, 14, PALETTE.muted, 'left', 700);

  // End + hammer, centre-left.
  const endLabel = game.extraEnd ? `EXTRA END` : `END ${game.end} / ${game.endsTotal}`;
  text(ctx, endLabel, 362, 30, 26, PALETTE.text, 'center', 900);
  const hammerTeam = TEAMS[game.hammer];
  hammerIcon(ctx, 280, 58, hammerTeam.main);
  text(ctx, `HAMMER: ${hammerTeam.name}`, 368, 58, 17, hammerTeam.light, 'center', 800);

  // Score, centre.
  TEAMS.forEach((team, i) => {
    const cx = i === 0 ? 560 : 800;
    ctx.fillStyle = team.main;
    rr(ctx, cx - 105, 12, 210, 56, 12); ctx.fill();
    text(ctx, team.name, cx - 58, 40, 21, team.ink, 'center', 900);
    text(ctx, String(game.score[i]), cx + 52, 41, 40, team.ink, 'center', 900);
    if (game.turnTeam === i && game.phase !== 'title' && game.phase !== 'matchEnd') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      rr(ctx, cx - 105, 12, 210, 56, 12); ctx.stroke();
    }
  });
  text(ctx, '—', 680, 40, 30, PALETTE.muted, 'center', 900);

  // Stones remaining as pips, right.
  TEAMS.forEach((team, i) => {
    const y = 27 + i * 30;
    text(ctx, team.short, 945, y, 15, team.light, 'left', 800);
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = k < game.stonesLeft[i] ? team.main : 'rgba(157,184,207,0.25)';
      ctx.beginPath();
      ctx.arc(992 + k * 24, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(234,243,251,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
  button(ctx, game, 'help', 1196, 14, 62, 52, '?', 26);
}

export function button(ctx, game, id, x, y, w, h, label, size = 18, opts = {}) {
  const hover = game.mouse.x >= x && game.mouse.x <= x + w &&
    game.mouse.y >= y && game.mouse.y <= y + h;
  ctx.fillStyle = opts.fill || (hover ? '#2b5a86' : '#1b3c5e');
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.edge || PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, size, opts.ink || PALETTE.text, 'center', 800);
  game.buttons.push({ id, x, y, w, h });
}

function drawInfoStrip(ctx, game) {
  const y = 598;
  ctx.fillStyle = 'rgba(13,30,52,0.92)';
  rr(ctx, 24, y, VIEW.w - 48, 92, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.4;
  rr(ctx, 24, y, VIEW.w - 48, 92, 14); ctx.stroke();

  // Left: the call / status line.
  text(ctx, game.statusTitle, 48, y + 27, 23, PALETTE.text, 'left', 900);
  text(ctx, game.statusLine, 48, y + 60, 18, PALETTE.muted, 'left', 600);

  // Centre: per-end scoreboard.
  const bx = 660;
  text(ctx, 'END', bx, y + 20, 13, PALETTE.muted, 'center', 800);
  for (let e = 1; e <= game.endsTotal; e++) {
    const cx = bx + 42 + (e - 1) * 44;
    text(ctx, String(e), cx, y + 20, 14, e === game.end ? PALETTE.gold : PALETTE.muted, 'center', 800);
    TEAMS.forEach((team, i) => {
      const v = game.endScores[e - 1] ? game.endScores[e - 1][i] : null;
      ctx.fillStyle = v ? team.main : 'rgba(157,184,207,0.14)';
      rr(ctx, cx - 17, y + 32 + i * 27, 34, 23, 5); ctx.fill();
      if (v !== null && v !== undefined) {
        text(ctx, String(v), cx, y + 44 + i * 27, 16, v ? team.ink : PALETTE.muted, 'center', 900);
      }
    });
  }
  // Right: counting now.
  const c = game.countingNow;
  if (c && c.team !== -1) {
    const team = TEAMS[c.team];
    text(ctx, 'COUNTING', 1168, y + 24, 14, PALETTE.muted, 'center', 800);
    text(ctx, `${team.name} +${c.count}`, 1168, y + 56, 27, team.light, 'center', 900);
  } else {
    text(ctx, 'COUNTING', 1168, y + 24, 14, PALETTE.muted, 'center', 800);
    text(ctx, '— blank —', 1168, y + 56, 21, PALETTE.muted, 'center', 700);
  }
}

function drawControlBar(ctx, game, time) {
  const y = 704;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, y, VIEW.w, VIEW.h - y);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, y, VIEW.w, 3);

  // Spin (handle) selector.
  text(ctx, 'HANDLE / CURL', 120, y + 22, 14, PALETTE.muted, 'center', 800);
  button(ctx, game, 'spinLeft', 30, y + 36, 58, 44, '◀', 20,
    game.spin < -0.1 ? { fill: TEAMS[0].main, ink: TEAMS[0].ink } : {});
  button(ctx, game, 'spinNone', 92, y + 36, 58, 44, '—', 20,
    Math.abs(game.spin) <= 0.1 ? { fill: TEAMS[0].main, ink: TEAMS[0].ink } : {});
  button(ctx, game, 'spinRight', 154, y + 36, 58, 44, '▶', 20,
    game.spin > 0.1 ? { fill: TEAMS[0].main, ink: TEAMS[0].ink } : {});
  text(ctx, game.spin < -0.1 ? 'curls left' : game.spin > 0.1 ? 'curls right' : 'straight',
    120, y + 87, 12, PALETTE.muted, 'center', 600);

  // Power meter with weight markers.
  const mx = 270;
  const mw = 560;
  text(ctx, 'WEIGHT — hold mouse / SPACE to charge, release to deliver', mx + mw / 2, y + 22, 15, PALETTE.muted, 'center', 800);
  ctx.fillStyle = '#12263c';
  rr(ctx, mx, y + 36, mw, 30, 8); ctx.fill();
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#57c785');
  grad.addColorStop(0.45, '#ffc94d');
  grad.addColorStop(0.75, '#f08c3c');
  grad.addColorStop(1, '#e5484d');
  ctx.fillStyle = grad;
  const pw = (clamp(game.power, 0, 100) / 100) * mw;
  if (pw > 4) { rr(ctx, mx, y + 36, pw, 30, 8); ctx.fill(); }
  ctx.strokeStyle = PALETTE.panelEdge;
  rr(ctx, mx, y + 36, mw, 30, 8); ctx.stroke();
  for (const mark of WEIGHT_MARKS) {
    const x = mx + (mark.power / 100) * mw;
    ctx.strokeStyle = 'rgba(234,243,251,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + 33); ctx.lineTo(x, y + 69); ctx.stroke();
    text(ctx, mark.label, x, y + 82, 13, PALETTE.muted, 'center', 800);
  }
  text(ctx, `${Math.round(game.power)}`, mx + mw + 34, y + 52, 30, PALETTE.text, 'center', 900);

  // Sweep meter.
  const sxp = 930;
  text(ctx, 'SWEEP!', sxp + 70, y + 22, 15, game.sweep > 0.05 ? PALETTE.gold : PALETTE.muted, 'center', 900);
  ctx.fillStyle = '#12263c';
  rr(ctx, sxp, y + 36, 140, 30, 8); ctx.fill();
  ctx.fillStyle = '#57b6e8';
  if (game.sweep > 0.02) { rr(ctx, sxp, y + 36, 140 * clamp(game.sweep, 0, 1), 30, 8); ctx.fill(); }
  ctx.strokeStyle = PALETTE.panelEdge;
  rr(ctx, sxp, y + 36, 140, 30, 8); ctx.stroke();
  text(ctx, 'scrub mouse / hold S', sxp + 70, y + 82, 13, PALETTE.muted, 'center', 600);

  button(ctx, game, 'hint', 1100, y + 32, 72, 48, 'HINT', 17);
  button(ctx, game, 'sound', 1182, y + 32, 72, 48, game.muted ? 'MUTE' : 'SOUND', 15);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,20,38,0.94)';
  rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.5;
  rr(ctx, x, y, w, h, 20); ctx.stroke();
}

function drawTitle(ctx, game, time) {
  ctx.fillStyle = 'rgba(5,12,24,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 290, 128, 700, 470);
  text(ctx, 'BUTTON & BROOM', 640, 196, 58, PALETTE.text, 'center', 900);
  text(ctx, 'A CURLING CLUB GAME', 640, 240, 20, PALETTE.gold, 'center', 800);
  text(ctx, 'Out-draw, out-guard and out-peel the teal skip.', 640, 278, 19, PALETTE.muted, 'center', 600);
  text(ctx, 'Closest stone to the button scores — every stone closer than theirs counts.', 640, 304, 17, PALETTE.muted, 'center', 600);

  text(ctx, 'RIVAL', 640, 348, 15, PALETTE.muted, 'center', 800);
  DIFFICULTIES.forEach((d, i) => {
    const x = 392 + i * 168;
    button(ctx, game, `diff${i}`, x, 364, 156, 48, d.label, 19,
      game.difficultyIndex === i ? { fill: TEAMS[1].main, ink: TEAMS[1].ink } : {});
  });
  text(ctx, DIFFICULTIES[game.difficultyIndex].blurb, 640, 434, 16, PALETTE.muted, 'center', 600);

  text(ctx, 'MATCH LENGTH', 640, 468, 15, PALETTE.muted, 'center', 800);
  END_CHOICES.forEach((n, i) => {
    const x = 508 + i * 140;
    button(ctx, game, `ends${n}`, x, 484, 124, 44, `${n} ENDS`, 18,
      game.endsTotal === n ? { fill: TEAMS[0].main, ink: TEAMS[0].ink } : {});
  });
  const pulse = 0.5 + Math.sin(time * 3.2) * 0.5;
  button(ctx, game, 'start', 490, 542, 300, 44, '▶  SLIDE OUT', 21,
    { fill: pulse > 0.5 ? '#f5a623' : '#e0951a', ink: '#4a2c00', edge: '#ffd27a' });
}

function drawEndScore(ctx, game) {
  ctx.fillStyle = 'rgba(5,12,24,0.42)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 390, 210, 500, 300);
  const r = game.lastEndResult;
  text(ctx, `END ${r.end} COMPLETE`, 640, 262, 34, PALETTE.text, 'center', 900);
  if (r.team === -1) {
    text(ctx, 'Blank end — nobody scores.', 640, 318, 24, PALETTE.muted, 'center', 700);
    text(ctx, `${TEAMS[game.hammer].name} keeps the hammer.`, 640, 356, 20, TEAMS[game.hammer].light, 'center', 700);
  } else {
    const team = TEAMS[r.team];
    text(ctx, `${team.name} scores ${r.count}`, 640, 322, 40, team.light, 'center', 900);
    text(ctx, r.team === 0 ? 'The house is yours. Lovely weight.' : 'Teal takes the end. Answer next end.',
      640, 366, 19, PALETTE.muted, 'center', 600);
  }
  text(ctx, `AMBER ${game.score[0]} — ${game.score[1]} TEAL`, 640, 410, 28, PALETTE.text, 'center', 900);
  button(ctx, game, 'nextEnd', 520, 442, 240, 48,
    game.end >= game.endsTotal && game.score[0] !== game.score[1] ? 'FINAL RESULT' : 'NEXT END ▶', 19,
    { fill: TEAMS[0].main, ink: TEAMS[0].ink });
}

function drawMatchEnd(ctx, game, time) {
  ctx.fillStyle = 'rgba(5,12,24,0.5)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 340, 180, 600, 380);
  const winner = game.score[0] > game.score[1] ? 0 : 1;
  const team = TEAMS[winner];
  // Little trophy.
  ctx.save();
  ctx.translate(640, 258 + Math.sin(time * 2.4) * 4);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(-34, -30); ctx.lineTo(34, -30); ctx.lineTo(26, 12);
  ctx.quadraticCurveTo(0, 30, -26, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(-40, -12, 16, Math.PI * 0.5, Math.PI * 1.6); ctx.stroke();
  ctx.beginPath(); ctx.arc(40, -12, 16, Math.PI * 1.4, Math.PI * 0.5); ctx.stroke();
  ctx.fillRect(-6, 26, 12, 16);
  ctx.fillRect(-24, 42, 48, 9);
  ctx.restore();
  text(ctx, winner === 0 ? 'YOU WIN THE MATCH!' : 'TEAL WINS THE MATCH', 640, 352, 42, team.light, 'center', 900);
  text(ctx, `AMBER ${game.score[0]} — ${game.score[1]} TEAL`, 640, 404, 34, PALETTE.text, 'center', 900);
  text(ctx, winner === 0
    ? 'Champion of the sheet. The broom is yours.'
    : 'A fine game — the skip was just colder today.', 640, 446, 19, PALETTE.muted, 'center', 600);
  button(ctx, game, 'rematch', 440, 482, 190, 50, 'REMATCH', 19,
    { fill: TEAMS[0].main, ink: TEAMS[0].ink });
  button(ctx, game, 'toTitle', 650, 482, 190, 50, 'TITLE', 19);
}

function drawHelp(ctx, game) {
  ctx.fillStyle = 'rgba(5,12,24,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 300, 96, 680, 560);
  text(ctx, 'HOW TO CURL', 640, 146, 38, PALETTE.text, 'center', 900);
  const lines = [
    ['AIM', 'Move the mouse — the dotted line previews the curl.'],
    ['HANDLE', 'A / D or ◀ ▶ buttons set spin: the stone bends that way.'],
    ['DELIVER', 'Hold mouse or SPACE to charge weight, release to slide.'],
    ['FINE AIM', 'Arrow keys nudge line and weight. ENTER delivers.'],
    ['SWEEP', 'While it slides, scrub the mouse or hold S / J-K.'],
    ['', 'Sweeping makes it run farther and straighter.'],
    ['SCORING', 'Only the team closest to the button scores:'],
    ['', 'one point per stone closer than the rival’s best.'],
    ['HAMMER', 'Last stone of the end. Score and you give it up;'],
    ['', 'blank the end and you keep it.'],
    ['SHOTS', 'DRAW into the rings · GUARD in front · TAKEOUT theirs'],
    ['', 'PEEL both out · FREEZE against their shot stone.'],
    ['KEYS', 'H help · P pause · M mute · R restart · hold F to fast-forward.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 196 + i * 32;
    if (k) text(ctx, k, 470, y, 17, PALETTE.gold, 'right', 900);
    text(ctx, v, 492, y, 17, PALETTE.text, 'left', 600);
  });
  button(ctx, game, 'closeHelp', 545, 596, 190, 44, 'BACK TO ICE', 18,
    { fill: TEAMS[0].main, ink: TEAMS[0].ink });
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5,12,24,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'PAUSED', 640, 370, 54, PALETTE.text, 'center', 900);
  text(ctx, 'Press P to resume', 640, 420, 20, PALETTE.muted, 'center', 600);
}

function drawBanner(ctx, game, time) {
  const remain = game.banner.until - time;
  const a = clamp(remain / 0.4, 0, 1) * clamp((game.banner.dur - remain) / 0.25, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(8,20,38,0.9)';
  rr(ctx, 440, 196, 400, 58, 16); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  rr(ctx, 440, 196, 400, 58, 16); ctx.stroke();
  text(ctx, game.banner.text, 640, 226, 26, PALETTE.text, 'center', 900);
  ctx.restore();
}
