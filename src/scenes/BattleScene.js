import { getSpecies, MOVES } from '../data/species.js';
import {
  createRng, createTeam, activeOf, canSwitchTo, switchIn,
  resolveTurn, aiPickMove, aiPickReplacement,
} from '../game/battle.js';
import { makeButton, drawDinoPlaceholder } from './ui.js';

const FONT = 'system-ui, sans-serif';

export class BattleScene extends Phaser.Scene {
  constructor() { super('Battle'); }

  init(data) {
    // 單一 rng 串流：之後連線時雙方換成同一個 seed 即可
    this.rng = createRng(Date.now());
    this.teams = [
      createTeam(data.playerIds.map(getSpecies)),
      createTeam(data.enemyIds.map(getSpecies)),
    ];
    this.busy = false;
  }

  create() {
    const { width, height } = this.scale;
    this.add.rectangle(width / 2, height * 0.62, width, height * 0.5, 0x2f4a25);

    this.spots = [
      { x: width * 0.25, y: height * 0.42, size: 200, flip: false },
      { x: width * 0.75, y: height * 0.3, size: 170, flip: true },
    ];
    this.sprites = [null, null];
    this.bars = [
      this.makeHpBar(width * 0.06, height * 0.1, 0),
      this.makeHpBar(width * 0.56, height * 0.1, 1),
    ];
    [0, 1].forEach((side) => this.redrawSprite(side));

    this.logText = this.add.text(width / 2, height * 0.68, '戰鬥開始！選一個招式。', {
      fontFamily: FONT, fontSize: '28px', color: '#ffffff', align: 'center', wordWrap: { width: width * 0.9 },
    }).setOrigin(0.5);

    this.buildActionButtons();
  }

  // ---- 畫面元件 ----

  makeHpBar(x, y, side) {
    const w = 400;
    const name = this.add.text(x, y - 18, '', { fontFamily: FONT, fontSize: '26px', color: '#e8f0d8' }).setOrigin(0, 1);
    const dots = this.add.text(x + w, y - 18, '', { fontFamily: FONT, fontSize: '24px', color: '#f4d03f' }).setOrigin(1, 1);
    this.add.rectangle(x, y, w, 26, 0x000000, 0.5).setOrigin(0, 0.5);
    const fill = this.add.rectangle(x, y, w, 26, 0x58d68d).setOrigin(0, 0.5);
    const label = this.add.text(x + w + 12, y, '', { fontFamily: FONT, fontSize: '22px', color: '#ffffff' }).setOrigin(0, 0.5);
    const update = (animate = true) => {
      const team = this.teams[side];
      const f = activeOf(team);
      const r = f.hp / f.maxHp;
      this.tweens.killTweensOf(fill);
      if (animate) this.tweens.add({ targets: fill, width: w * r, duration: 300 });
      else fill.width = w * r;
      fill.fillColor = r > 0.5 ? 0x58d68d : r > 0.2 ? 0xf4d03f : 0xe74c3c;
      label.setText(`${f.hp}/${f.maxHp}`);
      name.setText(f.species.name);
      dots.setText(team.fighters.map((m) => (m.hp > 0 ? '●' : '○')).join(' '));
    };
    return { update };
  }

  redrawSprite(side) {
    this.sprites[side]?.destroy();
    const s = this.spots[side];
    this.sprites[side] = drawDinoPlaceholder(this, s.x, s.y, activeOf(this.teams[side]).species, s.size, s.flip);
    this.bars[side].update(false);
  }

  buildActionButtons() {
    const { width, height } = this.scale;
    this.actionButtons?.forEach((b) => b.destroy());
    const moves = activeOf(this.teams[0]).species.moves;
    const btn = { width: 280, height: 96, fontSize: '34px' };
    this.actionButtons = moves.map((id, i) =>
      makeButton(this, width * (0.13 + i * 0.235), height * 0.88, MOVES[id].name,
        () => this.playTurn({ type: 'move', id }), btn));
    this.switchBtn = makeButton(this, width * 0.865, height * 0.88, '換場 ⇄',
      () => this.openSwitchPanel(false), { ...btn, width: 240 });
    this.actionButtons.push(this.switchBtn);
    this.setActionsEnabled(!this.busy);
  }

  setActionsEnabled(on) {
    this.actionButtons.forEach((b) => b.setEnabled(on));
    if (on) this.switchBtn.setEnabled(this.teams[0].fighters.some((_, i) => canSwitchTo(this.teams[0], i)));
  }

  // forced = 現役倒下、一定要選人；不能取消
  openSwitchPanel(forced) {
    if (this.busy && !forced) return;
    const { width, height } = this.scale;
    const team = this.teams[0];
    this.setActionsEnabled(false);
    const parts = [this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.7).setInteractive()];
    parts.push(this.add.text(width / 2, height * 0.2, forced ? '派出下一隻' : '要換誰上場？', {
      fontFamily: FONT, fontSize: '48px', color: '#e8f0d8',
    }).setOrigin(0.5));
    const close = () => parts.forEach((p) => p.destroy());

    team.fighters.forEach((f, i) => {
      if (i === team.active) return;
      const ok = f.hp > 0;
      const label = `${f.species.name}  ${f.hp}/${f.maxHp}${ok ? '' : '（倒下）'}`;
      const slot = parts.filter((p) => p.type === 'Container').length;
      parts.push(makeButton(this, width / 2, height * (0.4 + slot * 0.17), label, () => {
        close();
        if (forced) this.replaceFainted(0, i);
        else this.playTurn({ type: 'switch', index: i });
      }, { width: 560, height: 96, fontSize: '34px', disabled: !ok }));
    });
    if (!forced) {
      parts.push(makeButton(this, width / 2, height * 0.85, '取消', () => {
        close();
        this.setActionsEnabled(true);
      }, { width: 240, height: 72, fontSize: '30px' }));
    }
  }

  // ---- 回合流程 ----

  async playTurn(playerAction) {
    if (this.busy) return;
    this.busy = true;
    this.setActionsEnabled(false);

    const enemyAction = { type: 'move', id: aiPickMove(activeOf(this.teams[1]), this.rng) };
    const { events, winner } = resolveTurn(this.teams, [playerAction, enemyAction], this.rng);

    for (const ev of events) {
      if (ev.type === 'switch') {
        this.redrawSprite(ev.side);
        if (ev.side === 0) this.buildActionButtons();
      }
      if (ev.type === 'move' && ev.damage > 0) this.shake(this.sprites[1 - ev.side]);
      if (ev.type === 'faint') this.tweens.add({ targets: this.sprites[ev.side], alpha: 0.25, duration: 400 });
      this.bars.forEach((b) => b.update());
      await this.showLog(ev.log);
    }

    if (winner !== null) return this.endBattle(winner === 0);

    if (activeOf(this.teams[1]).hp <= 0) {
      const i = aiPickReplacement(this.teams[1], this.teams[0]);
      switchIn(this.teams[1], i);
      this.redrawSprite(1);
      await this.showLog([`對手派出了 ${activeOf(this.teams[1]).species.name}！`]);
    }
    if (activeOf(this.teams[0]).hp <= 0) return this.openSwitchPanel(true);

    this.readyForInput();
  }

  async replaceFainted(side, index) {
    switchIn(this.teams[side], index);
    this.redrawSprite(side);
    this.buildActionButtons();
    await this.showLog([`去吧，${activeOf(this.teams[side]).species.name}！`]);
    this.readyForInput();
  }

  readyForInput() {
    this.logText.setText('選一個招式，或換場。');
    this.busy = false;
    this.setActionsEnabled(true);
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
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6).setInteractive();
    this.add.text(width / 2, height * 0.4, playerWon ? '勝利！' : '落敗…', {
      fontFamily: FONT, fontSize: '96px', color: playerWon ? '#f4d03f' : '#e74c3c', fontStyle: 'bold',
    }).setOrigin(0.5);
    makeButton(this, width / 2, height * 0.62, '再來一場', () => this.scene.start('Select'));
    makeButton(this, width / 2, height * 0.78, '回主選單', () => this.scene.start('Menu'));
  }
}
