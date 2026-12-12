// All drawing for Echo Twin: twin ink-and-paper mazes, the mirror column
// between them, the atlas that fills as you explore, and every overlay.
// The cover screenshot is this same frame mid-run: both mazes, both doors,
// the timer, the move count and the atlas are visible at once.
import { PALETTE as P, FONT, DISPLAY_FONT } from './config.js';
import { DIRS, cellKey, edgeKey, mirrorDir, shuttersClosed, movesUntilShutterFlip, isRoosted } from './maze.js';
import { LEVELS } from './levels.js';

export const LAYOUT = {
  solPanel: { x: 22, y: 88, w: 556, h: 552 },
  lunaPanel: { x: 702, y: 88, w: 556, h: 552 },
  mirror: { x: 590, y: 88, w: 100, h: 552 },
  footer: { x: 22, y: 652, w: 1236, h: 132 },
};
export function mazeRect(panel, def) {
  const area = { x: panel.x + 20, y: panel.y + 58, w: panel.w - 40, h: panel.h - 78 };
  const cell = Math.min(area.w / def.w, area.h / def.h);
  return {
    x: area.x + (area.w - cell * def.w) / 2,
    y: area.y + (area.h - cell * def.h) / 2,
    cell, w: cell * def.w, h: cell * def.h,
  };
}
export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, str, x, y, size, color, align = 'left', weight = 700, font = FONT) {
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color, align = 'left') {
  ctx.font = '600 ' + size + 'px ' + FONT;
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, align, 600);
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, align, 600);
  return cy;
}

function drawPaper(ctx, time) {
  ctx.fillStyle = P.paper;
  ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = 'rgba(34,48,60,0.055)';
  for (let x = 18; x < 1280; x += 36) for (let y = 16; y < 800; y += 36) {
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  // Slow drifting motes of dust over the paper.
  ctx.fillStyle = 'rgba(242,178,52,0.35)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + time * 0.008 * (1 + (i % 3))) % 1280;
    const y = (i * 97 + Math.sin(time / 900 + i) * 14 + 800) % 800;
    ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
}

function drawHeader(ctx, game) {
  text(ctx, 'ECHO TWIN', 24, 34, 34, P.ink, 'left', 800, DISPLAY_FONT);
  text(ctx, 'two moths · one set of keys · the right one is mirrored', 26, 64, 15, P.inkSoft, 'left', 600);
  const def = game.level.def;
  const pill = 'CHAPTER ' + (game.levelIndex + 1) + ' / 8 — ' + def.name.toUpperCase();
  rr(ctx, 470, 16, 340, 40, 20);
  ctx.fillStyle = P.ink; ctx.fill();
  text(ctx, pill, 640, 37, 15, '#fff7e6', 'center', 800);
  const explored = game.exploredPercent();
  const chips = [
    ['TIME', formatTime(game.elapsed())],
    ['MOVES', game.state.moves + ' / par ' + game.level.par],
    ['ATLAS', explored + '% filled'],
    ['SHARDS', game.level.def.shards ? (game.state.shardA ? '◆' : '◇') + ' ' + (game.state.shardB ? '◆' : '◇') : '— none —'],
  ];
  chips.forEach(([label, value], i) => {
    const x = 838 + i * 108;
    rr(ctx, x, 12, 100, 56, 12);
    ctx.fillStyle = P.panel; ctx.fill();
    ctx.strokeStyle = 'rgba(34,48,60,0.16)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, label, x + 50, 27, 11, P.inkSoft, 'center', 800);
    text(ctx, value, x + 50, 50, i === 1 ? 16 : 19, P.ink, 'center', 800);
  });
}

function drawDoor(ctx, cx, cy, cell, open, time, label, labelDx = 0) {
  const w = cell * 0.62, h = cell * 0.8;
  const pulse = 0.5 + 0.5 * Math.sin(time / 320);
  if (open) {
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.15);
    glow.addColorStop(0, 'rgba(127,224,168,' + (0.55 + pulse * 0.3) + ')');
    glow.addColorStop(1, 'rgba(127,224,168,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 1.15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = open ? P.exit : '#9aa5a0';
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h / 6);
  ctx.quadraticCurveTo(cx, cy - h * 0.72, cx + w / 2, cy - h / 6);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = open ? '#eafff1' : '#d8dcd6';
  const iw = w * 0.62, ih = h * 0.78;
  ctx.beginPath();
  ctx.moveTo(cx - iw / 2, cy + h / 2);
  ctx.lineTo(cx - iw / 2, cy - ih / 6);
  ctx.quadraticCurveTo(cx, cy - ih * 0.72, cx + iw / 2, cy - ih / 6);
  ctx.lineTo(cx + iw / 2, cy + h / 2);
  ctx.closePath(); ctx.fill();
  if (!open) {
    ctx.strokeStyle = P.ink; ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.3, cy); ctx.lineTo(cx + w * 0.3, cy);
    ctx.stroke();
    ctx.fillStyle = P.ink;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.1, 0, Math.PI * 2); ctx.fill();
  }
  const labelSize = Math.max(11, cell * 0.3);
  ctx.font = '900 ' + labelSize + 'px ' + FONT;
  const labelW = ctx.measureText(label).width + 12;
  rr(ctx, cx + labelDx - labelW / 2, cy + h / 2 + cell * 0.22 - labelSize * 0.72, labelW, labelSize * 1.44, labelSize * 0.7);
  ctx.fillStyle = 'rgba(255,250,240,0.92)'; ctx.fill();
  text(ctx, label, cx + labelDx, cy + h / 2 + cell * 0.22, labelSize, open ? P.exit : P.inkSoft, 'center', 900);
}

function drawShard(ctx, cx, cy, cell, color, time) {
  const bob = Math.sin(time / 280) * cell * 0.06;
  const r = cell * 0.3;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.shadowColor = color; ctx.shadowBlur = 14;
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 0.7, r * 0.7);
  ctx.restore();
}

function drawPortal(ctx, cx, cy, cell, time, phase) {
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = ring % 2 ? '#7db8ec' : P.portal;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.16 + ring * 0.11), time / 500 + phase + ring, time / 500 + phase + ring + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.fillStyle = '#dff0ff';
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.09, 0, Math.PI * 2); ctx.fill();
}

function drawCurrentArrow(ctx, cx, cy, cell, dir, time) {
  const d = DIRS[dir];
  const slide = ((time / 420) % 1 - 0.5) * cell * 0.22;
  ctx.save();
  ctx.translate(cx + d.x * slide, cy + d.y * slide);
  ctx.rotate(Math.atan2(d.y, d.x));
  ctx.fillStyle = 'rgba(46,127,217,0.85)';
  const s = cell * 0.34;
  ctx.beginPath();
  ctx.moveTo(s * 0.7, 0); ctx.lineTo(-s * 0.25, -s * 0.55); ctx.lineTo(-s * 0.05, 0);
  ctx.lineTo(-s * 0.25, s * 0.55); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawMoth(ctx, cx, cy, cell, bodyColor, wingColor, time, facing, roosted) {
  const flap = roosted ? 0.25 : Math.sin(time / 55) * 0.55;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing, 1);
  ctx.fillStyle = 'rgba(34,48,60,0.18)';
  ctx.beginPath(); ctx.ellipse(0, cell * 0.3, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  for (const sideSign of [-1, 1]) {
    ctx.save();
    ctx.rotate(sideSign * (0.65 + flap * 0.45));
    ctx.fillStyle = wingColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.ellipse(cell * 0.3, 0, cell * 0.34, cell * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(cell * 0.24, cell * 0.14, cell * 0.24, cell * 0.12, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = bodyColor;
  ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.17, cell * 0.27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P.ink;
  ctx.beginPath(); ctx.arc(0, -cell * 0.24, cell * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-cell * 0.055, -cell * 0.27, cell * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cell * 0.055, -cell * 0.27, cell * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.ink; ctx.lineWidth = Math.max(1.5, cell * 0.045); ctx.lineCap = 'round';
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sideSign * cell * 0.06, -cell * 0.36);
    ctx.quadraticCurveTo(sideSign * cell * 0.2, -cell * 0.55, sideSign * cell * 0.3, -cell * 0.5);
    ctx.stroke();
    ctx.fillStyle = bodyColor;
    ctx.beginPath(); ctx.arc(sideSign * cell * 0.3, -cell * 0.5, cell * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMazePanel(ctx, game, sideName, panel, time) {
  const level = game.level;
  const side = sideName === 'sol' ? level.sol : level.luna;
  const isSol = sideName === 'sol';
  const wall = isSol ? P.solWall : P.lunaWall;
  const floor = isSol ? P.solFloor : P.lunaFloor;
  const visitedFill = isSol ? P.solVisited : P.lunaVisited;
  const trailColor = isSol ? P.solTrail : P.lunaTrail;
  const mothColor = isSol ? P.gold : P.violet;
  const explored = isSol ? game.exploredA : game.exploredB;
  const trail = isSol ? game.trailA : game.trailB;
  const hasShard = isSol ? game.state.shardA : game.state.shardB;
  const roosted = isRoosted(side, isSol ? game.state.a : game.state.b, hasShard);
  const mirrored = game.mirroredSide === sideName;

  ctx.save();
  ctx.shadowColor = P.shadow; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  rr(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.fillStyle = P.panel; ctx.fill();
  ctx.restore();
  rr(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.strokeStyle = wall; ctx.lineWidth = 3; ctx.stroke();

  drawMoth(ctx, panel.x + 34, panel.y + 30, 30, mothColor, isSol ? '#ffd98a' : '#c4aef0', time, isSol ? 1 : -1, roosted);
  text(ctx, isSol ? 'SOL' : 'LUNA', panel.x + 62, panel.y + 30, 24, wall, 'left', 900, DISPLAY_FONT);
  const role = roosted ? 'HOME — roosted at the door ✓'
    : mirrored ? 'MIRRORED  ←→'
    : 'follows your keys exactly';
  text(ctx, role, panel.x + 140, panel.y + 30, 15, roosted ? P.exit : P.inkSoft, 'left', 700);
  if (level.def.shards) {
    text(ctx, hasShard ? 'shard ◆ carried' : 'shard ◇ out there',
      panel.x + panel.w - 18, panel.y + 30, 14, hasShard ? mothColor : P.inkSoft, 'right', 800);
  }

  const rect = mazeRect(panel, level.def);
  const cell = rect.cell;
  const shake = game.shake[sideName] > 0 ? Math.sin(time / 18) * 3 * game.shake[sideName] : 0;
  ctx.save();
  ctx.translate(shake, 0);
  rr(ctx, rect.x - 6, rect.y - 6, rect.w + 12, rect.h + 12, 10);
  ctx.fillStyle = floor; ctx.fill();

  // Floor: checker, frost, currents, then the explored wash that fills the map.
  for (let y = 0; y < level.def.h; y++) for (let x = 0; x < level.def.w; x++) {
    const px = rect.x + x * cell, py = rect.y + y * cell;
    if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(34,48,60,0.045)'; ctx.fillRect(px, py, cell, cell); }
    if (side.slick.has(cellKey(x, y))) {
      ctx.fillStyle = P.frost; ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + cell * 0.2, py + cell * 0.75);
      ctx.lineTo(px + cell * 0.55, py + cell * 0.3);
      ctx.moveTo(px + cell * 0.45, py + cell * 0.8);
      ctx.lineTo(px + cell * 0.8, py + cell * 0.35);
      ctx.stroke();
    }
    if (explored.has(cellKey(x, y))) {
      ctx.fillStyle = visitedFill;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
      ctx.globalAlpha = 1;
    }
  }
  // Trail ribbon through every cell the moth has walked.
  if (trail.length > 1) {
    ctx.strokeStyle = trailColor; ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(3, cell * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    trail.forEach((c, i) => {
      const px = rect.x + (c.x + 0.5) * cell, py = rect.y + (c.y + 0.5) * cell;
      if (i === 0 || c.teleport) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Start nest.
  const sx = rect.x + (side.start.x + 0.5) * cell, sy = rect.y + (side.start.y + 0.5) * cell;
  ctx.strokeStyle = wall; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.arc(sx, sy, cell * 0.34, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'START', sx + (side.start.x === 0 ? cell*0.35 : -cell*0.35), sy - cell * 0.52, Math.max(9, cell * 0.24), wall, 'center', 800);

  for (const [key, dir] of side.currents) {
    const [x, y] = key.split(',').map(Number);
    drawCurrentArrow(ctx, rect.x + (x + 0.5) * cell, rect.y + (y + 0.5) * cell, cell, dir, time);
  }
  side.portals.forEach((portal, i) => {
    drawPortal(ctx, rect.x + (portal.a.x + 0.5) * cell, rect.y + (portal.a.y + 0.5) * cell, cell, time, i * 2);
    drawPortal(ctx, rect.x + (portal.b.x + 0.5) * cell, rect.y + (portal.b.y + 0.5) * cell, cell, time, i * 2 + 1);
  });
  if (side.shard && !hasShard) {
    drawShard(ctx, rect.x + (side.shard.x + 0.5) * cell, rect.y + (side.shard.y + 0.5) * cell, cell, mothColor, time);
  }
  // Walls on top of everything floor-level, thick enough to read shrunk.
  ctx.strokeStyle = wall;
  ctx.lineWidth = Math.max(3.5, cell * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < level.def.h; y++) for (let x = 0; x < level.def.w; x++) {
    const bits = side.maze.walls[y * level.def.w + x];
    const px = rect.x + x * cell, py = rect.y + y * cell;
    if (bits & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (bits & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (y === level.def.h - 1 && (bits & 4)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (x === level.def.w - 1 && (bits & 2)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
  }
  ctx.stroke();

  // Shutter gates: barred and amber when closed, ghosted when open.
  const closed = shuttersClosed(level, game.state.moves);
  for (const edge of side.shutters) {
    const [a, b] = edge.split('|').map((s) => s.split(',').map(Number));
    const mx = rect.x + ((a[0] + b[0]) / 2 + 0.5) * cell;
    const my = rect.y + ((a[1] + b[1]) / 2 + 0.5) * cell;
    const vertical = a[0] !== b[0];
    ctx.strokeStyle = closed ? P.shutter : 'rgba(138,109,31,0.35)';
    ctx.lineWidth = Math.max(3, cell * 0.1);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      if (vertical) { ctx.moveTo(mx + i * cell * 0.14, my - cell * 0.42); ctx.lineTo(mx + i * cell * 0.14, my + cell * 0.42); }
      else { ctx.moveTo(mx - cell * 0.42, my + i * cell * 0.14); ctx.lineTo(mx + cell * 0.42, my + i * cell * 0.14); }
      ctx.stroke();
    }
  }

  const exitLabelDx = side.exit.x === 0 ? cell * 0.55 : side.exit.x === level.def.w - 1 ? -cell * 0.55 : 0;
  drawDoor(ctx, rect.x + (side.exit.x + 0.5) * cell, rect.y + (side.exit.y + 0.42) * cell,
    cell, hasShard, time, hasShard ? 'EXIT — OPEN' : 'EXIT — LOCKED', exitLabelDx);


  // Hint ghost arrow on the moth that would move that way.
  if (game.hintDir && game.hintUntil > time && !roosted) {
    const dir = mirrored ? mirrorDir(game.hintDir) : game.hintDir;
    const pos = isSol ? game.display.a : game.display.b;
    const cx = rect.x + (pos.x + 0.5) * cell, cy = rect.y + (pos.y + 0.5) * cell;
    const d = DIRS[dir];
    ctx.save();
    ctx.translate(cx + d.x * cell * 0.85, cy + d.y * cell * 0.85);
    ctx.rotate(Math.atan2(d.y, d.x));
    ctx.fillStyle = P.exit;
    ctx.beginPath();
    ctx.moveTo(cell * 0.32, 0); ctx.lineTo(-cell * 0.2, -cell * 0.26); ctx.lineTo(-cell * 0.2, cell * 0.26);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  const pos = isSol ? game.display.a : game.display.b;
  const facing = isSol ? game.facing.a : game.facing.b;
  drawMoth(ctx, rect.x + (pos.x + 0.5) * cell, rect.y + (pos.y + 0.5) * cell,
    cell * 1.18, mothColor, isSol ? '#ffd98a' : '#c4aef0', time, facing, roosted);
  ctx.restore();
}

function drawButton(ctx, game, id, x, y, w, h, label, opts = {}) {
  const hover = game.hoverId === id;
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = opts.primary ? P.ink : hover ? '#f1e3c2' : P.panel;
  ctx.fill();
  ctx.strokeStyle = opts.primary ? P.ink : 'rgba(34,48,60,0.35)';
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16,
    opts.primary ? '#fff7e6' : P.ink, 'center', 800);
  game.buttons.push({ id, x, y, w, h });
}

function drawMirrorColumn(ctx, game, time) {
  const m = LAYOUT.mirror;
  // The mirror itself: a bright seam both mazes reflect across.
  const grad = ctx.createLinearGradient(m.x, 0, m.x + m.w, 0);
  grad.addColorStop(0, 'rgba(46,127,217,0)');
  grad.addColorStop(0.5, 'rgba(46,127,217,0.28)');
  grad.addColorStop(1, 'rgba(46,127,217,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(m.x, m.y, m.w, m.h);
  ctx.strokeStyle = 'rgba(46,127,217,0.65)';
  ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(m.x + m.w / 2, m.y + 8); ctx.lineTo(m.x + m.w / 2, m.y + m.h - 8); ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'ONE SET', m.x + m.w / 2, m.y + 42, 17, P.ink, 'center', 900, DISPLAY_FONT);
  text(ctx, 'OF KEYS', m.x + m.w / 2, m.y + 64, 17, P.ink, 'center', 900, DISPLAY_FONT);
  text(ctx, '⇄', m.x + m.w / 2, m.y + 98, 30, P.portal, 'center', 900);
  wrapText(ctx, 'press → and Luna flies ←', m.x + m.w / 2, m.y + 128, 92, 17, 13, P.inkSoft, 'center');

  // Mirror Charm tool.
  const charmY = m.y + 196;
  rr(ctx, m.x + 6, charmY, m.w - 12, 118, 14);
  ctx.fillStyle = P.panel; ctx.fill();
  ctx.strokeStyle = P.violet; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, 'MIRROR', m.x + m.w / 2, charmY + 22, 14, P.violet, 'center', 900);
  text(ctx, 'CHARM', m.x + m.w / 2, charmY + 40, 14, P.violet, 'center', 900);
  text(ctx, '✦'.repeat(Math.max(0, game.charms)) || '—', m.x + m.w / 2, charmY + 64, 20, P.gold, 'center', 900);
  wrapText(ctx, 'swap who is mirrored', m.x + m.w / 2, charmY + 84, 84, 15, 12, P.inkSoft, 'center');
  drawButton(ctx, game, 'charm', m.x + 12, charmY + 96, m.w - 24, 0, '', {});
  game.buttons.pop();
  game.buttons.push({ id: 'charm', x: m.x + 6, y: charmY, w: m.w - 12, h: 118 });

  if (game.level.def.shutters) {
    const closed = shuttersClosed(game.level, game.state.moves);
    const sy = charmY + 140;
    rr(ctx, m.x + 6, sy, m.w - 12, 68, 14);
    ctx.fillStyle = closed ? '#f7e3ae' : P.panel; ctx.fill();
    ctx.strokeStyle = P.shutter; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'GATES', m.x + m.w / 2, sy + 20, 13, P.shutter, 'center', 900);
    text(ctx, closed ? 'BARRED' : 'OPEN', m.x + m.w / 2, sy + 42, 17, closed ? '#9c3d2e' : P.exit, 'center', 900);
    text(ctx, 'flip in ' + movesUntilShutterFlip(game.level, game.state.moves), m.x + m.w / 2, sy + 58, 12, P.inkSoft, 'center', 700);
  }

  // Direction pad for mouse players.
  const padY = m.y + m.h - 140;
  if (!game.level.def.shutters) {
    text(ctx, 'CLICK OR', m.x + m.w / 2, padY - 24, 11, P.inkSoft, 'center', 800);
    text(ctx, 'ARROWS / WASD', m.x + m.w / 2, padY - 10, 11, P.inkSoft, 'center', 800);
  }
  const pad = [
    ['up', '↑', m.x + 32, padY + 12], ['left', '←', m.x + 2, padY + 52],
    ['right', '→', m.x + 62, padY + 52], ['down', '↓', m.x + 32, padY + 92],
  ];
  for (const [dir, glyph, x, y] of pad) {
    rr(ctx, x, y, 36, 36, 10);
    ctx.fillStyle = P.panel; ctx.fill();
    ctx.strokeStyle = 'rgba(34,48,60,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, glyph, x + 18, y + 19, 20, P.ink, 'center', 900);
    game.buttons.push({ id: 'dir:' + dir, x, y, w: 36, h: 36 });
  }
}

function drawAtlas(ctx, game, x, y) {
  text(ctx, 'ATLAS — fills as you explore', x, y - 8, 12, P.inkSoft, 'left', 800);
  const def = game.level.def;
  const sides = [
    { side: game.level.sol, explored: game.exploredA, fill: P.solTrail, wall: P.solWall, pos: game.state.a },
    { side: game.level.luna, explored: game.exploredB, fill: P.lunaTrail, wall: P.lunaWall, pos: game.state.b },
  ];
  sides.forEach((entry, i) => {
    const mx = x + i * 118, my = y + 4;
    const cw = 104 / def.w, ch = 62 / def.h;
    rr(ctx, mx - 3, my - 3, 110, 68, 6);
    ctx.fillStyle = '#e4d7ba'; ctx.fill();
    for (let cy = 0; cy < def.h; cy++) for (let cx = 0; cx < def.w; cx++) {
      if (entry.explored.has(cellKey(cx, cy))) {
        ctx.fillStyle = entry.fill;
        ctx.fillRect(mx + cx * cw, my + cy * ch, Math.max(1.5, cw - 0.5), Math.max(1.5, ch - 0.5));
      }
    }
    ctx.fillStyle = P.exit;
    ctx.fillRect(mx + entry.side.exit.x * cw - 1, my + entry.side.exit.y * ch - 1, cw + 2, ch + 2);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(mx + (entry.pos.x + 0.5) * cw, my + (entry.pos.y + 0.5) * ch, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = entry.wall; ctx.lineWidth = 1.5; ctx.stroke();
  });
  const pct = game.exploredPercent();
  rr(ctx, x, y + 78, 226, 14, 7);
  ctx.fillStyle = '#e4d7ba'; ctx.fill();
  if (pct > 0) {
    rr(ctx, x, y + 78, Math.max(14, 226 * pct / 100), 14, 7);
    ctx.fillStyle = 'rgba(29,158,143,0.55)'; ctx.fill();
  }
  text(ctx, pct + '% of both mazes charted', x + 113, y + 86, 11, P.ink, 'center', 800);
}

function drawFooter(ctx, game) {
  const f = LAYOUT.footer;
  rr(ctx, f.x, f.y, f.w, f.h, 16);
  ctx.fillStyle = 'rgba(255,250,240,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(34,48,60,0.14)'; ctx.lineWidth = 1.5; ctx.stroke();
  wrapText(ctx, game.message || game.level.def.lesson, f.x + 22, f.y + 30, 430, 21, 16, P.ink);
  text(ctx, 'Z undo · H hint · Space charm · R restart · P pause · ? help',
    f.x + 22, f.y + f.h - 20, 13, P.inkSoft, 'left', 600);
  drawAtlas(ctx, game, f.x + 492, f.y + 24);
  const buttons = [
    ['hint', 'Hint +5s'], ['undo', 'Undo'], ['restart', 'Restart'],
    ['levels', 'Chapters'], ['help', 'Help'], ['mute', game.muted ? 'Sound off' : 'Sound on'],
  ];
  buttons.forEach(([id, label], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    drawButton(ctx, game, id, f.x + 742 + col * 162, f.y + 18 + row * 54, 150, 44, label, { size: 15 });
  });
}

function drawFx(ctx, game, time) {
  for (const p of game.particles) {
    const age = (time - p.born) / p.life;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 - age * age * 26, p.r * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of game.floaters) {
    const age = (time - f.born) / 1600;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    text(ctx, f.str, f.x, f.y - age * 44, 19, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

function overlayCard(ctx, w, h) {
  ctx.fillStyle = 'rgba(34,48,60,0.45)';
  ctx.fillRect(0, 0, 1280, 800);
  const x = (1280 - w) / 2, y = (800 - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 12;
  rr(ctx, x, y, w, h, 22);
  ctx.fillStyle = P.panel; ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 22);
  ctx.strokeStyle = P.ink; ctx.lineWidth = 3; ctx.stroke();
  return { x, y };
}

function drawIntro(ctx, game, time) {
  const { x, y } = overlayCard(ctx, 620, 430);
  drawMoth(ctx, x + 190, y + 86, 52, P.gold, '#ffd98a', time, 1, false);
  drawMoth(ctx, x + 430, y + 86, 52, P.violet, '#c4aef0', time, -1, false);
  text(ctx, 'ECHO TWIN', x + 310, y + 150, 44, P.ink, 'center', 800, DISPLAY_FONT);
  wrapText(ctx, 'Two moths, twin mazes, one set of keys. Sol follows you; Luna is mirrored left-to-right. Bring each moth its shard, then park both at their green doors.',
    x + 310, y + 196, 500, 24, 17, P.inkSoft, 'center');
  text(ctx, 'Chapter ' + (game.levelIndex + 1) + ' — ' + game.level.def.name + ' · par ' + game.level.par + ' moves',
    x + 310, y + 282, 17, P.solWall, 'center', 800);
  wrapText(ctx, game.level.def.lesson, x + 310, y + 312, 500, 21, 15, P.inkSoft, 'center');
  drawButton(ctx, game, 'start', x + 185, y + 344, 250, 54, '▶  Start flying', { primary: true, size: 19 });
}

function drawComplete(ctx, game, time) {
  const { x, y } = overlayCard(ctx, 620, 460);
  const last = game.levelIndex === LEVELS.length - 1;
  text(ctx, last ? 'BOTH MOTHS HOME' : 'CHAPTER COMPLETE', x + 310, y + 62, 36, P.ink, 'center', 800, DISPLAY_FONT);
  drawMoth(ctx, x + 230, y + 130, 56, P.gold, '#ffd98a', time, 1, true);
  drawMoth(ctx, x + 390, y + 130, 56, P.violet, '#c4aef0', time, -1, true);
  text(ctx, '★'.repeat(game.lastStars) + '☆'.repeat(3 - game.lastStars), x + 310, y + 196, 44, P.gold, 'center', 900);
  const rows = [
    ['Time', formatTime(game.finalTime)], ['Moves', game.state.moves + ' (par ' + game.level.par + ')'],
    ['Atlas filled', game.exploredPercent() + '%'], ['Hints used', String(game.hints)],
    ['Bumps', String(game.bumps)], ['Charms left', String(game.charms)],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = x + 90 + col * 250, cy = y + 240 + row * 40;
    text(ctx, label, cx, cy, 15, P.inkSoft, 'left', 700);
    text(ctx, value, cx + 190, cy, 17, P.ink, 'right', 800);
  });
  if (last) {
    wrapText(ctx, 'Every door in the twin mazes stands open. Replay any chapter for a faster, cleaner run — or shuffle a fresh maze with Shift+R.',
      x + 310, y + 372, 500, 22, 15, P.inkSoft, 'center');
    drawButton(ctx, game, 'levels', x + 110, y + 398, 190, 48, 'Chapters', {});
    drawButton(ctx, game, 'restart', x + 320, y + 398, 190, 48, 'Fly again', { primary: true });
  } else {
    drawButton(ctx, game, 'restart', x + 90, y + 388, 190, 50, 'Replay', {});
    drawButton(ctx, game, 'next', x + 300, y + 388, 230, 50, 'Next chapter ▶', { primary: true });
  }
}

function drawLevels(ctx, game) {
  const { x, y } = overlayCard(ctx, 760, 500);
  text(ctx, 'CHAPTERS', x + 380, y + 52, 34, P.ink, 'center', 800, DISPLAY_FONT);
  LEVELS.forEach((def, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const bx = x + 40 + col * 176, by = y + 96 + row * 150;
    const locked = i > game.unlocked;
    const stars = game.stars[i] || 0;
    rr(ctx, bx, by, 160, 134, 16);
    ctx.fillStyle = i === game.levelIndex ? '#f1e3c2' : P.paper; ctx.fill();
    ctx.strokeStyle = locked ? 'rgba(34,48,60,0.25)' : P.ink; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, String(i + 1), bx + 80, by + 34, 34, locked ? P.inkSoft : P.ink, 'center', 800, DISPLAY_FONT);
    wrapText(ctx, locked ? 'locked' : def.name, bx + 80, by + 72, 140, 18, 15, locked ? P.inkSoft : P.ink, 'center');
    text(ctx, locked ? '🔒' : '★'.repeat(stars) + '☆'.repeat(3 - stars), bx + 80, by + 112, 18, P.gold, 'center', 900);
    if (!locked) game.buttons.push({ id: 'level:' + i, x: bx, y: by, w: 160, h: 134 });
  });
  drawButton(ctx, game, 'close', x + 285, y + 424, 190, 48, 'Back to the mazes', { primary: true, size: 15 });
}

function drawHelp(ctx, game) {
  const { x, y } = overlayCard(ctx, 700, 540);
  text(ctx, 'HOW TO FLY', x + 350, y + 50, 34, P.ink, 'center', 800, DISPLAY_FONT);
  const lines = [
    ['Arrows / WASD / click pad', 'Move BOTH moths. Luna is mirrored left↔right.'],
    ['Park against a wall', 'A blocked moth waits while the other one moves.'],
    ['Shard ◆ then door', 'Doors stay locked until that moth carries its shard.'],
    ['Roosting', 'A moth ending on its open door is home and stops moving.'],
    ['Space — Mirror Charm', 'Swap which moth is mirrored. Limited per chapter.'],
    ['Rings / arrows / frost', 'Portals teleport, currents push, frost slides.'],
    ['Barred gates', 'Shutters flip every few moves — watch the counter.'],
    ['H hint · Z undo · R restart', 'Hint shows a shortest next step and costs 5 seconds.'],
    ['Atlas', 'Every cell you enter fills the atlas. Fill both mazes!'],
  ];
  lines.forEach(([key, desc], i) => {
    const cy = y + 104 + i * 42;
    text(ctx, key, x + 44, cy, 16, P.solWall, 'left', 800);
    text(ctx, desc, x + 300, cy, 15, P.ink, 'left', 600);
  });
  drawButton(ctx, game, 'close', x + 255, y + 470, 190, 48, 'Got it', { primary: true });
}

export function drawGame(ctx, game, time) {
  game.buttons = [];
  drawPaper(ctx, time);
  drawHeader(ctx, game);
  drawMazePanel(ctx, game, 'sol', LAYOUT.solPanel, time);
  drawMazePanel(ctx, game, 'luna', LAYOUT.lunaPanel, time);
  drawMirrorColumn(ctx, game, time);
  drawFooter(ctx, game);
  drawFx(ctx, game, time);
  if (game.screen === 'intro') drawIntro(ctx, game, time);
  else if (game.screen === 'complete') drawComplete(ctx, game, time);
  else if (game.screen === 'levels') drawLevels(ctx, game);
  else if (game.screen === 'help') drawHelp(ctx, game);
  else if (game.screen === 'paused') {
    const { x, y } = overlayCard(ctx, 420, 250);
    text(ctx, 'PAUSED', x + 210, y + 76, 38, P.ink, 'center', 800, DISPLAY_FONT);
    text(ctx, 'The moths are holding still.', x + 210, y + 122, 16, P.inkSoft, 'center', 600);
    drawButton(ctx, game, 'resume', x + 105, y + 156, 210, 50, '▶  Resume', { primary: true });
  }
}
