// Logic tests for Echo Twin: every chapter, across many seeds, must build a
// twin maze whose proven solution really wins when replayed through the
// same rules the player uses. Run with: node --test test/maze.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../game/src/levels.js';
import {
  buildLevel, initialState, stepJoint, solveJoint, isWon, mirrorDir,
} from '../game/src/maze.js';

test('mirrorDir flips left and right only', () => {
  assert.equal(mirrorDir('left'), 'right');
  assert.equal(mirrorDir('right'), 'left');
  assert.equal(mirrorDir('up'), 'up');
  assert.equal(mirrorDir('down'), 'down');
});

for (let i = 0; i < LEVELS.length; i++) {
  test('chapter ' + (i + 1) + ' ' + LEVELS[i].name + ' is solvable across seeds', () => {
    for (let seed = 0; seed < 12; seed++) {
      const level = buildLevel(LEVELS[i], 31000 + seed * 104729 + i * 7919);
      assert.ok(level.par > 10, 'par should be a real puzzle, got ' + level.par);
      assert.equal(level.solution.length, level.par);
      let state = initialState(level);
      for (const dir of level.solution) state = stepJoint(level, state, dir).state;
      assert.ok(isWon(level, state), 'replaying the solution must win (seed ' + seed + ')');
      assert.equal(state.moves, level.par);
    }
  });
}

test('a hint from mid-run still reaches both doors', () => {
  const level = buildLevel(LEVELS[4], 424242);
  let state = initialState(level);
  for (const dir of level.solution.slice(0, 9)) state = stepJoint(level, state, dir).state;
  const rest = solveJoint(level, state, 'luna');
  assert.ok(rest, 'mid-run state on the solution path must stay solvable');
  for (const dir of rest) state = stepJoint(level, state, dir).state;
  assert.ok(isWon(level, state));
});

test('a roosted moth stops answering the keys', () => {
  const level = buildLevel(LEVELS[1], 777);
  let state = initialState(level);
  // Play until one moth roosts, then confirm it never moves again.
  let roosted = null;
  for (const dir of level.solution) {
    const before = { ...state };
    state = stepJoint(level, state, dir).state;
    const aHome = state.shardA && state.a.x === level.sol.exit.x && state.a.y === level.sol.exit.y;
    const bHome = state.shardB && state.b.x === level.luna.exit.x && state.b.y === level.luna.exit.y;
    if (roosted === 'a') assert.deepEqual(state.a, before.a);
    if (roosted === 'b') assert.deepEqual(state.b, before.b);
    if (aHome && !bHome) roosted = 'a';
    if (bHome && !aHome) roosted = 'b';
  }
  assert.ok(isWon(level, state));
});
