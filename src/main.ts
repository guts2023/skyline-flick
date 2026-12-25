import './style.css';

// Skyline Flick — 90s booth challenge: Flick (30s) -> Tracking (30s) -> Decision (30s)
// Pure Canvas 2D, no backend, offline leaderboard via localStorage.
// Second screen: open ?screen=leaderboard for a live booth leaderboard view.

type Phase = 'attract' | 'countdown' | 'flick' | 'tracking' | 'decision' | 'results';
type Shape = 'circle' | 'triangle' | 'square' | 'diamond';

interface Target {
  x: number; y: number; r: number; born: number; ttl: number;
  color: string; shape: Shape; correct: boolean; vx: number; vy: number;
}
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; }
interface Floater { x: number; y: number; text: string; life: number; color: string; }
interface BoardEntry { name: string; score: number; date: string; }

const PHASE_MS = 30_000;
const BOARD_KEY = 'skyline-flick-board-v1';
const SHAPES: Shape[] = ['circle', 'triangle', 'square', 'diamond'];
const COLORS = ['#ff5e7a', '#ffd75e', '#4dff9d', '#4db8ff'];
const COLOR_NAMES = ['PINK', 'GOLD', 'GREEN', 'BLUE'];

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const overlay = document.getElementById('overlay')!;
const phaseLabel = document.getElementById('phase-label')!;
const timerEl = document.getElementById('timer')!;
const scoreEl = document.getElementById('score')!;
const comboEl = document.getElementById('combo')!;
const promptEl = document.getElementById('prompt')!;

let W = 0, H = 0, DPR = 1;
function resize(): void {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const isBoardScreen = new URLSearchParams(location.search).get('screen') === 'leaderboard';

// ---------- state ----------
let phase: Phase = 'attract';
let phaseStart = 0;
let countdownEnd = 0;
let targets: Target[] = [];
let particles: Particle[] = [];
let floaters: Floater[] = [];
let pointer = { x: W / 2, y: H / 2, down: false };
let lastInput = performance.now();
let lockUntil = 0;

let phaseScores = { flick: 0, tracking: 0, decision: 0 };
let combo = 0, maxCombo = 0, hits = 0, shots = 0, reactionSum = 0, reactionCount = 0;
let spawnTimer = 0;
let comet = { x: 0, y: 0, t: 0 };
let dwellMs = 0;
let decisionPrompt = { shape: 'circle' as Shape, colorIdx: 0, until: 0 };

const totalScore = (): number => phaseScores.flick + phaseScores.tracking + phaseScores.decision;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

// ---------- leaderboard ----------
function loadBoard(): BoardEntry[] {
  try { return JSON.parse(localStorage.getItem(BOARD_KEY) ?? '[]') as BoardEntry[]; } catch { return []; }
}
function saveBoard(board: BoardEntry[]): void {
  localStorage.setItem(BOARD_KEY, JSON.stringify(board.slice(0, 10)));
}
function boardHtml(highlight?: string): string {
  const board = loadBoard();
  if (!board.length) return '<p>No scores yet — be the first on the wall!</p>';
  const rows = board.map((e, i) =>
    `<tr class="${e.name === highlight ? 'me' : ''}"><td>${i + 1}</td><td>${e.name}</td><td>${e.score.toLocaleString()}</td></tr>`).join('');
  return `<table class="board"><tr><th>#</th><th>PLAYER</th><th>SCORE</th></tr>${rows}</table>`;
}

// ---------- overlays ----------
function showAttract(): void {
  phase = 'attract'; targets = []; promptEl.textContent = '';
  phaseLabel.textContent = 'SKYLINE FLICK'; timerEl.textContent = ''; scoreEl.textContent = '0'; comboEl.textContent = '';
  overlay.innerHTML = `
    <h1>SKYLINE FLICK</h1>
    <p>90 seconds. Three skills. <b>Flick</b> the targets, <b>track</b> the comet,
       then hit only the <b>matching</b> shape + color. Mouse or touch — one hand, no tutorial.</p>
    <button id="start-btn">▶ START CHALLENGE</button>
    <p class="pulse">Top score today gets on the wall</p>
    ${boardHtml()}`;
  document.getElementById('start-btn')!.addEventListener('click', startRun);
  lastInput = performance.now();
}

function showBoardScreen(): void {
  phaseLabel.textContent = 'SKYLINE FLICK — LEADERBOARD'; timerEl.textContent = ''; scoreEl.textContent = '';
  const render = (): void => {
    overlay.innerHTML = `<h1>🏆 LEADERBOARD</h1>${boardHtml()}<p class="pulse">90-second challenge — step up and play!</p>`;
  };
  render();
  window.addEventListener('storage', (e) => { if (e.key === BOARD_KEY) render(); });
}

function rankFor(score: number): string {
  if (score >= 9000) return 'SKYLINE 👑';
  if (score >= 6500) return 'DIAMOND';
  if (score >= 4500) return 'PLATINUM';
  if (score >= 3000) return 'GOLD';
  if (score >= 1800) return 'SILVER';
  return 'BRONZE';
}

function drawRadar(cv: HTMLCanvasElement): void {
  const c = cv.getContext('2d')!;
  const cx = 110, cy = 100, R = 78;
  const vals = [
    Math.min(phaseScores.flick / 4000, 1),
    Math.min(phaseScores.tracking / 3000, 1),
    Math.min(phaseScores.decision / 3000, 1),
  ];
  const labels = ['FLICK', 'TRACK', 'DECIDE'];
  c.clearRect(0, 0, 220, 200);
  for (const f of [0.33, 0.66, 1]) {
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      const x = cx + Math.cos(a) * R * f, y = cy + Math.sin(a) * R * f;
      i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.closePath(); c.strokeStyle = 'rgba(127,212,255,.35)'; c.stroke();
  }
  c.beginPath();
  vals.forEach((v, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    const x = cx + Math.cos(a) * R * Math.max(v, 0.05), y = cy + Math.sin(a) * R * Math.max(v, 0.05);
    i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
  });
  c.closePath(); c.fillStyle = 'rgba(77,184,255,.45)'; c.fill();
  c.strokeStyle = '#7fd4ff'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#bfe6ff'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
  labels.forEach((l, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    c.fillText(l, cx + Math.cos(a) * (R + 16), cy + Math.sin(a) * (R + 16) + 4);
  });
}

function showResults(): void {
  phase = 'results'; targets = []; promptEl.textContent = '';
  phaseLabel.textContent = 'RESULTS'; timerEl.textContent = '';
  const score = totalScore();
  const acc = shots ? Math.round((hits / shots) * 100) : 0;
  const avgReaction = reactionCount ? Math.round(reactionSum / reactionCount) : 0;
  overlay.innerHTML = `
    <h2>${rankFor(score)}</h2>
    <div class="big">${score.toLocaleString()}</div>
    <canvas id="radar" width="220" height="200"></canvas>
    <div class="stats">
      <div><b>${phaseScores.flick.toLocaleString()}</b><span>FLICK</span></div>
      <div><b>${phaseScores.tracking.toLocaleString()}</b><span>TRACKING</span></div>
      <div><b>${phaseScores.decision.toLocaleString()}</b><span>DECISION</span></div>
      <div><b>${acc}%</b><span>ACCURACY</span></div>
      <div><b>${avgReaction}ms</b><span>AVG REACTION</span></div>
      <div><b>×${maxCombo}</b><span>MAX COMBO</span></div>
    </div>
    <p>Enter your 3-letter tag for the leaderboard:</p>
    <div id="initials"><input maxlength="1" /><input maxlength="1" /><input maxlength="1" /></div>
    <button id="save-btn">SAVE SCORE</button>
    <button id="again-btn" style="background:#123a56">↻ PLAY AGAIN</button>`;
  drawRadar(document.getElementById('radar') as HTMLCanvasElement);
  const inputs = Array.from(overlay.querySelectorAll<HTMLInputElement>('#initials input'));
  inputs[0].focus();
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^a-z0-9]/gi, '').toUpperCase();
      lastInput = performance.now();
      if (inp.value && i < 2) inputs[i + 1].focus();
    });
  });
  document.getElementById('save-btn')!.addEventListener('click', () => {
    const name = inputs.map((i) => i.value || '·').join('').padEnd(3, '·');
    const board = loadBoard();
    board.push({ name, score, date: new Date().toISOString() });
    board.sort((a, b) => b.score - a.score);
    saveBoard(board);
    overlay.innerHTML = `<h2>🏆 ON THE WALL, ${name}!</h2>${boardHtml(name)}
      <button id="again-btn">↻ PLAY AGAIN</button>`;
    document.getElementById('again-btn')!.addEventListener('click', startRun);
    lastInput = performance.now();
  });
  document.getElementById('again-btn')!.addEventListener('click', startRun);
  lastInput = performance.now();
}

// ---------- run flow ----------
function startRun(): void {
  phaseScores = { flick: 0, tracking: 0, decision: 0 };
  combo = 0; maxCombo = 0; hits = 0; shots = 0; reactionSum = 0; reactionCount = 0;
  targets = []; particles = []; floaters = []; dwellMs = 0;
  phase = 'countdown';
  countdownEnd = performance.now() + 3000;
  overlay.innerHTML = '';
  phaseLabel.textContent = 'GET READY';
  promptEl.textContent = 'FLICK — click the targets as fast as you can!';
  lastInput = performance.now();
}

function enterPhase(next: Phase, now: number): void {
  phase = next; phaseStart = now; targets = []; spawnTimer = 0; lockUntil = 0;
  if (next === 'flick') { phaseLabel.textContent = '1 · FLICK'; promptEl.textContent = ''; }
  if (next === 'tracking') {
    phaseLabel.textContent = '2 · TRACKING';
    promptEl.textContent = 'Keep your cursor on the comet!';
    comet = { x: W / 2, y: H / 2, t: 0 };
  }
  if (next === 'decision') {
    phaseLabel.textContent = '3 · DECISION';
    newDecisionPrompt(now);
  }
}

function newDecisionPrompt(now: number): void {
  decisionPrompt = { shape: pick(SHAPES), colorIdx: Math.floor(rand(0, 4)), until: now + 5000 };
  promptEl.innerHTML = `Hit only: <span style="color:${COLORS[decisionPrompt.colorIdx]}">${COLOR_NAMES[decisionPrompt.colorIdx]} ${decisionPrompt.shape.toUpperCase()}S</span>`;
  targets.forEach((t) => { t.correct = t.shape === decisionPrompt.shape && t.color === COLORS[decisionPrompt.colorIdx]; });
}

// ---------- spawning ----------
function spawnFlick(now: number): void {
  const progress = (now - phaseStart) / PHASE_MS;
  const r = rand(46, 58) - progress * 22; // adaptive: smaller over time
  targets.push({
    x: rand(90, W - 90), y: rand(140, H - 90), r: Math.max(r, 24),
    born: now, ttl: rand(1100, 1500) - progress * 350,
    color: pick(COLORS), shape: 'circle', correct: true, vx: 0, vy: 0,
  });
}

function spawnDecision(now: number): void {
  const correct = Math.random() < 0.4;
  const shape = correct ? decisionPrompt.shape : pick(SHAPES);
  const colorIdx = correct ? decisionPrompt.colorIdx : Math.floor(rand(0, 4));
  const color = COLORS[colorIdx];
  targets.push({
    x: rand(90, W - 90), y: rand(160, H - 90), r: rand(34, 44),
    born: now, ttl: rand(1600, 2200), color, shape,
    correct: shape === decisionPrompt.shape && color === COLORS[decisionPrompt.colorIdx],
    vx: rand(-40, 40), vy: rand(-30, 30),
  });
}

function burst(x: number, y: number, color: string): void {
  for (let i = 0; i < 18; i++) {
    const a = rand(0, Math.PI * 2), s = rand(60, 340);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), color });
  }
}

// ---------- input ----------
canvas.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; lastInput = performance.now();
});
canvas.addEventListener('pointerdown', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.down = true; lastInput = performance.now();
  const now = performance.now();
  if (phase !== 'flick' && phase !== 'decision') return;
  if (now < lockUntil) return;
  shots++;
  // topmost target under pointer
  const idx = [...targets].reverse().findIndex((t) => Math.hypot(t.x - pointer.x, t.y - pointer.y) <= t.r + 6);
  if (idx === -1) { combo = 0; return; }
  const t = targets[targets.length - 1 - idx];
  targets.splice(targets.length - 1 - idx, 1);
  if (phase === 'decision' && !t.correct) {
    phaseScores.decision = Math.max(0, phaseScores.decision - 150);
    combo = 0; lockUntil = now + 500;
    floaters.push({ x: t.x, y: t.y, text: '-150', life: 0.9, color: '#ff5e7a' });
    burst(t.x, t.y, '#ff5e7a');
    return;
  }
  hits++; combo++; maxCombo = Math.max(maxCombo, combo);
  reactionSum += now - t.born; reactionCount++;
  const base = phase === 'flick' ? 100 : 150;
  const gained = base + Math.min(combo, 20) * 5;
  if (phase === 'flick') phaseScores.flick += gained; else phaseScores.decision += gained;
  floaters.push({ x: t.x, y: t.y, text: `+${gained}`, life: 0.8, color: '#eaf6ff' });
  burst(t.x, t.y, t.color);
});
window.addEventListener('pointerup', () => { pointer.down = false; });
window.addEventListener('keydown', (e) => {
  lastInput = performance.now();
  if (e.key === 'Escape' && !isBoardScreen) showAttract();
  if (e.key === ' ' && phase === 'attract' && !isBoardScreen) { e.preventDefault(); startRun(); }
});
document.getElementById('kiosk-btn')!.addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => undefined);
});

// ---------- drawing ----------
function drawBackground(now: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a2a4a'); g.addColorStop(0.6, '#071a30'); g.addColorStop(1, '#040d18');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // skyline silhouette
  ctx.fillStyle = 'rgba(4,16,30,.85)';
  const bw = 90;
  for (let i = 0; i * bw < W + bw; i++) {
    const h = 70 + ((i * 137) % 130);
    ctx.fillRect(i * bw, H - h, bw - 6, h);
  }
  // drifting clouds
  ctx.fillStyle = 'rgba(127,212,255,.07)';
  for (let i = 0; i < 5; i++) {
    const x = ((now / 90 + i * 340) % (W + 320)) - 160;
    const y = 60 + i * 46;
    ctx.beginPath(); ctx.ellipse(x, y, 110, 24, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShape(t: Target, now: number): void {
  const age = (now - t.born) / t.ttl;
  const scale = age < 0.12 ? age / 0.12 : 1;
  const r = t.r * scale;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.shadowColor = t.color; ctx.shadowBlur = 22;
  ctx.fillStyle = t.color;
  ctx.beginPath();
  if (t.shape === 'circle') ctx.arc(0, 0, r, 0, Math.PI * 2);
  else if (t.shape === 'square') ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
  else if (t.shape === 'triangle') { ctx.moveTo(0, -r); ctx.lineTo(r * 0.9, r * 0.75); ctx.lineTo(-r * 0.9, r * 0.75); ctx.closePath(); }
  else { ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0); ctx.closePath(); }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  // ttl ring
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r + 7, -Math.PI / 2, -Math.PI / 2 + (1 - age) * Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawComet(onTarget: boolean): void {
  ctx.save();
  ctx.shadowColor = onTarget ? '#4dff9d' : '#ffd75e'; ctx.shadowBlur = 30;
  const g = ctx.createRadialGradient(comet.x, comet.y, 4, comet.x, comet.y, 46);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, onTarget ? '#4dff9d' : '#ffd75e'); g.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(comet.x, comet.y, 46, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = onTarget ? '#4dff9d' : 'rgba(255,255,255,.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(comet.x, comet.y, 40, 0, Math.PI * 2); ctx.stroke();
}

// ---------- main loop ----------
let lastFrame = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  drawBackground(now);

  // idle auto-reset (booth mode): 20s without input outside gameplay
  if (!isBoardScreen && (phase === 'attract' || phase === 'results') && now - lastInput > 20_000) {
    if (phase === 'results') showAttract();
    lastInput = now;
  }

  if (phase === 'countdown') {
    const left = Math.ceil((countdownEnd - now) / 1000);
    timerEl.textContent = left > 0 ? String(left) : 'GO!';
    if (now >= countdownEnd) enterPhase('flick', now);
  } else if (phase === 'flick' || phase === 'tracking' || phase === 'decision') {
    const elapsed = now - phaseStart;
    timerEl.textContent = `${Math.max(0, Math.ceil((PHASE_MS - elapsed) / 1000))}s`;
    if (elapsed >= PHASE_MS) {
      if (phase === 'flick') { promptEl.textContent = 'TRACKING — keep your cursor on the comet!'; enterPhase('tracking', now); }
      else if (phase === 'tracking') enterPhase('decision', now);
      else showResults();
    } else if (phase === 'flick') {
      spawnTimer -= dt;
      const interval = 0.85 - (elapsed / PHASE_MS) * 0.35;
      if (spawnTimer <= 0 && targets.length < 3) { spawnFlick(now); spawnTimer = interval; }
    } else if (phase === 'tracking') {
      comet.t += dt;
      const speed = 1 + elapsed / PHASE_MS; // gets faster
      comet.x = W / 2 + Math.sin(comet.t * 1.15 * speed) * W * 0.36;
      comet.y = H / 2 + Math.sin(comet.t * 1.9 * speed + 1.3) * H * 0.3;
      const on = Math.hypot(pointer.x - comet.x, pointer.y - comet.y) <= 46;
      if (on) { dwellMs += dt * 1000; phaseScores.tracking += Math.round(dt * 110); }
      drawComet(on);
    } else if (phase === 'decision') {
      if (now >= decisionPrompt.until) newDecisionPrompt(now);
      spawnTimer -= dt;
      if (spawnTimer <= 0 && targets.length < 6) { spawnDecision(now); spawnTimer = 0.55; }
      targets.forEach((t) => {
        t.x += t.vx * dt; t.y += t.vy * dt;
        if (t.x < 70 || t.x > W - 70) t.vx *= -1;
        if (t.y < 150 || t.y > H - 70) t.vy *= -1;
      });
      if (now < lockUntil) {
        ctx.fillStyle = 'rgba(255,40,70,.14)'; ctx.fillRect(0, 0, W, H);
        promptEl.textContent = '✖ WRONG TARGET!';
      }
    }
    // expire targets
    targets = targets.filter((t) => {
      if (now - t.born > t.ttl) { if (phase === 'flick') combo = 0; return false; }
      return true;
    });
    targets.forEach((t) => drawShape(t, now));
  }

  // particles + floaters
  particles = particles.filter((p) => (p.life -= dt) > 0);
  particles.forEach((p) => {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
    ctx.globalAlpha = Math.max(p.life, 0);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  floaters = floaters.filter((f) => (f.life -= dt) > 0);
  floaters.forEach((f) => {
    f.y -= 46 * dt;
    ctx.globalAlpha = Math.max(f.life, 0);
    ctx.fillStyle = f.color; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.globalAlpha = 1;

  // crosshair
  if (phase === 'flick' || phase === 'tracking' || phase === 'decision') {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pointer.x - 14, pointer.y); ctx.lineTo(pointer.x - 5, pointer.y);
    ctx.moveTo(pointer.x + 5, pointer.y); ctx.lineTo(pointer.x + 14, pointer.y);
    ctx.moveTo(pointer.x, pointer.y - 14); ctx.lineTo(pointer.x, pointer.y - 5);
    ctx.moveTo(pointer.x, pointer.y + 5); ctx.lineTo(pointer.x, pointer.y + 14);
    ctx.stroke();
  }

  scoreEl.textContent = totalScore().toLocaleString();
  comboEl.textContent = combo >= 3 ? `🔥 ×${combo}` : '';
  requestAnimationFrame(frame);
}

if (isBoardScreen) showBoardScreen(); else showAttract();
requestAnimationFrame(frame);
