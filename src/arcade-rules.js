const towerBounds = { left: 38, right: 522, width: 244 };
const fusionSize = 4;
const fusionMaxMoves = 24;

function towerPlacement(support, incomingLeft) {
  const aligned = Math.abs(incomingLeft - support.left) <= Math.min(6, support.width * .12);
  if (aligned) return { floor: { ...support }, cut: null, perfect: true };
  const left = Math.max(support.left, incomingLeft);
  const right = Math.min(support.left + support.width, incomingLeft + support.width);
  const width = right - left;
  if (width < 3) return { floor: null, cut: { left: incomingLeft, width: support.width }, perfect: false };
  return {
    floor: { left, width },
    cut: { left: incomingLeft < left ? incomingLeft : right, width: support.width - width },
    perfect: false
  };
}

function towerPosition(width, elapsed, floorCount) {
  const span = towerBounds.right - towerBounds.left - width;
  const speed = Math.min(.56, .22 + floorCount * .013);
  const phase = (elapsed * speed) % (span * 2);
  const progress = phase > span ? 2 * span - phase : phase;
  return floorCount % 2 ? towerBounds.right - width - progress : towerBounds.left + progress;
}

function adjacentFusionTiles(index) {
  const row = Math.floor(index / fusionSize);
  const col = index % fusionSize;
  const adjacent = [];
  if (col > 0) adjacent.push(index - 1);
  if (col < fusionSize - 1) adjacent.push(index + 1);
  if (row > 0) adjacent.push(index - fusionSize);
  if (row < fusionSize - 1) adjacent.push(index + fusionSize);
  return adjacent;
}

function fusionGroup(board, index) {
  const value = board[index];
  if (!value) return [];
  const found = new Set([index]);
  for (const tile of found) {
    for (const adjacent of adjacentFusionTiles(tile)) {
      if (board[adjacent] === value) found.add(adjacent);
    }
  }
  return [...found];
}

function canMergeFusion(board, index) {
  return adjacentFusionTiles(index).some(other => board[index] === board[other]);
}

function fusionTile(random) {
  const draw = random();
  return draw < .54 ? 2 : draw < .89 ? 4 : 8;
}

function newFusionBoard(random = Math.random) {
  const board = Array.from({ length: fusionSize ** 2 }, () => fusionTile(random));
  if (!board.some((_, index) => canMergeFusion(board, index))) board[1] = board[0];
  return board;
}

function mergeFusion(board, index, random = Math.random) {
  const group = fusionGroup(board, index);
  if (group.length < 2) return null;
  const next = board.slice();
  group.forEach(tile => { next[tile] = 0; });
  const value = Math.min(board[index] * 2, Number.MAX_SAFE_INTEGER);
  next[index] = value;

  let mergedIndex = index;
  for (let col = 0; col < fusionSize; col++) {
    let write = (fusionSize - 1) * fusionSize + col;
    for (let read = write; read >= 0; read -= fusionSize) {
      if (!next[read]) continue;
      next[write] = next[read];
      if (read === index) mergedIndex = write;
      write -= fusionSize;
    }
    for (; write >= 0; write -= fusionSize) next[write] = fusionTile(random);
  }
  return { board: next, value, mergedIndex, points: value * (group.length - 1) };
}

function escapeOpening(previous, random = Math.random) {
  return previous === null ? Math.floor(random() * 3) : (previous + 1 + Math.floor(random() * 2)) % 3;
}

function escapeGateDuration(score) {
  return Math.max(610, 1720 - score * 30);
}
