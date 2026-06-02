window.GAME_CONFIG = {
  "repo": "game-demo-05-orbit-defense",
  "title": "Orbit Defense",
  "subtitle": "Defend a reactor planet by rotating shields and timing counter shots.",
  "mode": "orbit",
  "accent": "#92ffb8",
  "accent2": "#66d9ff",
  "story": "Shows tactical game loops, wave balancing, canvas animation, and live status feedback."
};
(() => {
  const config = window.GAME_CONFIG;
  document.documentElement.style.setProperty("--accent", config.accent);
  document.documentElement.style.setProperty("--accent-2", config.accent2);

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const statusEl = document.getElementById("status");
  const instructionsEl = document.getElementById("instructions");
  const storyEl = document.getElementById("story");
  const controlsEl = document.getElementById("controls");
  const startBtn = document.getElementById("startBtn");
  const resetBtn = document.getElementById("resetBtn");

  let running = false;
  let score = 0;
  let best = Number(localStorage.getItem(config.repo + ":best") || 0);
  let t = 0;
  let last = performance.now();
  const keys = new Set();
  const pointer = { x: canvas.width / 2, y: canvas.height / 2, down: false };
  let state = {};

  const modes = {
    racer: {
      controls: "Move with Arrow keys / A-D. Collect gold gates, avoid red traffic, survive as speed increases.",
      init() { state = { x: 560, energy: [], cars: [], speed: 260, spawn: 0 }; },
      update(dt) {
        const move = (keys.has("ArrowLeft") || keys.has("a") ? -1 : 0) + (keys.has("ArrowRight") || keys.has("d") ? 1 : 0);
        state.x = clamp(state.x + move * 430 * dt, 90, 1030);
        state.speed += dt * 8;
        state.spawn -= dt;
        if (state.spawn <= 0) {
          state.spawn = Math.max(.35, .9 - score / 1800);
          const x = 110 + Math.random() * 900;
          if (Math.random() < .68) state.cars.push({ x, y: -70, w: 70, h: 116, bad: true });
          else state.energy.push({ x, y: -40, r: 22 });
        }
        state.cars.forEach(o => o.y += state.speed * dt);
        state.energy.forEach(o => o.y += state.speed * .82 * dt);
        state.cars = state.cars.filter(o => o.y < 760);
        state.energy = state.energy.filter(o => o.y < 740);
        for (const car of state.cars) if (hitRectCircle(car, state.x, 585, 34)) return gameOver();
        state.energy = state.energy.filter(o => {
          if (dist(o.x, o.y, state.x, 585) < 52) { score += 80; return false; }
          return true;
        });
        score += dt * 18;
      },
      draw() {
        gridRoad();
        drawPlayerCar(state.x, 585, config.accent);
        state.energy.forEach(o => circle(o.x, o.y, o.r, config.accent2, "ENERGY"));
        state.cars.forEach(o => drawEnemyCar(o.x, o.y));
      }
    },
    orbit: {
      controls: "Move mouse or touch around the reactor. Click/tap to fire a pulse. Stop invaders from touching the core.",
      init() { state = { core: 100, bullets: [], enemies: [], spawn: .4, angle: 0 }; },
      update(dt) {
        state.angle = Math.atan2(pointer.y - 340, pointer.x - 560);
        if (pointer.down && state.bullets.length < 8) {
          state.bullets.push({ x: 560 + Math.cos(state.angle) * 72, y: 340 + Math.sin(state.angle) * 72, vx: Math.cos(state.angle) * 620, vy: Math.sin(state.angle) * 620, life: 1.2 });
          pointer.down = false;
        }
        state.spawn -= dt;
        if (state.spawn <= 0) {
          state.spawn = Math.max(.28, .9 - score / 2000);
          const a = Math.random() * Math.PI * 2;
          state.enemies.push({ x: 560 + Math.cos(a) * 620, y: 340 + Math.sin(a) * 420, hp: 1 + Math.floor(score / 900), r: 22 });
        }
        state.bullets.forEach(b => { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; });
        state.bullets = state.bullets.filter(b => b.life > 0);
        state.enemies.forEach(e => { const a = Math.atan2(340 - e.y, 560 - e.x); e.x += Math.cos(a) * (60 + score / 40) * dt; e.y += Math.sin(a) * (60 + score / 40) * dt; });
        for (const e of state.enemies) {
          if (dist(e.x, e.y, 560, 340) < 74) return gameOver();
          for (const b of state.bullets) if (dist(e.x, e.y, b.x, b.y) < e.r + 8) { e.hp -= 1; b.life = 0; if (e.hp <= 0) score += 120; }
        }
        state.enemies = state.enemies.filter(e => e.hp > 0);
        score += dt * 12;
      },
      draw() {
        starField();
        ring(560, 340, 130, config.accent);
        circle(560, 340, 58, config.accent2, "CORE");
        const tx = 560 + Math.cos(state.angle) * 105, ty = 340 + Math.sin(state.angle) * 105;
        line(560, 340, tx, ty, config.accent2, 10);
        state.bullets.forEach(b => circle(b.x, b.y, 8, config.accent));
        state.enemies.forEach(e => circle(e.x, e.y, e.r, "#ff5f79", "BUG"));
      }
    },
    runner: {
      controls: "Press Space / ArrowUp / tap to jump. Double jump once. Collect tools and dodge production bugs.",
      init() { state = { dog: { x: 180, y: 520, vy: 0, jumps: 0 }, obs: [], tools: [], spawn: 0, speed: 260 }; },
      update(dt) {
        if ((keys.has(" ") || keys.has("ArrowUp") || pointer.down) && state.dog.jumps < 2 && !state.jumpLock) {
          state.dog.vy = -540; state.dog.jumps += 1; state.jumpLock = true; pointer.down = false;
        }
        if (!keys.has(" ") && !keys.has("ArrowUp")) state.jumpLock = false;
        state.dog.vy += 1200 * dt; state.dog.y += state.dog.vy * dt;
        if (state.dog.y > 520) { state.dog.y = 520; state.dog.vy = 0; state.dog.jumps = 0; }
        state.speed += dt * 8; state.spawn -= dt;
        if (state.spawn <= 0) {
          state.spawn = .75 + Math.random() * .55;
          if (Math.random() < .62) state.obs.push({ x: 1180, y: 540, r: 30 });
          else state.tools.push({ x: 1180, y: 420 + Math.random() * 90, r: 20 });
        }
        state.obs.forEach(o => o.x -= state.speed * dt);
        state.tools.forEach(o => o.x -= state.speed * dt);
        for (const o of state.obs) if (dist(o.x, o.y, state.dog.x, state.dog.y) < 54) return gameOver();
        state.tools = state.tools.filter(o => { if (dist(o.x, o.y, state.dog.x, state.dog.y) < 52) { score += 90; return false; } return o.x > -60; });
        state.obs = state.obs.filter(o => o.x > -80);
        score += dt * 20;
      },
      draw() {
        sideScrollWorld();
        drawHusky(state.dog.x, state.dog.y);
        state.obs.forEach(o => circle(o.x, o.y, o.r, "#ff637d", "BUG"));
        state.tools.forEach(o => circle(o.x, o.y, o.r, config.accent2, "TOOL"));
      }
    },
    arena: {
      controls: "Move with WASD / arrows. Press Space or click to burst attack. Collect five runes to charge the forge.",
      init() { state = { p: { x: 560, y: 340 }, enemies: [], runes: [], burst: 0, spawn: .2, forge: 0 }; },
      update(dt) {
        const mx = (keys.has("ArrowLeft") || keys.has("a") ? -1 : 0) + (keys.has("ArrowRight") || keys.has("d") ? 1 : 0);
        const my = (keys.has("ArrowUp") || keys.has("w") ? -1 : 0) + (keys.has("ArrowDown") || keys.has("s") ? 1 : 0);
        state.p.x = clamp(state.p.x + mx * 300 * dt, 48, 1072); state.p.y = clamp(state.p.y + my * 300 * dt, 48, 632);
        if ((keys.has(" ") || pointer.down) && state.burst <= 0) { state.burst = .42; pointer.down = false; }
        state.burst -= dt; state.spawn -= dt;
        if (state.spawn <= 0) {
          state.spawn = .9;
          const edge = Math.floor(Math.random() * 4);
          state.enemies.push({ x: edge === 0 ? -40 : edge === 1 ? 1160 : Math.random() * 1120, y: edge === 2 ? -40 : edge === 3 ? 720 : Math.random() * 680, r: 26 });
          if (state.runes.length < 4) state.runes.push({ x: 90 + Math.random() * 940, y: 90 + Math.random() * 500, r: 18 });
        }
        state.enemies.forEach(e => { const a = Math.atan2(state.p.y - e.y, state.p.x - e.x); e.x += Math.cos(a) * (88 + score / 80) * dt; e.y += Math.sin(a) * (88 + score / 80) * dt; });
        if (state.burst > 0) state.enemies = state.enemies.filter(e => { const keep = dist(e.x, e.y, state.p.x, state.p.y) > 112; if (!keep) score += 110; return keep; });
        for (const e of state.enemies) if (dist(e.x, e.y, state.p.x, state.p.y) < 42) return gameOver();
        state.runes = state.runes.filter(r => { if (dist(r.x, r.y, state.p.x, state.p.y) < 42) { state.forge += 1; score += 160; if (state.forge >= 5) { score += 900; state.forge = 0; } return false; } return true; });
        score += dt * 10;
      },
      draw() {
        forgeWorld();
        circle(560, 340, 72, config.accent2, "FORGE");
        state.runes.forEach(r => circle(r.x, r.y, r.r, config.accent, "RUNE"));
        state.enemies.forEach(e => drawDragon(e.x, e.y));
        circle(state.p.x, state.p.y, 28, config.accent2, "H");
        if (state.burst > 0) ring(state.p.x, state.p.y, 120 * (1 - state.burst), config.accent);
      }
    },
    cards: {
      controls: "Click cards to play them. Balance signal, risk, and compute before the lab overloads.",
      init() { state = { signal: 4, risk: 4, compute: 4, turn: 1, cards: dealCards() }; },
      update(dt) { score += dt * 4; },
      draw() {
        cardTable();
        drawMeter(130, 120, "SIGNAL", state.signal, config.accent);
        drawMeter(430, 120, "RISK", state.risk, "#ff637d");
        drawMeter(730, 120, "COMPUTE", state.compute, config.accent2);
        state.cards.forEach((c, i) => drawCard(130 + i * 180, 390, c));
      },
      click(x, y) {
        const idx = Math.floor((x - 130) / 180);
        if (y > 390 && y < 570 && idx >= 0 && idx < state.cards.length) {
          const c = state.cards[idx];
          state.signal = clamp(state.signal + c.s, 0, 10); state.risk = clamp(state.risk + c.r, 0, 10); state.compute = clamp(state.compute + c.c, 0, 10);
          score += Math.max(0, 160 + c.s * 40 - c.r * 25 + c.c * 20);
          state.turn += 1; state.cards = dealCards();
          if (state.risk >= 10 || state.signal <= 0 || state.compute <= 0) gameOver();
          if (state.turn > 10) { statusEl.textContent = "Lab Cleared"; running = false; score += 1500; saveBest(); }
        }
      }
    },
    tycoon: {
      controls: "Click islands to harvest. Buy upgrades when the meter is full. Survive economy storms.",
      init() { state = { coins: 0, rate: 1, islands: Array.from({ length: 6 }, (_, i) => ({ x: 210 + (i % 3) * 260, y: 190 + Math.floor(i / 3) * 190, energy: Math.random() * 1, level: 1 })), storm: 12 }; },
      update(dt) {
        state.islands.forEach(i => i.energy = clamp(i.energy + dt * .08 * i.level, 0, 1));
        state.storm -= dt;
        if (state.storm <= 0) { state.storm = 12; state.coins = Math.max(0, Math.floor(state.coins * .82)); statusEl.textContent = "Storm Tax"; }
        score = Math.floor(state.coins * 25 + state.islands.reduce((a, i) => a + i.level * 120, 0));
      },
      draw() {
        skyWorld();
        state.islands.forEach(i => drawIsland(i));
        ctx.fillStyle = "#fff"; ctx.font = "800 28px Avenir Next"; ctx.fillText("Cloud credits: " + Math.floor(state.coins), 48, 58);
      },
      click(x, y) {
        for (const island of state.islands) {
          if (dist(x, y, island.x, island.y) < 80 && island.energy >= .8) {
            state.coins += Math.floor(4 * island.level * state.rate); island.energy = 0; statusEl.textContent = "Harvested";
          } else if (dist(x, y, island.x, island.y) < 80 && state.coins >= island.level * 12) {
            state.coins -= island.level * 12; island.level += 1; statusEl.textContent = "Upgraded";
          }
        }
      }
    }
  };

  const game = modes[config.mode];
  instructionsEl.textContent = game.controls;
  controlsEl.textContent = game.controls;
  storyEl.textContent = config.story;
  bestEl.textContent = best;

  function start() { score = 0; t = 0; running = true; statusEl.textContent = "Playing"; game.init(); last = performance.now(); }
  function reset() { start(); }
  function gameOver() { running = false; statusEl.textContent = "Game Over"; saveBest(); }
  function saveBest() { best = Math.max(best, Math.floor(score)); localStorage.setItem(config.repo + ":best", String(best)); bestEl.textContent = best; }

  function loop(now) {
    const dt = Math.min(.033, (now - last) / 1000); last = now; t += dt;
    if (running) game.update(dt);
    drawBackdrop();
    game.draw();
    scoreEl.textContent = Math.floor(score);
    requestAnimationFrame(loop);
  }

  function drawBackdrop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, "#07101a"); g.addColorStop(.55, "#0b1c2d"); g.addColorStop(1, "#080b12");
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  function gridRoad() { for (let x = 90; x <= 1030; x += 117) line(x, 0, x, 680, "rgba(105,245,255,.18)", 2); for (let y = (t * 260) % 92; y < 680; y += 92) line(80, y, 1040, y, "rgba(255,255,255,.08)", 1); }
  function starField() { for (let i = 0; i < 80; i++) circle((i * 89 + t * 18) % 1120, (i * 47) % 680, (i % 3) + 1, "rgba(255,255,255,.28)"); }
  function sideScrollWorld() { line(0, 572, 1120, 572, config.accent, 4); for (let x = -((t * 120) % 160); x < 1120; x += 160) circle(x, 600, 35, "rgba(255,255,255,.08)"); }
  function forgeWorld() { for (let i = 0; i < 18; i++) ring(560, 340, 60 + i * 26 + Math.sin(t + i) * 4, "rgba(255,143,107,.12)"); }
  function cardTable() { for (let i = 0; i < 12; i++) ring(560, 340, 80 + i * 34, "rgba(199,168,255,.08)"); }
  function skyWorld() { const g = ctx.createLinearGradient(0, 0, 0, 680); g.addColorStop(0, "#0a2540"); g.addColorStop(1, "#0c1020"); ctx.fillStyle = g; ctx.fillRect(0, 0, 1120, 680); for (let i = 0; i < 12; i++) circle((i * 121 + t * 18) % 1160, 110 + (i % 5) * 72, 46, "rgba(255,255,255,.06)"); }
  function drawPlayerCar(x, y, color) { rounded(x - 34, y - 58, 68, 116, 20, color); rounded(x - 18, y - 32, 36, 44, 12, "#07101a"); }
  function drawEnemyCar(x, y) { rounded(x - 35, y - 58, 70, 116, 16, "#ff5f79"); rounded(x - 20, y - 24, 40, 38, 10, "#12080e"); }
  function drawHusky(x, y) { circle(x, y, 36, "#c8d7e8", "H"); circle(x + 24, y - 24, 12, "#eef7ff"); circle(x - 24, y - 24, 12, "#eef7ff"); }
  function drawDragon(x, y) { circle(x, y, 28, "#ff6f61", "DR"); triangle(x - 44, y, x - 78, y - 24, x - 68, y + 18, "#ffb86b"); triangle(x + 44, y, x + 78, y - 24, x + 68, y + 18, "#ffb86b"); }
  function drawMeter(x, y, label, value, color) { rounded(x, y, 220, 120, 22, "rgba(255,255,255,.06)"); ctx.fillStyle = color; ctx.fillRect(x + 20, y + 78, 18 * value, 14); ctx.fillStyle = "#fff"; ctx.font = "900 24px Avenir Next"; ctx.fillText(label, x + 20, y + 42); ctx.font = "700 18px Avenir Next"; ctx.fillText(value + "/10", x + 20, y + 68); }
  function drawCard(x, y, c) { rounded(x, y, 150, 180, 22, "rgba(255,255,255,.1)"); ctx.strokeStyle = config.accent; ctx.strokeRect(x + 8, y + 8, 134, 164); ctx.fillStyle = "#fff"; ctx.font = "900 20px Avenir Next"; ctx.fillText(c.name, x + 18, y + 46); ctx.font = "700 15px Avenir Next"; ctx.fillText("Signal " + signed(c.s), x + 18, y + 86); ctx.fillText("Risk " + signed(c.r), x + 18, y + 116); ctx.fillText("Compute " + signed(c.c), x + 18, y + 146); }
  function drawIsland(i) { ctx.save(); ctx.translate(i.x, i.y); triangle(-86, 22, 86, 22, 0, 92, "rgba(255,223,138,.55)"); circle(0, 0, 70, config.accent); circle(-24, -18, 20, "#fff"); ctx.fillStyle = "#07101a"; ctx.font = "900 20px Avenir Next"; ctx.fillText("LV " + i.level, -25, 8); ctx.fillStyle = config.accent2; ctx.fillRect(-44, 42, 88 * i.energy, 8); ctx.restore(); }
  function dealCards() { const deck = [{ name: "Patch", s: 2, r: -1, c: -1 }, { name: "Scale", s: 1, r: 2, c: -2 }, { name: "Cache", s: 0, r: -2, c: 2 }, { name: "Launch", s: 3, r: 3, c: -1 }, { name: "Refactor", s: -1, r: -3, c: 1 }]; return Array.from({ length: 5 }, () => deck[Math.floor(Math.random() * deck.length)]); }
  function circle(x, y, r, color, label) { ctx.beginPath(); ctx.fillStyle = color; ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); if (label) { ctx.fillStyle = "#07101a"; ctx.font = "900 12px Avenir Next"; ctx.textAlign = "center"; ctx.fillText(label, x, y + 4); ctx.textAlign = "left"; } }
  function ring(x, y, r, color) { ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
  function line(x1, y1, x2, y2, color, w) { ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function rounded(x, y, w, h, r, color) { ctx.beginPath(); ctx.fillStyle = color; ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function triangle(a,b,c,d,e,f,color) { ctx.beginPath(); ctx.fillStyle = color; ctx.moveTo(a,b); ctx.lineTo(c,d); ctx.lineTo(e,f); ctx.closePath(); ctx.fill(); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function dist(a,b,c,d) { return Math.hypot(a - c, b - d); }
  function signed(n) { return n > 0 ? "+" + n : String(n); }
  function hitRectCircle(rect, x, y, r) { return Math.abs(rect.x - x) < rect.w / 2 + r && Math.abs(rect.y - y) < rect.h / 2 + r; }
  function canvasPoint(evt) { const rect = canvas.getBoundingClientRect(); return { x: (evt.clientX - rect.left) * canvas.width / rect.width, y: (evt.clientY - rect.top) * canvas.height / rect.height }; }

  window.addEventListener("keydown", e => keys.add(e.key));
  window.addEventListener("keyup", e => keys.delete(e.key));
  canvas.addEventListener("pointermove", e => Object.assign(pointer, canvasPoint(e)));
  canvas.addEventListener("pointerdown", e => { Object.assign(pointer, canvasPoint(e), { down: true }); if (game.click) game.click(pointer.x, pointer.y); });
  canvas.addEventListener("pointerup", () => pointer.down = false);
  startBtn.addEventListener("click", start);
  resetBtn.addEventListener("click", reset);
  game.init();
  requestAnimationFrame(loop);
})();