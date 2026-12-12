// Deterministic screenshot staging: ?shot=cover|mechanics|atlas|finish
// replays a known prefix of the level's proven solution, so every screenshot
// is a real frame of the game's own code mid-run, never a mock-up.
import { stepJoint } from './maze.js';

export function parseShotParams(search) {
  const params = new URLSearchParams(search);
  return {
    shot: params.get('shot'),
    seed: params.has('seed') ? Number(params.get('seed')) : null,
    level: params.has('level') ? Number(params.get('level')) : null,
  };
}

// Apply the first `fraction` of the solution through the real rules,
// filling the explored atlas and trails exactly as playing would.
export function stageSolutionPrefix(game, fraction) {
  const dirs = game.level.solution;
  const count = Math.min(dirs.length, Math.floor(dirs.length * fraction));
  for (let i = 0; i < count; i++) {
    const result = stepJoint(game.level, game.state, dirs[i], game.mirroredSide);
    game.state = result.state;
    game.recordTrail(result.pathA, result.pathB);
  }
  game.display.a = { ...game.state.a };
  game.display.b = { ...game.state.b };
  game.startedAt = performance.now() - count * 1400;
  game.penaltySeconds = 0;
  return count;
}

export const SHOT_PLAN = {
  cover:     { level: 3, fraction: 0.852, screen: 'playing',
               message: 'Both moths, one set of keys — Luna flies mirrored. Chart the atlas, fetch both shards, roost at both doors.' },
  mechanics: { level: 5, fraction: 0.62, screen: 'playing',
               message: 'Frost slides, currents push, gates bar the way — and every step fills the atlas.' },
  atlas:     { level: 6, fraction: 0.85, screen: 'playing',
               message: 'The Long Mirror: two big mazes, one brain. The atlas shows everywhere you have been.' },
  finish:    { level: 1, fraction: 1, screen: 'complete',
               message: 'Both moths home.' },
};
