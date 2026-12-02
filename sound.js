(() => {
  'use strict';

  // [offset, length] in seconds in the recorded sample bank.
  const cuts = [[0, 0.429], [0.474, 0.395], [0.913, 0.377]];
  const bounces = [[1.336, 0.660], [2.041, 0.660], [2.746, 0.660], [3.451, 0.900]];
  const upgrades = [[4.396, 1.006], [5.447, 1.006], [6.498, 1.006]];
  const finish = [7.549, 2.825];
  const pentatonic = [0, 2, 4, 7, 9];
  const strikeNotes = { hit: [0], perfect: [0, 7], resonance: [0, 4, 7, 12] };
  const mutedPluck = [0, 0.18];

  window.StringfallSound = class {
    constructor() {
      this.context = null;
      this.buffer = null;
      this.loading = null;
      this.active = new Set();
      this.cutNote = 0;
      this.nextCutAt = 0;
    }

    unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!this.context) this.context = new Audio({ latencyHint: 'interactive' });
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
      if (!this.loading) {
        const bytes = Uint8Array.from(atob(stringfallAudioData), char => char.charCodeAt(0));
        this.loading = this.context.decodeAudioData(bytes.buffer).then(buffer => {
          this.buffer = buffer;
        }).catch(() => { this.loading = null; });
      }
      return this.loading;
    }

    play(event, challenge = false) {
      let cue;
      let rate = 1;
      if (event.type === 'cut') {
        if (challenge) {
          if (!this.buffer || this.context.state !== 'running') return;
          const now = this.context.currentTime;
          if (now < this.nextCutAt) return;
          this.nextCutAt = now + 0.08;
        }
        const note = this.cutNote++;
        cue = cuts[Math.min(2, Math.floor(note / pentatonic.length))];
        rate = 2 ** (pentatonic[note % pentatonic.length] / 12);
      } else if (event.type === 'bounce') {
        this.cutNote = 0;
        cue = bounces[event.tier];
      } else if (event.type === 'upgrade') {
        cue = upgrades[event.tier - 1];
      } else if (event.type === 'finish') {
        cue = finish;
      }
      if (!cue || !this.buffer || this.context.state !== 'running') return;
      this.playSample(cue, rate, 0);
    }

    strike(grade, tier) {
      if (!this.buffer || this.context.state !== 'running') return;
      const now = this.context.currentTime;
      if (grade === 'miss') {
        this.playSample(mutedPluck, 0.72, now);
        this.nextCutAt = now + 0.16;
        return;
      }
      const notes = strikeNotes[grade];
      if (!notes) return;
      // Give the judgement time to ring before the rapid string cuts join it.
      const spacing = 0.075;
      this.nextCutAt = now + (notes.length - 1) * spacing + 0.12;
      notes.forEach((step, i) => {
        const rate = 2 ** ((pentatonic[tier] + step) / 12);
        this.playSample(cuts[0], rate, now + i * spacing);
      });
    }

    playSample(cue, rate, when) {
      const voice = this.context.createBufferSource();
      voice.buffer = this.buffer;
      voice.playbackRate.value = rate;
      voice.connect(this.context.destination);
      this.active.add(voice);
      voice.onended = () => {
        voice.disconnect();
        this.active.delete(voice);
      };
      voice.start(when, cue[0], cue[1]);
    }

    stop() {
      for (const voice of this.active) voice.stop();
      this.active.clear();
      this.cutNote = 0;
      this.nextCutAt = 0;
    }
  };
})();
