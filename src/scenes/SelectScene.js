import { SPECIES } from '../data/species.js';
import { makeButton, drawDinoPlaceholder } from './ui.js';

const TYPE_LABEL = { predator: '猛獸', armored: '裝甲', swift: '敏捷' };
const TEAM_SIZE = 3;

export class SelectScene extends Phaser.Scene {
  constructor() { super('Select'); }

  create() {
    const { width } = this.scale;
    this.picked = []; // 依點選順序，第一隻先上場

    this.title = this.add.text(width / 2, 50, '', {
      fontFamily: 'system-ui, sans-serif', fontSize: '44px', color: '#e8f0d8',
    }).setOrigin(0.5);

    const cols = 3;
    const cellW = 380;
    const cellH = 270;
    const startX = width / 2 - cellW;
    const startY = 225;

    this.cards = SPECIES.map((sp, i) => {
      const x = startX + (i % cols) * cellW;
      const y = startY + Math.floor(i / cols) * cellH;
      const card = this.add.rectangle(x, y, cellW - 24, cellH - 24, 0x26381f).setStrokeStyle(3, 0x9fb88a);
      drawDinoPlaceholder(this, x, y - 40, sp, 105);
      const s = sp.stats;
      this.add.text(x, y + 72, `${TYPE_LABEL[sp.type]}｜HP ${s.hp} 攻 ${s.atk} 防 ${s.def} 速 ${s.spd}`, {
        fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#cfe0bf',
      }).setOrigin(0.5);
      const badge = this.add.text(x - cellW / 2 + 34, y - cellH / 2 + 34, '', {
        fontFamily: 'system-ui, sans-serif', fontSize: '36px', color: '#1b2a1b', backgroundColor: '#f4d03f',
        padding: { x: 12, y: 2 }, fontStyle: 'bold',
      }).setOrigin(0.5).setVisible(false);

      card.setInteractive({ useHandCursor: true });
      card.on('pointerup', () => this.toggle(sp.id));
      return { id: sp.id, card, badge };
    });

    makeButton(this, 110, 50, '← 返回', () => this.scene.start('Menu'), { width: 180, height: 64, fontSize: '26px' });
    this.startBtn = makeButton(this, width - 150, 50, '開戰 ▶', () => this.startBattle(), { width: 240, height: 72, fontSize: '32px' });
    this.refresh();
  }

  toggle(id) {
    const i = this.picked.indexOf(id);
    if (i >= 0) this.picked.splice(i, 1);
    else if (this.picked.length < TEAM_SIZE) this.picked.push(id);
    this.refresh();
  }

  refresh() {
    const n = this.picked.length;
    this.title.setText(n < TEAM_SIZE ? `選 ${TEAM_SIZE} 隻組隊（${n}/${TEAM_SIZE}）` : '隊伍完成！①號先上場');
    this.cards.forEach(({ id, card, badge }) => {
      const order = this.picked.indexOf(id);
      card.setStrokeStyle(order >= 0 ? 6 : 3, order >= 0 ? 0xf4d03f : 0x9fb88a);
      badge.setVisible(order >= 0).setText(order >= 0 ? String(order + 1) : '');
    });
    this.startBtn.setEnabled(n === TEAM_SIZE);
  }

  startBattle() {
    // 對手隨機 3 隻（不重複，但可以跟玩家撞同一種）
    const pool = SPECIES.map((s) => s.id);
    Phaser.Utils.Array.Shuffle(pool);
    this.scene.start('Battle', { playerIds: [...this.picked], enemyIds: pool.slice(0, TEAM_SIZE) });
  }
}
