(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const canvas = document.querySelector('canvas');
  const action = byId('action');
  const actionLabel = byId('action-label');
  const pause = byId('pause');
  const audio = byId('audio');
  const announcement = byId('announcement');
  const overlay = byId('overlay');
  const overlayTitle = byId('overlay-title');
  const overlayCopy = byId('overlay-copy');
  const overlayAction = byId('overlay-action');
  const score = byId('score');
  const best = byId('best');
  const lives = byId('lives');
  const depth = byId('depth');
  const cutCount = byId('cut-count');
  const bladeName = byId('blade-name');
  const tierNumber = byId('tier-number');
  const bars = document.querySelectorAll('.tier-bars i');
  const boardState = byId('board-state');
  const charge = byId('charge');
  const chargeLights = charge.querySelectorAll('i');
  const names = ['银刃', '金刃', '琥珀刃', '玫瑰刃'];
  const sound = new StringfallSound();
  let run = new StringfallRun();
  let arena;
  let lastStrike = null;
  let soundOn = true;
  let paused = false;
  let frame = 0;
  let lastFrame = null;
  let finishAt = 0;
  let activeSince = 0;
  let playedMs = 0;
  let resultCopy = '';
  const recordKey = 'stringfall.challenge.best.v1';
  let bestScore = 0;
  let bestSeconds = Infinity;

  function readBest() {
    try {
      const saved = JSON.parse(localStorage.getItem(recordKey));
      if (Number.isSafeInteger(saved?.score)) bestScore = Math.max(bestScore, saved.score);
      if (Number.isFinite(saved?.seconds) && saved.seconds > 0) bestSeconds = Math.min(bestSeconds, saved.seconds);
    } catch { /* Keep the in-session record when storage is unavailable. */ }
  }

  function showBest() {
    best.hidden = bestScore === 0;
    best.textContent = '最高 ' + bestScore + (Number.isFinite(bestSeconds) ? ' · 最快 ' + bestSeconds.toFixed(1) + ' 秒' : '');
  }

  function recordResult() {
    readBest();
    const high = run.score > bestScore;
    bestScore = Math.max(bestScore, run.score);
    const lines = ['切断 ' + run.cutCount + ' 根弦 · 得分 ' + run.score + (high ? '（新高）' : ''),
      run.totalStrikes + ' 次出剑，' + run.perfects + ' 次击中白心'];
    if (run.phase === 'won') {
      const seconds = Math.round((playedMs + performance.now() - activeSince) / 100) / 10;
      lines.push('用时 ' + seconds.toFixed(1) + ' 秒' + (seconds < bestSeconds ? ' · 最快通关' : ''));
      bestSeconds = Math.min(seconds, bestSeconds);
    }
    resultCopy = lines.join('\n');
    try {
      localStorage.setItem(recordKey, JSON.stringify({ score: bestScore, seconds: Number.isFinite(bestSeconds) ? bestSeconds : null }));
    } catch { /* The current tab still keeps both records. */ }
    showBest();
  }

  function updateStats() {
    score.value = String(run.score).padStart(5, '0');
    lives.setAttribute('aria-label', '剩余 ' + run.lives + ' 次机会');
    Array.from(lives.children).forEach((heart, i) => heart.classList.toggle('spent', i >= run.lives));
    depth.value = run.cutCount;
    cutCount.textContent = run.cutCount;
    bladeName.textContent = names[run.tier];
    tierNumber.textContent = '0' + (run.tier + 1) + ' / 04';
    bars.forEach((bar, i) => bar.classList.toggle('on', i <= run.tier));
  }

  function updateControls() {
    const active = run.phase === 'aim' || run.phase === 'strike';
    charge.hidden = !active || paused;
    boardState.hidden = !charge.hidden;
    const resonating = run.phase === 'strike' && lastStrike?.grade === 'resonance';
    const filled = resonating ? 3 : run.perfectStreak % 3;
    chargeLights.forEach((light, i) => light.classList.toggle('lit', i < filled));
    charge.setAttribute('aria-label', '共鸣蓄力 ' + filled + ' / 3');
    pause.disabled = !active || paused;
    action.disabled = paused || (!active && run.phase !== 'ready');
    actionLabel.textContent = paused ? '已暂停' : {
      ready: '开始挑战', aim: '出剑', strike: '落剑中', lost: '本局结束', won: '已通关',
    }[run.phase];
    action.setAttribute('aria-disabled', String(action.disabled || run.phase === 'strike'));
    boardState.textContent = paused ? '已暂停' : {
      ready: '待发', aim: '瞄准中', strike: '落剑中', lost: '已结束', won: '已通关',
    }[run.phase];
  }

  function showOverlay(title, copy, label) {
    overlayTitle.textContent = title;
    overlayCopy.textContent = copy;
    overlayCopy.hidden = !copy;
    overlayAction.textContent = label;
    overlay.hidden = false;
    announcement.textContent = title + '。' + copy;
    if (document.hasFocus()) overlayAction.focus({ preventScroll: true });
  }

  function endRun() {
    showOverlay(run.phase === 'won' ? '弦阵已破' : '剑势已尽', resultCopy, '再来一局');
  }

  function tick(now) {
    frame = 0;
    if (paused || document.hidden) return;
    const dt = lastFrame === null ? 0 : Math.min(0.075, (now - lastFrame) / 1000);
    lastFrame = now;
    const before = run.phase;
    const events = run.update(dt);
    for (const event of events) {
      if (soundOn) sound.play(event, true);
      if (event.type === 'upgrade') announcement.textContent = '剑身升级为' + names[event.tier];
    }
    if (events.length) updateStats();
    if (before !== run.phase) {
      updateControls();
      if (run.phase === 'won' || run.phase === 'lost') recordResult();
      if (run.phase === 'won') finishAt = run.time + 1.65;
    }
    arena.draw(run, lastStrike);
    if (run.phase === 'lost' || (run.phase === 'won' && run.time >= finishAt)) {
      endRun();
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  function startFrames() {
    lastFrame = null;
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function startRun() {
    if (soundOn) sound.unlock();
    if (run.phase !== 'ready') {
      sound.stop();
      run = new StringfallRun();
      arena.reset();
    }
    lastStrike = null;
    activeSince = performance.now();
    playedMs = 0;
    overlay.hidden = true;
    run.start();
    updateStats();
    updateControls();
    announcement.textContent = '挑战开始。剑尖移入亮区时出剑。';
    action.focus({ preventScroll: true });
    arena.draw(run, lastStrike);
    startFrames();
  }

  function act() {
    if (!arena || paused || !overlay.hidden) return;
    if (run.phase === 'ready') {
      startRun();
      return;
    }
    const result = run.strike();
    if (!result) return;
    lastStrike = { ...result, time: run.time };
    if (soundOn) sound.strike(result.grade, run.tier);
    updateStats();
    updateControls();
    announcement.textContent = result.grade === 'miss'
      ? '落空，剩余 ' + run.lives + ' 次机会。'
      : { hit: '命中', perfect: '正中', resonance: '共鸣' }[result.grade] + '，切断 ' + result.cuts + ' 根弦。';
  }

  function pauseRun() {
    if (paused || (run.phase !== 'aim' && run.phase !== 'strike')) return;
    paused = true;
    playedMs += performance.now() - activeSince;
    cancelAnimationFrame(frame);
    frame = 0;
    sound.stop();
    updateControls();
    showOverlay('已暂停', '', '继续游戏');
  }

  function resume() {
    paused = false;
    activeSince = performance.now();
    if (soundOn) sound.unlock();
    overlay.hidden = true;
    updateControls();
    action.focus({ preventScroll: true });
    announcement.textContent = '继续挑战。';
    startFrames();
  }

  action.addEventListener('click', act);
  canvas.addEventListener('click', act);
  pause.addEventListener('click', pauseRun);
  overlayAction.addEventListener('click', () => paused ? resume() : startRun());
  audio.addEventListener('click', () => {
    soundOn = !soundOn;
    audio.setAttribute('aria-pressed', String(soundOn));
    if (soundOn) sound.unlock();
    else sound.stop();
  });

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      if (event.repeat) return;
      if (paused) resume();
      else pauseRun();
      return;
    }
    // Keep Space's native action on other focused controls, including the replay button.
    if (event.code !== 'Space' || (event.target.closest('button, a, summary') && event.target !== action)) return;
    event.preventDefault();
    if (!event.repeat) act();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseRun();
      sound.stop();
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (run.phase === 'won' && overlay.hidden) {
      startFrames();
    }
  });

  function loadBlade(color) {
    const image = new Image();
    image.src = 'assets/blade-' + color + '.png';
    return image.decode().then(() => image);
  }

  readBest();
  showBest();
  Promise.all(['silver', 'gold', 'amber', 'rose'].map(loadBlade)).then(blades => {
    arena = new StringfallArena(canvas, blades);
    const resize = () => {
      arena.resize();
      arena.draw(run, lastStrike);
    };
    resize();
    new ResizeObserver(resize).observe(canvas);
    updateControls();
  }).catch(() => {
    actionLabel.textContent = '剑身载入失败';
    byId('instructions').textContent = '无法载入剑身图片，请刷新页面重试。';
  });
})();
