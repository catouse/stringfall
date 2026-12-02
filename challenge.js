'use strict';

const StringfallRun = (() => {
  const targets = [399, 238, 465, 292, 489, 216, 395, 257, 441, 321];
  const bladeLengths = [47, 64, 84, 105];
  const upgradeRows = [29, 106, 231];
  const hoverTip = 345;
  const impactAt = 0.20;
  const recoilAt = 0.62;
  const readyAt = 0.96;

  return class StringfallRun {
    constructor() {
      this.phase = 'ready';
      this.time = 0;
      this.tier = 0;
      this.lives = 3;
      this.score = 0;
      this.cutCount = 0;
      this.totalStrikes = 0;
      this.perfects = 0;
      this.streak = 0;
      this.perfectStreak = 0;
      this.targetIndex = 0;
      this.swing = -1.16;
      this.camera = 0;
      this.angle = 0;
      this.aimPose();
    }

    get targetX() { return targets[this.targetIndex % targets.length]; }
    get targetWidth() { return 188 - this.tier * 18; }
    get coreWidth() { return 72 - this.tier * 9; }

    aimPose() {
      this.x = 360 + 239 * Math.sin(this.swing);
      this.contactY = hoverTip + 6 * Math.cos(this.swing * 2);
      this.y = this.contactY - bladeLengths[this.tier];
      this.angle = 0;
    }

    start() {
      if (this.phase === 'ready') this.phase = 'aim';
    }

    strike() {
      if (this.phase !== 'aim') return null;
      const error = Math.abs(this.x - this.targetX);
      const hit = error <= this.targetWidth / 2;
      const perfect = error <= this.coreWidth / 2;
      this.streak = hit ? this.streak + 1 : 0;
      this.perfectStreak = perfect ? this.perfectStreak + 1 : 0;
      const resonance = perfect && this.perfectStreak % 3 === 0;
      let cuts = 0;
      let grade = 'miss';
      if (hit) {
        grade = perfect ? 'perfect' : 'hit';
        cuts = perfect ? 15 + this.tier * 4 : 9 + this.tier * 3;
        if (resonance) {
          grade = 'resonance';
          cuts += 12;
        }
        cuts = Math.min(cuts, StringField.count - this.cutCount);
      } else {
        this.lives--;
      }
      if (perfect) this.perfects++;
      const points = cuts * (perfect ? 15 : 10);
      this.score += points;
      this.totalStrikes++;
      this.phase = 'strike';
      this.shotTime = 0;
      this.startRow = this.cutCount;
      this.startTip = this.contactY;
      this.shotCuts = cuts;
      return { grade, cuts, points };
    }

    update(seconds) {
      const events = [];
      if (!Number.isFinite(seconds) || seconds <= 0 || this.phase === 'ready') return events;
      this.time += seconds;
      if (this.phase === 'strike') {
        const previous = this.shotTime;
        this.shotTime = Math.min(readyAt, previous + seconds);
        const elapsed = this.shotTime;
        const surface = StringField.firstY;
        let tip;
        if (elapsed < impactAt) {
          tip = this.startTip + (surface - this.startTip) * (elapsed / impactAt) ** 2;
        } else {
          const penetration = Math.min(1, (elapsed - impactAt) / (recoilAt - impactAt));
          const rows = Math.min(this.shotCuts, 1 + Math.floor(penetration * this.shotCuts));
          while (this.cutCount < this.startRow + rows) {
            const row = this.cutCount++;
            events.push({ type: 'cut', row, tier: this.tier });
            if (this.cutCount === upgradeRows[this.tier]) {
              events.push({ type: 'upgrade', tier: ++this.tier });
            }
          }
          this.camera = (this.startRow + this.shotCuts * penetration) * StringField.spacing;
          tip = surface + 35 * Math.sin(penetration * Math.PI);
        }
        if (elapsed >= recoilAt) {
          if (previous < recoilAt && this.cutCount < StringField.count) {
            events.push({ type: 'bounce', tier: this.tier });
          }
          const recoil = (elapsed - recoilAt) / (readyAt - recoilAt);
          tip = surface + (this.startTip - surface) * Math.sin(recoil * Math.PI / 2);
          this.angle = 2 * Math.PI * recoil;
        }
        const half = bladeLengths[this.tier];
        this.y = tip - half;
        this.contactY = this.y + half * Math.abs(Math.cos(this.angle));

        if (elapsed >= readyAt) {
          if (this.cutCount === StringField.count) {
            this.phase = 'won';
            events.push({ type: 'finish', tier: this.tier });
          } else if (this.lives === 0) {
            this.phase = 'lost';
          } else {
            if (this.shotCuts) this.targetIndex++;
            this.phase = 'aim';
          }
        }
        seconds -= elapsed - previous;
      }
      if (this.phase === 'aim') {
        this.swing += seconds * (1.62 + this.tier * 0.30);
        this.aimPose();
      }
      return events;
    }
  };
})();
