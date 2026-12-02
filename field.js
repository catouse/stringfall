'use strict';

class StringField {
  static firstY = 510;
  static spacing = 68 / 3;
  static count = 327;

  // The reference alternates two inks every three strings. Its eight banks
  // change at the ends of particular runs, independently of the blade tier.
  static colors = [
    [0,   '#c7c6d1', '#9898a5'],
    [8,   '#94fe39', '#34e271'],
    [29,  '#54abf8', '#3ef0ef'],
    [61,  '#ef61c6', '#f4a0df'],
    [106, '#f8f340', '#f4d121'],
    [162, '#f29c1e', '#ef721b'],
    [231, '#eb334e', '#f1656d'],
    [282, '#a568f5', '#cc99f7'],
  ];

  constructor(colors = StringField.colors, railColor = '#f2f2f2') {
    this.railColor = railColor;
    this.inks = Array.from({ length: StringField.count }, (_, row) => {
      const bank = colors.findLast(group => row >= group[0]);
      return bank[1 + Math.floor(row / 3) % 2];
    });
    this.reset();
  }

  reset() {
    this.cutTimes = new Float64Array(StringField.count);
    this.cutX = new Float32Array(StringField.count);
    this.cutCount = 0;
    this.tier = 0;
    this.upgradedAt = -Infinity;
    this.finishedAt = Infinity;
    this.celebrated = false;
    this.particles = [];
    this.penetration = 0;
    this.releasedAt = -Infinity;
    this.releaseStrength = 0;
    this.randomState = 9173;
  }

  rowColor(row) {
    return this.inks[row] || this.inks[0];
  }

  random() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }

  scatter(x, y, time, color, kind, direction = 0) {
    const r = () => this.random();
    const square = kind === 'square';
    const celebration = kind === 'celebration';
    const chip = kind === 'chip';
    const vx = direction * (square ? 135 + r() * 425 : 330 + r() * 230);
    this.particles.push({
      x, y, time, color,
      vx: celebration ? (r() - 0.5) * 400 : vx,
      vy: celebration ? -610 - r() * 610 : square ? -145 - r() * 525 : -175 - r() * 265,
      gravity: square || celebration ? 933.33 : 820,
      size: celebration ? 10 + r() * 15 : square ? 12 + r() * 15 : chip ? 36 + r() * 23 : 5 + r() * 8,
      life: celebration ? 1.1 + r() * 2.1 : square ? 0.55 + r() * 0.55 : 0.43 + r() * 0.30,
      angle: (r() - 0.5) * Math.PI,
      spin: (r() - 0.5) * 13,
      chip,
    });
  }

  updateEffects(state, viewBottom = 1280) {
    const { time, cutCount, x, camera } = state;
    for (let row = this.cutCount; row < cutCount; row++) {
      const y = StringField.firstY + row * StringField.spacing;
      this.cutTimes[row] = time;
      this.cutX[row] = x;
      const side = this.random() > 0.5 ? -1 : 1;
      this.scatter(x + side * 18, y, time, this.inks[row], 'chip', side);
      this.scatter(x - side * 8, y, time, this.inks[row], 'speck', -side);
    }
    this.cutCount = cutCount;
    if (state.tier > this.tier) {
      this.tier = state.tier;
      this.upgradedAt = time;
      this.releasedAt = time - 0.045;
      this.releaseStrength = 52;
      this.upgradeColor = ['#fff', '#fff05a', '#ff9a39', '#ff7fd4'][this.tier];
      const springY = StringField.firstY + cutCount * StringField.spacing;
      for (let i = 0; i < 21; i++) {
        const side = i % 2 ? 1 : -1;
        const startX = x + side * (5 + this.random() * 47);
        this.scatter(startX, springY - 9 - this.random() * 33, time, this.upgradeColor, 'square', side);
      }
    }
    if (cutCount === StringField.count) {
      this.finishedAt = Math.min(this.finishedAt, time);
      if (!this.celebrated && time - this.finishedAt >= 0.70) {
        this.celebrated = true;
        // Keep the finale's color and height distribution consistent across runs.
        this.randomState = 1464;
        const colors = ['#ff3757', '#ffae34', '#a1ff3e', '#ffed4c', '#62b2ff', '#b66bfc', '#ff85d7'];
        for (let i = 0; i < 76; i++) {
          this.scatter(125 + this.random() * 470, camera + Math.min(1280, viewBottom) - 25 + this.random() * 26,
            time, colors[i % colors.length], 'celebration');
        }
      }
    }
  }

  drawParticles(ctx, time, camera) {
    // Compact in place so that long runs only retain currently visible chips.
    let live = 0;
    for (const particle of this.particles) {
      const age = time - particle.time;
      if (age >= particle.life) continue;
      this.particles[live++] = particle;
      const x = particle.x + particle.vx * age;
      const y = particle.y - camera + particle.vy * age + 0.5 * particle.gravity * age * age;
      if (y < 140 || y > 1310 || x < -30 || x > 750) continue;
      const fade = Math.min(1, (particle.life - age) * 3.8);
      const size = particle.size * fade;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(particle.angle + particle.spin * age);
      ctx.fillStyle = particle.color;
      const height = particle.chip ? 7 * fade : size;
      ctx.fillRect(-size / 2, -height / 2, size, height);
      ctx.restore();
    }
    this.particles.length = live;
  }

  drawLooseEnd(ctx, anchor, y, reach, side, age) {
    const duration = 0.60;
    const progress = Math.min(1, age / duration);
    const end = 23 + (reach - 23) * Math.exp(-5.5 * age) * (1 - progress * progress);
    const curl = Math.sin(Math.PI * progress);
    const radius = 18 * curl;
    const drop = 29 * curl;
    const x = distance => anchor + side * distance;
    ctx.beginPath();
    ctx.moveTo(anchor, y);
    // The snap sends a short ripple back through the tail into its pin.
    const ripple = 13 * Math.exp(-age * 10) * Math.cos(age * 83);
    const lead = end - radius;
    const rippleWidth = Math.min(98, lead * 0.68);
    ctx.bezierCurveTo(x(rippleWidth * 0.28), y - ripple * 0.4,
                      x(rippleWidth * 0.39), y + ripple * 1.75,
                      x(rippleWidth * 0.66), y + ripple * 0.7);
    ctx.bezierCurveTo(x(rippleWidth), y - ripple * 0.35,
                      x(lead * 0.64), y + drop * 0.4,
                      x(lead), y + drop);
    const centerY = y + drop + radius;
    for (let j = 1; j <= 11; j++) {
      const angle = -Math.PI / 2 + 1.55 * Math.PI * j / 11;
      ctx.lineTo(x(lead + radius * Math.cos(angle)), centerY + radius * Math.sin(angle));
    }
    ctx.stroke();
  }

  draw(ctx, state, viewBottom = 1280) {
    this.updateEffects(state, viewBottom);
    const { camera, x, time, cutCount, contactY } = state;
    const { firstY, spacing, count } = StringField;
    const top = firstY - camera;
    const strandY = top + cutCount * spacing;
    const depth = Math.max(0, contactY - strandY);
    if (this.penetration > 0 && depth === 0 && time - this.upgradedAt > 0.15) {
      this.releasedAt = time;
      this.releaseStrength = Math.min(15, this.penetration + 6);
    }
    this.penetration = depth;
    const releaseAge = time - this.releasedAt;
    const overshoot = releaseAge < 0.65
      ? -this.releaseStrength * Math.sin(releaseAge * 31.4) * Math.exp(-releaseAge * 8)
      : 0;

    const first = Math.max(0, Math.floor((140 - top) / spacing) - 3);
    const last = Math.min(count - 1, Math.ceil((viewBottom - top) / spacing) + 2);
    const bottom = Math.min(1290, top + (count - 1) * spacing + 133.33);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 140, 720, 1140);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5.6;
    for (let row = first; row <= last; row++) {
      const y = top + row * spacing;
      const color = this.inks[row];
      ctx.strokeStyle = color;
      if (row >= cutCount) {
        const n = row - cutCount;
        const sag = Math.max(0, depth - n * 12.1) + overshoot * Math.max(0, 1 - n * 0.85);
        ctx.beginPath();
        ctx.moveTo(60, y);
        if (Math.abs(sag) > 0.15) ctx.lineTo(x, y + sag);
        ctx.lineTo(660, y);
        ctx.stroke();
      } else {
        const age = time - this.cutTimes[row];
        if (age < 0.60) {
          ctx.globalAlpha = 1 - 0.47 * Math.max(0, (age - 0.36) / 0.24);
          this.drawLooseEnd(ctx, 60, y, this.cutX[row] - 60 - 24, 1, age);
          this.drawLooseEnd(ctx, 660, y, 660 - this.cutX[row] - 24, -1, age);
        } else {
          ctx.globalAlpha = 0.53;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.rect(60, y - 2.8, 23, 5.6);
          ctx.rect(637, y - 2.8, 23, 5.6);
          ctx.moveTo(87, y);
          ctx.arc(83, y, 4, 0, Math.PI * 2);
          ctx.moveTo(641, y);
          ctx.arc(637, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    // Keep white anchor caps over both bright and spent strings.
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    for (let row = first; row <= last; row++) {
      const y = top + row * spacing;
      ctx.moveTo(65, y);
      ctx.arc(60, y, 5, 0, Math.PI * 2);
      ctx.moveTo(665, y);
      ctx.arc(660, y, 5, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = this.railColor;
    for (const left of [48, 660]) {
      ctx.beginPath();
      ctx.roundRect(left, 130, 12, Math.max(0, bottom - 130), [0, 0, 5, 5]);
      ctx.fill();
    }
    this.drawParticles(ctx, time, camera);

    const upgradeAge = time - this.upgradedAt;
    if (upgradeAge < 1.43) {
      const scale = Math.max(0, 1 - upgradeAge / 1.43);
      const trailY = state.y + [47, 64, 84, 105][this.tier] + 20;
      ctx.fillStyle = this.upgradeColor;
      for (const i of [-1, 0, 1]) {
        const y = trailY + (i === 0 ? 0 : 14 * scale);
        ctx.fillRect(x + i * 22 - 2.5, y, 5, (i === 0 ? 146 : 103) * scale);
      }
    }
    ctx.restore();
  }
}
