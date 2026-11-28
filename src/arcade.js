(() => {
  const view = byId('arcade-view');
  const memoryView = byId('memory-game');
  const tempoAction = byId('tempo-action');
  const memoryAction = byId('memory-action');
  const marker = byId('tempo-marker');
  const zone = byId('tempo-zone');
  const pads = Array.from(memoryView.querySelectorAll('[data-pad]'));

  const shots = [
    { center: 50, radius: 12, speed: .062 },
    { center: 32, radius: 11, speed: .07 },
    { center: 67, radius: 10, speed: .078 },
    { center: 46, radius: 9, speed: .086 },
    { center: 72, radius: 8, speed: .094 },
    { center: 39, radius: 7, speed: .108 }
  ];
  const maxSequence = 12;
  let selectedGame = 'tempo';
  let tempo = {};
  let memory = {};
  let tempoFrame;
  let memoryTimer;

  function selectView(arcade) {
    if (arcade === !view.hidden) return;
    plinkoView.hidden = arcade;
    view.hidden = !arcade;
    byId('open-settings').hidden = arcade;
    byId('show-plinko').setAttribute('aria-pressed', String(!arcade));
    byId('show-arcade').setAttribute('aria-pressed', String(arcade));
    if (arcade) {
      autoDrop = false;
      renderLaunchControls();
    } else {
      games[selectedGame].reset();
    }
  }

  function selectGame(id) {
    if (id === selectedGame) return;
    games[selectedGame].reset();
    selectedGame = id;
    games[id].refresh?.();
    for (const gameId of Object.keys(games)) {
      byId(`${gameId}-game`).hidden = gameId !== id;
      byId(`select-${gameId}`).setAttribute('aria-pressed', String(gameId === id));
    }
  }

  function drawTempoTarget(index) {
    const { center, radius } = shots[index];
    zone.style.left = `${center - radius}%`;
    zone.style.width = `${radius * 2}%`;
  }

  function renderTempo(message, action) {
    byId('tempo-shot').textContent = `${tempo.index + 1} / ${shots.length}`;
    byId('tempo-score').textContent = tempo.score;
    byId('tempo-best').textContent = arcadeRecord('tempo');
    byId('tempo-status').textContent = message;
    tempoAction.textContent = action;
  }

  function resetTempo() {
    cancelAnimationFrame(tempoFrame);
    tempo = { status: 'ready', score: 0, index: -1, start: 0 };
    drawTempoTarget(0);
    marker.style.left = '0%';
    renderTempo('Arrête le curseur dans la cible.', 'Jouer');
  }

  function tempoPosition(time) {
    const progress = ((time - tempo.start) * shots[tempo.index].speed + (tempo.index % 2) * 100) % 200;
    return progress <= 100 ? progress : 200 - progress;
  }

  function moveTempoMarker(time) {
    marker.style.left = `${tempoPosition(Math.max(time, tempo.start))}%`;
    tempoFrame = requestAnimationFrame(moveTempoMarker);
  }

  function playTempo() {
    if (tempo.status === 'finished') resetTempo();
    if (tempo.status !== 'moving') {
      tempo.index++;
      tempo.status = 'moving';
      tempo.start = performance.now();
      drawTempoTarget(tempo.index);
      renderTempo('À toi de viser.', 'Tirer');
      tempoFrame = requestAnimationFrame(moveTempoMarker);
      return;
    }

    cancelAnimationFrame(tempoFrame);
    const position = tempoPosition(performance.now());
    marker.style.left = `${position}%`;
    const { center, radius } = shots[tempo.index];
    const distance = Math.abs(position - center);
    const points = distance <= radius * .35 ? 100 : distance <= radius ? 60 : 0;
    tempo.score += points;
    if (points) playSound('score', .65);
    const feedback = points === 100 ? 'Plein centre · +100' : points ? 'Touché · +60' : 'Hors cible';
    const finished = tempo.index === shots.length - 1;
    tempo.status = finished ? 'finished' : 'between';
    if (finished) {
      const record = recordArcadeScore('tempo', tempo.score);
      const rank = tempo.score >= 500 ? 'Or' : tempo.score >= 380 ? 'Argent' : tempo.score >= 240 ? 'Bronze' : 'Fin de série';
      renderTempo(`${feedback}. ${rank} · ${tempo.score} / 600${record ? ' · Nouveau record' : ''}`, 'Rejouer');
    } else {
      renderTempo(feedback, 'Tir suivant');
    }
  }

  function lightPad(index) {
    pads.forEach((pad, i) => pad.classList.toggle('is-lit', i === index));
  }

  function renderMemory(message, action) {
    byId('memory-level').textContent = memory.sequence.length;
    byId('memory-score').textContent = memory.score;
    byId('memory-best').textContent = arcadeRecord('memory');
    byId('memory-status').textContent = message;
    memoryAction.textContent = action;
    memoryAction.disabled = memory.status === 'watching' || memory.status === 'input';
    pads.forEach(pad => pad.setAttribute('aria-disabled', String(memory.status !== 'input')));
  }

  function resetMemory() {
    clearTimeout(memoryTimer);
    memory = { status: 'ready', sequence: [], position: 0, score: 0, record: false };
    lightPad(-1);
    renderMemory('Observe les touches, puis rejoue la suite.', 'Jouer');
  }

  function playMemorySequence() {
    memory.status = 'watching';
    memory.position = 0;
    renderMemory('Observe la séquence.', 'Observe');
    let cursor = 0;
    const step = () => {
      if (cursor >= memory.sequence.length) {
        memory.status = 'input';
        renderMemory(`À toi · 0 / ${memory.sequence.length}`, 'À toi');
        if (!memoryView.contains(document.activeElement) || document.activeElement === memoryAction) pads[0].focus();
        return;
      }
      lightPad(memory.sequence[cursor++]);
      memoryTimer = setTimeout(() => {
        lightPad(-1);
        memoryTimer = setTimeout(step, 200);
      }, 400);
    };
    memoryTimer = setTimeout(step, 350);
  }

  function playMemory() {
    if (memory.status === 'finished') resetMemory();
    if (memory.status !== 'ready') return;
    memory.sequence = Array.from({ length: 3 }, () => Math.floor(Math.random() * pads.length));
    playMemorySequence();
  }

  function finishMemory(message) {
    memory.status = 'finished';
    renderMemory(`${message}${memory.record ? ' · Nouveau record' : ''}`, 'Rejouer');
    memoryAction.focus();
  }

  function guessPad(index) {
    if (memory.status !== 'input') return;
    if (index !== memory.sequence[memory.position]) {
      finishMemory(`Raté : c’était la touche ${memory.sequence[memory.position] + 1}.`);
      return;
    }
    memory.position++;
    if (memory.position !== memory.sequence.length) {
      renderMemory(`À toi · ${memory.position} / ${memory.sequence.length}`, 'À toi');
      return;
    }

    memory.score++;
    memory.record = recordArcadeScore('memory', memory.score) || memory.record;
    playSound('score', .65);
    if (memory.sequence.length === maxSequence) {
      finishMemory('Séquence maximale validée !');
      return;
    }
    memory.sequence.push(Math.floor(Math.random() * pads.length));
    playMemorySequence();
  }

  byId('show-plinko').addEventListener('click', () => selectView(false));
  byId('show-arcade').addEventListener('click', () => selectView(true));
  const games = {
    tempo: { reset: resetTempo },
    memory: { reset: resetMemory },
    tower: createTowerGame(),
    fusion: createFusionGame(),
    escape: createEscapeGame(),
    flight: createFlightGame(),
    dig: createDigGame(),
    roulette: createCasinoGame('roulette'),
    dice: createCasinoGame('dice')
  };
  for (const id of Object.keys(games)) byId(`select-${id}`).addEventListener('click', () => selectGame(id));
  tempoAction.addEventListener('click', playTempo);
  memoryAction.addEventListener('click', playMemory);
  pads.forEach((pad, index) => pad.addEventListener('click', () => guessPad(index)));
  document.addEventListener('keydown', event => {
    if (!view.hidden && !memoryView.hidden && !event.repeat && !event.ctrlKey &&
        !event.altKey && !event.metaKey && /^[1-4]$/.test(event.key)) {
      guessPad(Number(event.key) - 1);
    }
  });

  resetTempo();
  resetMemory();
})();
