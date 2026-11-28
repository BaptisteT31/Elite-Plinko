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
  if (activeMap === 'pyramid') return pyramidScores;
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
  if (recordMapBooster(activeMap)) renderMapMastery();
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
  const dx = ball.x - shape.x;
  const dy = ball.y - shape.y;
  const w = shape.w / 2;
  const h = shape.h / 2;
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (x > w + ball.radius || y > h + ball.radius) return;

  // Project onto the nearest edge in the ball's quadrant. An interior hit needs
  // the outward edge normal, not the normal pointing back into the crystal.
  const lengthSquared = w * w + h * h;
  const t = clamp((x * w - (y - h) * h) / lengthSquared, 0, 1);
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  const contactX = sx * t * w;
  const contactY = sy * (1 - t) * h;
  const distance = Math.hypot(dx - contactX, dy - contactY);
  const inside = x / w + y / h < 1;
  if (!inside && distance >= ball.radius) return;

  const useEdgeNormal = inside || distance < 1e-6;
  const edgeLength = Math.sqrt(lengthSquared);
  const nx = useEdgeNormal ? sx * h / edgeLength : (dx - contactX) / distance;
  const ny = useEdgeNormal ? sy * w / edgeLength : (dy - contactY) / distance;
  ball.x = shape.x + contactX + nx * (ball.radius + .02);
  ball.y = shape.y + contactY + ny * (ball.radius + .02);
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx = (ball.vx - 2 * dot * nx) * friction;
    ball.vy = (ball.vy - 2 * dot * ny) * friction;
    playSound(type, Math.hypot(ball.vx, ball.vy) / 18);
  }
}

function preventObstacleStall(ball) {
  const movement = Math.hypot(ball.x - ball.lastX, ball.y - ball.lastY);
  const speed = Math.hypot(ball.vx, ball.vy);
  const verticalProgress = ball.y - ball.lastY;
  const stalledVertically = verticalProgress < .08 && Math.abs(ball.vy) < .8;
  const trapped = !ball.scored && ball.y > 60 && ball.y < HEIGHT - ball.radius && (speed < .5 || (stalledVertically && movement < 1.05));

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
  const scores = activeScores();
  const slot = clamp(Math.floor(ball.x / (WIDTH / scores.length)), 0, scores.length - 1);
  if (recordMapLanding(activeMap, slot)) renderMapMastery();
  const delta = scores[slot];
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
  if (paused || isPlinkoInactive()) return;
  if (activeMap === 'pyramid') {
    const previousCount = balls.length;
    balls.forEach(ball => {
      ball.progress = Math.min(PYRAMID_ROWS, ball.progress + .075);
      const i = Math.floor(ball.progress);
      ball.y = ball.progress < 0 ? (ball.progress + 1) * 66 : 66 + ball.progress * 43;
      if (i >= 0) ball.x = ball.path[i] + ((ball.path[i + 1] ?? ball.path[i]) - ball.path[i]) * (ball.progress - i);
      if (i === PYRAMID_ROWS) scoreBall(ball);
    });
    balls = balls.filter(ball => !ball.scored);
    if (balls.length !== previousCount) renderLaunchControls();
    return;
  }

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

const boardTones = {
  green: { start: '#0c504390', end: '#071c24b0', bumper: '#ffc980' },
  blue: { start: '#275e8eb0', end: '#091d38a8', bumper: '#90d2ff' },
  forge: { start: '#382a31', end: '#151d27', bumper: '#ff8b69', ramp: '#a54f49', peg: '#ffbd98', crystal: ['#f9cea2', '#e87761', '#a23038'] },
  prism: { start: '#273b66', end: '#101b36', bumper: '#a6dfff', ramp: '#6699d3', peg: '#cfecff', crystal: ['#f5e9ff', '#a9afff', '#5477c7'] }
};

function drawBoardBackdrop(tone, palette) {
  ctx.save();
  const felt = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  felt.addColorStop(0, palette.start);
  felt.addColorStop(1, palette.end);
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (tone === 'blue') {
    ctx.strokeStyle = 'rgba(139, 205, 255, .12)';
    ctx.lineWidth = 2;
    for (let radius = 70; radius < 320; radius += 44) {
      ctx.beginPath();
      ctx.ellipse(WIDTH / 2, 310, radius * .82, radius, Math.PI / 9, 0, 2 * Math.PI);
      ctx.stroke();
    }
  } else if (tone === 'forge' || tone === 'prism') {
    ctx.strokeStyle = tone === 'forge' ? '#ffb57828' : '#b4c8ff24';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (tone === 'forge') {
      for (let offset = -HEIGHT; offset < WIDTH; offset += 31) {
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + HEIGHT, HEIGHT);
      }
      ctx.stroke();
      ctx.fillStyle = '#fa8d6338';
      for (let y = 32; y < HEIGHT; y += 18) {
        ctx.fillRect(8, y, 4, 9);
        ctx.fillRect(WIDTH - 12, y, 4, 9);
      }
    } else {
      for (let offset = 0; offset <= 156; offset += 26) {
        ctx.moveTo(WIDTH / 2, 12 + offset);
        ctx.lineTo(18 + offset, HEIGHT / 2);
        ctx.lineTo(WIDTH / 2, HEIGHT - 12 - offset);
        ctx.lineTo(WIDTH - 18 - offset, HEIGHT / 2);
        ctx.closePath();
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  if (activeMap === 'pyramid') {
    ctx.fillStyle = '#10233293';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (let row = 0; row < PYRAMID_ROWS; row++) {
      for (let k = 0; k <= row; k++) {
        const x = WIDTH / 2 + (2 * k - row) * WIDTH / (2 * (PYRAMID_ROWS + 1));
        const y = 66 + row * 43;
        ctx.fillStyle = '#091c26';
        ctx.beginPath();
        ctx.arc(x, y + 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = patterns.peg || '#c9e5ed';
        ctx.beginPath();
        ctx.arc(x, y, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    balls.forEach(ball => {
      if (coinImage.complete && coinImage.naturalWidth) {
        ctx.drawImage(coinImage, ball.x - 11, ball.y - 11, 22, 22);
        return;
      }
      ctx.fillStyle = '#f0ab57';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffdb8c';
      ctx.stroke();
    });
    return;
  }
  const tone = currentMap().tone;
  const palette = boardTones[tone];
  drawBoardBackdrop(tone, palette);

  const rampFill = palette.ramp || patterns.wood || '#6c5640';
  ctx.fillStyle = rampFill;
  bars.forEach(rect => {
    ctx.save();
    ctx.translate(rect.x, rect.y);
    ctx.rotate(rect.angle);
    ctx.fillRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h);
    if (palette.ramp) {
      ctx.fillStyle = palette.bumper;
      ctx.fillRect(-rect.w / 2 + 2, -rect.h / 2 + 1, rect.w - 4, 2);
    }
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
  ctx.fillStyle = palette.crystal?.[1] || patterns.emerald || '#9bd3e6';
  ctx.fill();
  if (palette.crystal) {
    ctx.beginPath();
    ctx.moveTo(0, -diamond.h / 2);
    ctx.lineTo(-diamond.w / 2, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = palette.crystal[0];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(diamond.w / 2, 0);
    ctx.lineTo(0, diamond.h / 2);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = palette.crystal[2];
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = rampFill;
  triangles.forEach(triangle => {
    ctx.beginPath();
    ctx.moveTo(triangle[0].x, triangle[0].y);
    ctx.lineTo(triangle[1].x, triangle[1].y);
    ctx.lineTo(triangle[2].x, triangle[2].y);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = palette.peg || patterns.peg || '#d5d5d5';
  pegs.forEach(peg => {
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.radius, 0, 2 * Math.PI);
    ctx.fill();
  });

  verticalBars.forEach(rect => {
    ctx.fillStyle = rampFill;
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
      ctx.strokeStyle = palette.bumper;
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
  if (paused || isPlinkoInactive() || (!freeDrop && coins <= 0) || balls.length >= ballLimit) return false;

  const entryIndex = activeMap === 'pyramid' ? 2 : clamp(index, 0, LAUNCH_POSITIONS.length - 1);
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
    ...(activeMap === 'pyramid' ? { path: pyramidPath(crypto.getRandomValues(new Uint16Array(1))[0]), progress: -1 } : {}),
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
