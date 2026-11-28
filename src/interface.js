const byId = id => document.getElementById(id);
const plinkoView = byId('plinko-view');
const settingsDialog = byId('settings-dialog');
const shopDialog = byId('shop-dialog');
const settingsForm = byId('settings-form');
const boardNotice = byId('board-notice');
const diamondCount = byId('diamond-count');
const autoButton = byId('auto-play');
const pauseButton = byId('pause-play');
const volumeControl = byId('music-volume');
const soundButton = byId('sound-toggle');
const resetConfirmation = byId('reset-confirmation');
const askResetButton = byId('ask-reset');

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const launchButtons = LAUNCH_POSITIONS.map((x, i) => {
  const button = element('button', 'launch-slot', i + 1);
  button.type = 'button';
  button.style.left = `${x / WIDTH * 100}%`;
  button.setAttribute('aria-label', `Jouer dans l'entrée ${i + 1}`);
  button.setAttribute('aria-keyshortcuts', String(i + 1));
  button.addEventListener('click', () => dropBall(i));
  byId('launch-slots').append(button);
  return button;
});

let rewardSlots = [];

function renderRewards() {
  const values = activeScores();
  const container = byId('reward-slots');
  if (values.length !== rewardSlots.length) {
    rewardSlots = values.map(() => element('li'));
    container.replaceChildren(...rewardSlots);
    container.style.gridTemplateColumns = `repeat(${values.length}, minmax(0, 1fr))`;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  values.forEach((value, i) => {
    rewardSlots[i].textContent = activeMap === 'pyramid' ? `×${1 + value / 2}` : formatDelta(value);
    rewardSlots[i].title = `${formatDelta(value)} diamants`;
    rewardSlots[i].style.setProperty('--hue', 4 + (value - min) / (max - min || 1) * 126);
  });
}

function flashReward(index) {
  const slot = rewardSlots[index];
  slot.classList.remove('is-flashing');
  void slot.offsetWidth;
  slot.classList.add('is-flashing');
}

function renderLaunchControls() {
  const disabled = paused || coins <= 0 || balls.length >= MAX_BALLS;
  launchButtons.forEach((button, index) => {
    button.hidden = activeMap === 'pyramid' && index !== 2;
    const selected = index === (activeMap === 'pyramid' ? 2 : selectedEntry);
    button.classList.toggle('is-selected', selected);
    if (selected) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    button.setAttribute('aria-disabled', String(disabled));
  });
  autoButton.setAttribute('aria-pressed', String(autoDrop));
  const pauseLabel = paused ? 'Reprendre la partie' : 'Mettre en pause';
  pauseButton.title = pauseLabel;
  pauseButton.setAttribute('aria-label', pauseLabel);
  pauseButton.querySelector('use').setAttribute('href', paused ? '#icon-play' : '#icon-pause');
}

function renderWallet() {
  byId('coin-count').textContent = coins;
  byId('coin-capacity').textContent = `/ ${maxCoins()}`;
  const full = coins >= maxCoins();
  byId('charge-time').textContent = full ? 'Réserve pleine' : paused ? 'Recharge en pause' : `+1 dans ${recharge} s`;
  byId('charge-fill').style.width = `${full ? 100 : clamp((1 - recharge / rechargeSeconds()) * 100, 0, 100)}%`;
  diamondCount.textContent = diamonds;
  diamondCount.dataset.negative = String(diamonds < 0);
  renderLaunchControls();
  if (shopDialog.open) renderShop();
}

function showDiamondChange() {
  renderWallet();
  diamondCount.classList.remove('is-pulsing');
  void diamondCount.offsetWidth;
  diamondCount.classList.add('is-pulsing');
}

let noticeTimer;
function showBoardNotice(message) {
  clearTimeout(noticeTimer);
  boardNotice.textContent = message;
  boardNotice.hidden = !message;
  if (message) noticeTimer = setTimeout(() => { boardNotice.hidden = true; }, 2600);
}

function renderMissions() {
  const missionContent = byId('mission-content');
  const visibleMissions = activeMissions.filter(mission => !mission.secret);
  byId('mission-count').textContent = `${visibleMissions.filter(mission => mission.completed).length} / ${visibleMissions.length}`;
  missionContent.replaceChildren();
  const groups = [
    ['En cours', visibleMissions.filter(mission => !mission.completed)],
    ['Terminées', activeMissions.filter(mission => mission.completed)]
  ];
  for (const [title, missions] of groups) {
    if (!missions.length) continue;
    const group = element('section', 'mission-group');
    const list = element('ul');
    for (const mission of missions) {
      const item = element('li', 'mission-item');
      const top = element('div');
      top.append(element('strong', '', mission.label), element('span', '', `+${mission.reward} ◆`));
      item.append(top);
      if (!mission.completed) {
        const progress = element('progress');
        progress.max = mission.target;
        progress.value = mission.progress;
        progress.setAttribute('aria-label', mission.label);
        item.append(progress, element('small', '', `${mission.progress} / ${mission.target}`));
      } else if (mission.secret) {
        item.append(element('small', '', 'Mission secrète découverte'));
      }
      list.append(item);
    }
    group.append(element('h3', '', title), list);
    missionContent.append(group);
  }
}

function modeLabel(mode) {
  return mode[0].toUpperCase() + mode.slice(1);
}

function renderMapMastery() {
  const { visited, boosted, center } = mapMastery(activeMap);
  const goals = [
    ['Toucher la case centrale', center ? '✓' : '0 / 1', center],
    ['Remplir un booster', boosted ? '✓' : '0 / 1', boosted],
    ['Explorer les cases', `${visited} / ${REWARD_SLOT_COUNT}`, visited === REWARD_SLOT_COUNT]
  ];
  if (activeMap === 'pyramid') {
    goals.splice(1, 1);
    goals[1] = ['Explorer les cases', `${visited} / ${PYRAMID_ROWS + 1}`, visited === PYRAMID_ROWS + 1];
  }
  byId('mastery-list').replaceChildren(...goals.map(([label, value, complete]) => {
    const item = element('li', complete ? 'mission-item is-complete' : 'mission-item');
    const line = element('div');
    line.append(element('strong', '', label), element('span', '', value));
    item.append(line);
    return item;
  }));
}

function renderBoardHeading() {
  byId('map-name').textContent = currentMap().label;
  byId('game-variant').textContent = activeMap === 'pyramid' ? '12 rebonds à 50/50' : `${modeLabel(activeMode)} · ${currentModifier().label}`;
  byId('board-frame').dataset.map = activeMap;
  renderMapMastery();
  renderRewards();
}

function isPlinkoInactive() {
  return plinkoView.hidden || settingsDialog.open || shopDialog.open;
}

function makeSettingsOptions(name, options) {
  const container = byId(`${name}-options`);
  for (const [value, label] of options) {
    const option = element('label', 'segment');
    const input = element('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    option.append(input, element('span', '', label));
    container.append(option);
  }
}

makeSettingsOptions('map', Object.entries(plinkoMaps).map(([id, map]) => [id, map.label]));
makeSettingsOptions('mode', Object.keys(scoreModes).map(id => [id, modeLabel(id)]));
makeSettingsOptions('modifier', Object.entries(runModifiers).map(([id, modifier]) => [id, modifier.label]));

function settingsChanged() {
  const fields = settingsForm.elements;
  return fields.map.value !== activeMap || fields.mode.value !== activeMode || fields.modifier.value !== activeModifier;
}

function renderSettingsNote() {
  const modifier = runModifiers[settingsForm.elements.modifier.value];
  byId('modifier-description').textContent = modifier.description;
  byId('map-description').textContent = plinkoMaps[settingsForm.elements.map.value].description;
  const changed = settingsChanged();
  const note = byId('settings-note');
  note.hidden = !changed;
  note.textContent = balls.length
    ? 'Attends que les pièces en cours soient arrivées pour appliquer ces réglages.'
    : (settingsForm.elements.map.value !== activeMap ? 'Changer de plateau remet ses boosters à zéro.' : '');
  note.hidden = !note.textContent || !changed;
  byId('apply-settings').disabled = changed && balls.length > 0;
}

function renderAudioControls() {
  volumeControl.value = Math.round(bgMusic.volume * 100);
  byId('volume-level').textContent = `${volumeControl.value} %`;
  soundButton.textContent = soundEnabled ? 'Son actif' : 'Son coupé';
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
}

function applySettings(reset) {
  if (!reset && balls.length && settingsChanged()) return;
  const fields = settingsForm.elements;
  const mapChanged = fields.map.value !== activeMap;
  activeMap = fields.map.value;
  activeMode = fields.mode.value;
  activeModifier = fields.modifier.value;
  if (mapChanged) {
    loadMapLayout();
    pendingBoosterVolleys = 0;
  }
  if (reset) {
    resetSession();
    showBoardNotice('');
    renderMissions();
  } else {
    coins = Math.min(coins, maxCoins());
    recharge = Math.min(recharge, rechargeSeconds());
  }
  renderBoardHeading();
  renderWallet();
  settingsDialog.close();
}

const shopButtons = {};
for (const [type, item] of Object.entries(bonusShop)) {
  const row = element('div', 'shop-item');
  const info = element('div');
  info.append(element('h3', '', item.label), element('p', '', item.description));
  const button = element('button', 'quiet-button', `${item.cost} ◆`);
  button.type = 'button';
  button.addEventListener('click', () => buyBonus(type));
  shopButtons[type] = button;
  row.append(info, button);
  byId('shop-items').append(row);
}

function unavailableBonus(type) {
  if (type === 'skin' && activeBallSkin === 'diamond') return 'Équipée';
  if (type === 'coin' && coins >= maxCoins()) return 'Pleine';
  if (type === 'recharge' && (rechargeBonus >= 12 || rechargeSeconds() <= 4)) return 'Max.';
  return '';
}

function renderShop() {
  byId('shop-balance').textContent = `Solde : ${diamonds} diamants`;
  for (const [type, button] of Object.entries(shopButtons)) {
    const item = bonusShop[type];
    const unavailable = unavailableBonus(type);
    button.disabled = Boolean(unavailable);
    button.textContent = unavailable || `${item.cost} ◆`;
    button.setAttribute('aria-label', unavailable ? `${item.label} : ${unavailable}` : `Acheter ${item.label} pour ${item.cost} diamants`);
  }
}

function buyBonus(type) {
  const item = bonusShop[type];
  if (!item || unavailableBonus(type)) return;
  changeDiamonds(-item.cost);
  if (type === 'coin') coins++;
  if (type === 'storage') { storageBonus += 2; coins += 2; }
  if (type === 'recharge') {
    rechargeBonus = Math.min(rechargeBonus + 2, 12);
    recharge = Math.min(recharge, rechargeSeconds());
  }
  if (type === 'skin') activeBallSkin = 'diamond';
  setMissionProgress('coins15', coins);
  byId('shop-notice').textContent = `Achat : ${item.label}`;
  renderWallet();
}

function openSettings() {
  const fields = settingsForm.elements;
  fields.map.value = activeMap;
  fields.mode.value = activeMode;
  fields.modifier.value = activeModifier;
  resetConfirmation.hidden = true;
  askResetButton.setAttribute('aria-expanded', 'false');
  renderSettingsNote();
  settingsDialog.showModal();
}

byId('open-settings').addEventListener('click', openSettings);
byId('choose-map').addEventListener('click', () => {
  openSettings();
  byId('map-options').querySelector(':checked').focus();
});

byId('open-shop').addEventListener('click', () => {
  byId('shop-notice').textContent = '';
  renderShop();
  shopDialog.showModal();
});

for (const dialog of [settingsDialog, shopDialog]) {
  dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
}
settingsForm.addEventListener('change', renderSettingsNote);
settingsForm.addEventListener('submit', event => {
  event.preventDefault();
  applySettings(false);
});
askResetButton.addEventListener('click', () => {
  resetConfirmation.hidden = !resetConfirmation.hidden;
  askResetButton.setAttribute('aria-expanded', String(!resetConfirmation.hidden));
});
byId('confirm-reset').addEventListener('click', () => applySettings(true));

soundButton.addEventListener('click', () => {
  setSound(!soundEnabled);
  renderAudioControls();
});
volumeControl.addEventListener('input', () => {
  bgMusic.volume = Number(volumeControl.value) / 100;
  localStorage.setItem('elitePlinkoVolume', String(bgMusic.volume));
  renderAudioControls();
  if (bgMusic.volume === 1) setMissionProgress('volumeMax', 1);
});

function togglePause() {
  paused = !paused;
  renderWallet();
}
pauseButton.addEventListener('click', togglePause);
autoButton.addEventListener('click', () => {
  autoDrop = !autoDrop;
  if (autoDrop && !paused) dropBall();
  renderLaunchControls();
});
document.addEventListener('keydown', event => {
  if (isPlinkoInactive() || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest?.('input, select, textarea, [contenteditable]')) return;
  if (/^[1-5]$/.test(event.key)) dropBall(Number(event.key) - 1);
  else if (event.key === ' ' && !event.target.closest?.('button, summary, a')) {
    event.preventDefault();
    togglePause();
  }
});
document.body.addEventListener('pointerdown', unlockAudio, { once: true });

setInterval(() => {
  connectedSeconds++;
  setMissionProgress('connected5', connectedSeconds);
  if (paused || coins >= maxCoins()) return;
  recharge--;
  if (recharge <= 0) {
    coins++;
    recharge = rechargeSeconds();
    setMissionProgress('coins15', coins);
  }
  renderWallet();
}, 1000);

setInterval(() => {
  if (autoDrop && !paused && !isPlinkoInactive()) dropBall();
}, 700);

function loop() {
  if (!plinkoView.hidden) {
    update();
    draw();
  }
  requestAnimationFrame(loop);
}

loadMapLayout();
resetSession();
renderAudioControls();
renderBoardHeading();
renderWallet();
renderMissions();
loop();
