const DIG_COLUMNS = 10;
const DIG_ROWS = 7;
const DIG_STABILITY = 78;

const digRelicTypes = [
  { id: 'seal', name: 'Sceau solaire', width: 3, height: 3, score: 12 },
  { id: 'idol', name: 'Idole de jade', width: 3, height: 2, score: 9 },
  { id: 'vase', name: 'Amphore', width: 2, height: 3, score: 8 },
  { id: 'gem', name: 'Rubis taillé', width: 2, height: 2, score: 6 }
];

const digTools = {
  pick: { label: 'Pioche', cost: 1, impact: 1 },
  hammer: { label: 'Marteau', cost: 3, impact: 2 }
};

function digFootprint(col, row, width, height) {
  return Array.from({ length: width * height }, (_, index) =>
    (row + Math.floor(index / width)) * DIG_COLUMNS + col + index % width);
}

function createDigSite(random = Math.random) {
  const occupied = new Set();
  const placed = [];
  const cells = Array.from({ length: DIG_COLUMNS * DIG_ROWS }, (_, index) => {
    const x = index % DIG_COLUMNS;
    const y = Math.floor(index / DIG_COLUMNS);
    // Gradual ridges with local pockets of thin sediment.
    const ridge = Math.sin((x + y * .78) * .72) * 1.12;
    const depth = Math.max(1, Math.min(5, Math.floor(2.85 + ridge + random() * 2)));
    return { depth };
  });

  for (const type of digRelicTypes) {
    const candidates = [];
    for (let row = 0; row <= DIG_ROWS - type.height; row++) {
      for (let col = 0; col <= DIG_COLUMNS - type.width; col++) {
        const indices = digFootprint(col, row, type.width, type.height);
        if (indices.every(index => !occupied.has(index))) candidates.push({ col, row, indices });
      }
    }
    if (!candidates.length) {
      const anchors = [[0, 0], [6, 1], [3, 4], [8, 5]];
      return { cells, relics: digRelicTypes.map((relic, index) => {
        const [col, row] = anchors[index];
        return { ...relic, col, row, indices: digFootprint(col, row, relic.width, relic.height), recovered: false };
      }) };
    }
    const site = candidates[Math.floor(random() * candidates.length)];
    site.indices.forEach(index => occupied.add(index));
    placed.push({ ...type, ...site, recovered: false });
  }
  return { cells, relics: placed };
}

function digImpact(index, tool) {
  const col = index % DIG_COLUMNS;
  const row = Math.floor(index / DIG_COLUMNS);
  const hits = [[index, digTools[tool].impact]];
  if (tool === 'hammer') {
    if (col > 0) hits.push([index - 1, 1]);
    if (col < DIG_COLUMNS - 1) hits.push([index + 1, 1]);
    if (row > 0) hits.push([index - DIG_COLUMNS, 1]);
    if (row < DIG_ROWS - 1) hits.push([index + DIG_COLUMNS, 1]);
  }
  return hits;
}

function excavateDigSite(site, index, tool) {
  const hits = digImpact(index, tool).filter(([target]) => site.cells[target].depth > 0);
  for (const [target, amount] of hits) site.cells[target].depth = Math.max(0, site.cells[target].depth - amount);
  const recovered = site.relics.filter(relic => !relic.recovered && relic.indices.every(target => site.cells[target].depth === 0));
  recovered.forEach(relic => { relic.recovered = true; });
  return { hits, recovered };
}

function createDigGame() {
  const panel = byId('dig-game');
  const grid = byId('dig-grid');
  const relicLayer = byId('dig-relics');
  const action = byId('dig-action');
  const status = byId('dig-status');
  const tools = Array.from(panel.querySelectorAll('[data-tool]'));
  const stabilityMeter = byId('dig-stability');
  const tiles = Array.from({ length: DIG_COLUMNS * DIG_ROWS }, (_, index) => {
    const tile = element('button', 'dig-cell');
    tile.type = 'button';
    tile.tabIndex = index === 0 ? 0 : -1;
    tile.style.setProperty('--offset-x', `${-(index % DIG_COLUMNS) * 18}px`);
    tile.style.setProperty('--offset-y', `${-Math.floor(index / DIG_COLUMNS) * 22}px`);
    tile.addEventListener('click', () => dig(index));
    tile.addEventListener('pointerenter', () => aim(index));
    tile.addEventListener('focus', () => {
      tiles.forEach((button, i) => { button.tabIndex = i === index ? 0 : -1; });
      aim(index);
    });
    tile.addEventListener('keydown', event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -DIG_COLUMNS, ArrowDown: DIG_COLUMNS }[event.key];
      if (!step) return;
      const next = index + step;
      if (Math.abs(step) === 1 && Math.floor(index / DIG_COLUMNS) !== Math.floor(next / DIG_COLUMNS)) return;
      event.preventDefault();
      tiles[next]?.focus();
    });
    grid.append(tile);
    return tile;
  });
  let site, stability, score, count, tool, phase, aimed, relicNodes;

  function aim(index) {
    aimed = index;
    const targets = phase !== 'finished' && index !== null ? digImpact(index, tool).map(([target]) => target) : [];
    tiles.forEach((tile, i) => tile.classList.toggle('is-aimed', targets.includes(i)));
  }

  function render(message) {
    byId('dig-score').textContent = `${count} / ${digRelicTypes.length}`;
    byId('dig-best').textContent = arcadeRecord('dig');
    byId('dig-energy').textContent = stability;
    stabilityMeter.value = stability;
    panel.style.setProperty('--dig-crack', `${100 - stability * 100 / DIG_STABILITY}%`);
    panel.dataset.phase = phase;
    panel.dataset.critical = String(stability <= 10);
    status.textContent = message;
    tools.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tool === tool)));
    tiles.forEach((tile, index) => {
      const { depth } = site.cells[index];
      const exposed = depth === 0 && site.relics.some(relic => relic.indices.includes(index));
      tile.dataset.depth = depth;
      tile.setAttribute('aria-disabled', String(phase === 'finished' || !digImpact(index, tool).some(([target]) => site.cells[target].depth)));
      tile.setAttribute('aria-label', `Ligne ${Math.floor(index / DIG_COLUMNS) + 1}, colonne ${index % DIG_COLUMNS + 1} : ${depth ? `${depth} couche${depth === 1 ? '' : 's'}` : exposed ? 'fragment visible' : 'dégagée'}`);
    });
    aim(aimed);
  }

  function reset() {
    site = createDigSite();
    relicNodes = site.relics.map(relic => {
      const image = element('img', 'dig-relic');
      image.src = `assets/images/dig-${relic.id}.svg`;
      image.alt = '';
      image.draggable = false;
      image.style.gridArea = `${relic.row + 1} / ${relic.col + 1} / span ${relic.height} / span ${relic.width}`;
      return image;
    });
    relicLayer.replaceChildren(...relicNodes);
    stability = DIG_STABILITY;
    score = count = 0;
    tool = 'pick';
    aimed = null;
    phase = 'ready';
    action.textContent = 'Nouvelle paroi';
    tiles.forEach(tile => tile.classList.remove('is-hit'));
    render('Dégage les trésors en entier avant que la paroi ne s’effondre.');
  }

  function dig(index) {
    if (phase === 'finished' || stability < digTools[tool].cost) {
      if (phase !== 'finished') status.textContent = 'La paroi est fragile : utilise la pioche.';
      return;
    }
    const { hits, recovered } = excavateDigSite(site, index, tool);
    if (!hits.length) return;
    phase = 'playing';
    stability -= digTools[tool].cost;
    for (const [target] of hits) {
      tiles[target].classList.remove('is-hit');
      void tiles[target].offsetWidth;
      tiles[target].classList.add('is-hit');
    }
    if (recovered.length) {
      for (const relic of recovered) {
        count++;
        score += relic.score;
        relicNodes[site.relics.indexOf(relic)].classList.add('is-recovered');
      }
      recordArcadeScore('dig', score);
      playSound('score', .59);
    }
    let message = recovered.length ? `${recovered.map(relic => relic.name).join(', ')} récupéré ! · ${score} pts` : 'La roche se dégage par couches.';
    if (count === digRelicTypes.length || !stability) {
      phase = 'finished';
      action.textContent = 'Rejouer';
      message = count === digRelicTypes.length ? `Tous les trésors récupérés · ${score} pts` :
        `La paroi s’est effondrée · ${count} / ${digRelicTypes.length} trésors récupérés`;
    }
    render(message);
  }

  function selectTool(id) {
    tool = id;
    render(id === 'pick' ? 'Pioche : une case, −1 de stabilité.' : 'Marteau : frappe en croix, −3 de stabilité.');
  }

  tools.forEach(button => button.addEventListener('click', () => selectTool(button.dataset.tool)));
  document.addEventListener('keydown', event => {
    if (!arcadeIsActive(panel) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '1' || event.key === '2') selectTool(event.key === '1' ? 'pick' : 'hammer');
  });
  grid.addEventListener('pointerleave', () => aim(null));
  action.addEventListener('click', reset);
  reset();
  return { reset };
}
