// Echo Twin — game state, animation and rules glue.
// One key press moves two moths through twin mazes; the right moth is
// mirrored. Fetch both shards, roost both moths at their doors, fill the
// atlas, and beat par. Every level is proven solvable before it is shown.
import { LEVELS } from './levels.js';
import {
  buildLevel, initialState, stepJoint, solveJoint, isRoosted, cellKey, mirrorDir,
} from './maze.js';
import { drawGame, LAYOUT, mazeRect } from './render.js';
import { bindInput, hitButton } from './input.js';
import {
  setMuted, soundStep, soundBump, soundShard, soundPortal, soundCurrent,
  soundCharm, soundRoost, soundWin, soundClick,
} from './audio.js';
import { parseShotParams, stageSolutionPrefix, SHOT_PLAN } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').style.display = 'none';

function loadProgress() {
  try {
    const raw = localStorage.getItem('echo-twin-progress');
    if (raw) return JSON.parse(raw);
  } catch { /* private mode: play without saving */ }
  return { unlocked: 0, stars: {} };
}
function saveProgress() {
  try {
    localStorage.setItem('echo-twin-progress',
      JSON.stringify({ unlocked: game.unlocked, stars: game.stars }));
  } catch { /* ignore */ }
}

const progress = loadProgress();
const shotParams = parseShotParams(location.search);

const game = {
  screen: 'intro',
  levelIndex: 0,
  level: null,
  state: null,
  display: { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } },
  facing: { a: 1, b: -1 },
  exploredA: new Set(), exploredB: new Set(),
  trailA: [], trailB: [],
  mirroredSide: 'luna',
  charms: 0, bumps: 0, hints: 0,
  startedAt: null, penaltySeconds: 0, finalTime: 0, lastStars: 0,
  message: '',
  hintDir: null, hintUntil: 0,
  shake: { sol: 0, luna: 0 },
  particles: [], floaters: [], buttons: [],
  hoverId: null, muted: false,
  unlocked: Math.min(progress.unlocked || 0, LEVELS.length - 1),
  stars: progress.stars || {},
  seedBase: shotParams.seed ?? 20261213,
  anim: null, bufferedDir: null,
  elapsed() {
    if (this.screen === 'complete') return this.finalTime;
    if (!this.startedAt) return this.penaltySeconds;
    const pausedFor = this.pausedAt ? performance.now() - this.pausedAt : 0;
    return (performance.now() - this.startedAt - pausedFor) / 1000 + this.penaltySeconds;
  },
  exploredPercent() {
    const total = this.level.def.w * this.level.def.h * 2;
    return Math.round(100 * (this.exploredA.size + this.exploredB.size) / total);
  },
  recordTrail(pathA, pathB) {
    // The atlas charts every cell entered plus the open cells a moth can
    // see into from there, so the map visibly fills as the run goes on.
    const chart = (side, explored, path) => {
      for (const c of path) {
        explored.add(cellKey(c.x, c.y));
        const bits = side.maze.walls[c.y * side.maze.w + c.x];
        if (!(bits & 1)) explored.add(cellKey(c.x, c.y - 1));
        if (!(bits & 2)) explored.add(cellKey(c.x + 1, c.y));
        if (!(bits & 4)) explored.add(cellKey(c.x, c.y + 1));
        if (!(bits & 8)) explored.add(cellKey(c.x - 1, c.y));
      }
    };
    chart(this.level.sol, this.exploredA, pathA);
    chart(this.level.luna, this.exploredB, pathB);
    for (const c of pathA) this.trailA.push(c);
    for (const c of pathB) this.trailB.push(c);
    if (this.trailA.length > 900) this.trailA.splice(0, this.trailA.length - 900);
    if (this.trailB.length > 900) this.trailB.splice(0, this.trailB.length - 900);
  },
};

function startLevel(index, seedOffset = 0) {
  game.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  const seed = (game.seedBase + game.levelIndex * 7919 + seedOffset * 104729) >>> 0;
  game.level = buildLevel(LEVELS[game.levelIndex], seed);
  game.state = initialState(game.level);
  game.display.a = { ...game.state.a };
  game.display.b = { ...game.state.b };
  game.facing = { a: 1, b: -1 };
  game.exploredA = new Set([cellKey(game.state.a.x, game.state.a.y)]);
  game.exploredB = new Set([cellKey(game.state.b.x, game.state.b.y)]);
  game.trailA = [{ ...game.state.a }];
  game.trailB = [{ ...game.state.b }];
  game.mirroredSide = 'luna';
  game.charms = game.level.def.charms;
  game.bumps = 0; game.hints = 0;
  game.startedAt = null; game.penaltySeconds = 0; game.pausedAt = null;
  game.hintDir = null; game.anim = null; game.bufferedDir = null;
  game.undoStack = [];
  game.message = game.level.def.lesson;
  game.screen = 'playing';
}

function cellCenter(panel, pos) {
  const rect = mazeRect(panel, game.level.def);
  return { x: rect.x + (pos.x + 0.5) * rect.cell, y: rect.y + (pos.y + 0.5) * rect.cell, cell: rect.cell };
}
function burst(panel, pos, color, count = 16) {
  const c = cellCenter(panel, pos);
  const now = performance.now();
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.4 + Math.random() * 1.1;
    game.particles.push({
      x: c.x, y: c.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.5,
      r: 2.5 + Math.random() * 3.5, color, born: now, life: 650 + Math.random() * 450,
    });
  }
}
function floater(panel, pos, str, color) {
  const c = cellCenter(panel, pos);
  game.floaters.push({ x: c.x, y: c.y - c.cell * 0.7, str, color, born: performance.now() });
}

function snapshot() {
  return {
    state: JSON.parse(JSON.stringify(game.state)),
    exploredA: [...game.exploredA], exploredB: [...game.exploredB],
    trailALen: game.trailA.length, trailBLen: game.trailB.length,
    mirroredSide: game.mirroredSide, charms: game.charms,
    bumps: game.bumps, hints: game.hints, penaltySeconds: game.penaltySeconds,
  };
}
function restore(snap) {
  game.state = snap.state;
  game.exploredA = new Set(snap.exploredA);
  game.exploredB = new Set(snap.exploredB);
  game.trailA.length = snap.trailALen;
  game.trailB.length = snap.trailBLen;
  game.mirroredSide = snap.mirroredSide;
  game.charms = snap.charms; game.bumps = snap.bumps;
  game.hints = snap.hints; game.penaltySeconds = snap.penaltySeconds;
  game.display.a = { ...game.state.a };
  game.display.b = { ...game.state.b };
  game.anim = null;
}

function finishLevel() {
  game.finalTime = game.elapsed();
  const ratio = game.state.moves / game.level.par;
  game.lastStars = ratio <= 1.2 && game.hints === 0 ? 3 : ratio <= 1.8 ? 2 : 1;
  game.stars[game.levelIndex] = Math.max(game.stars[game.levelIndex] || 0, game.lastStars);
  game.unlocked = Math.max(game.unlocked, Math.min(LEVELS.length - 1, game.levelIndex + 1));
  saveProgress();
  game.screen = 'complete';
  soundWin();
  burst(LAYOUT.solPanel, game.state.a, '#f2b234', 30);
  burst(LAYOUT.lunaPanel, game.state.b, '#7c5cbf', 30);
  burst(LAYOUT.solPanel, game.level.sol.exit, '#1f9d55', 22);
  burst(LAYOUT.lunaPanel, game.level.luna.exit, '#1f9d55', 22);
}

function tryMove(dir) {
  if (game.screen !== 'playing') return;
  if (game.anim) { game.bufferedDir = dir; return; }
  if (!game.startedAt) game.startedAt = performance.now();
  const beforeA = isRoosted(game.level.sol, game.state.a, game.state.shardA);
  const beforeB = isRoosted(game.level.luna, game.state.b, game.state.shardB);
  game.undoStack.push(snapshot());
  if (game.undoStack.length > 300) game.undoStack.shift();
  const result = stepJoint(game.level, game.state, dir, game.mirroredSide);
  game.state = result.state;
  game.recordTrail(result.pathA, result.pathB);
  game.hintDir = null;

  const dirA = game.mirroredSide === 'sol' ? mirrorDir(dir) : dir;
  const dirB = game.mirroredSide === 'luna' ? mirrorDir(dir) : dir;
  if (dirA === 'left') game.facing.a = -1; else if (dirA === 'right') game.facing.a = 1;
  if (dirB === 'left') game.facing.b = -1; else if (dirB === 'right') game.facing.b = 1;

  // Animate both moths along the cells they really passed through.
  game.anim = {
    pathA: result.pathA, pathB: result.pathB,
    start: performance.now(),
    duration: Math.max(result.pathA.length, result.pathB.length) * 85,
    events: result.events, beforeA, beforeB,
  };
  if (result.bumpedA) { game.shake.sol = 1; game.bumps++; }
  if (result.bumpedB) { game.shake.luna = 1; game.bumps++; }
  if (result.bumpedA || result.bumpedB) soundBump(); else soundStep();
  handleEvents(result.events, beforeA, beforeB);
}

function handleEvents(events, beforeA, beforeB) {
  for (const event of events) {
    if (event === 'shardA') {
      soundShard(true);
      burst(LAYOUT.solPanel, game.state.a, '#f2b234', 22);
      floater(LAYOUT.solPanel, game.state.a, 'SOL SHARD ◆', '#b97e10');
      game.message = 'Sol carries the sun shard — her green door is open. Roost her there, then guide Luna.';
    } else if (event === 'shardB') {
      soundShard(false);
      burst(LAYOUT.lunaPanel, game.state.b, '#7c5cbf', 22);
      floater(LAYOUT.lunaPanel, game.state.b, 'LUNA SHARD ◆', '#7c5cbf');
      game.message = 'Luna carries the moon shard — her green door is open.';
    } else if (event.includes('portal')) {
      soundPortal();
    } else if (event.includes('current')) {
      soundCurrent();
    }
  }
  const nowA = isRoosted(game.level.sol, game.state.a, game.state.shardA);
  const nowB = isRoosted(game.level.luna, game.state.b, game.state.shardB);
  if (nowA && !beforeA && !events.includes('won')) {
    soundRoost(true);
    burst(LAYOUT.solPanel, game.state.a, '#1f9d55', 24);
    floater(LAYOUT.solPanel, game.state.a, 'SOL IS HOME ✓', '#1f9d55');
    game.message = 'Sol is roosted and will not move again. Now bring Luna home — remember, she is ' +
      (game.mirroredSide === 'luna' ? 'mirrored.' : 'following your keys.');
  }
  if (nowB && !beforeB && !events.includes('won')) {
    soundRoost(false);
    burst(LAYOUT.lunaPanel, game.state.b, '#1f9d55', 24);
    floater(LAYOUT.lunaPanel, game.state.b, 'LUNA IS HOME ✓', '#1f9d55');
    game.message = 'Luna is roosted. Sol is yours alone now — ' +
      (game.mirroredSide === 'sol' ? 'but Sol is the mirrored one!' : 'she follows your keys.');
  }
}

function useCharm() {
  if (game.screen !== 'playing' || game.anim) return;
  if (game.charms <= 0) {
    game.message = 'No Mirror Charms left this chapter. Undo (Z) or restart (R) if you are truly stuck.';
    soundBump();
    return;
  }
  game.undoStack.push(snapshot());
  game.charms--;
  game.mirroredSide = game.mirroredSide === 'luna' ? 'sol' : 'luna';
  soundCharm();
  burst(LAYOUT.solPanel, game.state.a, '#2e7fd9', 14);
  burst(LAYOUT.lunaPanel, game.state.b, '#2e7fd9', 14);
  game.message = game.mirroredSide === 'sol'
    ? 'Charm spent: now SOL is mirrored and Luna follows your keys.'
    : 'Charm spent: Luna is mirrored again, Sol follows your keys.';
}

function useHint() {
  if (game.screen !== 'playing' || game.anim) return;
  const solution = solveJoint(game.level, game.state, game.mirroredSide);
  if (!solution || !solution.length) {
    game.message = 'No way home from here with this mirroring — spend a Mirror Charm (Space) or undo (Z).';
    soundBump();
    return;
  }
  game.hints++;
  game.penaltySeconds += 5;
  if (!game.startedAt) game.startedAt = performance.now();
  game.hintDir = solution[0];
  game.hintUntil = performance.now() + 2600;
  game.message = 'Hint: press ' + solution[0].toUpperCase() + ' — a shortest way home is ' +
    solution.length + ' moves from here. (+5s)';
  soundClick();
}

function undo() {
  if (game.screen !== 'playing' && game.screen !== 'complete') return;
  const snap = game.undoStack.pop();
  if (!snap) { game.message = 'Nothing to undo yet.'; return; }
  restore(snap);
  game.screen = 'playing';
  game.message = 'Undone. The atlas keeps only the cells you still stand behind.';
  soundClick();
}

const handlers = {
  move: tryMove,
  charm: useCharm,
  undo,
  hint: useHint,
  restart(newMaze) {
    soundClick();
    startLevel(game.levelIndex, newMaze ? Math.floor(Math.random() * 100000) : 0);
    if (newMaze) game.message = 'A fresh pair of mazes, same chapter. ' + game.level.def.lesson;
  },
  mute() {
    game.muted = !game.muted;
    setMuted(game.muted);
    game.message = game.muted ? 'Sound off.' : 'Sound on — Sol bells high, Luna bells low.';
  },
  pause() {
    if (game.screen === 'playing') { game.screen = 'paused'; game.pausedAt = performance.now(); }
    else if (game.screen === 'paused') {
      game.screen = 'playing';
      if (game.startedAt && game.pausedAt) game.startedAt += performance.now() - game.pausedAt;
      game.pausedAt = null;
    } else if (game.screen === 'levels' || game.screen === 'help') game.screen = 'playing';
  },
  confirm() {
    if (game.screen === 'intro') { game.screen = 'playing'; soundClick(); }
    else if (game.screen === 'complete' && game.levelIndex < LEVELS.length - 1) {
      startLevel(game.levelIndex + 1);
    } else if (game.screen === 'paused') handlers.pause();
  },
  help() {
    if (game.screen === 'playing' || game.screen === 'intro') game.screen = 'help';
  },
  level(index) {
    if (index <= game.unlocked) { startLevel(index); soundClick(); }
  },
  click(x, y) {
    const button = hitButton(game.buttons, x, y);
    if (!button) return;
    const id = button.id;
    if (id.startsWith('dir:')) { tryMove(id.slice(4)); return; }
    if (id.startsWith('level:')) { handlers.level(Number(id.slice(6))); return; }
    soundClick();
    switch (id) {
      case 'start': game.screen = 'playing'; break;
      case 'charm': useCharm(); break;
      case 'hint': useHint(); break;
      case 'undo': undo(); break;
      case 'restart': startLevel(game.levelIndex); break;
      case 'next': startLevel(Math.min(LEVELS.length - 1, game.levelIndex + 1)); break;
      case 'levels': game.screen = 'levels'; break;
      case 'help': game.screen = 'help'; break;
      case 'mute': handlers.mute(); break;
      case 'close': game.screen = 'playing'; break;
      case 'resume': handlers.pause(); break;
    }
  },
};
bindInput(canvas, handlers);
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * (canvas.width / rect.width);
  const y = (event.clientY - rect.top) * (canvas.height / rect.height);
  const button = hitButton(game.buttons, x, y);
  game.hoverId = button ? button.id : null;
  canvas.style.cursor = button ? 'pointer' : 'default';
});

function updateAnimation(now) {
  game.shake.sol = Math.max(0, game.shake.sol - 0.06);
  game.shake.luna = Math.max(0, game.shake.luna - 0.06);
  game.particles = game.particles.filter((p) => now - p.born < p.life);
  game.floaters = game.floaters.filter((f) => now - f.born < 1600);
  if (!game.anim) return;
  const t = Math.min(1, (now - game.anim.start) / game.anim.duration);
  const place = (path, display) => {
    if (path.length === 1) { display.x = path[0].x; display.y = path[0].y; return; }
    const scaled = t * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(scaled));
    const frac = scaled - i;
    const eased = frac * frac * (3 - 2 * frac);
    if (path[i + 1].teleport) {
      const target = frac < 0.5 ? path[i] : path[i + 1];
      display.x = target.x; display.y = target.y;
    } else {
      display.x = path[i].x + (path[i + 1].x - path[i].x) * eased;
      display.y = path[i].y + (path[i + 1].y - path[i].y) * eased;
    }
  };
  place(game.anim.pathA, game.display.a);
  place(game.anim.pathB, game.display.b);
  if (t >= 1) {
    const won = game.anim.events.includes('won');
    game.anim = null;
    game.display.a = { ...game.state.a };
    game.display.b = { ...game.state.b };
    if (won) finishLevel();
    else if (game.bufferedDir) {
      const dir = game.bufferedDir;
      game.bufferedDir = null;
      tryMove(dir);
    }
  }
}

// Boot: a screenshot plan if asked, otherwise chapter one behind the intro.
const plan = shotParams.shot ? SHOT_PLAN[shotParams.shot] : null;
startLevel(plan ? plan.level : (shotParams.level ?? 0));
if (plan) {
  stageSolutionPrefix(game, plan.fraction);
  game.message = plan.message;
  if (plan.screen === 'complete') {
    game.finalTime = game.state.moves * 1.4;
    game.lastStars = 3;
    game.screen = 'complete';
  } else {
    game.screen = 'playing';
  }
  burst(LAYOUT.solPanel, game.state.a, '#f2b234', 18);
  burst(LAYOUT.lunaPanel, game.state.b, '#7c5cbf', 18);
} else {
  game.screen = 'intro';
}

function frame(now) {
  updateAnimation(now);
  drawGame(ctx, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
