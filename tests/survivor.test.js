import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, stepRun, chooseCard, claimBossTrait, weaponStats, bossFor, recompute } from '../src/game/survivor.js';
import { PLAYER, WEAPONS, BOSSES, MAP, PASSIVES } from '../src/data/survivor.js';
import { TRAITS } from '../src/data/traits.js';

const DT = 1 / 60;
const still = { mx: 0, mz: 0 };
const addEnemy = (run, x, z, hp = 10) => { const e = { id: run.nextId++, kind: 'raptorling', x, z, hp, maxHp: hp, speed: 0, dmg: 0, radius: 0.45, xp: 1, hitCd: 9, stun: 0, kbx: 0, kbz: 0, flash: 0, dashT: 0, dashCd: 9 }; run.enemies.push(e); return e; };
const noSpawn = (run) => { run.spawnAcc = -1e9; run.nextBossAt = 1e9; };

test('沒有特徵：只有基本撕咬，滿血出發', () => {
  const r = createRun({ traits: {} }, 1);
  assert.deepEqual(Object.keys(r.weapons), ['bite']);
  assert.equal(r.player.hp, PLAYER.hp);
});

test('永久特徵 → 出發就有對應攻擊與被動', () => {
  const r = createRun({ traits: { trexJaw: 2, thickTail: 1, thickHide: 1, frill: 1 } }, 1);
  assert.equal(r.weapons.bigBite.lvl, 2);
  assert.ok(r.weapons.tailSweep);
  assert.equal(r.player.maxHp, PLAYER.hp + PASSIVES.thickHide.hp);
  assert.ok(r.player.armor > 0);
});

test('自動攻擊：靠近的敵人會被咬死並掉基因', () => {
  const r = createRun({ traits: {} }, 1); noSpawn(r);
  addEnemy(r, 1.5, 0, 5);
  for (let i = 0; i < 60; i++) stepRun(r, still, DT);
  assert.equal(r.kills, 1);
});

test('撿基因會升級並暫停選卡；選卡後生效', () => {
  const r = createRun({ traits: {} }, 1); noSpawn(r);
  r.gems.push({ x: 0.5, z: 0, xp: 99, pull: false });
  stepRun(r, still, DT);
  assert.equal(r.paused?.type, 'levelup');
  assert.equal(r.paused.cards.length, 3);
  const up = r.paused.cards.find((c) => c.kind === 'up');
  const before = r.weapons.bite.lvl;
  if (up) { chooseCard(r, up.id); assert.equal(r.weapons.bite.lvl, before + 1); }
  else chooseCard(r, r.paused.cards[0].id);
  // 一次升好幾級會連續跳卡片
  assert.ok(r.paused === null || r.paused.type === 'levelup');
});

test('武器升級：傷害變高、冷卻變短', () => {
  const a = weaponStats('bite', 1), b = weaponStats('bite', 3);
  assert.ok(b.dmg > a.dmg && b.cd < a.cd);
});

test('時間到會出大王；打倒後可選它的特徵（永久）', () => {
  const r = createRun({ traits: {} }, 3);
  r.spawnAcc = -1e9;
  r.time = BOSSES.first - 0.01;
  stepRun(r, still, DT);
  stepRun(r, still, DT);
  assert.ok(r.boss, '應該出現大王');
  assert.equal(r.boss.name, '三角龍');
  r.boss.hp = 1; r.boss.x = 1; r.boss.z = 0;
  for (let i = 0; i < 90 && !r.paused; i++) stepRun(r, still, DT);
  assert.equal(r.paused?.type, 'boss');
  const pick = r.paused.options[0].id;
  claimBossTrait(r, pick);
  assert.equal(r.traits[pick], 1);
  assert.equal(r.paused, null);
});

test('第 3 隻王之後是混種，同一場固定', () => {
  const r = createRun({ traits: {} }, 1);
  const b = bossFor(r, 4);
  assert.equal(b.species, 'creature');
  assert.deepEqual(bossFor(r, 4).traitIds, b.traitIds);
  assert.ok(b.traitIds.every((t) => TRAITS[t]));
});

test('被打會扣血、有無敵時間；血量歸零就結束', () => {
  const r = createRun({ traits: {} }, 1); noSpawn(r);
  const e = addEnemy(r, 0.8, 0, 9999); e.dmg = 30; e.hitCd = 0;
  stepRun(r, still, DT);
  const hp1 = r.player.hp;
  assert.ok(hp1 < PLAYER.hp);
  stepRun(r, still, DT);
  assert.equal(r.player.hp, hp1, '無敵時間內不會再扣');
  r.player.hp = 1; r.player.iframes = 0; e.hitCd = 0;
  stepRun(r, still, DT);
  assert.equal(r.over, true);
});

test('頸盾減傷', () => {
  const a = createRun({ traits: {} }, 1), b = createRun({ traits: { frill: 2 } }, 1);
  for (const r of [a, b]) { noSpawn(r); const e = addEnemy(r, 0.8, 0, 9999); e.dmg = 40; e.hitCd = 0; stepRun(r, still, DT); }
  assert.ok(PLAYER.hp - b.player.hp < PLAYER.hp - a.player.hp);
});

test('小怪不會超過上限、玩家走不出地圖', () => {
  const r = createRun({ traits: {} }, 1);
  r.time = 600; r.nextBossAt = 1e9;
  r.player.hp = 1e9; r.player.maxHp = 1e9;
  for (let i = 0; i < 600; i++) stepRun(r, { mx: 1, mz: 0 }, DT);
  assert.ok(r.enemies.length <= MAP.maxEnemies);
  assert.ok(Math.hypot(r.player.x, r.player.z) <= MAP.radius);
});

test('同一個種子、同樣輸入 → 同樣結果', () => {
  const play = () => { const r = createRun({ traits: { thickTail: 1 } }, 42); for (let i = 0; i < 1800; i++) { if (r.paused) { if (r.paused.type === 'levelup') chooseCard(r, r.paused.cards[0].id); else claimBossTrait(r, r.paused.options[0].id); } stepRun(r, { mx: Math.sin(i / 50), mz: Math.cos(i / 70) }, DT); } return [r.kills, r.player.level, Math.round(r.player.hp)]; };
  assert.deepEqual(play(), play());
});
