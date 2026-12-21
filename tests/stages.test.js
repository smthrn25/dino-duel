import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCellRun, stepCell, cellSpeed } from '../src/game/cell.js';
import { createAquaRun, stepAqua } from '../src/game/aqua.js';
import { createRun } from '../src/game/survivor.js';
import { CELL, AQUA, MOSASAUR, CELL_TRAITS, LAND_BONUS } from '../src/data/stages.js';
import { PLAYER } from '../src/data/survivor.js';

const DT = 1 / 60, still = { mx: 0, mz: 0 };
const g0 = { traits: {}, cellTraits: {}, aquaTrait: null };

// ---- 細胞 ----
const quietCell = (r) => { r.cells = []; r.food = []; };
test('細胞：開局有養分、其他細胞、每種特殊細胞各一隻', () => {
  const r = createCellRun(g0, 1);
  assert.equal(r.food.length, CELL.food);
  assert.equal(r.cells.filter((c) => c.trait).length, Object.keys(CELL_TRAITS).length);
  assert.equal(r.player.r, CELL.startR);
});

test('細胞：吃掉比自己小的會長大；碰到比自己大的會被吃', () => {
  const r = createCellRun(g0, 1); quietCell(r);
  r.cells.push({ id: 99, x: 0.2, z: 0, r: 0.2, vx: 0, vz: 0, wt: 9, stun: 0, trait: null });
  stepCell(r, still, DT);
  assert.ok(r.player.r > CELL.startR);
  assert.equal(r.eaten, 1);
  const r2 = createCellRun(g0, 1); quietCell(r2);
  r2.cells.push({ id: 99, x: 0.1, z: 0, r: 1.5, vx: 0, vz: 0, wt: 9, stun: 9, trait: null });
  stepCell(r2, still, DT);
  assert.equal(r2.over, true);
  assert.equal(r2.won, false);
});

test('細胞：吃到特殊細胞拿到特徵；刺殼擋一次大細胞', () => {
  const r = createCellRun(g0, 1); quietCell(r);
  r.cells.push({ id: 98, x: 0.1, z: 0, r: 0.3, vx: 0, vz: 0, wt: 9, stun: 9, trait: 'spikeShell' });
  stepCell(r, still, DT);
  assert.deepEqual(r.gained, ['spikeShell']);
  r.cells.push({ id: 99, x: 0.1, z: 0, r: 2, vx: 0, vz: 0, wt: 9, stun: 9, trait: null });
  stepCell(r, still, DT);
  assert.equal(r.over, false, '刺殼把大細胞刺退');
});

test('細胞：鞭毛變快；長到目標大小就過關', () => {
  const r = createCellRun(g0, 1), base = cellSpeed(r);
  r.gained.push('flagellum');
  assert.ok(cellSpeed(r) > base);
  quietCell(r); r.player.r = CELL.goalR - 0.01;
  r.cells.push({ id: 99, x: 0.1, z: 0, r: 0.5, vx: 0, vz: 0, wt: 9, stun: 9, trait: null });
  stepCell(r, still, DT);
  assert.equal(r.won, true);
});

// ---- 水生 ----
const quietAqua = (r) => { r.creatures = []; r.spawnAcc = -1e9; };
test('水生：碰到小很多的直接吃掉；大的會咬你', () => {
  const r = createAquaRun(g0, 1); quietAqua(r);
  r.creatures.push({ id: 1, kind: 'trilobite', x: 0.5, z: 0, r: 0.35, hp: 6, maxHp: 6, vx: 0, vz: 0, wt: 9, hitCd: 0, flash: 0, facing: 0 });
  stepAqua(r, still, DT);
  assert.equal(r.eaten, 1);
  assert.ok(r.player.r > AQUA.startR);
  r.creatures.push({ id: 2, kind: 'eurypterid', x: 1.0, z: 0, r: 1.45, hp: 1e6, maxHp: 1e6, vx: 0, vz: 0, wt: 9, hitCd: 0, flash: 0, facing: 0 });
  for (let i = 0; i < 30; i++) stepAqua(r, still, DT);
  assert.ok(r.player.hp < AQUA.hp);
});

test('水生：自動咬附近的生物，咬死也吃掉', () => {
  const r = createAquaRun(g0, 1); quietAqua(r);
  r.creatures.push({ id: 1, kind: 'ammonite', x: 1.6, z: 0, r: 0.65, hp: 5, maxHp: 5, vx: 0, vz: 0, wt: 99, hitCd: 9, flash: 0, facing: 0 });
  for (let i = 0; i < 60; i++) stepAqua(r, still, DT);
  assert.equal(r.eaten, 1);
});

test('水生：長到夠大出現滄龍，打倒後暫停選水生特徵', () => {
  const r = createAquaRun(g0, 1); quietAqua(r);
  r.player.r = AQUA.bossAt;
  stepAqua(r, still, DT);
  assert.ok(r.boss);
  r.boss.hp = 1; r.boss.x = r.player.x + r.boss.r + r.player.r + 0.2; r.boss.z = r.player.z; r.player.biteCd = 0;
  stepAqua(r, still, DT);
  assert.equal(r.boss, null);
  assert.equal(r.paused.type, 'aquaBoss');
  assert.equal(r.paused.options.length, 4);
  assert.ok(MOSASAUR.hp > 0);
});

// ---- 上岸加成 ----
test('上岸：細胞／水生特徵變成小加成', () => {
  const base = createRun(g0, 1).player;
  const p = createRun({ traits: {}, cellTraits: { flagellum: 1, chloroplast: 1 }, aquaTrait: 'gill' }, 1).player;
  assert.ok(p.speed > base.speed);
  assert.equal(p.maxHp, PLAYER.hp + LAND_BONUS.gill.hp);
  assert.equal(p.regen, LAND_BONUS.chloroplast.regen);
  assert.equal(createRun({ traits: {}, aquaTrait: 'electro' }, 1).player.sense, true);
});

test('水生：打倒滄龍後游到南邊沙灘就上岸', async () => {
  const { startShore } = await import('../src/game/aqua.js');
  const r = createAquaRun(g0, 1); quietAqua(r);
  startShore(r);
  r.player.x = 0; r.player.z = AQUA.radius - 1;
  let reached = false;
  for (let i = 0; i < 400 && !reached; i++) { stepAqua(r, { mx: 0, mz: 1 }, DT); reached = r.reachedShore; }
  assert.equal(reached, true);
  const r2 = createAquaRun(g0, 1); quietAqua(r2);
  r2.player.x = 0; r2.player.z = AQUA.radius - 1;
  for (let i = 0; i < 200; i++) stepAqua(r2, { mx: 0, mz: 1 }, DT);
  assert.ok(!r2.reachedShore, '還沒打倒滄龍時出不去');
});
