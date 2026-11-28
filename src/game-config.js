const WIDTH = 500;
const HEIGHT = 600;
const baseGravity = 0.2;
const friction = 0.99;
const REWARD_SLOT_COUNT = 7;
const REWARD_SLOT_WIDTH = WIDTH / REWARD_SLOT_COUNT;
const MAX_BALLS = 12;
const BASE_MAX_COINS = 20;
const INITIAL_COINS = 10;
const BASE_RECHARGE_SECONDS = 20;

const scoreModes = {
  classic: [-1, 0, 1, 5, 1, 0, -1],
  elite: [-2, 0, 2, 7, 2, 0, -2],
  jackpot: [-3, -1, 2, 10, 2, -1, -3]
};

const runModifiers = {
  stable: {
    label: 'Stable',
    description: 'Pertes réduites, petits gains plus fréquents.',
    maxCoins: 22,
    rechargeSeconds: 18,
    speed: .92
  },
  turbo: {
    label: 'Turbo',
    description: 'Recharge plus rapide, jackpot réduit.',
    maxCoins: 18,
    rechargeSeconds: 10,
    speed: 1.08
  },
  highRoller: {
    label: 'High Roller',
    description: 'Plus gros jackpot, pertes plus marquées sur les bords.',
    maxCoins: 24,
    rechargeSeconds: 24,
    speed: 1
  }
};

const missionTemplates = [
  { id: 'positive3', label: 'Réussir 3 gains', target: 3, reward: 4 },
  { id: 'boost2', label: 'Remplir 2 boosters', target: 2, reward: 6 },
  { id: 'coins15', label: 'Atteindre 15 pièces', target: 15, reward: 5 },
  { id: 'volumeMax', label: 'Monter le volume au maximum', target: 1, reward: 6, secret: true },
  { id: 'connected5', label: 'Passer 5 min sur le jeu', target: 300, reward: 10, secret: true },
  { id: 'slot10', label: 'Jouer 10 fois de suite dans la même entrée', target: 10, reward: 8, secret: true },
  { id: 'malus5', label: 'Enchaîner 5 malus sans gain', target: 5, reward: 12, secret: true },
  { id: 'gain10', label: 'Enchaîner 10 gains sans malus', target: 10, reward: 14, secret: true }
];

const bonusShop = {
  coin: { label: '+1 pièce', description: 'Une pièce prête à jouer.', cost: 3 },
  storage: { label: 'Réserve +2', description: 'Deux places de plus, et deux pièces.', cost: 8 },
  recharge: { label: 'Recharge rapide', description: 'Deux secondes de moins par pièce.', cost: 10 },
  skin: { label: 'Bille diamant', description: 'Remplace la pièce dorée sur le plateau.', cost: 12 }
};

const soundFiles = {
  peg: 'assets/audio/peg-hit.mp3',
  booster: 'assets/audio/booster-hit.mp3',
  ramp: 'assets/audio/wood-hit.mp3',
  emerald: 'assets/audio/crystal-hit.mp3',
  triangle: 'assets/audio/wood-hit.mp3',
  divider: 'assets/audio/wood-hit.mp3',
  score: 'assets/audio/coin-land.mp3'
};

const soundCooldowns = {
  peg: 45,
  booster: 90,
  ramp: 75,
  emerald: 80,
  triangle: 75,
  divider: 75,
  score: 0
};

const vBarW = WIDTH / 30;
const vBarH = HEIGHT / 20;
const verticalBars = Array.from({ length: 6 }, (_, i) => ({
  x: WIDTH * (i + 1) / 7 - WIDTH / 300,
  y: HEIGHT - vBarH / 2,
  w: vBarW,
  h: vBarH,
  angle: 0
}));

const plinkoMaps = {
  casino: {
    label: 'Casino Classic',
    description: 'Obstacles en bois et deux gros boosters au milieu du plateau.',
    tone: 'green',
    pegs: [
      { x: WIDTH / 9, y: HEIGHT / 10 },
      { x: WIDTH * 3 / 10, y: HEIGHT / 8 },
      { x: 3 * WIDTH / 16, y: HEIGHT / 4.5 },
      { x: WIDTH / 2, y: HEIGHT / 8 },
      { x: WIDTH - WIDTH * 3 / 10, y: HEIGHT / 8 },
      { x: WIDTH - 3 * WIDTH / 16, y: HEIGHT / 4.5 },
      { x: WIDTH - WIDTH / 9, y: HEIGHT / 10 },
      { x: WIDTH - 3 * WIDTH / 13, y: 3 * HEIGHT / 7 },
      { x: WIDTH / 10, y: HEIGHT / 2 },
      { x: WIDTH / 2, y: HEIGHT / 2 },
      { x: 3 * WIDTH / 13, y: 3 * HEIGHT / 7 },
      { x: WIDTH - WIDTH / 10, y: HEIGHT / 2 },
      { x: WIDTH / 9, y: HEIGHT - HEIGHT / 4 },
      { x: WIDTH / 7, y: HEIGHT - 2 * HEIGHT / 17 },
      { x: 2 * WIDTH / 7, y: HEIGHT - 3 * HEIGHT / 17 },
      { x: 3 * WIDTH / 7, y: HEIGHT - 2 * HEIGHT / 17 - HEIGHT / 35 },
      { x: WIDTH / 2, y: HEIGHT - HEIGHT / 4 },
      { x: WIDTH - 3 * WIDTH / 7, y: HEIGHT - 2 * HEIGHT / 17 - HEIGHT / 35 },
      { x: WIDTH - 2 * WIDTH / 7, y: HEIGHT - 3 * HEIGHT / 17 },
      { x: WIDTH - WIDTH / 7, y: HEIGHT - 2 * HEIGHT / 17 },
      { x: WIDTH - WIDTH / 9, y: HEIGHT - HEIGHT / 4 }
    ],
    boosters: [
      { x: 140, y: 350, radius: 50, boost: 1.3, maxHits: 15, name: 'Gauche' },
      { x: 360, y: 350, radius: 50, boost: 1.3, maxHits: 15, name: 'Droite' }
    ],
    bars: [
      { x: 170, y: 150, w: 70, h: 22, angle: -Math.PI / 4 },
      { x: 330, y: 150, w: 70, h: 22, angle: Math.PI / 4 }
    ],
    diamond: { x: WIDTH / 2, y: 190, w: 40, h: 60 },
    triangles: [
      [{ x: 30, y: 160 }, { x: 0, y: 190 }, { x: 0, y: 130 }],
      [{ x: WIDTH - 30, y: 160 }, { x: WIDTH, y: 190 }, { x: WIDTH, y: 130 }],
      [{ x: 20, y: 530 }, { x: 0, y: 550 }, { x: 0, y: 510 }],
      [{ x: WIDTH - 20, y: 530 }, { x: WIDTH, y: 550 }, { x: WIDTH, y: 510 }]
    ]
  },
  vortex: {
    label: 'Vortex',
    description: 'De longues ailettes latérales rabattent les pièces vers la spirale.',
    tone: 'blue',
    pegs: [
      { x: 250, y: 70, radius: 7 },
      { x: 155, y: 112, radius: 8 },
      { x: 345, y: 112, radius: 8 },
      { x: 95, y: 178, radius: 8 },
      { x: 210, y: 170, radius: 7 },
      { x: 290, y: 170, radius: 7 },
      { x: 405, y: 178, radius: 8 },
      { x: 145, y: 248, radius: 8 },
      { x: 250, y: 238, radius: 7 },
      { x: 355, y: 248, radius: 8 },
      { x: 82, y: 318, radius: 8 },
      { x: 180, y: 326, radius: 8 },
      { x: 220, y: 382, radius: 7 },
      { x: 280, y: 382, radius: 7 },
      { x: 320, y: 326, radius: 8 },
      { x: 418, y: 318, radius: 8 },
      { x: 112, y: 442, radius: 8 },
      { x: 190, y: 472, radius: 8 },
      { x: 250, y: 500, radius: 9 },
      { x: 310, y: 472, radius: 8 },
      { x: 388, y: 442, radius: 8 },
      { x: 80, y: 535, radius: 8 },
      { x: 165, y: 552, radius: 8 },
      { x: 335, y: 552, radius: 8 },
      { x: 420, y: 535, radius: 8 }
    ],
    boosters: [
      { x: 118, y: 360, radius: 32, boost: 1.16, maxHits: 12, name: 'Ouest' },
      { x: 382, y: 360, radius: 32, boost: 1.16, maxHits: 12, name: 'Est' }
    ],
    bars: [
      { x: 150, y: 222, w: 88, h: 18, angle: Math.PI / 9 },
      { x: 350, y: 222, w: 88, h: 18, angle: -Math.PI / 9 }
    ],
    diamond: { x: WIDTH / 2, y: 325, w: 42, h: 66 },
    triangles: [
      [{ x: 78, y: 150 }, { x: 0, y: 230 }, { x: 0, y: 72 }],
      [{ x: WIDTH - 78, y: 150 }, { x: WIDTH, y: 230 }, { x: WIDTH, y: 72 }]
    ]
  },
  forge: {
    label: 'La Forge',
    description: 'Quatre rampes en chicane et deux boosters décalés pour des rebonds rapides.',
    tone: 'forge',
    pegs: [
      [60, 82], [163, 82], [270, 77], [368, 87], [445, 102],
      [333, 150], [424, 213], [79, 241], [327, 252],
      [52, 343], [181, 362], [282, 330], [420, 329],
      [76, 432], [248, 417], [411, 470],
      [151, 491], [288, 510], [64, 517], [358, 548]
    ].map(([x, y]) => ({ x, y, radius: 7 })),
    boosters: [
      { x: 130, y: 287, radius: 32, boost: 1.22, maxHits: 10 },
      { x: 352, y: 414, radius: 34, boost: 1.22, maxHits: 10 }
    ],
    bars: [
      { x: 116, y: 151, w: 124, h: 14, angle: Math.PI / 5 },
      { x: 360, y: 210, w: 112, h: 14, angle: -Math.PI / 5 },
      { x: 188, y: 413, w: 90, h: 14, angle: Math.PI / 5 },
      { x: 103, y: 539, w: 56, h: 12, angle: -Math.PI / 5 }
    ],
    diamond: { x: 252, y: 233, w: 48, h: 67 },
    triangles: [
      [{ x: 0, y: 184 }, { x: 42, y: 214 }, { x: 0, y: 248 }],
      [{ x: 500, y: 365 }, { x: 449, y: 405 }, { x: 500, y: 451 }]
    ]
  },
  pyramid: {
    label: 'Pyramide',
    description: 'Entrée centrale et 12 rebonds indépendants à 50/50. Barème fixe du centre aux bords.',
    tone: 'pyramid',
    pegs: [], boosters: [], bars: [], diamond: {}, triangles: []
  },
  prism: {
    label: 'Prisme',
    description: 'Un cristal central sépare les chutes en deux routes symétriques.',
    tone: 'prism',
    pegs: [
      [55, 98], [145, 107], [250, 73], [355, 107], [445, 98],
      [80, 180], [170, 163], [330, 163], [420, 180],
      [52, 270], [160, 292], [340, 292], [448, 270],
      [250, 352],
      [65, 479], [178, 488], [250, 448], [322, 488], [435, 479],
      [115, 546], [202, 527], [298, 527], [385, 546]
    ].map(([x, y]) => ({ x, y, radius: 7 })),
    boosters: [
      { x: 98, y: 382, radius: 24, boost: 1.25, maxHits: 8 },
      { x: 402, y: 382, radius: 24, boost: 1.25, maxHits: 8 }
    ],
    bars: [
      { x: 122, y: 229, w: 77, h: 12, angle: -Math.PI / 4 },
      { x: 378, y: 229, w: 77, h: 12, angle: Math.PI / 4 },
      { x: 173, y: 420, w: 65, h: 12, angle: Math.PI / 5 },
      { x: 327, y: 420, w: 65, h: 12, angle: -Math.PI / 5 }
    ],
    diamond: { x: 250, y: 223, w: 94, h: 116 },
    triangles: []
  }
};

const LAUNCH_POSITIONS = [WIDTH / 9, WIDTH * 3 / 10, WIDTH / 2, WIDTH - WIDTH * 3 / 10, WIDTH - WIDTH / 9];
const PYRAMID_ROWS = 12;
const pyramidScores = [64, 20, 6, 2, 0, -1, -1, -1, 0, 2, 6, 20, 64];

function pyramidPath(bits) {
  let rights = 0;
  return Array.from({ length: PYRAMID_ROWS + 1 }, (_, row) => {
    if (row) rights += (bits >> (row - 1)) & 1;
    return WIDTH / 2 + (2 * rights - row) * WIDTH / (2 * (PYRAMID_ROWS + 1));
  });
}
