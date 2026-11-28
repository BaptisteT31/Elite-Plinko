const RECORDS_KEY = 'elitePlinkoRecordsV1';
const ARCADE_GAME_IDS = ['tempo', 'memory', 'tower', 'fusion', 'escape', 'flight', 'dig'];
const gameRecords = readGameRecords();

function readGameRecords() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
  } catch {}
  const maps = Object.fromEntries(Object.keys(plinkoMaps).map(id => {
    const record = saved?.maps?.[id];
    const mask = (1 << (id === 'pyramid' ? PYRAMID_ROWS + 1 : REWARD_SLOT_COUNT)) - 1;
    return [id, { slots: (record?.slots | 0) & mask, boosted: record?.boosted === true }];
  }));
  const arcade = Object.fromEntries(ARCADE_GAME_IDS.map(id => {
    const score = saved?.arcade?.[id];
    return [id, Number.isSafeInteger(score) && score >= 0 ? score : 0];
  }));
  return { maps, arcade };
}

function saveGameRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(gameRecords));
  } catch {
    // Records still work for the current visit if storage is unavailable.
  }
}

function recordMapLanding(id, slot) {
  const record = gameRecords.maps[id];
  const next = record.slots | (1 << slot);
  if (record.slots === next) return false;
  record.slots = next;
  saveGameRecords();
  return true;
}

function recordMapBooster(id) {
  const record = gameRecords.maps[id];
  if (record.boosted) return false;
  record.boosted = true;
  saveGameRecords();
  return true;
}

function mapMastery(id) {
  const { slots, boosted } = gameRecords.maps[id];
  const count = id === 'pyramid' ? PYRAMID_ROWS + 1 : REWARD_SLOT_COUNT;
  const visited = Array.from({ length: count }, (_, i) => (slots >> i) & 1).reduce((sum, bit) => sum + bit, 0);
  return { visited, boosted, center: Boolean(slots & (1 << Math.floor(count / 2))) };
}

function arcadeRecord(id) {
  return gameRecords.arcade[id];
}

function recordArcadeScore(id, score) {
  if (!Object.hasOwn(gameRecords.arcade, id) || !Number.isSafeInteger(score) || score <= gameRecords.arcade[id]) return false;
  gameRecords.arcade[id] = score;
  saveGameRecords();
  return true;
}
