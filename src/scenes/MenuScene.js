import { makeButton } from './ui.js';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    const { width, height } = this.scale;
    this.add.text(width / 2, height * 0.3, '物種對決', {
      fontFamily: 'system-ui, sans-serif', fontSize: '96px', color: '#e8f0d8', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.add.text(width / 2, height * 0.3 + 80, 'DINO DUEL', {
      fontFamily: 'system-ui, sans-serif', fontSize: '32px', color: '#9fb88a',
    }).setOrigin(0.5);

    makeButton(this, width / 2, height * 0.62, '單人對戰 AI', () => this.scene.start('Select'));
    makeButton(this, width / 2, height * 0.78, '連線對戰（開發中）', null, { disabled: true });
  }
}
