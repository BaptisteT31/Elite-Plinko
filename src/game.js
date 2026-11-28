const ctx = document.getElementById('plinko').getContext('2d');
const patterns = {};
const textureAssets = {
  peg: { src: 'assets/images/peg-texture.png', size: 20 },
  wood: { src: 'assets/images/obstacle-wood.png', size: 150 },
  booster: { src: 'assets/images/blue-diamond.png', size: 100 },
  emerald: { src: 'assets/images/emerald.png', size: 200 }
};

for (const [key, { src, size }] of Object.entries(textureAssets)) {
  const img = new Image();
  img.onload = () => {
    const pattern = ctx.createPattern(img, 'repeat');
    if (pattern && pattern.setTransform) {
      pattern.setTransform(new DOMMatrix().scale(size / img.width));
    }
    patterns[key] = pattern;
  };
  img.src = src;
}

const coinImage = new Image();
coinImage.src = 'assets/images/gold-coin.png';
const diamondBallImage = new Image();
diamondBallImage.src = 'assets/images/blue-diamond.png';

let pegs = [];
let boosters = [];
let bars = [];
let diamond = { x: WIDTH / 2, y: 190, w: 40, h: 60 };
let triangles = [];

let balls = [];
let diamonds = 0;
let coins = INITIAL_COINS;
let activeMode = 'classic';
let activeModifier = 'stable';
let activeMap = 'casino';
let activeMissions = [];
let selectedEntry = 2;
let paused = false;
let autoDrop = false;
let pendingBoosterVolleys = 0;
let recharge = BASE_RECHARGE_SECONDS;
let storageBonus = 0;
let rechargeBonus = 0;
let activeBallSkin = 'coin';
let lastSlotDrop = -1;
let sameSlotStreak = 0;
let malusStreak = 0;
let gainStreak = 0;
let connectedSeconds = 0;
let bestScore = Number(localStorage.getItem('elitePlinkoBestScore') || 0);

function currentModifier() {
  return runModifiers[activeModifier] || runModifiers.stable;
}

function currentMap() {
  return plinkoMaps[activeMap] || plinkoMaps.casino;
}

function clonePoint(point) {
  return { ...point };
}

function loadMapLayout() {
  const map = currentMap();
  pegs = map.pegs.map(peg => ({ radius: 8, ...clonePoint(peg) }));
  boosters = map.boosters.map(circle => ({
    ...clonePoint(circle),
    hits: 0,
    scale: 1,
    readyPulse: 0
  }));
  bars = map.bars.map(clonePoint);
  diamond = clonePoint(map.diamond);
  triangles = map.triangles.map(triangle => triangle.map(clonePoint));
}

function maxCoins() {
  return (currentModifier().maxCoins || BASE_MAX_COINS) + storageBonus;
}

function rechargeSeconds() {
  return Math.max(4, (currentModifier().rechargeSeconds || BASE_RECHARGE_SECONDS) - rechargeBonus);
}

function activeScores() {
  const base = scoreModes[activeMode].slice();

  if (activeModifier === 'stable') {
    return base.map((value, index) => {
      if (index === 0 || index === REWARD_SLOT_COUNT - 1) return -1;
      if (value <= 0) return 1;
      if (index === Math.floor(REWARD_SLOT_COUNT / 2)) return Math.max(4, value - 1);
      return Math.min(value, 2);
    });
  }

  if (activeModifier === 'turbo') {
    return base.map((value, index) => {
      if (value <= 0) return value;
      if (index === Math.floor(REWARD_SLOT_COUNT / 2)) return Math.max(4, value - 2);
      return Math.max(1, value - 1);
    });
  }

  if (activeModifier === 'highRoller') {
    return base.map((value, index) => {
      if (index === 0 || index === REWARD_SLOT_COUNT - 1) return value - 2;
      if (index === Math.floor(REWARD_SLOT_COUNT / 2)) return value + 4;
      if (value === 0) return -1;
      return value + Math.sign(value);
    });
  }

  return base;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatDelta(value) {
  return value > 0 ? `+${value}` : String(value);
}

function changeDiamonds(delta) {
  if (!delta) return;
  diamonds += delta;
  if (diamonds > bestScore) {
    bestScore = diamonds;
    localStorage.setItem('elitePlinkoBestScore', String(bestScore));
  }
  showDiamondChange();
}

function setMissionProgress(id, value) {
  const mission = activeMissions.find(item => item.id === id);
  if (!mission || mission.completed) return;
  const progress = clamp(value, 0, mission.target);
  if (mission.progress === progress) return;
  mission.progress = progress;
  if (progress === mission.target) {
    mission.completed = true;
    changeDiamonds(mission.reward);
    showBoardNotice(mission.secret ? `Mission secrète : ${mission.label}` : `Mission réussie : ${mission.label}`);
  }
  if (!mission.secret || mission.completed) renderMissions();
}

function advanceMission(id) {
  const mission = activeMissions.find(item => item.id === id);
  if (mission) setMissionProgress(id, mission.progress + 1);
}

function boosterFull(circle) {
  circle.hits = 0;
  circle.readyPulse = 70;
  pendingBoosterVolleys++;
  advanceMission('boost2');
}

function launchBoosterVolley() {
  if (!pendingBoosterVolleys || balls.length > MAX_BALLS) return;
  pendingBoosterVolleys--;
  LAUNCH_POSITIONS.forEach((_, index) => dropBall(index, { free: true }));
  showBoardNotice(`Booster · ${LAUNCH_POSITIONS.length} lancers gratuits`);
}

function collideCircle(ball, circle, type) {
  if (!circle.boost) ball.gravityFactor = 1;
  const dx = ball.x - circle.x;
  const dy = ball.y - circle.y;
  const dist = Math.hypot(dx, dy);
  const minDist = ball.radius + circle.radius;

  if (dist > 0 && dist < minDist) {
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;

    if (circle.boost) {
      ball.vx *= circle.boost;
      ball.vy *= circle.boost;
      ball.gravityFactor = .5;
    }

    ball.vx *= friction;
    ball.vy *= friction;
    playSound(type, Math.hypot(ball.vx, ball.vy) / 18);

    if (circle.boost) {
      if (circle.hits < circle.maxHits) {
        circle.hits++;
        if (circle.hits >= circle.maxHits) boosterFull(circle);
      }
      circle.scale = 1.25;
    }
  }
}

function collideRectRot(ball, rect, type) {
  ball.gravityFactor = 1;
  const dx = ball.x - rect.x;
  const dy = ball.y - rect.y;
  const cos = Math.cos(-rect.angle);
  const sin = Math.sin(-rect.angle);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const hw = rect.w / 2 + ball.radius;
  const hh = rect.h / 2 + ball.radius;

  if (Math.abs(lx) < hw && Math.abs(ly) < hh) {
    const ox = hw - Math.abs(lx);
    const oy = hh - Math.abs(ly);
    let nx = 0;
    let ny = 0;

    if (ox < oy) nx = lx < 0 ? -1 : 1;
    else ny = ly < 0 ? -1 : 1;

    const nnx = nx * cos + ny * sin;
    const nny = -nx * sin + ny * cos;
    const overlap = Math.min(ox, oy);
    ball.x += nnx * overlap;
    ball.y += nny * overlap;

    const dot = ball.vx * nnx + ball.vy * nny;
    ball.vx -= 2 * dot * nnx;
    ball.vy -= 2 * dot * nny;
    ball.vx *= friction;
    ball.vy *= friction;
    playSound(type, Math.hypot(ball.vx, ball.vy) / 18);
  }
}

function collideSegment(ball, p1, p2, type) {
  ball.gravityFactor = 1;
  const vx = p2.x - p1.x;
  const vy = p2.y - p1.y;
  const len2 = vx * vx + vy * vy;
  if (!len2) return;

  const t = ((ball.x - p1.x) * vx + (ball.y - p1.y) * vy) / len2;
  if (t < 0 || t > 1) return;

  const cx = p1.x + t * vx;
  const cy = p1.y + t * vy;
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const dist = Math.hypot(dx, dy);

  if (dist > 0 && dist < ball.radius) {
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = ball.radius - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
    ball.vx *= friction;
    ball.vy *= friction;
    playSound(type, Math.hypot(ball.vx, ball.vy) / 18);
  }
}

function collideTriangle(ball, triangle, type) {
  collideSegment(ball, triangle[0], triangle[1], type);
  collideSegment(ball, triangle[1], triangle[2], type);
  collideSegment(ball, triangle[2], triangle[0], type);
}

function collideDiamond(ball, shape, type) {
  collideSegment(ball, { x: shape.x, y: shape.y - shape.h / 2 }, { x: shape.x + shape.w / 2, y: shape.y }, type);
  collideSegment(ball, { x: shape.x + shape.w / 2, y: shape.y }, { x: shape.x, y: shape.y + shape.h / 2 }, type);
  collideSegment(ball, { x: shape.x, y: shape.y + shape.h / 2 }, { x: shape.x - shape.w / 2, y: shape.y }, type);
  collideSegment(ball, { x: shape.x - shape.w / 2, y: shape.y }, { x: shape.x, y: shape.y - shape.h / 2 }, type);
}

function preventDiamondTrap(ball, shape) {
  const dx = ball.x - shape.x;
  const dy = ball.y - shape.y;
  const expandedW = shape.w / 2 + ball.radius * .9;
  const expandedH = shape.h / 2 + ball.radius * .9;
  const insideDiamond = Math.abs(dx) / expandedW + Math.abs(dy) / expandedH < 1;
  const slow = Math.hypot(ball.vx, ball.vy) < .72;

  if (!insideDiamond || !slow) return;

  const side = dx >= 0 ? 1 : -1;
  ball.x += side * 3.5;
  ball.y += 4;
  ball.vx += side * .42;
  ball.vy = Math.max(ball.vy, 1.15);
  ball.gravityFactor = 1;
}

function preventObstacleStall(ball) {
  const movement = Math.hypot(ball.x - ball.lastX, ball.y - ball.lastY);
  const speed = Math.hypot(ball.vx, ball.vy);
  const verticalProgress = ball.y - ball.lastY;
  const stalledVertically = verticalProgress < .08 && Math.abs(ball.vy) < .8;
  const trapped = ball.y > 60 && ball.y < HEIGHT - 58 && (speed < .5 || (stalledVertically && movement < 1.05));

  ball.stallFrames = trapped ? ball.stallFrames + 1 : Math.max(0, ball.stallFrames - 4);
  ball.lastX = ball.x;
  ball.lastY = ball.y;

  if (ball.stallFrames < 28) return;

  const side = ball.x < WIDTH / 2 ? 1 : -1;
  ball.x = clamp(ball.x + side * 7, ball.radius, WIDTH - ball.radius);
  ball.y += 9;
  ball.vx += side * .55;
  ball.vy = Math.max(ball.vy, 1.55);
  ball.gravityFactor = 1;
  ball.stallFrames = 0;
}

function scoreBall(ball) {
  ball.scored = true;
  const slot = clamp(Math.floor(ball.x / REWARD_SLOT_WIDTH), 0, REWARD_SLOT_COUNT - 1);
  const delta = activeScores()[slot];
  changeDiamonds(delta);

  if (delta > 0) {
    gainStreak++;
    malusStreak = 0;
    setMissionProgress('gain10', gainStreak);
  } else if (delta < 0) {
    malusStreak++;
    gainStreak = 0;
    setMissionProgress('malus5', malusStreak);
  }

  if (delta > 0) advanceMission('positive3');
  setMissionProgress('coins15', coins);
  flashReward(slot);
  playSound('score', delta > 0 ? 1 : .55);
}

function update() {
  if (paused || isDialogOpen()) return;

  boosters.forEach(circle => {
    if (circle.scale > 1) {
      circle.scale -= .05;
      if (circle.scale < 1) circle.scale = 1;
    }
    if (circle.readyPulse > 0) circle.readyPulse--;
  });

  balls.forEach(ball => {
    if (!ball.alive) return;

    if (ball.anim) {
      ball.vy += baseGravity * ball.gravityFactor;
      ball.y += ball.vy;
      if (ball.y >= 40) {
        ball.y = 40;
        ball.anim = false;
      }
      return;
    }

    ball.vy += baseGravity * ball.gravityFactor;

    if (Math.abs(ball.vx) < .05 && Math.abs(ball.vy) < .2) {
      ball.vx += (Math.random() - .5) * .2;
    }

    ball.vx *= friction;
    ball.vy *= friction;
    ball.x += ball.vx;
    ball.y += ball.vy;

    if (ball.x < ball.radius) {
      ball.x = ball.radius;
      ball.vx *= -1;
    }

    if (ball.x > WIDTH - ball.radius) {
      ball.x = WIDTH - ball.radius;
      ball.vx *= -1;
    }

    if (ball.y < ball.radius) {
      ball.y = ball.radius;
      ball.vy = Math.abs(ball.vy) * .55;
      ball.vx *= .82;
    }

    pegs.forEach(peg => collideCircle(ball, peg, 'peg'));
    boosters.forEach(circle => collideCircle(ball, circle, 'booster'));
    bars.forEach(rect => collideRectRot(ball, rect, 'ramp'));
    verticalBars.forEach(rect => collideRectRot(ball, rect, 'divider'));
    collideDiamond(ball, diamond, 'emerald');
    preventDiamondTrap(ball, diamond);
    triangles.forEach(triangle => collideTriangle(ball, triangle, 'triangle'));
    preventObstacleStall(ball);

    if (!ball.scored && ball.y >= HEIGHT - ball.radius) {
      scoreBall(ball);
    }

    if (ball.y > HEIGHT + ball.radius) ball.alive = false;
  });

  const previousCount = balls.length;
  balls = balls.filter(ball => ball.alive);
  if (balls.length !== previousCount) renderLaunchControls();
  launchBoosterVolley();
}

function draw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  const felt = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  if (currentMap().tone === 'blue') {
    felt.addColorStop(0, 'rgba(19, 60, 86, .58)');
    felt.addColorStop(1, 'rgba(13, 27, 47, .52)');
  } else {
    felt.addColorStop(0, 'rgba(14, 67, 55, .52)');
    felt.addColorStop(1, 'rgba(6, 30, 27, .48)');
  }
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (currentMap().tone === 'blue') {
    ctx.strokeStyle = 'rgba(139, 205, 255, .12)';
    ctx.lineWidth = 2;
    for (let radius = 70; radius < 320; radius += 44) {
      ctx.beginPath();
      ctx.ellipse(WIDTH / 2, 310, radius * .82, radius, Math.PI / 9, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.fillStyle = patterns.wood || '#6c5640';
  bars.forEach(rect => {
    ctx.save();
    ctx.translate(rect.x, rect.y);
    ctx.rotate(rect.angle);
    ctx.fillRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h);
    ctx.restore();
  });

  ctx.save();
  ctx.translate(diamond.x, diamond.y);
  ctx.beginPath();
  ctx.moveTo(0, -diamond.h / 2);
  ctx.lineTo(diamond.w / 2, 0);
  ctx.lineTo(0, diamond.h / 2);
  ctx.lineTo(-diamond.w / 2, 0);
  ctx.closePath();
  ctx.fillStyle = patterns.emerald || '#9bd3e6';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = patterns.wood || '#5d4935';
  triangles.forEach(triangle => {
    ctx.beginPath();
    ctx.moveTo(triangle[0].x, triangle[0].y);
    ctx.lineTo(triangle[1].x, triangle[1].y);
    ctx.lineTo(triangle[2].x, triangle[2].y);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = patterns.peg || '#d5d5d5';
  pegs.forEach(peg => {
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.radius, 0, 2 * Math.PI);
    ctx.fill();
  });

  verticalBars.forEach(rect => {
    ctx.fillStyle = patterns.wood || '#6c5640';
    ctx.fillRect(rect.x - rect.w / 2, rect.y - rect.h / 2, rect.w, rect.h);
  });

  boosters.forEach(circle => {
    const pulse = circle.readyPulse > 0 ? Math.sin(circle.readyPulse / 5) * 4 : 0;
    const radius = circle.radius * circle.scale + pulse;
    ctx.fillStyle = patterns.booster || '#5ebce0';
    ctx.beginPath();
    ctx.arc(circle.x, circle.y, radius, 0, 2 * Math.PI);
    ctx.fill();

    const progress = circle.hits / circle.maxHits;
    if (progress > 0) {
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#f2c65f';
      ctx.beginPath();
      ctx.arc(circle.x, circle.y, radius - 8, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * progress);
      ctx.stroke();
    }

    if (circle.readyPulse > 0) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(248, 243, 220, .72)';
      ctx.beginPath();
      ctx.arc(circle.x, circle.y, radius + 9, 0, 2 * Math.PI);
      ctx.stroke();
    }
  });

  balls.forEach(ball => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, 2 * Math.PI);
    ctx.clip();

    if (activeBallSkin === 'diamond' && diamondBallImage.naturalWidth) {
      ctx.drawImage(diamondBallImage, ball.x - ball.radius, ball.y - ball.radius, 2 * ball.radius, 2 * ball.radius);
    } else if (coinImage.naturalWidth) {
      ctx.drawImage(coinImage, ball.x - ball.radius, ball.y - ball.radius, 2 * ball.radius, 2 * ball.radius);
    } else {
      ctx.fillStyle = '#f2c65f';
      ctx.fillRect(ball.x - ball.radius, ball.y - ball.radius, 2 * ball.radius, 2 * ball.radius);
    }

    ctx.restore();
  });

  if (paused) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, .42)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#f8f3dc';
    ctx.font = '900 34px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSE', WIDTH / 2, HEIGHT / 2);
    ctx.restore();
  }

}

function dropBall(index = selectedEntry, options = {}) {
  const freeDrop = Boolean(options.free);
  const ballLimit = freeDrop ? MAX_BALLS + LAUNCH_POSITIONS.length : MAX_BALLS;
  if (paused || isDialogOpen() || (!freeDrop && coins <= 0) || balls.length >= ballLimit) return false;

  const entryIndex = clamp(index, 0, LAUNCH_POSITIONS.length - 1);
  if (!freeDrop) {
    selectedEntry = entryIndex;
    sameSlotStreak = entryIndex === lastSlotDrop ? sameSlotStreak + 1 : 1;
    lastSlotDrop = entryIndex;
    setMissionProgress('slot10', sameSlotStreak);
    coins--;
  }
  recharge = Math.min(recharge, rechargeSeconds());
  const speed = currentModifier().speed;

  balls.push({
    x: LAUNCH_POSITIONS[entryIndex],
    y: 0,
    vx: (Math.random() - .5) * .35 * speed,
    vy: 0,
    radius: 12,
    alive: true,
    anim: true,
    gravityFactor: speed,
    scored: false,
    lastX: LAUNCH_POSITIONS[entryIndex],
    lastY: 0,
    stallFrames: 0
  });

  renderWallet();
  unlockAudio();
  return true;
}

function resetSession() {
  balls = [];
  storageBonus = 0;
  rechargeBonus = 0;
  diamonds = 0;
  coins = clamp(INITIAL_COINS, 0, maxCoins());
  recharge = rechargeSeconds();
  pendingBoosterVolleys = 0;
  connectedSeconds = 0;
  selectedEntry = 2;
  autoDrop = false;
  paused = false;
  activeBallSkin = 'coin';
  lastSlotDrop = -1;
  sameSlotStreak = 0;
  malusStreak = 0;
  gainStreak = 0;
  boosters.forEach(circle => {
    circle.hits = 0;
    circle.scale = 1;
    circle.readyPulse = 0;
  });
  activeMissions = missionTemplates.map(mission => ({ ...mission, progress: 0, completed: false }));
}
