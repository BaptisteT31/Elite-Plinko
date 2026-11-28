const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function game() {
  const sandbox = vm.createContext({
    document: { getElementById: () => ({ getContext: () => ({}) }) },
    Image: class {},
    localStorage: { getItem: () => null, setItem: () => {} },
    renderWallet() {},
    renderLaunchControls() {},
    renderMissions() {},
    showDiamondChange() {},
    showBoardNotice() {},
    flashReward() {},
    playSound() {},
    unlockAudio() {},
    isDialogOpen: () => false
  });

  for (const script of ['src/game-config.js', 'src/game.js']) {
    vm.runInContext(read(script), sandbox, { filename: script });
  }
  const run = code => vm.runInContext(code, sandbox);
  run('loadMapLayout(); resetSession()');
  return run;
}

test('one manual drop costs one coin; a full booster plays all top entries for free', () => {
  const run = game();
  assert.equal(run('dropBall(1); coins'), 9);
  assert.equal(run('selectedEntry'), 1);
  run('balls = []; coins = 0; boosterFull(boosters[0]); launchBoosterVolley()');
  assert.equal(run('coins'), 0);
  assert.equal(run('selectedEntry'), 1);
  assert.equal(run('sameSlotStreak'), 1);
  assert.ok(run('balls.length === LAUNCH_POSITIONS.length && balls.every((ball, i) => ball.x === LAUNCH_POSITIONS[i] && ball.y === 0)'));
});

test('a full board postpones a booster volley without losing any entries', () => {
  const run = game();
  run('balls = Array(MAX_BALLS + 1).fill({}); boosterFull(boosters[0]); launchBoosterVolley()');
  assert.equal(run('pendingBoosterVolleys'), 1);
  assert.ok(run('balls.length === MAX_BALLS + 1'));
  run('balls.pop(); launchBoosterVolley()');
  assert.equal(run('pendingBoosterVolleys'), 0);
  assert.ok(run('balls.length === MAX_BALLS + LAUNCH_POSITIONS.length'));
});

test('all modes, modifiers and maps keep seven slots with both gains and losses', () => {
  const run = game();
  for (const map of ['casino', 'vortex']) {
    for (const mode of ['classic', 'elite', 'jackpot']) {
      for (const modifier of ['stable', 'turbo', 'highRoller']) {
        run(`activeMap = '${map}'; activeMode = '${mode}'; activeModifier = '${modifier}'; loadMapLayout(); resetSession()`);
        assert.ok(run('activeScores().length === 7 && Math.min(...activeScores()) < 0 && Math.max(...activeScores()) > 0'));
        assert.equal(run('scoreBall({ x: 0 }); diamonds'), run('activeScores()[0]'));
        assert.equal(run('scoreBall({ x: WIDTH / 2 }); diamonds'), run('activeScores()[0] + activeScores()[3]'));
      }
    }
  }
});

test('reset clears session upgrades and missions but preserves the best balance', () => {
  const run = game();
  run("setMissionProgress('volumeMax', 1); setMissionProgress('volumeMax', 1)");
  assert.equal(run('diamonds'), 6);
  run("storageBonus = 2; rechargeBonus = 12; activeBallSkin = 'diamond'; resetSession()");
  assert.ok(run("diamonds === 0 && bestScore === 6 && activeBallSkin === 'coin'"));
  assert.ok(run('coins === INITIAL_COINS && recharge === runModifiers.stable.rechargeSeconds'));
  assert.ok(run('activeMissions.every(mission => mission.progress === 0 && !mission.completed)'));
});

test('the page, stylesheet and scripts only reference existing local resources', () => {
  for (const file of ['index.html', 'Elite-Plinko.html', 'src/styles.css', 'src/game-config.js', 'src/game.js']) {
    const source = read(file);
    const patterns = file.endsWith('.css')
      ? [/url\("([^"]+)"\)/g]
      : file.endsWith('.html')
        ? [/(?:src|href)="([^"#]+)"/g, /url=(index\.html)/g]
        : [/'(assets\/[^']+)'/g];
    const base = file.endsWith('.css') ? path.join(root, path.dirname(file)) : root;
    for (const pattern of patterns) {
      for (const [, reference] of source.matchAll(pattern)) {
        assert.ok(fs.existsSync(path.join(base, reference)), `${file}: ${reference} is missing`);
      }
    }
  }
});
