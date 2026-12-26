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
    maxBurstParticles: 90,
    lastBandIndex: -1
  };

  var HEART_COLORS = [
    '#ff2a5f',
    '#ff477e',
    '#ff6b9d',
    '#ff8fb8',
    '#ffb3cf',
    '#e0115f',
    '#ffd6a5'
  ];

  var PHRASE_ACCENTS = [
    '',
    ' ♥',
    ' ♡',
    ' ✦',
    ' ♥♥'
  ];

  var PHRASE_STYLES = [
    'love-phrase--script',
    'love-phrase--serif',
    'love-phrase--glow',
    'love-phrase--pill',
    'love-phrase--script',
    'love-phrase--glow'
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
    var isMobile = w < 640;
    var rawDpr = window.devicePixelRatio || 1;
    var dpr = isMobile ? Math.min(rawDpr, 1.5) : Math.min(rawDpr, 2);

    state.width = w;
    state.height = h;
    state.dpr = dpr;
    state.isMobile = isMobile;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function targetAmbientCount() {
    if (prefersReducedMotion) {
      return state.isMobile ? 16 : 24;
    }
    var base = state.isMobile ? 32 : 54;
    return state.intense ? Math.round(base * 1.35) : base;
  }

  function targetSparkleCount() {
    if (prefersReducedMotion) return 8;
    var base = state.isMobile ? 14 : 22;
    return state.intense ? Math.round(base * 1.25) : base;
  }

  function maxActivePhrases() {
    if (prefersReducedMotion) return 10;
    var base = state.isMobile ? 20 : 32;
    return state.intense ? Math.round(base * 1.25) : base;
  }

  function spawnIntervalMs() {
    if (prefersReducedMotion) return 1200;
    return state.intense ? 230 : 430;
  }

  function createAmbientHeart(randomY) {
    var roll = Math.random();
    var kind = roll < 0.62 ? 'filled' : roll < 0.82 ? 'bokeh' : 'outline';
    var size;
    var alpha;
    var speedY;

    if (kind === 'bokeh') {
      size = rand(18, state.isMobile ? 32 : 42);
      alpha = rand(0.11, 0.22);
      speedY = rand(14, 28);
    } else if (kind === 'outline') {
      size = rand(9, state.isMobile ? 18 : 22);
      alpha = rand(0.32, 0.62);
      speedY = rand(24, 48);
    } else {
      size = rand(6, state.isMobile ? 17 : 21);
      alpha = rand(0.45, 0.88);
      speedY = rand(26, 58);
    }

    return {
      x: rand(-10, state.width + 10),
      y: randomY ? rand(-20, state.height + 20) : state.height + size + rand(8, 60),
      size: size,
      kind: kind,
      color: pick(HEART_COLORS),
      alpha: alpha,
      speedY: speedY,
      swayAmp: rand(8, 26),
      swayFreq: rand(0.7, 1.8),
      phase: rand(0, Math.PI * 2),
      rotation: rand(-0.38, 0.38),
      rotSpeed: rand(-0.4, 0.4)
    };
  }

  function createSparkle() {
    return {
      x: rand(0, state.width),
      y: rand(0, state.height),
      size: rand(2.2, 5.8),
      phase: rand(0, Math.PI * 2),
      speed: rand(0.9, 2.2),
      color: Math.random() < 0.55 ? '#ffe8f0' : '#ffe0b5'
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
    ctx.rotate(heart.rotation + Math.sin(elapsed * heart.swayFreq * 0.8 + heart.phase) * 0.1);
    ctx.globalAlpha = clamp(heart.alpha, 0, 1);

    drawHeartPath(ctx, heart.size * (scaleBoost || 1));

    if (heart.kind === 'outline') {
      ctx.strokeStyle = heart.color;
      ctx.lineWidth = Math.max(1.2, heart.size * 0.11);
      ctx.stroke();
    } else if (heart.kind === 'bokeh') {
      // Soft translucent fill with zero shadowBlur for smooth mobile GPU performance
      ctx.fillStyle = heart.color;
      ctx.fill();
    } else {
      ctx.fillStyle = heart.color;
      ctx.fill();
      if (heart.size >= 12) {
        ctx.globalAlpha = clamp(heart.alpha * 0.4, 0, 1);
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
    var r = sp.size * (0.65 + 0.4 * twinkle);

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.globalAlpha = twinkle * 0.72;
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
    var minSpeed = opts.minSpeed || 85;
    var maxSpeed = opts.maxSpeed || 245;
    var upwardBias = opts.upwardBias !== undefined ? opts.upwardBias : 75;
    var sizeMin = opts.sizeMin || 8;
    var sizeMax = opts.sizeMax || 20;

    for (var i = 0; i < count; i++) {
      if (state.burstParticles.length >= state.maxBurstParticles) {
        state.burstParticles.shift();
      }
      var angle = opts.fountain
        ? rand(-Math.PI * 0.86, -Math.PI * 0.14)
        : rand(0, Math.PI * 2);
      var speed = rand(minSpeed, maxSpeed);

      state.burstParticles.push({
        x: x + rand(-8, 8),
        y: y + rand(-8, 8),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - upwardBias * rand(0.2, 1),
        gravity: opts.gravity || 155,
        drag: 0.984,
        size: rand(sizeMin, sizeMax),
        color: pick(HEART_COLORS),
        kind: Math.random() < 0.78 ? 'filled' : 'outline',
        rotation: rand(-0.5, 0.5),
        rotSpeed: rand(-2.4, 2.4),
        life: 0,
        maxLife: rand(0.95, 1.9)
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
    var desiredPad = state.isMobile ? Math.max(84, w * 0.22) : Math.max(110, w * 0.14);
    var edgePadX = Math.min(desiredPad, w * 0.45);
    var maxX = Math.max(edgePadX, w - edgePadX);
    var safeMaxY = Math.max(120, h - 108);

    // Cycle across 4 bands so "I love you ya farohty" fills the screen evenly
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
        x = rand(edgePadX, Math.max(edgePadX, Math.min(maxX, w * 0.42)));
        y = rand(h * 0.12, safeMaxY);
      } else if (band === 1) {
        x = rand(Math.min(maxX, Math.max(edgePadX, w * 0.58)), maxX);
        y = rand(h * 0.12, safeMaxY);
      } else if (band === 2) {
        x = rand(edgePadX, maxX);
        y = rand(h * 0.09, Math.max(h * 0.16, hero.y - hero.radius * 0.85));
      } else {
        x = rand(edgePadX, maxX);
        y = rand(Math.min(safeMaxY - 12, hero.y + hero.radius * 0.72), safeMaxY);
      }
      attempt++;
    } while (
      attempt < 6 &&
      Math.hypot(x - hero.x, y - hero.y) < hero.radius * 0.9
    );

    return {
      x: clamp(x, edgePadX, maxX),
      y: clamp(y, 48, safeMaxY)
    };
  }

  function buildPhraseContent(el, accent) {
    var mainSpan = document.createElement('span');
    mainSpan.className = 'love-phrase__main';
    mainSpan.textContent = 'I love you ';

    var nameSpan = document.createElement('span');
    nameSpan.className = 'love-phrase__name';
    nameSpan.textContent = 'ya farohty';

    el.appendChild(mainSpan);
    el.appendChild(nameSpan);

    if (accent) {
      el.appendChild(document.createTextNode(accent));
    }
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

    var accent = options.accent !== undefined ? options.accent : pick(PHRASE_ACCENTS);
    buildPhraseContent(el, accent);

    var pos = options.x !== undefined && options.y !== undefined
      ? { x: options.x, y: options.y }
      : pickAmbientPhrasePosition();

    var fontSize;
    if (styleClass === 'love-phrase--pill') {
      fontSize = state.isMobile ? rand(10.5, 12.5) : rand(11.5, 14);
    } else if (styleClass === 'love-phrase--serif') {
      fontSize = state.isMobile ? rand(12.5, 16) : rand(14, 20);
    } else {
      fontSize = state.isMobile ? rand(16.5, 24) : rand(20, 30);
    }

    el.style.fontSize = fontSize.toFixed(1) + 'px';
    el.style.setProperty('--start-x', pos.x.toFixed(1) + 'px');
    el.style.setProperty('--start-y', pos.y.toFixed(1) + 'px');
    el.style.setProperty('--rot-start', rand(-10, 10).toFixed(1) + 'deg');
    el.style.setProperty('--rot-end', rand(-8, 8).toFixed(1) + 'deg');
    el.style.setProperty('--peak-scale', rand(0.94, 1.08).toFixed(2));
    el.style.setProperty('--peak-opacity', rand(0.72, 0.96).toFixed(2));

    var durationSec;
    if (isBurst) {
      durationSec = rand(1.9, 2.5);
      var angle = options.angle !== undefined ? options.angle : rand(0, Math.PI * 2);
      var dist = options.dist !== undefined ? options.dist : rand(56, state.isMobile ? 112 : 165);
      el.style.setProperty('--bx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      el.style.setProperty('--by', (Math.sin(angle) * dist - rand(14, 46)).toFixed(1) + 'px');
    } else {
      durationSec = state.intense ? rand(4.8, 7.0) : rand(6.2, 9.2);
      el.style.setProperty('--drift-x', rand(-26, 26).toFixed(1) + 'px');
      el.style.setProperty('--rise-y', rand(state.height * 0.18, state.height * 0.36).toFixed(1) + 'px');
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
    spawnHeartBurst(hero.x, hero.y, state.isMobile ? 16 : 24, {
      minSpeed: 90,
      maxSpeed: state.isMobile ? 220 : 285,
      upwardBias: 85,
      sizeMin: 9,
      sizeMax: 21
    });

    var initialCount = state.isMobile ? 8 : 11;
    for (var i = 0; i < initialCount; i++) {
      (function (idx) {
        window.setTimeout(function () {
          if (!document.hidden) {
            spawnPhrase();
          }
        }, idx * 110);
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
    }, 500);

    var hero = getHeroCenter();
    spawnHeartBurst(hero.x, hero.y, state.isMobile ? 20 : 28, {
      minSpeed: 105,
      maxSpeed: state.isMobile ? 245 : 320,
      upwardBias: 95,
      sizeMin: 10,
      sizeMax: 22
    });

    var phraseCount = 4;
    for (var i = 0; i < phraseCount; i++) {
      var angle = (Math.PI * 2 * i) / phraseCount + rand(-0.2, 0.2);
      spawnPhrase({
        burst: true,
        x: hero.x,
        y: hero.y,
        angle: angle,
        dist: rand(state.isMobile ? 68 : 100, state.isMobile ? 116 : 180),
        accent: i % 2 === 0 ? ' ♥' : ' ✦'
      });
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate([12, 24, 12]);
      } catch (_err) {
        // Ignore vibration restrictions on unsupported devices
      }
    }
  }

  function triggerLoveShower() {
    var waves = 2;
    for (var w = 0; w < waves; w++) {
      (function (waveIndex) {
        window.setTimeout(function () {
          var spots = 3;
          for (var s = 0; s < spots; s++) {
            var sx = state.width * ((s + 0.5) / spots) + rand(-24, 24);
            spawnHeartBurst(sx, state.height - 64, state.isMobile ? 6 : 9, {
              fountain: true,
              minSpeed: state.height * 0.44,
              maxSpeed: state.height * 0.78,
              upwardBias: 105,
              gravity: 220,
              sizeMin: 9,
              sizeMax: 21
            });
          }

          var burstPhrases = 4;
          for (var p = 0; p < burstPhrases; p++) {
            spawnPhrase({
              burst: true,
              x: rand(state.width * 0.2, state.width * 0.8),
              y: state.height * rand(0.68, 0.84),
              angle: rand(-Math.PI * 0.8, -Math.PI * 0.2),
              dist: rand(75, state.isMobile ? 135 : 210)
            });
          }
        }, waveIndex * 280);
      })(w);
    }

    if (navigator.vibrate) {
      try {
        navigator.vibrate(14);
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
      spawnHeartBurst(hero.x, hero.y, 18, { minSpeed: 90, maxSpeed: 245, upwardBias: 85 });
      for (var i = 0; i < 4; i++) {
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
    var speedMult = prefersReducedMotion ? 0.35 : state.intense ? 1.32 : 1;

    ctx.clearRect(0, 0, state.width, state.height);

    // Gentle twinkling sparkles
    for (var s = 0; s < state.sparkles.length; s++) {
      drawSparkle(state.sparkles[s], elapsed);
    }

    // Continuous rising hearts
    for (var i = 0; i < state.ambientHearts.length; i++) {
      var h = state.ambientHearts[i];
      h.y -= h.speedY * speedMult * dt;
      h.rotation += h.rotSpeed * dt * 0.3;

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
      var scale = progress < 0.15 ? 0.5 + (progress / 0.15) * 0.6 : 1.1 - progress * 0.32;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = clamp(fadeAlpha, 0, 1);
      drawHeartPath(ctx, p.size * scale);
      if (p.kind === 'outline') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.3, p.size * 0.12);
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

    spawnHeartBurst(x, y, state.isMobile ? 9 : 12, {
      minSpeed: 75,
      maxSpeed: 195,
      upwardBias: 80,
      sizeMin: 8,
      sizeMax: 18
    });

    for (var i = 0; i < 2; i++) {
      spawnPhrase({
        burst: true,
        x: x,
        y: y,
        angle: -Math.PI * 0.5 + rand(-0.95, 0.95),
        dist: rand(46, state.isMobile ? 96 : 135)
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
    }, 100);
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
