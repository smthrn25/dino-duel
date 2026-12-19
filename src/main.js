import { MenuScene } from './scenes/MenuScene.js';
import { SelectScene } from './scenes/SelectScene.js';
import { BattleScene } from './scenes/BattleScene.js';

// 邏輯解析度 1280x720（16:9 橫向），Scale.FIT 自動縮放到手機螢幕
const config = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1b2a1b',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 1280,
    height: 720,
  },
  scene: [MenuScene, SelectScene, BattleScene],
};

new Phaser.Game(config);
