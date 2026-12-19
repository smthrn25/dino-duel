// 純戰鬥邏輯：不碰畫面，方便之後做連線對戰（雙方跑同一份邏輯）與測試
import { MOVES } from '../data/species.js';

// 屬性相剋：攻擊方 → 防守方 的倍率（猛獸 > 敏捷 > 裝甲 > 猛獸）
export const TYPE_CHART = {
  predator: { swift: 1.25, armored: 0.8 },
  swift:    { armored: 1.25, predator: 0.8 },
  armored:  { predator: 1.25, swift: 0.8 },
};

// 可重現的亂數（mulberry32）：連線時雙方用同一個 seed 就會擲出同樣的結果
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

// ---- 隊伍制（3 隻輪流上場）----
export function createTeam(speciesList) {
  return { fighters: speciesList.map(createFighter), active: 0 };
}

export const activeOf = (team) => team.fighters[team.active];
export const aliveCount = (team) => team.fighters.filter((f) => f.hp > 0).length;
export const canSwitchTo = (team, i) => i !== team.active && team.fighters[i]?.hp > 0;

// 下場時能力變化歸零（跟寶可夢一樣），避免「疊滿防禦再換人」的套路
export function switchIn(team, index) {
  const out = activeOf(team);
  out.atkMod = 1;
  out.defMod = 1;
  out.evading = false;
  team.active = index;
  return activeOf(team);
}

/**
 * 一整個回合的純邏輯。teams = [A, B]，actions = [A 的行動, B 的行動]
 * 行動格式：{ type: 'move', id } 或 { type: 'switch', index }
 * 換場一律先於招式；招式依速度決定順序。回傳事件列表給畫面依序播放。
 */
export function resolveTurn(teams, actions, rng = Math.random) {
  const events = [];

  for (const side of [0, 1]) {
    const act = actions[side];
    if (act.type !== 'switch') continue;
    const prev = activeOf(teams[side]).species.name;
    const next = switchIn(teams[side], act.index);
    events.push({ type: 'switch', side, log: [`${prev} 退下，換 ${next.species.name} 上場！`] });
  }

  const movers = [0, 1].filter((side) => actions[side].type === 'move');
  if (movers.length === 2) {
    const [first] = turnOrder(activeOf(teams[0]), activeOf(teams[1]), rng);
    if (first !== activeOf(teams[0])) movers.reverse();
  }

  for (const side of movers) {
    const actor = activeOf(teams[side]);
    const target = activeOf(teams[1 - side]);
    if (actor.hp <= 0) continue;
    const { log, damage } = resolveMove(actor, target, actions[side].id, rng);
    events.push({ type: 'move', side, log, damage });
    if (target.hp <= 0) {
      events.push({ type: 'faint', side: 1 - side, log: [`${target.species.name} 倒下了！`] });
      break;
    }
  }

  return { events, winner: winnerOf(teams) };
}

// null = 還沒分出勝負；0 / 1 = 該方獲勝
export function winnerOf(teams) {
  if (aliveCount(teams[1]) === 0) return 0;
  if (aliveCount(teams[0]) === 0) return 1;
  return null;
}

// AI 補位：優先選能剋制對手現役的，其次血量多的
export function aiPickReplacement(team, opponent) {
  const foeType = activeOf(opponent).species.type;
  const options = team.fighters
    .map((f, i) => ({ f, i }))
    .filter(({ f, i }) => i !== team.active && f.hp > 0);
  options.sort((a, b) => {
    const ma = TYPE_CHART[a.f.species.type]?.[foeType] ?? 1;
    const mb = TYPE_CHART[b.f.species.type]?.[foeType] ?? 1;
    return mb - ma || b.f.hp - a.f.hp;
  });
  return options[0]?.i ?? -1;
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
