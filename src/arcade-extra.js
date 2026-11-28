function arcadeIsActive(panel) {
  return !byId('arcade-view').hidden && !panel.hidden;
}

function arcadeSvgRect(parent, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

function createTowerGame() {
  const panel = byId('tower-game');
  const action = byId('tower-action');
  const stack = byId('tower-stack');
  const moving = byId('tower-moving');
  const guide = byId('tower-guide');
  const cut = byId('tower-cut');
  const colors = ['#a994ff', '#829bff', '#67c4f0', '#64e1cb', '#ffc286', '#ff9ba6'];
  let floors, count, combo, elapsed, last, state, bestRun, frame, fragment, left;

  const support = () => floors.at(-1);
  const currentColor = level => colors[level % colors.length];
  const movingY = () => 294 - floors.length * 26;

  function drawStack() {
    stack.replaceChildren();
    floors.forEach((floor, i) => {
      const y = 294 - i * 26;
      arcadeSvgRect(stack, { x: floor.left, y, width: floor.width, height: 23, rx: 3, fill: floor.color });
      arcadeSvgRect(stack, { x: floor.left, y, width: floor.width, height: 23, rx: 3, fill: 'url(#tower-block-light)' });
      arcadeSvgRect(stack, { x: floor.left, y, width: floor.width, height: 2, rx: 1, fill: '#fff', opacity: .55 });
    });
    guide.setAttribute('x', support().left);
    guide.setAttribute('y', movingY() - 2);
    guide.setAttribute('width', support().width);
    moving.firstElementChild.setAttribute('fill', currentColor(count + 1));
    for (const rect of moving.children) rect.setAttribute('width', support().width);
  }

  function drawMoving() {
    moving.setAttribute('transform', `translate(${left} ${movingY()})`);
  }

  function render(message, label) {
    panel.dataset.phase = state;
    byId('tower-score').textContent = count;
    byId('tower-width').textContent = `${Math.round(support().width / towerBounds.width * 100)} %`;
    byId('tower-best').textContent = arcadeRecord('tower');
    byId('tower-status').textContent = message;
    action.textContent = label;
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = null;
    floors = [{ left: (560 - towerBounds.width) / 2, width: towerBounds.width, color: '#7164a8' }];
    count = combo = elapsed = 0;
    last = null;
    state = 'ready';
    bestRun = false;
    fragment = null;
    left = towerBounds.left + 24;
    cut.setAttribute('hidden', '');
    moving.removeAttribute('hidden');
    guide.removeAttribute('hidden');
    drawStack();
    drawMoving();
    render('Superpose les étages. La partie qui dépasse tombe.', 'Jouer');
  }

  function tick(time) {
    frame = null;
    const dt = last === null ? 0 : Math.min(time - last, 50);
    last = time;
    if (state === 'running') {
      elapsed += dt;
      left = towerPosition(support().width, elapsed, count);
      drawMoving();
    }
    if (fragment) {
      fragment.ms += dt;
      cut.setAttribute('transform', `translate(${fragment.left} ${fragment.y + fragment.ms ** 2 * .0014})`);
      cut.setAttribute('opacity', Math.max(0, 1 - fragment.ms / 440));
      if (fragment.ms >= 440) {
        cut.setAttribute('hidden', '');
        fragment = null;
      }
    }
    if (state === 'running' || fragment) frame = requestAnimationFrame(tick);
  }

  function play() {
    if (state !== 'running') {
      if (state === 'finished') reset();
      state = 'running';
      elapsed = 0;
      last = null;
      left = towerPosition(support().width, elapsed, count);
      drawMoving();
      render('Aligne le bloc sur la pile.', 'Poser');
      frame = requestAnimationFrame(tick);
      return;
    }

    const result = towerPlacement(support(), left);
    if (result.cut) {
      fragment = { ...result.cut, y: movingY(), ms: 0 };
      cut.firstElementChild.setAttribute('width', fragment.width);
      cut.setAttribute('transform', `translate(${fragment.left} ${fragment.y})`);
      cut.setAttribute('opacity', 1);
      cut.removeAttribute('hidden');
    }
    if (!result.floor) {
      state = 'finished';
      moving.setAttribute('hidden', '');
      guide.setAttribute('hidden', '');
      render(`La pile s’arrête à ${count} étage${count === 1 ? '' : 's'}${bestRun ? ' · Nouveau record' : ''}.`, 'Rejouer');
      return;
    }

    count++;
    combo = result.perfect ? combo + 1 : 0;
    bestRun = recordArcadeScore('tower', count) || bestRun;
    floors.push({ ...result.floor, color: currentColor(count) });
    if (floors.length > 9) floors.shift();
    elapsed = 0;
    left = towerPosition(support().width, elapsed, count);
    drawStack();
    drawMoving();
    playSound('score', result.perfect ? .62 : .36);
    render(combo > 1 ? `Parfait ×${combo}` : result.perfect ? 'Parfait ! Largeur conservée.' : 'Partie dépassante découpée.', 'Poser');
  }

  action.addEventListener('click', play);
  byId('tower-field').addEventListener('click', play);
  document.addEventListener('keydown', event => {
    if (!arcadeIsActive(panel) || event.repeat || event.key !== ' ' ||
        event.ctrlKey || event.altKey || event.metaKey || event.target.closest?.('button, a, input')) return;
    event.preventDefault();
    play();
  });
  reset();
  return { reset };
}

function createFusionGame() {
  const grid = byId('fusion-grid');
  const action = byId('fusion-action');
  const hues = [40, 27, 13, 63, 154, 188, 225, 276];
  let board, score, moves, state, bestRun;
  const tiles = Array.from({ length: fusionSize ** 2 }, (_, i) => {
    const tile = element('button', 'fusion-tile');
    tile.type = 'button';
    tile.addEventListener('click', () => tryMerge(i));
    tile.addEventListener('pointerenter', () => highlight(i));
    tile.addEventListener('focus', () => highlight(i));
    tile.addEventListener('keydown', event => navigateTiles(event, i));
    grid.append(tile);
    return tile;
  });

  function render(message, actionLabel, mergedIndex = -1) {
    tiles.forEach((tile, index) => {
      const value = board[index];
      const digits = String(value).length;
      const rank = Math.max(0, Math.round(Math.log2(value)) - 1);
      tile.textContent = value;
      tile.style.setProperty('--tile-hue', hues[rank % hues.length]);
      tile.style.setProperty('--tile-font', digits > 5 ? '.72rem' : digits > 3 ? '.96rem' : '1.35rem');
      tile.dataset.mergeable = String(state === 'playing' && canMergeFusion(board, index));
      tile.setAttribute('aria-disabled', String(state !== 'playing'));
      tile.setAttribute('aria-label', `Tuile ${value}, ligne ${Math.floor(index / fusionSize) + 1}, colonne ${index % fusionSize + 1}`);
      tile.classList.remove('is-linked', 'is-new');
    });
    if (mergedIndex >= 0) {
      void tiles[mergedIndex].offsetWidth;
      tiles[mergedIndex].classList.add('is-new');
    }
    byId('fusion-max').textContent = state === 'ready' ? '–' : Math.max(...board);
    byId('fusion-moves').textContent = moves;
    byId('fusion-score').textContent = score;
    byId('fusion-best').textContent = arcadeRecord('fusion');
    byId('fusion-status').textContent = message;
    action.textContent = actionLabel;
  }

  function reset() {
    board = [2, 4, 4, 8, 2, 2, 8, 2, 4, 8, 16, 16, 4, 2, 4, 8];
    score = 0;
    moves = fusionMaxMoves;
    bestRun = false;
    state = 'ready';
    render('24 coups pour combiner les tuiles voisines de même valeur.', 'Jouer');
  }

  function start() {
    board = newFusionBoard();
    score = 0;
    moves = fusionMaxMoves;
    bestRun = false;
    state = 'playing';
    render('Choisis un groupe. Les tuiles tombent après chaque fusion.', 'Recommencer');
    tiles[board.findIndex((_, i) => canMergeFusion(board, i))].focus();
  }

  function highlight(index) {
    const group = state === 'playing' ? fusionGroup(board, index) : [];
    tiles.forEach((tile, i) => tile.classList.toggle('is-linked', group.length > 1 && group.includes(i)));
  }

  function tryMerge(index) {
    if (state !== 'playing') return;
    const merged = mergeFusion(board, index);
    if (!merged) {
      byId('fusion-status').textContent = 'Cette tuile n’a pas de voisine de même valeur.';
      return;
    }
    board = merged.board;
    moves--;
    score = Math.min(Number.MAX_SAFE_INTEGER, score + merged.points);
    bestRun = recordArcadeScore('fusion', score) || bestRun;
    playSound('score', .48);
    if (moves && board.some((_, i) => canMergeFusion(board, i))) {
      render(`${merged.value} créée · +${merged.points} points`, 'Recommencer', merged.mergedIndex);
    } else {
      state = 'finished';
      const reason = moves ? 'Plus de fusion possible' : 'Tous les coups joués';
      render(`${reason}${bestRun ? ' · Nouveau record' : ''}.`, 'Rejouer', merged.mergedIndex);
      action.focus();
    }
  }

  function navigateTiles(event, index) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -fusionSize, ArrowDown: fusionSize };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = index + offset;
    if (adjacentFusionTiles(index).includes(next)) tiles[next].focus();
  }

  grid.addEventListener('pointerleave', () => tiles.forEach(tile => tile.classList.remove('is-linked')));
  action.addEventListener('click', start);
  reset();
  return { reset };
}

function createEscapeGame() {
  const panel = byId('escape-game');
  const action = byId('escape-action');
  const laneButtons = Array.from(panel.querySelectorAll('[data-lane]'));
  const gate = byId('escape-gate');
  const blocks = Array.from(gate.querySelectorAll('[data-gate]'));
  const car = byId('escape-car');
  const dashes = byId('escape-dashes');
  let score, state, lane, opening, elapsed, last, courseTime, frame, bestRun;

  function render(message, label) {
    panel.dataset.phase = state;
    byId('escape-score').textContent = score;
    byId('escape-best').textContent = arcadeRecord('escape');
    byId('escape-status').textContent = message;
    action.textContent = label;
    action.disabled = state === 'running';
    laneButtons.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(index === lane));
      button.setAttribute('aria-disabled', String(state !== 'running'));
    });
  }

  function drawRoad() {
    const phase = Math.min(1, elapsed / escapeGateDuration(score));
    gate.setAttribute('transform', `translate(0 ${-24 + 268 * phase})`);
    dashes.setAttribute('transform', `translate(0 ${courseTime * .075 % 30})`);
    car.setAttribute('transform', `translate(${150 + lane * 120} 244)`);
    blocks.forEach((block, i) => block.toggleAttribute('hidden', i === opening));
  }

  function reset() {
    cancelAnimationFrame(frame);
    state = 'ready';
    score = elapsed = courseTime = 0;
    lane = 1;
    opening = 1;
    last = null;
    bestRun = false;
    drawRoad();
    gate.setAttribute('transform', 'translate(0 88)');
    render('Passe par la voie ouverte. Flèches ou boutons pour changer de voie.', 'Jouer');
  }

  function changeLane(next) {
    if (state !== 'running') return;
    lane = Math.max(0, Math.min(2, next));
    drawRoad();
    laneButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === lane)));
  }

  function tick(time) {
    const dt = last === null ? 0 : Math.min(time - last, 50);
    last = time;
    elapsed += dt;
    courseTime += dt;
    if (elapsed >= escapeGateDuration(score)) {
      if (lane !== opening) {
        state = 'finished';
        drawRoad();
        render(`Portique touché${bestRun ? ' · Nouveau record' : ''}.`, 'Rejouer');
        action.focus();
        return;
      }
      score++;
      bestRun = recordArcadeScore('escape', score) || bestRun;
      if (score % 5 === 0) playSound('score', .6);
      opening = escapeOpening(opening);
      elapsed = 0;
      render('Repère la voie ouverte du prochain portique.', 'En course');
    }
    drawRoad();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    reset();
    state = 'running';
    opening = escapeOpening(null);
    drawRoad();
    render('Change de voie avant le passage du portique.', 'En course');
    laneButtons[lane].focus();
    frame = requestAnimationFrame(tick);
  }

  action.addEventListener('click', start);
  laneButtons.forEach((button, index) => button.addEventListener('click', () => changeLane(index)));
  document.addEventListener('keydown', event => {
    if (!arcadeIsActive(panel) || state !== 'running' || event.repeat ||
        event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      changeLane(lane + (event.key === 'ArrowLeft' ? -1 : 1));
    } else if (/^[1-3]$/.test(event.key)) {
      event.preventDefault();
      changeLane(Number(event.key) - 1);
    }
  });
  reset();
  return { reset };
}
