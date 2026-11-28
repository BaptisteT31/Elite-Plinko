const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function game(storage = new Map()) {
  const sandbox = vm.createContext({
    document: { getElementById: () => ({ getContext: () => ({}) }) },
    Image: class {},
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    renderWallet() {},
    renderLaunchControls() {},
    renderMissions() {},
    renderMapMastery() {},
    showDiamondChange() {},
    showBoardNotice() {},
    flashReward() {},
    playSound() {},
    unlockAudio() {},
    isPlinkoInactive: () => false
  });

  for (const script of ['src/game-config.js', 'src/records.js', 'src/game.js']) {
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

test('all payout schedules have the expected slot count and both gains and losses', () => {
  const run = game();
  for (const map of run('Object.keys(plinkoMaps)')) {
    for (const mode of ['classic', 'elite', 'jackpot']) {
      for (const modifier of ['stable', 'turbo', 'highRoller']) {
        run(`activeMap = '${map}'; activeMode = '${mode}'; activeModifier = '${modifier}'; loadMapLayout(); resetSession()`);
        assert.ok(run('activeScores().length === (activeMap === "pyramid" ? PYRAMID_ROWS + 1 : 7) && Math.min(...activeScores()) < 0 && Math.max(...activeScores()) > 0'));
        assert.equal(run('scoreBall({ x: 0 }); diamonds'), run('activeScores()[0]'));
        assert.equal(run('scoreBall({ x: WIDTH / 2 }); diamonds'), run('activeScores()[0] + activeScores()[Math.floor(activeScores().length / 2)]'));
      }
    }
  }
});

test('all 4096 pyramid paths produce the exact 12-bounce binomial distribution', () => {
  const run = game();
  const counts = run(`(() => {
    const totals = Array(13).fill(0);
    for (let bits = 0; bits < 4096; bits++) totals[Math.floor(pyramidPath(bits).at(-1) / (WIDTH / 13))]++;
    return totals.join(',');
  })()`);
  assert.equal(counts, '1,12,66,220,495,792,924,792,495,220,66,12,1');
});

test('the new layouts score from every entry without trapping pieces', () => {
  const run = game();
  for (const map of ['forge', 'prism']) {
    for (const modifier of ['stable', 'turbo', 'highRoller']) {
      const result = run(`
        (() => {
          activeMap = '${map}';
          activeModifier = '${modifier}';
          const reached = new Set();
          for (let entry = 0; entry < LAUNCH_POSITIONS.length; entry++) {
            for (let seed = 1; seed <= 32; seed++) {
              let state = seed * 349;
              Math.random = () => {
                state = (Math.imul(1664525, state) + 1013904223) >>> 0;
                return state / 4294967296;
              };
              loadMapLayout();
              resetSession();
              dropBall(entry);
              const ball = balls[0];
              let frames = 0;
              while (ball.alive && frames < 1200) {
                pendingBoosterVolleys = 0;
                update();
                frames++;
              }
              if (!ball.scored || ball.alive) {
                throw Error([activeMap, activeModifier, entry + 1, seed, JSON.stringify(ball)].join(' / '));
              }
              reached.add(clamp(Math.floor(ball.x / REWARD_SLOT_WIDTH), 0, REWARD_SLOT_COUNT - 1));
            }
          }
          return reached.size;
        })()
      `);
      assert.ok(result >= 5, `${map} / ${modifier}: only ${result} distinct slots`);
    }
    assert.equal(run(`mapMastery('${map}').visited`), 7, `${map}: all mastery slots should be reachable`);
  }
});

test('map mastery and each arcade best survive reload without overwriting higher scores', () => {
  const storage = new Map();
  const run = game(storage);
  run("recordMapLanding('forge', 3); recordMapLanding('forge', 3); recordMapBooster('prism')");
  assert.equal(run("recordArcadeScore('tempo', 380)"), true);
  assert.equal(run("recordArcadeScore('tempo', 240)"), false);
  assert.equal(run("recordArcadeScore('memory', 4)"), true);
  assert.equal(run("recordArcadeScore('tower', 12)"), true);
  assert.equal(run("recordArcadeScore('fusion', 660)"), true);
  assert.equal(run("recordArcadeScore('escape', 9)"), true);
  assert.equal(run("recordArcadeScore('unknown', 1)"), false);
  const afterReload = game(storage);
  assert.equal(afterReload("JSON.stringify(mapMastery('forge'))"), '{"visited":1,"boosted":false,"center":true}');
  assert.equal(afterReload("mapMastery('prism').boosted"), true);
  assert.equal(afterReload("arcadeRecord('tempo')"), 380);
  assert.equal(afterReload("arcadeRecord('memory')"), 4);
  assert.equal(afterReload("arcadeRecord('tower')"), 12);
  assert.equal(afterReload("arcadeRecord('fusion')"), 660);
  assert.equal(afterReload("arcadeRecord('escape')"), 9);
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
  for (const file of ['index.html', 'Elite-Plinko.html', 'src/styles.css', 'src/arcade.css', 'src/arcade-new.css', 'src/game-config.js', 'src/game.js']) {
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
