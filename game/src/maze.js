// Twin-maze generation and the joint-state rules of Echo Twin.
// One key press moves BOTH moths: Sol follows the key, Luna is mirrored
// left-to-right. A level is only accepted once a breadth-first search over
// the joint state (both positions, both shards, shutter phase) proves the
// pair can reach both doors together, so no generated level is impossible.
import { mulberry32, randInt, shuffled } from './random.js';

export const DIRS = {
  up:    { x: 0, y: -1, wall: 1, opp: 'down' },
  right: { x: 1, y: 0,  wall: 2, opp: 'left' },
  down:  { x: 0, y: 1,  wall: 4, opp: 'up' },
  left:  { x: -1, y: 0, wall: 8, opp: 'right' },
};
export const DIR_NAMES = ['up', 'right', 'down', 'left'];
export function mirrorDir(dir) {
  if (dir === 'left') return 'right';
  if (dir === 'right') return 'left';
  return dir;
}
export const cellKey = (x, y) => x + ',' + y;
export function edgeKey(x, y, dir) {
  const d = DIRS[dir];
  const a = cellKey(x, y), b = cellKey(x + d.x, y + d.y);
  return a < b ? a + '|' + b : b + '|' + a;
}

// A perfect maze by iterative backtracker, then a few walls knocked through
// ("braiding") so there is more than one route and a wrong turn can recover.
export function generateMaze(w, h, rng, braid) {
  const walls = new Uint8Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [[0, 0]];
  seen[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIR_NAMES.filter((name) => {
      const d = DIRS[name], nx = x + d.x, ny = y + d.y;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const name = options[randInt(rng, options.length)];
    const d = DIRS[name], nx = x + d.x, ny = y + d.y;
    walls[y * w + x] &= ~d.wall;
    walls[ny * w + nx] &= ~DIRS[d.opp].wall;
    seen[ny * w + nx] = 1;
    stack.push([nx, ny]);
  }
  const extra = Math.floor(w * h * braid);
  for (let i = 0; i < extra; i++) {
    const x = randInt(rng, w), y = randInt(rng, h);
    const name = DIR_NAMES[randInt(rng, 4)];
    const d = DIRS[name], nx = x + d.x, ny = y + d.y;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    walls[y * w + x] &= ~d.wall;
    walls[ny * w + nx] &= ~DIRS[d.opp].wall;
  }
  return { w, h, walls };
}

export function mazeDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const name of DIR_NAMES) {
      if (maze.walls[y * maze.w + x] & DIRS[name].wall) continue;
      const nx = x + DIRS[name].x, ny = y + DIRS[name].y;
      if (dist[ny * maze.w + nx] >= 0) continue;
      dist[ny * maze.w + nx] = dist[y * maze.w + x] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

function farCells(maze, from, rng, count, banned) {
  const dist = mazeDistances(maze, from.x, from.y);
  const cells = [];
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (banned.has(cellKey(x, y))) continue;
    cells.push({ x, y, d: dist[y * maze.w + x] });
  }
  cells.sort((a, b) => b.d - a.d);
  const pool = shuffled(rng, cells.slice(0, Math.max(8, Math.floor(cells.length / 3))));
  return pool.slice(0, count);
}

function decorateMaze(maze, def, rng, start, exit) {
  const banned = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const side = { maze, start, exit, shard: null, portals: [], currents: new Map(), slick: new Set(), shutters: new Set() };
  if (def.shards) {
    // The shard hides far from BOTH the nest and the door, so fetching it
    // is a real detour rather than something you trip over leaving home.
    const fromStart = mazeDistances(maze, start.x, start.y);
    const fromExit = mazeDistances(maze, exit.x, exit.y);
    const cells = [];
    for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
      if (banned.has(cellKey(x, y))) continue;
      cells.push({ x, y, d: Math.min(fromStart[y * maze.w + x], fromExit[y * maze.w + x]) });
    }
    cells.sort((a, b) => b.d - a.d);
    const pool = shuffled(rng, cells.slice(0, Math.max(6, Math.floor(cells.length / 4))));
    side.shard = { x: pool[0].x, y: pool[0].y };
    banned.add(cellKey(pool[0].x, pool[0].y));
  }
  // Keep portals clear of the nest, the door and the shard so their rings
  // never draw over the things a player must read first.
  for (const anchor of [start, exit, side.shard]) {
    if (!anchor) continue;
    for (const d of Object.values(DIRS)) banned.add(cellKey(anchor.x + d.x, anchor.y + d.y));
  }
  for (let i = 0; i < def.portals; i++) {
    const pair = farCells(maze, start, rng, 2, banned);
    if (pair.length === 2) {
      side.portals.push({ a: { x: pair[0].x, y: pair[0].y }, b: { x: pair[1].x, y: pair[1].y } });
      banned.add(cellKey(pair[0].x, pair[0].y)); banned.add(cellKey(pair[1].x, pair[1].y));
    }
  }
  const freeCells = [];
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (!banned.has(cellKey(x, y))) freeCells.push({ x, y });
  }
  const shuffledFree = shuffled(rng, freeCells);
  let cursor = 0;
  for (let i = 0; i < def.currents && cursor < shuffledFree.length; i++, cursor++) {
    const c = shuffledFree[cursor];
    // A current only counts if it can actually push somewhere open.
    const open = DIR_NAMES.filter((n) => !(maze.walls[c.y * maze.w + c.x] & DIRS[n].wall));
    if (open.length) side.currents.set(cellKey(c.x, c.y), open[randInt(rng, open.length)]);
  }
  for (let i = 0; i < def.slick && cursor < shuffledFree.length; i++, cursor++) {
    side.slick.add(cellKey(shuffledFree[cursor].x, shuffledFree[cursor].y));
  }
  if (def.shutters) {
    const openEdges = [];
    for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
      for (const name of ['right', 'down']) {
        if (!(maze.walls[y * maze.w + x] & DIRS[name].wall)) openEdges.push(edgeKey(x, y, name));
      }
    }
    for (const edge of shuffled(rng, openEdges).slice(0, def.shutters)) side.shutters.add(edge);
  }
  return side;
}

export function shuttersClosed(level, moves) {
  if (!level.def.shutters) return false;
  const period = level.def.shutterPeriod || 4;
  return Math.floor(moves / period) % 2 === 1;
}
export function movesUntilShutterFlip(level, moves) {
  const period = level.def.shutterPeriod || 4;
  return period - (moves % period);
}

function canCross(side, level, x, y, dir, moves) {
  const d = DIRS[dir];
  const nx = x + d.x, ny = y + d.y;
  if (nx < 0 || ny < 0 || nx >= side.maze.w || ny >= side.maze.h) return false;
  if (side.maze.walls[y * side.maze.w + x] & d.wall) return false;
  if (shuttersClosed(level, moves) && side.shutters.has(edgeKey(x, y, dir))) return false;
  return true;
}

// Move one moth one key-step, then let the floor finish the move: portals
// teleport, currents push, frost slides. Returns every cell it passed
// through so the trail, the atlas and the animation can all follow it.
export function moveMoth(side, level, pos, dir, moves) {
  const path = [{ x: pos.x, y: pos.y }];
  const events = [];
  if (!canCross(side, level, pos.x, pos.y, dir, moves)) {
    return { pos: { x: pos.x, y: pos.y }, path, bumped: true, events };
  }
  let cur = { x: pos.x + DIRS[dir].x, y: pos.y + DIRS[dir].y };
  let heading = dir;
  path.push({ ...cur });
  const guard = new Set();
  for (let step = 0; step < 24; step++) {
    const key = cellKey(cur.x, cur.y) + ':' + heading;
    if (guard.has(key)) break;
    guard.add(key);
    const portal = side.portals.find((p) =>
      (p.a.x === cur.x && p.a.y === cur.y) || (p.b.x === cur.x && p.b.y === cur.y));
    if (portal && !events.includes('portal:' + cellKey(cur.x, cur.y))) {
      const other = (portal.a.x === cur.x && portal.a.y === cur.y) ? portal.b : portal.a;
      events.push('portal:' + cellKey(cur.x, cur.y));
      cur = { x: other.x, y: other.y };
      path.push({ ...cur, teleport: true });
      continue;
    }
    const current = side.currents.get(cellKey(cur.x, cur.y));
    if (current && canCross(side, level, cur.x, cur.y, current, moves)) {
      heading = current;
      cur = { x: cur.x + DIRS[current].x, y: cur.y + DIRS[current].y };
      path.push({ ...cur });
      events.push('current');
      continue;
    }
    if (side.slick.has(cellKey(cur.x, cur.y)) && canCross(side, level, cur.x, cur.y, heading, moves)) {
      cur = { x: cur.x + DIRS[heading].x, y: cur.y + DIRS[heading].y };
      path.push({ ...cur });
      events.push('slick');
      continue;
    }
    break;
  }
  return { pos: cur, path, bumped: false, events };
}

export function initialState(level) {
  return {
    a: { ...level.sol.start }, b: { ...level.luna.start },
    shardA: !level.def.shards, shardB: !level.def.shards, moves: 0,
  };
}
export function isWon(level, state) {
  return state.shardA && state.shardB
    && state.a.x === level.sol.exit.x && state.a.y === level.sol.exit.y
    && state.b.x === level.luna.exit.x && state.b.y === level.luna.exit.y;
}

// One key press. mirroredSide names which moth is mirrored right now; the
// Mirror Charm swaps it, which is the tool that changes the route.
// A moth that ends a move on its own door, shard in hand, ROOSTS there:
// it is home and stops answering the keys, so the endgame is guiding the
// second moth alone instead of keeping the first one parked by luck.
export function isRoosted(side, pos, hasShard) {
  return hasShard && pos.x === side.exit.x && pos.y === side.exit.y;
}
const stayPut = (pos) => ({ pos: { ...pos }, path: [{ ...pos }], bumped: false, events: [] });

export function stepJoint(level, state, dir, mirroredSide = 'luna') {
  const dirA = mirroredSide === 'sol' ? mirrorDir(dir) : dir;
  const dirB = mirroredSide === 'luna' ? mirrorDir(dir) : dir;
  const ra = isRoosted(level.sol, state.a, state.shardA)
    ? stayPut(state.a) : moveMoth(level.sol, level, state.a, dirA, state.moves);
  const rb = isRoosted(level.luna, state.b, state.shardB)
    ? stayPut(state.b) : moveMoth(level.luna, level, state.b, dirB, state.moves);
  const next = {
    a: ra.pos, b: rb.pos, moves: state.moves + 1,
    shardA: state.shardA, shardB: state.shardB,
  };
  const events = [];
  const touches = (path, cell) => cell && path.some((p) => p.x === cell.x && p.y === cell.y);
  if (!next.shardA && touches(ra.path, level.sol.shard)) { next.shardA = true; events.push('shardA'); }
  if (!next.shardB && touches(rb.path, level.luna.shard)) { next.shardB = true; events.push('shardB'); }
  if (ra.bumped) events.push('bumpA');
  if (rb.bumped) events.push('bumpB');
  for (const e of ra.events) events.push('A:' + e);
  for (const e of rb.events) events.push('B:' + e);
  if (isWon(level, next)) events.push('won');
  return { state: next, pathA: ra.path, pathB: rb.path, bumpedA: ra.bumped, bumpedB: rb.bumped, events };
}

function stateKey(level, state) {
  let phase = 0;
  if (level.def.shutters) {
    const period = level.def.shutterPeriod || 4;
    phase = state.moves % (period * 2);
  }
  return [state.a.x, state.a.y, state.b.x, state.b.y,
    state.shardA ? 1 : 0, state.shardB ? 1 : 0, phase].join('|');
}

// Precomputed one-moth transitions: for every cell, direction and shutter
// phase, where the moth ends up and whether it crossed its shard. Building
// these once makes the joint search below simple integer arithmetic.
function transitionTable(side, level) {
  const { w, h } = side.maze;
  const table = new Int32Array(w * h * 4 * 2 * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let d = 0; d < 4; d++) for (let closed = 0; closed < 2; closed++) {
      const fakeMoves = closed ? (level.def.shutterPeriod || 4) : 0;
      const r = moveMoth(side, level, { x, y }, DIR_NAMES[d], fakeMoves);
      const shardHit = side.shard && r.path.some((c) => c.x === side.shard.x && c.y === side.shard.y) ? 1 : 0;
      const i = (((y * w + x) * 4 + d) * 2 + closed) * 2;
      table[i] = r.pos.y * w + r.pos.x;
      table[i + 1] = shardHit;
    }
  }
  return table;
}
function tablesFor(level) {
  if (!level._tables) level._tables = { sol: transitionTable(level.sol, level), luna: transitionTable(level.luna, level) };
  return level._tables;
}

// Breadth-first proof over the joint state, encoded as one integer:
// (sol cell, luna cell, both shards, shutter phase). Also powers the Hint
// key and the par score, so a hint is always a step on a shortest way home.
export function solveJoint(level, fromState, mirroredSide = 'luna', cap = 900000) {
  const start = fromState || initialState(level);
  if (isWon(level, start)) return [];
  const { w, h } = level.def;
  const cells = w * h;
  const period = level.def.shutters ? (level.def.shutterPeriod || 4) : 1;
  const phases = level.def.shutters ? period * 2 : 1;
  const tables = tablesFor(level);
  const exitA = level.sol.exit.y * w + level.sol.exit.x;
  const exitB = level.luna.exit.y * w + level.luna.exit.x;
  const encode = (a, b, sa, sb, ph) => (((a * cells + b) * 2 + sa) * 2 + sb) * phases + ph;
  const startPhase = level.def.shutters ? start.moves % phases : 0;
  const startCode = encode(start.a.y * w + start.a.x, start.b.y * w + start.b.x,
    start.shardA ? 1 : 0, start.shardB ? 1 : 0, startPhase);
  const total = cells * cells * 4 * phases;
  const parent = new Int32Array(total).fill(-2);
  const via = new Int8Array(total).fill(-1);
  const queue = new Int32Array(Math.min(total, cap));
  const qA = new Int32Array(queue.length), qB = new Int32Array(queue.length);
  const qS = new Int32Array(queue.length), qP = new Int32Array(queue.length);
  let qHead = 0, qTail = 0;
  parent[startCode] = -1;
  queue[qTail] = startCode;
  qA[qTail] = start.a.y * w + start.a.x; qB[qTail] = start.b.y * w + start.b.x;
  qS[qTail] = (start.shardA ? 2 : 0) | (start.shardB ? 1 : 0); qP[qTail] = startPhase;
  qTail++;
  const mirrorIdx = [0, 3, 2, 1]; // up,right,down,left -> mirrored left/right
  while (qHead < qTail) {
    const code = queue[qHead];
    const a = qA[qHead], b = qB[qHead], ph = qP[qHead];
    const sa = (qS[qHead] >> 1) & 1, sb = qS[qHead] & 1;
    qHead++;
    const closed = level.def.shutters && Math.floor(ph / period) % 2 === 1 ? 1 : 0;
    const nextPhase = phases > 1 ? (ph + 1) % phases : 0;
    const roostA = sa && a === exitA, roostB = sb && b === exitB;
    for (let d = 0; d < 4; d++) {
      const dA = mirroredSide === 'sol' ? mirrorIdx[d] : d;
      const dB = mirroredSide === 'luna' ? mirrorIdx[d] : d;
      let na = a, nsa = sa, nb = b, nsb = sb;
      if (!roostA) { const i = ((a * 4 + dA) * 2 + closed) * 2; na = tables.sol[i]; nsa = sa || tables.sol[i + 1]; }
      if (!roostB) { const i = ((b * 4 + dB) * 2 + closed) * 2; nb = tables.luna[i]; nsb = sb || tables.luna[i + 1]; }
      const nCode = encode(na, nb, nsa, nsb, nextPhase);
      if (parent[nCode] !== -2) continue;
      parent[nCode] = code; via[nCode] = d;
      if (nsa && nsb && na === exitA && nb === exitB) {
        const dirs = [];
        for (let c = nCode; via[c] >= 0; c = parent[c]) dirs.unshift(DIR_NAMES[via[c]]);
        return dirs;
      }
      if (qTail < queue.length) {
        queue[qTail] = nCode; qA[qTail] = na; qB[qTail] = nb;
        qS[qTail] = (nsa ? 2 : 0) | (nsb ? 1 : 0); qP[qTail] = nextPhase; qTail++;
      }
    }
  }
  return null;
}

// Build a level, retrying with fresh mazes until the joint proof succeeds
// with a solution long enough to be a game and short enough to finish.
export function buildLevel(def, seed) {
  let best = null;
  const targetPar = (def.w + def.h) * 1.7;
  for (let attempt = 0; attempt < 16; attempt++) {
    const rng = mulberry32((seed + attempt * 2654435761) >>> 0);
    const solMaze = generateMaze(def.w, def.h, rng, def.braid);
    const lunaMaze = generateMaze(def.w, def.h, rng, def.braid);
    const level = {
      def, seed,
      sol: decorateMaze(solMaze, def, rng, { x: 0, y: def.h - 1 }, { x: def.w - 1, y: 0 }),
      luna: decorateMaze(lunaMaze, def, rng, { x: def.w - 1, y: def.h - 1 }, { x: 0, y: 0 }),
    };
    const solution = solveJoint(level, null, 'luna', 1600000);
    if (!solution) continue;
    // Keep the candidate whose shortest way home is closest to the target:
    // long enough to be a puzzle, short enough to stay fun to finish.
    if (!best || Math.abs(solution.length - targetPar) < Math.abs(best.par - targetPar)) {
      best = { ...level, par: solution.length, solution };
    }
    if (Math.abs(solution.length - targetPar) <= targetPar * 0.2) break;
  }
  if (!best) throw new Error('could not build a solvable twin maze for ' + def.name);
  return best;
}
