import { SPECIES } from '../data/species.js';
import { makeButton, drawDinoPlaceholder } from './ui.js';

const TYPE_LABEL = { predator: '猛獸', armored: '裝甲', swift: '敏捷' };

export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }

  create() {
    const { width } = this.scale;
    this.add.text(width / 2, 50, '選擇你的物種', {
      fontFamily: 'system-ui, sans-serif', fontSize: '48px', color: '#e8f0d8',
    }).setOrigin(0.5);

    const cols = 3;
    const cellW = 380;
    const cellH = 290;
    const startX = width / 2 - cellW;
    const startY = 250;

    SPECIES.forEach((sp, i) => {
      const x = startX + (i % cols) * cellW;
      const y = startY + Math.floor(i / cols) * cellH;
      const card = this.add.rectangle(x, y, cellW - 24, cellH - 24, 0x26381f).setStrokeStyle(3, 0x9fb88a);
      drawDinoPlaceholder(this, x, y - 40, sp, 110);
      const s = sp.stats;
      this.add.text(x, y + 75, `${TYPE_LABEL[sp.type]}｜HP ${s.hp} 攻 ${s.atk} 防 ${s.def} 速 ${s.spd}`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#cfe0bf',
      }).setOrigin(0.5);

      card.setInteractive({ useHandCursor: true });
      card.on('pointerup', () => {
        const others = SPECIES.filter((o) => o.id !== sp.id);
        const enemy = others[Math.floor(Math.random() * others.length)];
        this.scene.start('Battle', { playerId: sp.id, enemyId: enemy.id });
      });
    });

    makeButton(this, 110, 50, '← 返回', () => this.scene.start('Menu'), { width: 180, height: 64, fontSize: '26px' });
  }
}
