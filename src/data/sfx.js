// 音效對照表：名稱 → 檔案（放在 public/sfx/）。授權見 CREDITS.md
// rate = 播放速度（<1 變低沉、變慢），volume = 音量 0..1
// file 給陣列時會隨機挑一個，比較不單調
// 注意：目前素材沒有真的恐龍吼叫，roar 是把攻擊聲壓低音調的暫代品
export const SFX = {
  // 招式出手
  bite:     { file: 'attack.m4a', rate: 0.8 },
  stab:     { file: 'attack.m4a', rate: 1.1, volume: 0.8 },
  swing:    { file: ['whoosh_a.m4a', 'whoosh_b.m4a'], rate: 0.7 },
  charge:   { file: 'whoosh_b.m4a', rate: 0.55 },
  // 命中與狀態
  hit:      { file: 'hurt.m4a', rate: 0.85 },
  hitHeavy: { file: 'break.m4a', rate: 0.8 },
  dodge:    { file: ['whoosh_c.m4a', 'hop.m4a'], rate: 1.0, volume: 0.6 },
  ko:       { file: 'destroy.m4a', rate: 0.7 },
  step:     { file: 'thud.m4a', rate: 0.6 },
  roar:     { file: 'attack.m4a', rate: 0.45 },
  // 介面
  ui:       { file: 'coin.m4a', rate: 1.3, volume: 0.4 },
  start:    { file: 'start.m4a', rate: 0.9, volume: 0.7 },
  win:      { file: 'coin.m4a', rate: 0.8 },
  lose:     { file: 'fall.m4a', rate: 0.6 },
};
