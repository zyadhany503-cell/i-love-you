(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var canvas = document.getElementById('hearts-canvas');
  var ctx = canvas ? canvas.getContext('2d') : null;
  var phrasesLayer = document.getElementById('phrases-layer');
  var heroHeart = document.getElementById('hero-heart');
  var btnBurst = document.getElementById('btn-burst');
  var btnIntensity = document.getElementById('btn-intensity');
  var intensityLabel = document.getElementById('intensity-label');
  var btnReplay = document.getElementById('btn-replay');

  if (!stage || !canvas || !ctx || !phrasesLayer || !heroHeart) {
    return;
  }

  var reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var prefersReducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  var state = {
    width: window.innerWidth || 390,
    height: window.innerHeight || 844,
    dpr: 1,
    isMobile: false,
    intense: false,
    activePhrases: 0,
    spawnTimerId: null,
    lastFrameTime: 0,
    rafId: null,
    heroPopTimer: null,
    ambientHearts: [],
    sparkles: [],
    burstParticles: [],
    maxBurstParticles: 180,
    lastBandIndex: -1
  };

  var HEART_COLORS = [
    '#ff2a5f',
    '#ff477e',
    '#ff6b9d',
    '#ff8fb8',
    '#ffb3cf',
    '#ff5c8a',
    '#e0115f',
    '#ffd6a5'
  ];

  var PHRASE_TEXTS = [
    'I love you',
    'I love you ♥',
    'I love you',
    'I love you ♡',
    'I love you ♥♥',
    'I love you'
  ];

  var PHRASE_STYLES = [
    'love-phrase--script',
    'love-phrase--serif',
    'love-phrase--glow',
    'love-phrase--pill',
    'love-phrase--script',
    'love-phrase--serif'
  ];

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function updateViewportSize() {
    var rect = stage.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width || window.innerWidth || 390));
    var h = Math.max(1, Math.round(rect.height || window.innerHeight || 844));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.width = w;
    state.height = h;
    state.dpr = dpr;
    state.isMobile = w < 640;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function targetAmbientCount() {
    if (prefersReducedMotion) {
      return state.isMobile ? 28 : 44;
    }
    var base = state.isMobile ? 76 : 128;
    return state.intense ? Math.round(base * 1.48) : base;
  }

  function targetSparkleCount() {
    if (prefersReducedMotion) return 14;
    var base = state.isMobile ? 28 : 42;
    return state.intense ? Math.round(base * 1.4) : base;
  }

  function maxActivePhrases() {
    if (prefersReducedMotion) return 14;
    var base = state.isMobile ? 42 : 68;
    return state.intense ? Math.round(base * 1.25) : base;
  }

  function spawnIntervalMs() {
    if (prefersReducedMotion) return 900;
    return state.intense ? 120 : 255;
  }

  function createAmbientHeart(randomY) {
    var roll = Math.random();
    var kind = roll < 0.62 ? 'filled' : roll < 0.82 ? 'bokeh' : 'outline';
    var size;
    var alpha;
    var speedY;

    if (kind === 'bokeh') {
      size = rand(18, state.isMobile ? 34 : 46);
      alpha = rand(0.11, 0.25);
      speedY = rand(16, 36);
    } else if (kind === 'outline') {
      size = rand(9, state.isMobile ? 19 : 24);
      alpha = rand(0.32, 0.68);
      speedY = rand(34, 72);
    } else {
      size = rand(6, state.isMobile ? 18 : 23);
      alpha = rand(0.45, 0.92);
      speedY = rand(38, 92);
    }

    return {
      x: rand(-10, state.width + 10),
      y: randomY ? rand(-20, state.height + 20) : state.height + size + rand(8, 70),
      size: size,
      kind: kind,
      color: pick(HEART_COLORS),
      alpha: alpha,
      speedY: speedY,
      swayAmp: rand(10, 34),
      swayFreq: rand(0.8, 2.2),
      phase: rand(0, Math.PI * 2),
      rotation: rand(-0.42, 0.42),
      rotSpeed: rand(-0.5, 0.5)
    };
  }

  function createSparkle() {
    return {
      x: rand(0, state.width),
      y: rand(0, state.height),
      size: rand(2.2, 6.4),
      phase: rand(0, Math.PI * 2),
      speed: rand(1.1, 3.0),
      color: Math.random() < 0.65 ? '#ffe8f0' : '#ffd6a5'
    };
  }

  function syncAmbientPools(initial) {
    var desiredHearts = targetAmbientCount();
    while (state.ambientHearts.length < desiredHearts) {
      state.ambientHearts.push(createAmbientHeart(initial || Math.random() < 0.65));
    }
    if (state.ambientHearts.length > desiredHearts) {
      state.ambientHearts.length = desiredHearts;
    }

    var desiredSparkles = targetSparkleCount();
    while (state.sparkles.length < desiredSparkles) {
      state.sparkles.push(createSparkle());
    }
    if (state.sparkles.length > desiredSparkles) {
      state.sparkles.length = desiredSparkles;
    }
  }

  function drawHeartPath(c, size) {
    var s = size * 0.5;
    c.beginPath();
    c.moveTo(0, s * 0.72);
    c.bezierCurveTo(-s * 1.15, s * 0.08, -s * 1.18, -s * 0.92, -s * 0.48, -s * 0.92);
    c.bezierCurveTo(-s * 0.14, -s * 0.92, 0, -s * 0.62, 0, -s * 0.45);
    c.bezierCurveTo(0, -s * 0.62, s * 0.14, -s * 0.92, s * 0.48, -s * 0.92);
    c.bezierCurveTo(s * 1.18, -s * 0.92, s * 1.15, s * 0.08, 0, s * 0.72);
    c.closePath();
  }

  function drawHeart(heart, elapsed, scaleBoost) {
    var sway = Math.sin(elapsed * heart.swayFreq + heart.phase) * heart.swayAmp;
    var drawX = heart.x + sway;
    var drawY = heart.y;

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(heart.rotation + Math.sin(elapsed * heart.swayFreq * 0.8 + heart.phase) * 0.12);
    ctx.globalAlpha = clamp(heart.alpha, 0, 1);

    drawHeartPath(ctx, heart.size * (scaleBoost || 1));

    if (heart.kind === 'outline') {
      ctx.strokeStyle = heart.color;
      ctx.lineWidth = Math.max(1.2, heart.size * 0.11);
      ctx.stroke();
    } else if (heart.kind === 'bokeh') {
      ctx.fillStyle = heart.color;
      ctx.shadowColor = heart.color;
      ctx.shadowBlur = heart.size * 0.55;
      ctx.fill();
    } else {
      ctx.fillStyle = heart.color;
      ctx.fill();
      // Subtle specular glint on larger filled hearts
      if (heart.size >= 11) {
        ctx.globalAlpha = clamp(heart.alpha * 0.42, 0, 1);
        ctx.fillStyle = '#fff3f8';
        ctx.beginPath();
        ctx.ellipse(
          -heart.size * 0.19,
          -heart.size * 0.19,
          heart.size * 0.11,
          heart.size * 0.065,
          -0.6,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawSparkle(sp, elapsed) {
    var twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(elapsed * sp.speed + sp.phase));
    var r = sp.size * (0.65 + 0.45 * twinkle);

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.globalAlpha = twinkle * 0.75;
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function spawnHeartBurst(x, y, count, options) {
    var opts = options || {};
    var minSpeed = opts.minSpeed || 95;
    var maxSpeed = opts.maxSpeed || 295;
    var upwardBias = opts.upwardBias !== undefined ? opts.upwardBias : 85;
    var sizeMin = opts.sizeMin || 8;
    var sizeMax = opts.sizeMax || 22;

    for (var i = 0; i < count; i++) {
      if (state.burstParticles.length >= state.maxBurstParticles) {
        state.burstParticles.shift();
      }
      var angle = opts.fountain
        ? rand(-Math.PI * 0.88, -Math.PI * 0.12)
        : rand(0, Math.PI * 2);
      var speed = rand(minSpeed, maxSpeed);

      state.burstParticles.push({
        x: x + rand(-10, 10),
        y: y + rand(-10, 10),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - upwardBias * rand(0.2, 1),
        gravity: opts.gravity || 165,
        drag: 0.985,
        size: rand(sizeMin, sizeMax),
        color: pick(HEART_COLORS),
        kind: Math.random() < 0.78 ? 'filled' : 'outline',
        rotation: rand(-0.6, 0.6),
        rotSpeed: rand(-3.0, 3.0),
        life: 0,
        maxLife: rand(1.05, 2.25)
      });
    }
  }

  function getHeroCenter() {
    var rect = heroHeart.getBoundingClientRect();
    var stageRect = stage.getBoundingClientRect();
    return {
      x: rect.left - stageRect.left + rect.width * 0.5,
      y: rect.top - stageRect.top + rect.height * 0.48,
      radius: Math.max(rect.width, rect.height) * 0.46
    };
  }

  function pickAmbientPhrasePosition() {
    var w = state.width;
    var h = state.height;
    var hero = getHeroCenter();
    var edgePadX = Math.max(58, w * 0.13);
    var safeMaxY = Math.max(120, h - 108);

    // Cycle across 4 horizontal bands so "I love you" fills the whole screen evenly
    var band = Math.floor(Math.random() * 4);
    if (band === state.lastBandIndex) {
      band = (band + 1 + Math.floor(Math.random() * 3)) % 4;
    }
    state.lastBandIndex = band;

    var x;
    var y;
    var attempt = 0;

    do {
      if (band === 0) {
        x = rand(edgePadX, Math.max(edgePadX + 10, w * 0.36));
        y = rand(h * 0.14, safeMaxY);
      } else if (band === 1) {
        x = rand(Math.min(w - edgePadX - 10, w * 0.64), w - edgePadX);
        y = rand(h * 0.14, safeMaxY);
      } else if (band === 2) {
        x = rand(edgePadX, w - edgePadX);
        y = rand(h * 0.1, Math.max(h * 0.18, hero.y - hero.radius * 0.85));
      } else {
        x = rand(edgePadX, w - edgePadX);
        y = rand(Math.min(safeMaxY - 12, hero.y + hero.radius * 0.72), safeMaxY);
      }
      attempt++;
    } while (
      attempt < 6 &&
      Math.hypot(x - hero.x, y - hero.y) < hero.radius * 0.88
    );

    return {
      x: clamp(x, edgePadX, Math.max(edgePadX, w - edgePadX)),
      y: clamp(y, 48, safeMaxY)
    };
  }

  function spawnPhrase(opts) {
    if (state.activePhrases >= maxActivePhrases()) {
      return;
    }

    var options = opts || {};
    var isBurst = Boolean(options.burst);
    var el = document.createElement('span');
    var styleClass = pick(PHRASE_STYLES);
    el.className = 'love-phrase ' + styleClass + (isBurst ? ' love-phrase--burst' : '');
    el.textContent = options.text || pick(PHRASE_TEXTS);

    var pos = options.x !== undefined && options.y !== undefined
      ? { x: options.x, y: options.y }
      : pickAmbientPhrasePosition();

    var fontSize;
    if (styleClass === 'love-phrase--pill') {
      fontSize = state.isMobile ? rand(11, 14.5) : rand(12, 16);
    } else if (styleClass === 'love-phrase--serif') {
      fontSize = state.isMobile ? rand(13, 19) : rand(15, 24);
    } else {
      fontSize = state.isMobile ? rand(18, 30) : rand(22, 36);
    }

    el.style.fontSize = fontSize.toFixed(1) + 'px';
    el.style.setProperty('--start-x', pos.x.toFixed(1) + 'px');
    el.style.setProperty('--start-y', pos.y.toFixed(1) + 'px');
    el.style.setProperty('--rot-start', rand(-12, 12).toFixed(1) + 'deg');
    el.style.setProperty('--rot-end', rand(-10, 10).toFixed(1) + 'deg');
    el.style.setProperty('--peak-scale', rand(0.92, 1.12).toFixed(2));
    el.style.setProperty('--peak-opacity', rand(0.68, 0.96).toFixed(2));

    var durationSec;
    if (isBurst) {
      durationSec = rand(1.9, 2.7);
      var angle = options.angle !== undefined ? options.angle : rand(0, Math.PI * 2);
      var dist = options.dist !== undefined ? options.dist : rand(65, state.isMobile ? 130 : 185);
      el.style.setProperty('--bx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      el.style.setProperty('--by', (Math.sin(angle) * dist - rand(15, 55)).toFixed(1) + 'px');
    } else {
      durationSec = state.intense ? rand(4.2, 6.4) : rand(5.2, 8.2);
      el.style.setProperty('--drift-x', rand(-34, 34).toFixed(1) + 'px');
      el.style.setProperty('--rise-y', rand(state.height * 0.22, state.height * 0.44).toFixed(1) + 'px');
    }

    el.style.setProperty('--dur', durationSec.toFixed(2) + 's');

    state.activePhrases++;
    phrasesLayer.appendChild(el);

    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      state.activePhrases = Math.max(0, state.activePhrases - 1);
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    }

    el.addEventListener('animationend', cleanup, { once: true });
    window.setTimeout(cleanup, Math.ceil(durationSec * 1000) + 450);
  }

  function triggerOpeningCelebration() {
    var hero = getHeroCenter();
    spawnHeartBurst(hero.x, hero.y, state.isMobile ? 28 : 42, {
      minSpeed: 100,
      maxSpeed: state.isMobile ? 260 : 340,
      upwardBias: 95,
      sizeMin: 9,
      sizeMax: 24
    });

    var initialCount = state.isMobile ? 11 : 16;
    for (var i = 0; i < initialCount; i++) {
      (function (idx) {
        window.setTimeout(function () {
          if (!document.hidden) {
            spawnPhrase();
          }
        }, idx * 75);
      })(i);
    }
  }

  function popHeroHeart() {
    heroHeart.classList.remove('is-blooming', 'is-popping');
    void heroHeart.offsetWidth;
    heroHeart.classList.add('is-popping');

    if (state.heroPopTimer) {
      window.clearTimeout(state.heroPopTimer);
    }
    state.heroPopTimer = window.setTimeout(function () {
      heroHeart.classList.remove('is-popping');
    }, 560);

    var hero = getHeroCenter();
    spawnHeartBurst(hero.x, hero.y, state.isMobile ? 30 : 40, {
      minSpeed: 120,
      maxSpeed: state.isMobile ? 290 : 380,
      upwardBias: 110,
      sizeMin: 10,
      sizeMax: 26
    });

    var phraseCount = 6;
    for (var i = 0; i < phraseCount; i++) {
      var angle = (Math.PI * 2 * i) / phraseCount + rand(-0.22, 0.22);
      spawnPhrase({
        burst: true,
        x: hero.x,
        y: hero.y,
        angle: angle,
        dist: rand(state.isMobile ? 78 : 110, state.isMobile ? 138 : 210),
        text: i % 2 === 0 ? 'I love you ♥' : 'I love you'
      });
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate([14, 26, 14]);
      } catch (_err) {
        // Ignore vibration restrictions on unsupported devices
      }
    }
  }

  function triggerLoveShower() {
    var waves = 3;
    for (var w = 0; w < waves; w++) {
      (function (waveIndex) {
        window.setTimeout(function () {
          var spots = 3;
          for (var s = 0; s < spots; s++) {
            var sx = state.width * ((s + 0.5) / spots) + rand(-30, 30);
            spawnHeartBurst(sx, state.height - 64, state.isMobile ? 10 : 14, {
              fountain: true,
              minSpeed: state.height * 0.48,
              maxSpeed: state.height * 0.88,
              upwardBias: 120,
              gravity: 240,
              sizeMin: 9,
              sizeMax: 24
            });
          }

          var burstPhrases = waveIndex === 0 ? 5 : 4;
          for (var p = 0; p < burstPhrases; p++) {
            spawnPhrase({
              burst: true,
              x: rand(state.width * 0.16, state.width * 0.84),
              y: state.height * rand(0.68, 0.86),
              angle: rand(-Math.PI * 0.82, -Math.PI * 0.18),
              dist: rand(90, state.isMobile ? 170 : 250)
            });
          }
        }, waveIndex * 240);
      })(w);
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate(18);
      } catch (_err) {
        // Ignore vibration restrictions
      }
    }
  }

  function toggleIntensity() {
    state.intense = !state.intense;
    btnIntensity.setAttribute('aria-pressed', state.intense ? 'true' : 'false');
    if (intensityLabel) {
      intensityLabel.textContent = state.intense ? 'Max Love ON' : 'More Love';
    }
    syncAmbientPools(false);
    restartPhraseSpawner();

    if (state.intense) {
      var hero = getHeroCenter();
      spawnHeartBurst(hero.x, hero.y, 26, { minSpeed: 100, maxSpeed: 300, upwardBias: 100 });
      for (var i = 0; i < 6; i++) {
        spawnPhrase();
      }
    }
  }

  function replayIntro() {
    heroHeart.classList.remove('is-blooming', 'is-popping');
    void heroHeart.offsetWidth;
    heroHeart.classList.add('is-blooming');
    triggerOpeningCelebration();
  }

  function startPhraseSpawner() {
    if (state.spawnTimerId !== null) {
      window.clearInterval(state.spawnTimerId);
    }
    state.spawnTimerId = window.setInterval(function () {
      if (!document.hidden) {
        spawnPhrase();
      }
    }, spawnIntervalMs());
  }

  function stopPhraseSpawner() {
    if (state.spawnTimerId !== null) {
      window.clearInterval(state.spawnTimerId);
      state.spawnTimerId = null;
    }
  }

  function restartPhraseSpawner() {
    stopPhraseSpawner();
    startPhraseSpawner();
  }

  function animate(now) {
    if (!state.lastFrameTime) {
      state.lastFrameTime = now;
    }
    var dt = Math.min((now - state.lastFrameTime) / 1000, 0.05);
    state.lastFrameTime = now;
    var elapsed = now / 1000;
    var speedMult = prefersReducedMotion ? 0.35 : state.intense ? 1.48 : 1;

    ctx.clearRect(0, 0, state.width, state.height);

    // Subtle twinkling sparkles
    for (var s = 0; s < state.sparkles.length; s++) {
      drawSparkle(state.sparkles[s], elapsed);
    }

    // Continuous rising hearts
    for (var i = 0; i < state.ambientHearts.length; i++) {
      var h = state.ambientHearts[i];
      h.y -= h.speedY * speedMult * dt;
      h.rotation += h.rotSpeed * dt * 0.35;

      if (h.y < -h.size * 2 - 16) {
        state.ambientHearts[i] = createAmbientHeart(false);
      } else {
        drawHeart(h, elapsed, 1);
      }
    }

    // Radial burst hearts from taps & celebrations
    for (var j = state.burstParticles.length - 1; j >= 0; j--) {
      var p = state.burstParticles[j];
      p.life += dt;
      if (p.life >= p.maxLife) {
        state.burstParticles.splice(j, 1);
        continue;
      }

      var progress = p.life / p.maxLife;
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotSpeed * dt;

      var fadeAlpha = progress < 0.12 ? progress / 0.12 : 1 - (progress - 0.12) / 0.88;
      var scale = progress < 0.15 ? 0.5 + (progress / 0.15) * 0.65 : 1.15 - progress * 0.35;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = clamp(fadeAlpha, 0, 1);
      drawHeartPath(ctx, p.size * scale);
      if (p.kind === 'outline') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.4, p.size * 0.12);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.restore();
    }

    state.rafId = window.requestAnimationFrame(animate);
  }

  // Event listeners
  heroHeart.addEventListener('click', function (ev) {
    ev.stopPropagation();
    popHeroHeart();
  });

  stage.addEventListener('pointerdown', function (ev) {
    var target = ev.target;
    if (target && target.closest && (target.closest('.dock') || target.closest('#hero-heart'))) {
      return;
    }

    var rect = stage.getBoundingClientRect();
    var x = ev.clientX - rect.left;
    var y = ev.clientY - rect.top;

    spawnHeartBurst(x, y, state.isMobile ? 14 : 18, {
      minSpeed: 85,
      maxSpeed: 235,
      upwardBias: 95,
      sizeMin: 8,
      sizeMax: 20
    });

    var phraseBurstCount = 3;
    for (var i = 0; i < phraseBurstCount; i++) {
      spawnPhrase({
        burst: true,
        x: x,
        y: y,
        angle: -Math.PI * 0.5 + rand(-1.05, 1.05),
        dist: rand(52, state.isMobile ? 115 : 155)
      });
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (_err) {
        // Ignore vibration restrictions
      }
    }
  });

  if (btnBurst) {
    btnBurst.addEventListener('click', function (ev) {
      ev.stopPropagation();
      triggerLoveShower();
    });
  }

  if (btnIntensity) {
    btnIntensity.addEventListener('click', function (ev) {
      ev.stopPropagation();
      toggleIntensity();
    });
  }

  if (btnReplay) {
    btnReplay.addEventListener('click', function (ev) {
      ev.stopPropagation();
      replayIntro();
    });
  }

  var resizeTimer = null;
  function handleResize() {
    if (resizeTimer) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(function () {
      updateViewportSize();
      syncAmbientPools(false);
    }, 90);
  }

  window.addEventListener('resize', handleResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleResize);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopPhraseSpawner();
      if (state.rafId !== null) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = null;
      }
    } else {
      state.lastFrameTime = 0;
      startPhraseSpawner();
      if (state.rafId === null) {
        state.rafId = window.requestAnimationFrame(animate);
      }
    }
  });

  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', function (ev) {
      prefersReducedMotion = Boolean(ev.matches);
      syncAmbientPools(false);
      restartPhraseSpawner();
    });
  }

  // Boot immediately
  updateViewportSize();
  syncAmbientPools(true);
  triggerOpeningCelebration();
  startPhraseSpawner();
  state.rafId = window.requestAnimationFrame(animate);
})();
