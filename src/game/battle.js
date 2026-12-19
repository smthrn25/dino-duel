// 純戰鬥邏輯：不碰畫面，方便之後做連線對戰（雙方跑同一份邏輯）與測試
import { MOVES } from '../data/species.js';

// 屬性相剋：攻擊方 → 防守方 的倍率（猛獸 > 敏捷 > 裝甲 > 猛獸）
export const TYPE_CHART = {
  predator: { swift: 1.25, armored: 0.8 },
  swift:    { armored: 1.25, predator: 0.8 },
  armored:  { predator: 1.25, swift: 0.8 },
};

export function createFighter(species) {
  return {
    species,
    hp: species.stats.hp,
    maxHp: species.stats.hp,
    atkMod: 1,
    defMod: 1,
    evading: false,
  };
}

// rng 可注入，連線時雙方用同一個種子就能得到一樣的結果
export function resolveMove(attacker, defender, moveId, rng = Math.random) {
  const move = MOVES[moveId];
  const log = [];
  const aName = attacker.species.name;
  const dName = defender.species.name;
  log.push(`${aName} 使用了「${move.name}」！`);

  if (move.effect === 'raiseDef') {
    attacker.defMod = Math.min(attacker.defMod + 0.25, 2);
    log.push(`${aName} 的防禦提升了。`);
    return { log, damage: 0 };
  }
  if (move.effect === 'lowerAtk') {
    defender.atkMod = Math.max(defender.atkMod - 0.2, 0.5);
    log.push(`${dName} 的攻擊下降了。`);
    return { log, damage: 0 };
  }
  if (move.effect === 'evade') {
    attacker.evading = true;
    log.push(`${aName} 準備閃避下一次攻擊。`);
    return { log, damage: 0 };
  }

  if (defender.evading) {
    defender.evading = false;
    log.push(`${dName} 閃開了！`);
    return { log, damage: 0 };
  }
  if (rng() > move.accuracy) {
    log.push('但是沒有命中…');
    return { log, damage: 0 };
  }

  const typeMult = TYPE_CHART[attacker.species.type]?.[defender.species.type] ?? 1;
  const atk = attacker.species.stats.atk * attacker.atkMod;
  const def = defender.species.stats.def * defender.defMod;
  const variance = 0.85 + rng() * 0.3;
  // 比例公式：防禦只會打折、不會把傷害扣到接近 0
  const damage = Math.max(1, Math.round(atk * move.power * (40 / (40 + def)) * typeMult * variance * 1.3));

  defender.hp = Math.max(0, defender.hp - damage);
  if (typeMult > 1) log.push('效果拔群！');
  if (typeMult < 1) log.push('效果不太好…');
  log.push(`${dName} 受到 ${damage} 點傷害。`);
  return { log, damage };
}

// 速度高的先動；同速隨機
export function turnOrder(a, b, rng = Math.random) {
  const sa = a.species.stats.spd;
  const sb = b.species.stats.spd;
  if (sa === sb) return rng() < 0.5 ? [a, b] : [b, a];
  return sa > sb ? [a, b] : [b, a];
}

// 暫時的 AI：隨機選招，血量低時偏好攻擊招
export function aiPickMove(fighter, rng = Math.random) {
  const moves = fighter.species.moves;
  const attacks = moves.filter((m) => MOVES[m].power > 0);
  if (fighter.hp / fighter.maxHp < 0.35 && attacks.length) {
    return attacks[Math.floor(rng() * attacks.length)];
  }
  return moves[Math.floor(rng() * moves.length)];
}
