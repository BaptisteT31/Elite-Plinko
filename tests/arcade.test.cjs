const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const rules = vm.createContext();
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/arcade-rules.js'), 'utf8'), rules);
const evaluate = source => vm.runInContext(source, rules);
const value = source => JSON.parse(JSON.stringify(evaluate(source)));

test('tower keeps perfect floors, clips both sides, and rejects a missed support', () => {
  const support = '{ left: 100, width: 60 }';
  assert.deepEqual(value(`towerPlacement(${support}, 104)`), {
    floor: { left: 100, width: 60 }, cut: null, perfect: true
  });
  assert.deepEqual(value(`towerPlacement(${support}, 80)`).cut, { left: 80, width: 20 });
  assert.deepEqual(value(`towerPlacement(${support}, 120)`), {
    floor: { left: 120, width: 40 }, cut: { left: 160, width: 20 }, perfect: false
  });
  assert.equal(evaluate(`towerPlacement(${support}, 160).floor`), null);
  assert.equal(evaluate('towerPlacement({ left: 100, width: 4 }, 102).floor'), null);
});

test('tower reverses direction at the ends and starts from alternating sides', () => {
  assert.equal(evaluate('towerPosition(244, 0, 0)'), 38);
  assert.equal(evaluate('towerPosition(244, 0, 1)'), 278);
  assert.ok(evaluate('towerPosition(244, 1000, 0) > towerPosition(244, 2000, 0)'));
  assert.ok(evaluate(`Array.from({ length: 1000 }, (_, n) => towerPosition(34, n * 43, 30))
    .every(position => position >= 38 && position <= 488)`));
});

test('fusion uses orthogonal chains without wrapping across rows', () => {
  const board = [8, 4, 4, 2, 2, 4, 2, 8, 4, 8, 2, 2, 8, 4, 8, 2];
  assert.deepEqual(value(`fusionGroup(${JSON.stringify(board)}, 3)`), [3]);
  assert.deepEqual(value(`fusionGroup(${JSON.stringify(board)}, 1).sort((a,b) => a-b)`), [1, 2, 5]);
  const checkerboard = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(evaluate(`mergeFusion(${JSON.stringify(checkerboard)}, 3)`), null);
  assert.ok(evaluate(`${JSON.stringify(checkerboard)}.every((_, i, board) => !canMergeFusion(board, i))`));
});

test('fusion removes a group, settles the merged tile and refills from above', () => {
  const board = [2, 4, 8, 2, 2, 8, 4, 4, 4, 2, 2, 8, 8, 4, 16, 4];
  const merged = value(`mergeFusion(${JSON.stringify(board)}, 0, () => .98)`);
  assert.deepEqual(merged, {
    board: [8, 4, 8, 2, 4, 8, 4, 4, 4, 2, 2, 8, 8, 4, 16, 4],
    value: 4, mergedIndex: 4, points: 4
  });
  assert.ok(evaluate(`(() => {
    let seed = 31;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let game = 0; game < 120; game++) {
      let board = newFusionBoard(random);
      if (!board.some((_, i) => canMergeFusion(board, i))) return false;
      for (let turn = 0; turn < 80; turn++) {
        const move = board.findIndex((_, i) => canMergeFusion(board, i));
        if (move < 0) break;
        const merged = mergeFusion(board, move, random);
        if (merged.board.length !== 16 || !merged.board.every(tile => tile >= 2) || merged.board[merged.mergedIndex] !== merged.value) return false;
        board = merged.board;
      }
    }
    return true;
  })()`));
});

test('escape always opens one valid lane and clamps the difficulty', () => {
  assert.equal(evaluate('escapeOpening(null, () => .99)'), 2);
  for (const lane of [0, 1, 2]) {
    const openings = value(`[escapeOpening(${lane}, () => 0), escapeOpening(${lane}, () => .99)]`);
    assert.equal(new Set(openings).size, 2);
    assert.ok(openings.every(other => other !== lane && other >= 0 && other <= 2));
  }
  assert.ok(evaluate('escapeGateDuration(5) < escapeGateDuration(0)'));
  assert.equal(evaluate('escapeGateDuration(500)'), 610);
});
