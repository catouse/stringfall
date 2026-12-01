(() => {
  'use strict';

  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const arrows = Array.from(document.querySelectorAll('[data-direction]'));
  const replay = document.querySelector('.replay');
  const score = document.querySelector('#score');
  const status = document.querySelector('#status');
  const sound = new StringfallSound();
  const field = new StringField();
  let motion = new StringfallMotion();
  let blades;
  let glyphs;
  let frame = 0;
  let lastTime = null;
  let lastColor = '';

  // The counter uses the reference's numeral shapes. Tint once per color change.
  const counterAtlas = document.createElement('canvas');
  const ink = counterAtlas.getContext('2d');

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('无法加载 ' + src));
      image.src = src;
    });
  }

  function drawCounter() {
    if (!motion.combo) return;
    const color = field.rowColor(motion.cutCount - 1);
    if (color !== lastColor) {
      ink.globalCompositeOperation = 'source-over';
      ink.clearRect(0, 0, counterAtlas.width, counterAtlas.height);
      ink.drawImage(glyphs, 0, 0);
      ink.globalCompositeOperation = 'source-in';
      ink.fillStyle = color;
      ink.fillRect(0, 0, counterAtlas.width, counterAtlas.height);
      lastColor = color;
    }

    const digits = String(motion.combo);
    const pulse = 1 + 0.3 * Math.max(0, 1 - motion.comboAge / 0.12);
    const left = 306 - (digits.length - 1) * 28;
    ctx.save();
    ctx.translate(360, 75);
    ctx.scale(pulse, pulse);
    ctx.drawImage(counterAtlas, 0, 0, 52, 80, left - 360, -40, 52, 80);
    for (let i = 0; i < digits.length; i++) {
      const glyph = Number(digits[i]) + 1;
      ctx.drawImage(counterAtlas, glyph * 56, 0, 56, 80, left - 308 + i * 56, -40, 56, 80);
    }
    ctx.restore();
  }

  function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 720, 1280);
    field.draw(ctx, motion);
    const blade = blades[motion.tier];
    ctx.save();
    ctx.translate(motion.x, motion.y);
    ctx.rotate(motion.angle);
    ctx.drawImage(blade, -blade.width / 2, -blade.height / 2);
    ctx.restore();
    drawCounter();
    if (score.value !== String(motion.combo)) score.value = motion.combo;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * density));
    const height = Math.max(1, Math.round(rect.height * density));
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / 720, 0, 0, height / 1280, 0, 0);
    if (blades) draw();
  }

  function showReplay() {
    const hadFocus = arrows.includes(document.activeElement);
    for (const button of arrows) button.hidden = true;
    replay.hidden = false;
    if (hadFocus) replay.focus({ preventScroll: true });
    status.textContent = '所有弦已切断，可以再玩一次。';
  }

  function tick(now) {
    frame = 0;
    const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.075);
    lastTime = now;
    if (dt > 0) {
      for (const event of motion.update(dt)) {
        sound.play(event);
        if (event.type === 'finish') showReplay();
      }
    }
    draw();
    if (!motion.ended && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function startFrames() {
    if (!frame && blades && !document.hidden && !motion.ended) {
      lastTime = null;
      frame = requestAnimationFrame(tick);
    }
  }

  const pressTimers = new Map();
  function assist(button) {
    sound.unlock();
    if (!blades || !motion.boost(Number(button.dataset.direction))) return;
    button.classList.add('pressed');
    clearTimeout(pressTimers.get(button));
    pressTimers.set(button, setTimeout(() => button.classList.remove('pressed'), 150));
    status.textContent = button.getAttribute('aria-label');
  }

  for (const button of arrows) {
    button.addEventListener('click', () => assist(button));
  }
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (!event.repeat && replay.hidden) {
      const button = arrows[event.key === 'ArrowUp' ? 0 : 1];
      if (arrows.includes(document.activeElement)) button.focus({ preventScroll: true });
      assist(button);
    }
  });
  canvas.addEventListener('pointerdown', () => sound.unlock());

  replay.addEventListener('click', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    sound.stop();
    sound.unlock();
    motion = new StringfallMotion();
    field.reset();
    replay.hidden = true;
    for (const button of arrows) button.hidden = false;
    arrows[0].focus({ preventScroll: true });
    status.textContent = '新一局开始。';
    draw();
    startFrames();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      sound.stop();
    } else {
      startFrames();
    }
  });
  new ResizeObserver(resize).observe(canvas);

  const paths = ['silver', 'gold', 'amber', 'rose'].map(tier => 'assets/blade-' + tier + '.png');
  Promise.all([...paths, 'assets/counter.png'].map(loadImage)).then(images => {
    glyphs = images.pop();
    counterAtlas.width = glyphs.width;
    counterAtlas.height = glyphs.height;
    blades = images;
    resize();
    startFrames();
  }).catch(error => {
    status.classList.remove('visually-hidden');
    status.textContent = error.message + '，请刷新后重试。';
  });
})();
