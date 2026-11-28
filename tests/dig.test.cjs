const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext();
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/dig.js'), 'utf8'), context);
const run = source => vm.runInContext(source, context);
const value = source => JSON.parse(JSON.stringify(run(source)));

test('archaeology sites contain 4 non-overlapping, initially buried relics', () => {
  assert.ok(run(`(() => {
    for (let seed = 0; seed < 600; seed++) {
      let n = seed;
      const site = createDigSite(() => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
      const indices = site.relics.flatMap(relic => relic.indices);
      if (site.relics.length !== 4 || new Set(indices).size !== 25 || indices.some(index => index < 0 || index >= 70)) return false;
      if (site.cells.length !== 70 || site.cells.some(cell => cell.depth < 1 || cell.depth > 5)) return false;
    }
    return true;
  })()`));
});

test('pick only hits one tile; hammer crosses locally without wrapping at the edges', () => {
  assert.deepEqual(value("digImpact(0, 'pick')"), [[0, 1]]);
  assert.deepEqual(value("digImpact(9, 'hammer')"), [[9, 2], [8, 1], [19, 1]]);
  assert.deepEqual(value("digImpact(35, 'hammer')"), [[35, 2], [34, 1], [36, 1], [25, 1], [45, 1]]);
  assert.deepEqual(value("digImpact(69, 'hammer')"), [[69, 2], [68, 1], [59, 1]]);
});

test('a relic is awarded just once when the final fragment is cleared', () => {
  const result = run(`(() => {
    const site = createDigSite(() => 0);
    const relic = site.relics[0];
    const last = relic.indices.at(-1);
    for (const index of relic.indices.slice(0, -1)) {
      while (site.cells[index].depth) if (excavateDigSite(site, index, 'pick').recovered.length) return false;
    }
    site.cells[last].depth = 1;
    const first = excavateDigSite(site, last, 'pick').recovered;
    const repeat = excavateDigSite(site, last, 'pick').recovered;
    return first.length === 1 && first[0] === relic && relic.recovered && repeat.length === 0;
  })()`);
  assert.equal(result, true);
});

test('all relic images exist', () => {
  for (const id of value('digRelicTypes.map(relic => relic.id)')) {
    assert.ok(fs.existsSync(path.join(__dirname, '../assets/images', `dig-${id}.svg`)));
  }
});
