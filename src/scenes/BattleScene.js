import { getSpecies, MOVES } from '../data/species.js';
import { createFighter, resolveMove, turnOrder, aiPickMove } from '../game/battle.js';
import { makeButton, drawDinoPlaceholder } from './ui.js';

export class BattleScene extends Phaser.Scene {
  constructor() { super('Battle'); }

  init(data) {
    this.player = createFighter(getSpecies(data.playerId));
    this.enemy = createFighter(getSpecies(data.enemyId));
    this.busy = false;
  }

  create() {
    const { width, height } = this.scale;

    // 場地
    this.add.rectangle(width / 2, height * 0.62, width, height * 0.5, 0x2f4a25);

    this.playerSprite = drawDinoPlaceholder(this, width * 0.25, height * 0.42, this.player.species, 200);
    this.enemySprite = drawDinoPlaceholder(this, width * 0.75, height * 0.3, this.enemy.species, 170, true);

    this.playerBar = this.makeHpBar(width * 0.08, height * 0.12, this.player);
    this.enemyBar = this.makeHpBar(width * 0.58, height * 0.12, this.enemy);

    this.logText = this.add.text(width / 2, height * 0.68, '戰鬥開始！選一個招式。', {
      fontFamily: 'system-ui, sans-serif', fontSize: '28px', color: '#ffffff', align: 'center',
      wordWrap: { width: width * 0.9 },
    }).setOrigin(0.5);

    // 招式按鈕
    this.moveButtons = this.player.species.moves.map((id, i) => {
      const x = width * (0.2 + i * 0.3);
      return makeButton(this, x, height * 0.88, MOVES[id].name, () => this.playTurn(id), { width: 340, height: 96, fontSize: '36px' });
    });
  }

  makeHpBar(x, y, fighter) {
    const w = 420;
    this.add.text(x, y - 18, fighter.species.name, { fontFamily: 'system-ui, sans-serif', fontSize: '26px', color: '#e8f0d8' }).setOrigin(0, 1);
    this.add.rectangle(x, y, w, 26, 0x000000, 0.5).setOrigin(0, 0.5);
    const fill = this.add.rectangle(x, y, w, 26, 0x58d68d).setOrigin(0, 0.5);
    const label = this.add.text(x + w + 12, y, '', { fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: '#ffffff' }).setOrigin(0, 0.5);
    const update = () => {
      const r = fighter.hp / fighter.maxHp;
      this.tweens.add({ targets: fill, width: w * r, duration: 300 });
      fill.fillColor = r > 0.5 ? 0x58d68d : r > 0.2 ? 0xf4d03f : 0xe74c3c;
      label.setText(`${fighter.hp}/${fighter.maxHp}`);
    };
    update();
    return { update };
  }

  async playTurn(playerMove) {
    if (this.busy) return;
    this.busy = true;
    this.moveButtons.forEach((b) => b.setEnabled(false));

    const enemyMove = aiPickMove(this.enemy);
    const order = turnOrder(this.player, this.enemy);

    for (const actor of order) {
      const target = actor === this.player ? this.enemy : this.player;
      const moveId = actor === this.player ? playerMove : enemyMove;
      const { log, damage } = resolveMove(actor, target, moveId);
      if (damage > 0) this.shake(target === this.player ? this.playerSprite : this.enemySprite);
      this.playerBar.update();
      this.enemyBar.update();
      await this.showLog(log);
      if (target.hp <= 0) return this.endBattle(actor === this.player);
    }

    this.logText.setText('選一個招式。');
    this.moveButtons.forEach((b) => b.setEnabled(true));
    this.busy = false;
  }

  showLog(lines) {
    this.logText.setText(lines.join('\n'));
    return new Promise((r) => this.time.delayedCall(1100, r));
  }

  shake(target) {
    this.tweens.add({ targets: target, x: target.x + 14, duration: 50, yoyo: true, repeat: 3 });
  }

  endBattle(playerWon) {
    const { width, height } = this.scale;
    this.logText.setVisible(false);
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6);
    this.add.text(width / 2, height * 0.4, playerWon ? '勝利！' : '落敗…', {
      fontFamily: 'system-ui, sans-serif', fontSize: '96px', color: playerWon ? '#f4d03f' : '#e74c3c', fontStyle: 'bold',
    }).setOrigin(0.5);
    makeButton(this, width / 2, height * 0.62, '再來一場', () => this.scene.start('Select'));
    makeButton(this, width / 2, height * 0.78, '回主選單', () => this.scene.start('Menu'));
  }
}
