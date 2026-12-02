'use strict';

class StringfallArena {
  constructor(canvas, blades) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.blades = blades;
    // Short opening banks keep the color progression visible on a phone.
    this.field = new StringField([
      [0, '#e5e4d1', '#c8d0be'], [3, '#a1ed75', '#78e8a4'],
      [7, '#55d9c3', '#62c9de'], [14, '#83b9ee', '#83a6ec'],
      ...StringField.colors.slice(3),
    ], '#52615d');
    this.reset();
  }

  reset() {
    this.field.reset();
    this.feedback = null;
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(width * density));
    const h = Math.max(1, Math.round(height * density));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    const scale = w / 720;
    this.viewBottom = h / scale;
    const ctx = this.ctx;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.light = ctx.createRadialGradient(360, 385, 15, 360, 385, 650);
    this.light.addColorStop(0, '#1c2626');
    this.light.addColorStop(0.55, '#121b1b');
    this.light.addColorStop(1, '#0b1112');
    this.falloff = ctx.createLinearGradient(0, 480, 0, this.viewBottom + 100);
    this.falloff.addColorStop(0, 'rgba(9,16,16,0)');
    this.falloff.addColorStop(1, 'rgba(9,16,16,.70)');

    const tile = document.createElement('canvas');
    tile.width = tile.height = 32;
    const grid = tile.getContext('2d');
    grid.fillStyle = '#ffffff16';
    grid.fillRect(0, 0, 1.8, 1.8);
    this.grid = ctx.createPattern(tile, 'repeat');
  }

  drawTrack(ctx) {
    ctx.fillStyle = '#677874';
    for (let i = 0; i <= 12; i++) {
      const tick = i % 3 === 0 ? 10 : 4;
      ctx.fillRect(59 + i * 50, 151 - tick, 2, tick);
    }
    ctx.fillStyle = '#3f4b49';
    ctx.fillRect(60, 152, 600, 1);
  }

  drawTarget(ctx, run, surface) {
    const left = run.targetX - run.targetWidth / 2;
    const core = run.targetX - run.coreWidth / 2;
    ctx.fillStyle = '#ddff551a';
    ctx.fillRect(left, surface - 23, run.targetWidth, 23);
    ctx.fillStyle = '#ddff55';
    ctx.fillRect(left, surface - 4, run.targetWidth, 8);
    ctx.fillRect(left, surface - 23, 4, 22);
    ctx.fillRect(left, surface - 23, 12, 3);
    ctx.fillRect(left + run.targetWidth - 4, surface - 23, 4, 22);
    ctx.fillRect(left + run.targetWidth - 12, surface - 23, 12, 3);
    ctx.fillStyle = '#fffff2';
    ctx.fillRect(core, surface - 6, run.coreWidth, 12);
  }

  drawSight(ctx, run, tip, surface) {
    if (tip >= surface - 17) return;
    const inRange = Math.abs(run.x - run.targetX) * 2 <= run.targetWidth;
    ctx.strokeStyle = inRange ? '#ddff55b5' : '#cfdfd984';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(run.x, tip + 5);
    ctx.lineTo(run.x, surface - 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = inRange ? '#ddff55' : '#dce5de';
    ctx.beginPath();
    ctx.moveTo(run.x - 7, surface - 17);
    ctx.lineTo(run.x + 7, surface - 17);
    ctx.lineTo(run.x, surface - 8);
    ctx.fill();
  }

  draw(run, lastStrike) {
    if (!this.viewBottom) return;
    const ctx = this.ctx;
    const surface = StringField.firstY + run.cutCount * StringField.spacing - run.camera;
    ctx.fillStyle = this.light;
    ctx.fillRect(0, 0, 720, this.viewBottom);
    ctx.fillStyle = this.grid;
    ctx.fillRect(0, 0, 720, this.viewBottom);
    this.drawTrack(ctx);
    this.field.draw(ctx, run, this.viewBottom);
    ctx.fillStyle = this.falloff;
    ctx.fillRect(0, 480, 720, Math.max(0, this.viewBottom - 480));

    const blade = this.blades[run.tier];
    if (run.phase === 'ready' || run.phase === 'aim' || (run.phase === 'strike' && run.shotTime < 0.2)) {
      this.drawTarget(ctx, run, surface);
      this.drawSight(ctx, run, run.contactY, surface);
    }
    // Keep the tip at the simulation's contact point as we enlarge the pixel art.
    const width = blade.width * 1.35;
    const height = blade.height * 1.35;
    ctx.save();
    ctx.translate(run.x, run.y);
    ctx.rotate(run.angle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(blade, -width / 2, blade.height / 2 - height, width, height);
    ctx.restore();

    if (lastStrike && this.feedback !== lastStrike) {
      this.feedback = lastStrike;
      this.feedbackX = Math.max(118, Math.min(602, run.x));
      this.feedbackText = lastStrike.grade === 'miss'
        ? (run.x < run.targetX ? '偏左' : '偏右')
        : { hit: '命中', perfect: '正中', resonance: '共鸣' }[lastStrike.grade] + ' · ' + lastStrike.cuts + ' 弦';
    }
    if (!lastStrike) return;
    const age = run.time - lastStrike.time - 0.2;
    if (age < 0 || age >= 0.67) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (0.67 - age) * 5);
    ctx.fillStyle = lastStrike.grade === 'miss' ? '#ff9c88' : '#e4ff8b';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.feedbackText, this.feedbackX, 236 - 24 * age);
    ctx.restore();
  }
}
