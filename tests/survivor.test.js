import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, stepRun, chooseCard, claimBossTrait, weaponStats, bossFor, recompute } from '../src/game/survivor.js';
import { SLOTS, SPECIES_TRAITS, BOSS_CHOICES } from '../src/data/traits.js';
import { PLAYER, WEAPONS, BOSSES, MAP, PASSIVES, ANIMALS, HERDS } from '../src/data/survivor.js';
import { TRAITS } from '../src/data/traits.js';

const DT = 1 / 60;
const still = { mx: 0, mz: 0 };
const addEnemy = (run, x, z, hp = 10) => { const e = { id: run.nextId++, kind: 'raptorling', x, z, hp, maxHp: hp, speed: 0, dmg: 0, radius: 0.45, xp: 1, hitCd: 9, stun: 0, kbx: 0, kbz: 0, flash: 0, dashT: 0, dashCd: 9 }; run.enemies.push(e); return e; };
const noSpawn = (run) => { run.spawnAcc = -1e9; run.nextBossAt = 1e9; run.enemies = []; run.herds = []; run.herdCd = 1e9; };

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

// ---- 第二批：新攻擊、組合進化、大王招式 ----
import { hasTrait, refreshFusions } from '../src/game/survivor.js';
import { FUSION_WEAPONS } from '../src/data/survivor.js';

const runWith = (traits) => { const r = createRun({ traits }, 5); noSpawn(r); return r; };

test('背甲尖刺：射出投射物打中遠處的怪', () => {
  const r = runWith({ dorsalSpikes: 1 });
  r.weapons.bite.cd = 1e9; // 只看尖刺
  const e = addEnemy(r, 6, 0, 5);
  for (let i = 0; i < 120 && !e.dead; i++) stepRun(r, still, DT);
  assert.ok(e.dead, '尖刺應該打死 6 公尺外的怪');
});

test('尾錘：留下裂縫，持續傷害踩上去的怪', () => {
  const r = runWith({ clubTail: 1 });
  r.weapons.bite.cd = 1e9;
  addEnemy(r, 4, 0, 9999);
  for (let i = 0; i < 150; i++) stepRun(r, still, DT);
  assert.ok(r.traps.length > 0);
});

test('群獵：召喚小迅猛龍，會去咬怪', () => {
  const r = runWith({ packHunt: 2 });
  r.weapons.bite.cd = 1e9;
  stepRun(r, still, DT);
  assert.equal(r.minions.length, 4); // 基本 3 隻＋等級 2 多 1 隻
  const e = addEnemy(r, 5, 0, 40);
  for (let i = 0; i < 240 && !e.dead; i++) stepRun(r, still, DT);
  assert.ok(e.dead);
});

test('鐮刀爪：身邊範圍持續傷害', () => {
  const r = runWith({ sickleClaw: 1 });
  r.weapons.bite.cd = 1e9;
  const e = addEnemy(r, 1.5, 0, 9999);
  for (let i = 0; i < 60; i++) stepRun(r, still, DT);
  assert.ok(e.hp < 9999);
  assert.ok(r.aura);
});

test('骨甲：被碰到時反彈傷害；迅捷縮短冷卻', () => {
  const r = runWith({ boneArmor: 1, swift: 1 });
  assert.ok(r.player.thorns > 0 && r.player.haste > 0);
  const e = addEnemy(r, 0.8, 0, 9999); e.dmg = 10; e.hitCd = 0;
  r.weapons.bite.cd = 1e9;
  stepRun(r, still, DT);
  assert.ok(e.hp < 9999, '攻擊者應該被反傷');
});

test('組合進化：兩個特徵都有就合成，並取代原本的攻擊', () => {
  const r = runWith({ trexJaw: 1 });
  assert.equal(r.fusions.fearMaw, undefined);
  r.traits.roarThroat = 1; r.weapons.roar = { lvl: 1, cd: 1 };
  refreshFusions(r);
  assert.ok(r.fusions.fearMaw);
  assert.ok(r.suppressed.has('bigBite'));
  assert.ok(r.events.some((e) => e.type === 'fusion'));
});

test('這局暫時拿到的攻擊也算進組合進化', () => {
  const r = runWith({ strongLegs: 1 });
  r.paused = { type: 'levelup', cards: [{ id: 'new:tailClub', kind: 'new', weapon: 'tailClub' }] };
  chooseCard(r, 'new:tailClub');
  assert.ok(hasTrait(r, 'clubTail'));
  assert.ok(r.fusions.meteorClub);
});

test('每種組合進化的武器資料都有效', () => {
  for (const [id, w] of Object.entries(FUSION_WEAPONS)) {
    const s = weaponStats(id, 2);
    assert.ok(s.dmg > 0 && s.cd > 0, id);
  }
});

test('甲龍大王：震地波會往外擴散傷到玩家', () => {
  const r = createRun({ traits: {} }, 1);
  r.spawnAcc = -1e9; r.bossCount = 2; r.time = BOSSES.first; r.nextBossAt = r.time;
  stepRun(r, still, DT);
  assert.equal(r.boss.name, '甲龍');
  Object.assign(r.boss, { x: 4, z: 0, atkCd: 0 });
  const hp0 = r.player.hp;
  for (let i = 0; i < 180; i++) stepRun(r, still, DT);
  assert.ok(r.events !== undefined);
  assert.ok(r.player.hp < hp0);
});

test('迅猛龍大王：會叫出小怪群', () => {
  const r = createRun({ traits: {} }, 1);
  r.spawnAcc = -1e9; r.bossCount = 3; r.time = BOSSES.first; r.nextBossAt = r.time;
  stepRun(r, still, DT);
  assert.equal(r.boss.name, '迅猛龍');
  Object.assign(r.boss, { x: 6, z: 0, atkCd: 0 });
  const n0 = r.enemies.length;
  for (let i = 0; i < 90; i++) stepRun(r, still, DT);
  assert.ok(r.enemies.length >= n0 + 3);
});

// ---- 地上獸群 ----
test('獸群：開局地圖上就有幾群，各在玩家畫面外', () => {
  const r = createRun({ traits: {} }, 3);
  assert.equal(r.herds.length, HERDS.count);
  for (const h of r.herds) {
    assert.ok(ANIMALS[h.kind]);
    assert.ok(Math.hypot(h.x, h.z) >= HERDS.minDist - 0.01 || h.members.length > 0);
    assert.ok(h.members.length >= ANIMALS[h.kind].size[0]);
  }
  assert.equal(new Set(r.herds.map((h) => h.kind)).size, HERDS.count, '同時出現的群物種不重複');
});

test('獸群：吃草時碰到不會受傷；被打到才整群反擊', () => {
  const r = createRun({ traits: {} }, 3);
  const h = r.herds[0];
  r.spawnAcc = -1e9; r.nextBossAt = 1e9; r.weapons = {};
  r.enemies = [...h.members]; r.herds = [h]; r.herdCd = 1e9;
  r.player.x = h.members[0].x; r.player.z = h.members[0].z;
  for (let i = 0; i < 60; i++) stepRun(r, still, DT);
  assert.equal(r.player.hp, r.player.maxHp, '吃草的動物不咬人');
  assert.equal(h.angry, false);
  r.weapons.bite = { lvl: 1, cd: 0, temp: false };
  for (let i = 0; i < 30; i++) stepRun(r, still, DT);
  assert.equal(h.angry, true, '被咬之後整群生氣');
});

test('動物小特徵：同種打夠數量拿到，再打夠升級，只影響這局數值', () => {
  const r = createRun({ traits: {} }, 1); noSpawn(r);
  r.player.xpNext = 1e9; const base = r.player.maxHp;
  const kill = () => { const e = addEnemy(r, 1.5, 0, 1); e.kind = 'mammoth'; e.animal = true; };
  for (let i = 0; i < HERDS.kills[0]; i++) { kill(); for (let j = 0; j < 50; j++) stepRun(r, still, DT); }
  assert.equal(r.animals.mammoth, 1);
  assert.equal(r.player.maxHp, Math.round(base * (1 + ANIMALS.mammoth.per)));
  for (let i = HERDS.kills[0]; i < HERDS.kills[1]; i++) { kill(); for (let j = 0; j < 50; j++) stepRun(r, still, DT); }
  assert.equal(r.animals.mammoth, 2);
  const fresh = createRun({ traits: {} }, 1);
  assert.deepEqual(fresh.animals, {}, '下一局重新開始');
});

test('動物小特徵：鱷魚對大王傷害、恐狼殺怪回血', () => {
  const r = createRun({ traits: {} }, 1); noSpawn(r);
  r.animals = { crocodile: 2, direwolf: 1 }; recompute(r);
  assert.ok(Math.abs(r.player.bossDmg - (1 + 2 * ANIMALS.crocodile.per)) < 1e-9);
  r.player.hp = 50;
  addEnemy(r, 1.5, 0, 1);
  for (let i = 0; i < 60; i++) stepRun(r, still, DT);
  assert.ok(r.player.hp > 50);
});

// ---- 部位格子 ----
test('部位格子：每個特徵都有格子，每隻大王的部位都在不同格', () => {
  for (const [id, t] of Object.entries(TRAITS)) assert.ok(SLOTS.includes(t.slot), id);
  for (const [sp, ids] of Object.entries(SPECIES_TRAITS)) assert.equal(new Set(ids.map((id) => TRAITS[id].slot)).size, ids.length, sp);
});

test('部位格子：吸收同一格的新部位會換掉舊的（攻擊也一起換），同一個就升級', () => {
  const r = createRun({ traits: { thickTail: 1 } }, 1); noSpawn(r);
  assert.ok(r.weapons.tailSweep);
  r.paused = { type: 'boss', options: [] };
  claimBossTrait(r, 'clubTail');
  assert.equal(r.traits.thickTail, undefined);
  assert.equal(r.traits.clubTail, 1);
  assert.equal(r.weapons.tailSweep, undefined);
  assert.ok(r.weapons.tailClub);
  r.paused = { type: 'boss', options: [] };
  claimBossTrait(r, 'clubTail');
  assert.equal(r.traits.clubTail, 2);
});

test('部位格子：換掉部位後組合進化會消失', () => {
  const r = createRun({ traits: { trexJaw: 1, roarThroat: 1 } }, 1); noSpawn(r);
  assert.ok(r.fusions.fearMaw);
  r.paused = { type: 'boss', options: [] };
  claimBossTrait(r, 'frill');
  assert.equal(r.fusions.fearMaw, undefined);
});

test('大王：打倒後從牠的部位隨機給 3 個選，寫出會換掉什麼；混種每格最多一個', () => {
  const r = createRun({ traits: { trexJaw: 1 } }, 1); noSpawn(r);
  r.nextBossAt = 0; r.bossCount = 1; // 第二隻＝暴龍
  for (let i = 0; i < 5 && !r.boss; i++) stepRun(r, still, DT);
  r.boss.hp = 1; r.boss.x = r.player.x + 2; r.boss.z = r.player.z;
  for (let i = 0; i < 120 && !r.paused; i++) stepRun(r, still, DT);
  assert.equal(r.paused.type, 'boss');
  assert.equal(r.paused.options.length, Math.min(BOSS_CHOICES, SPECIES_TRAITS.trex.length));
  for (let i = 4; i < 12; i++) {
    const info = bossFor(r, i);
    assert.equal(new Set(info.traitIds.map((t) => TRAITS[t].slot)).size, info.traitIds.length);
  }
});
