// Le Dédale du Temps : labyrinthe 2D aux couleurs du musée.
// Chaque porte déclenche un effet qui change avec le temps ; on tire dans les murs fissurés pour ouvrir des raccourcis.
const $ = (id) => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];

// ───────────── Réglages ─────────────
const COLORS = [
  { name: 'rouge', hex: '#ff5a4a' }, { name: 'verte', hex: '#57e06a' }, { name: 'bleue', hex: '#4fb8ff' },
  { name: 'jaune', hex: '#ffe66d' }, { name: 'violette', hex: '#b388ff' },
];
const LEVEL_TIME = 75, SPEED = 5.2, BULLET = 15, SHIFT_EVERY = 15;

// Effets des portes. `bad` = malus (annulé par la clé d'or).
const EFFECTS = [
  { id: 'bonus', label: 'Bonus +60', run: (g) => addPoints(60) },
  { id: 'inverse', label: 'Commandes inversées', bad: true, run: (g) => timed('inverse', 8) },
  { id: 'turbo', label: 'Turbo', run: (g) => timed('turbo', 8) },
  { id: 'malus', label: 'Malus −40', bad: true, run: (g) => addPoints(-40) },
  { id: 'triple', label: 'Triple tir', run: (g) => timed('triple', 12) },
  { id: 'teleport', label: 'Téléportation', run: (g) => { teleport(); } },
  { id: 'temps+', label: '+8 secondes', run: (g) => { g.time += 8; } },
  { id: 'miroir', label: 'Points inversés', bad: true, run: (g) => timed('miroir', 10) },
  { id: 'boussole', label: 'Boussole : le chemin s\'allume', run: (g) => timed('boussole', 6) },
  { id: 'glu', label: 'Glu : au ralenti', bad: true, run: (g) => timed('glu', 6) },
  { id: 'perforant', label: 'Tir perforant', run: (g) => timed('perforant', 12) },
  { id: 'brouillard', label: 'Brouillard', bad: true, run: (g) => timed('brouillard', 8) },
  { id: 'klaxon', label: 'Pouet ! +10', run: (g) => { addPoints(10); g.shake = 0.5; sfx.honk(); } },
  { id: 'temps-', label: '−6 secondes', bad: true, run: (g) => { g.time -= 6; } },
  { id: 'cle', label: 'Clé d\'or : le prochain malus est annulé', run: (g) => { g.shield = true; } },
];
const FX_NAMES = { inverse: 'commandes inversées', turbo: 'turbo', triple: 'triple tir', miroir: 'points inversés', boussole: 'boussole', glu: 'glu', perforant: 'tir perforant', brouillard: 'brouillard', passe: 'passe-muraille', frenesie: 'points ×2', reveal: 'murs révélés' };

// ───────────── État ─────────────
const g = {
  running: false, paused: false, pseudo: '', mode: 'solo', level: 1, score: 0, time: LEVEL_TIME, total: 0,
  doors: 0, shots: 0, walls: 0, shift: 0, shiftT: 0, fx: {}, shield: false, shake: 0,
  cols: 25, rows: 17, map: [], doorsList: [], bots: [], bullets: [], parts: [], exit: { x: 0, y: 0 },
  p: { x: 1.5, y: 1.5, dx: 1, dy: 0, stun: 0 }, last: [], lastT: [], path: null, mouse: null,
};
const keys = new Set();

// ───────────── Sons et musique (synthétisés : aucun fichier, libres de droits) ─────────────
let ac = null, soundOn = true, musicTimer = null;
function tone(f, d = 0.08, type = 'square', v = 0.05, slide = 0) {
  if (!ac || !soundOn) return;
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sfx = {
  shoot: () => tone(880, 0.07, 'square', 0.035, -500), wall: () => { tone(140, 0.18, 'sawtooth', 0.07, -80); tone(90, 0.25, 'triangle', 0.06); },
  miss: () => tone(200, 0.15, 'sawtooth', 0.05, -120), door: () => { tone(523, 0.07, 'triangle', 0.06); setTimeout(() => tone(784, 0.1, 'triangle', 0.06), 70); },
  bad: () => tone(196, 0.25, 'sawtooth', 0.06, -90), exit: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.07), i * 110)),
  honk: () => { tone(310, 0.18, 'sawtooth', 0.09); setTimeout(() => tone(233, 0.3, 'sawtooth', 0.09), 170); },
  secret: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'sine', 0.07), i * 70)),
  hit: () => tone(110, 0.3, 'square', 0.07, -60), over: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.07), i * 180)),
};
function startMusic() {
  clearInterval(musicTimer);
  const notes = [220, 262, 330, 392, 330, 262, 294, 349, 440, 349, 294, 247];
  let i = 0;
  musicTimer = setInterval(() => { if (!g.running || g.paused) return; tone(notes[i % notes.length] / 2, 0.22, 'triangle', 0.022); if (i % 4 === 0) tone(notes[(i + 5) % notes.length], 0.4, 'sine', 0.014); i++; }, 230);
}

// ───────────── Génération du labyrinthe ─────────────
// 0 = sol, 1 = mur plein, 2 = mur fissuré (destructible)
function build(level) {
  const cw = Math.min(12 + (level - 1) * 2, 20), ch = Math.min(8 + (level - 1), 13);
  g.cols = cw * 2 + 1; g.rows = ch * 2 + 1;
  const m = Array.from({ length: g.rows }, () => new Array(g.cols).fill(1));
  const seen = Array.from({ length: ch }, () => new Array(cw).fill(false));
  const stack = [[0, 0]]; seen[0][0] = true; m[1][1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => cx + dx >= 0 && cy + dy >= 0 && cx + dx < cw && cy + dy < ch && !seen[cy + dy][cx + dx]);
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = pick(opts);
    m[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = 0; m[(cy + dy) * 2 + 1][(cx + dx) * 2 + 1] = 0;
    seen[cy + dy][cx + dx] = true; stack.push([cx + dx, cy + dy]);
  }
  // quelques boucles, puis des murs fissurés entre deux couloirs
  const inner = [];
  for (let y = 1; y < g.rows - 1; y++) for (let x = 1; x < g.cols - 1; x++) {
    if (m[y][x] !== 1) continue;
    const h = m[y][x - 1] === 0 && m[y][x + 1] === 0 && x % 2 === 0 && y % 2 === 1;
    const v = m[y - 1][x] === 0 && m[y + 1][x] === 0 && y % 2 === 0 && x % 2 === 1;
    if (h || v) inner.push([x, y]);
  }
  inner.sort(() => Math.random() - 0.5);
  inner.slice(0, Math.floor(inner.length * 0.06)).forEach(([x, y]) => { m[y][x] = 0; });
  inner.slice(Math.floor(inner.length * 0.06), Math.floor(inner.length * 0.3)).forEach(([x, y]) => { m[y][x] = 2; });
  g.map = m;
  g.exit = { x: g.cols - 2, y: g.rows - 2 };
  // portes : dans les couloirs droits, jamais sur le départ ni la sortie
  g.doorsList = [];
  const spots = [];
  for (let y = 1; y < g.rows - 1; y++) for (let x = 1; x < g.cols - 1; x++) {
    if (m[y][x] !== 0 || (x < 4 && y < 4) || (x === g.exit.x && y === g.exit.y)) continue;
    const horiz = m[y][x - 1] === 0 && m[y][x + 1] === 0 && m[y - 1][x] !== 0 && m[y + 1][x] !== 0;
    const vert = m[y - 1][x] === 0 && m[y + 1][x] === 0 && m[y][x - 1] !== 0 && m[y][x + 1] !== 0;
    if (horiz || vert) spots.push({ x, y, horiz });
  }
  spots.sort(() => Math.random() - 0.5);
  for (const s of spots) {
    if (g.doorsList.length >= Math.round(cw * ch / 7)) break;
    if (g.doorsList.some((d) => Math.abs(d.x - s.x) + Math.abs(d.y - s.y) < 3)) continue;
    g.doorsList.push({ ...s, c: rnd(COLORS.length), uses: 0, cool: 0 });
  }
  // robots gardiens
  g.bots = [];
  if (g.mode === 'robots') for (let i = 0; i < Math.min(1 + level, 6); i++) {
    const t = freeTile(8); g.bots.push({ x: t.x + 0.5, y: t.y + 0.5, dx: 0, dy: 0, fire: 1 + Math.random() * 2, dead: 0 });
  }
  g.p.x = 1.5; g.p.y = 1.5; g.p.dx = 1; g.p.dy = 0; g.p.stun = 0;
  g.bullets = []; g.parts = []; g.fx = {}; g.last = []; g.lastT = []; g.path = null;
}
const solid = (x, y) => { const t = g.map[y]?.[x]; return t === undefined || t !== 0; };
function freeTile(minDist = 0) {
  for (let i = 0; i < 400; i++) {
    const x = 1 + rnd(g.cols - 2), y = 1 + rnd(g.rows - 2);
    if (g.map[y][x] === 0 && Math.hypot(x - g.p.x, y - g.p.y) >= minDist && !(x === g.exit.x && y === g.exit.y)) return { x, y };
  }
  return { x: 1, y: 1 };
}

// ───────────── Règles ─────────────
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1900); }
function addPoints(n) {
  if (g.fx.miroir > 0) n = -n;
  if (g.fx.frenesie > 0 && n > 0) n *= 2;
  g.score = Math.max(0, g.score + n);
  burst(g.p.x, g.p.y, n >= 0 ? '#ffe66d' : '#ff5a4a', 10);
}
function timed(name, secs) { g.fx[name] = secs; onFx?.(name, secs); if (name === 'boussole') g.path = findPath(); }
function teleport() { const t = freeTile(6); burst(g.p.x, g.p.y, '#b388ff', 24); g.p.x = t.x + 0.5; g.p.y = t.y + 0.5; burst(g.p.x, g.p.y, '#b388ff', 24); }
function burst(x, y, color, n = 12) { if (reduced) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 1 + Math.random() * 4; g.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, color }); } }

function crossDoor(d) {
  d.cool = 2.5; g.doors++;
  const now = performance.now();
  g.last.push(d.c); g.lastT.push(now); if (g.last.length > 5) { g.last.shift(); g.lastT.shift(); }
  if (secret()) { d.uses++; return; }
  const e = EFFECTS[(d.c * 3 + g.shift + d.uses * 4) % EFFECTS.length];
  d.uses++;
  if (e.bad && g.shield) { g.shield = false; toast(`Clé d'or : « ${e.label} » annulé`); sfx.door(); return; }
  e.run(g); toast(`Porte ${COLORS[d.c].name} : ${e.label}`);
  (e.bad ? sfx.bad : sfx.door)();
}
// suites de portes secrètes (décrites dans le README)
function secret() {
  const n = g.last.length, L = g.last.slice(-3).join('');
  if (n >= 3 && L === '012') { g.score += 300; timed('reveal', 6); done('Arc-en-ciel ! +300 et murs fissurés révélés'); return true; }
  if (n >= 3 && g.last[n - 1] === g.last[n - 2] && g.last[n - 2] === g.last[n - 3]) { timed('passe', 5); done('Passe-muraille : traversez les murs pendant 5 s'); return true; }
  if (n >= 3 && L === '334') {
    const side = [[-1, 0], [0, -1], [1, 0], [0, 1]].find(([dx, dy]) => !solid(g.exit.x + dx, g.exit.y + dy)) || [0, 0];
    g.p.x = g.exit.x + side[0] + 0.5; g.p.y = g.exit.y + side[1] + 0.5;
    done('La Faille : vous voilà à côté de la machine'); return true;
  }
  if (n >= 5 && g.lastT[n - 1] - g.lastT[n - 5] < 8000 && !(g.fx.frenesie > 0)) { timed('frenesie', 10); done('Frénésie : points ×2 pendant 10 s'); return true; }
  return false;
  function done(msg) { toast(msg); sfx.secret(); burst(g.p.x, g.p.y, '#ffffff', 40); g.last.length = 0; g.lastT.length = 0; }
}
function findPath() {
  const sx = Math.floor(g.p.x), sy = Math.floor(g.p.y), prev = new Map([[`${sx},${sy}`, null]]), q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === g.exit.x && y === g.exit.y) { const out = []; let k = `${x},${y}`; while (k) { out.push(k.split(',').map(Number)); k = prev.get(k); } return out; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (!prev.has(k) && g.map[y + dy]?.[x + dx] === 0) { prev.set(k, `${x},${y}`); q.push([x + dx, y + dy]); } }
  }
  return null;
}
function shoot(dx, dy) {
  if (!g.running || g.paused || g.p.stun > 0) return;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  g.shots++; sfx.shoot();
  const angles = g.fx.triple > 0 ? [-0.22, 0, 0.22] : [0];
  for (const a of angles) { const c = Math.cos(a), s = Math.sin(a); g.bullets.push({ x: g.p.x, y: g.p.y, vx: (dx * c - dy * s) * BULLET, vy: (dx * s + dy * c) * BULLET, mine: true, pierce: g.fx.perforant > 0 ? 3 : 0, life: 1.6 }); }
}

// ───────────── Boucle ─────────────
function move(o, vx, vy, dt, r, ghost) {
  const tryAxis = (nx, ny) => { for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const tx = Math.floor(nx + ox), ty = Math.floor(ny + oy); if (ghost ? (tx <= 0 || ty <= 0 || tx >= g.cols - 1 || ty >= g.rows - 1) : solid(tx, ty)) return false; } return true; };
  const nx = o.x + vx * dt; if (tryAxis(nx, o.y)) o.x = nx; else if (o.bounce) o.dx = -o.dx;
  const ny = o.y + vy * dt; if (tryAxis(o.x, ny)) o.y = ny; else if (o.bounce) o.dy = -o.dy;
}
function update(dt) {
  g.time -= dt; g.total += dt; g.shake = Math.max(0, g.shake - dt);
  g.shiftT += dt; if (g.shiftT >= SHIFT_EVERY) { g.shiftT = 0; g.shift = (g.shift + 1) % EFFECTS.length; toast('Les portes changent d\'humeur…'); }
  for (const k of Object.keys(g.fx)) { g.fx[k] -= dt; if (g.fx[k] <= 0) { delete g.fx[k]; if (k === 'passe' && solid(Math.floor(g.p.x), Math.floor(g.p.y))) { const t = freeTile(0); g.p.x = t.x + 0.5; g.p.y = t.y + 0.5; } } }

  // joueur
  const p = g.p; p.stun = Math.max(0, p.stun - dt);
  let ix = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  let iy = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
  if (g.fx.inverse > 0) { ix = -ix; iy = -iy; }
  if ((ix || iy) && p.stun <= 0) {
    const l = Math.hypot(ix, iy), sp = SPEED * (g.fx.turbo > 0 ? 1.7 : 1) * (g.fx.glu > 0 ? 0.55 : 1);
    p.dx = ix / l; p.dy = iy / l;
    move(p, p.dx * sp, p.dy * sp, dt, 0.3, g.fx.passe > 0);
  }
  for (const d of g.doorsList) {
    d.cool = Math.max(0, d.cool - dt);
    if (d.cool <= 0 && Math.floor(p.x) === d.x && Math.floor(p.y) === d.y) crossDoor(d);
  }
  if (Math.floor(p.x) === g.exit.x && Math.floor(p.y) === g.exit.y) return nextLevel();

  // robots
  for (const b of g.bots) {
    if (b.dead > 0) { b.dead -= dt; if (b.dead <= 0) { const t = freeTile(8); b.x = t.x + 0.5; b.y = t.y + 0.5; } continue; }
    const cx = Math.floor(b.x) + 0.5, cy = Math.floor(b.y) + 0.5;
    if ((!b.dx && !b.dy) || (Math.abs(b.x - cx) < 0.06 && Math.abs(b.y - cy) < 0.06 && Math.random() < 0.5) || solid(Math.floor(b.x + b.dx * 0.6), Math.floor(b.y + b.dy * 0.6))) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !solid(Math.floor(cx + dx), Math.floor(cy + dy)) && !(dx === -b.dx && dy === -b.dy && Math.random() < 0.8));
      if (opts.length) { [b.dx, b.dy] = pick(opts); b.x = cx; b.y = cy; }
    }
    b.x += b.dx * 2.4 * dt; b.y += b.dy * 2.4 * dt;
    b.fire -= dt;
    const dx = p.x - b.x, dy = p.y - b.y, dist = Math.hypot(dx, dy);
    if (b.fire <= 0 && dist < 8 && (Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5) && clear(b.x, b.y, p.x, p.y)) { b.fire = 1.7; g.bullets.push({ x: b.x, y: b.y, vx: dx / dist * 9, vy: dy / dist * 9, mine: false, pierce: 0, life: 2 }); tone(300, 0.1, 'sawtooth', 0.03, -120); }
    if (dist < 0.6) { hurt(30); b.dead = 3; burst(b.x, b.y, '#ff8a3a', 20); }
  }
  // tirs
  for (const s of g.bullets) {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
    const tx = Math.floor(s.x), ty = Math.floor(s.y), t = g.map[ty]?.[tx];
    if (t === undefined) { s.life = 0; continue; }
    if (t !== 0) {
      const border = tx === 0 || ty === 0 || tx === g.cols - 1 || ty === g.rows - 1;
      if (t === 2 && !border) { g.map[ty][tx] = 0; if (s.mine) { g.walls++; addPoints(15); } burst(tx + 0.5, ty + 0.5, '#9fb3c8', 22); sfx.wall(); g.shake = 0.18; if (g.path) g.path = findPath(); if (s.pierce-- <= 0) s.life = 0; }
      else { if (s.mine) { g.time -= 2; toast('Mur plein : −2 secondes'); sfx.miss(); } burst(s.x, s.y, '#ff5a4a', 6); s.life = 0; }
      continue;
    }
    if (s.mine) { for (const b of g.bots) if (b.dead <= 0 && Math.hypot(b.x - s.x, b.y - s.y) < 0.45) { b.dead = 4; addPoints(40); burst(b.x, b.y, '#ff8a3a', 26); sfx.wall(); s.life = 0; toast('Robot hors service : +40'); } }
    else if (Math.hypot(p.x - s.x, p.y - s.y) < 0.38) { hurt(25); s.life = 0; }
  }
  g.bullets = g.bullets.filter((s) => s.life > 0);
  for (const q of g.parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.93; q.vy *= 0.93; }
  g.parts = g.parts.filter((q) => q.life > 0);
  if (g.time <= 0) gameOver();
}
function clear(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3); for (let i = 1; i < n; i++) if (solid(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n))) return false; return true; }
function hurt(n) { g.score = Math.max(0, g.score - n); g.p.stun = 0.6; g.shake = 0.35; sfx.hit(); toast(`Touché : −${n}`); burst(g.p.x, g.p.y, '#ff5a4a', 16); }
function nextLevel() {
  const bonus = 200 + Math.ceil(g.time) * 5;
  g.score += bonus; sfx.exit(); g.level++;
  build(g.level); g.time = LEVEL_TIME;
  toast(`Machine atteinte ! +${bonus} · niveau ${g.level}`);
}

// ───────────── Dessin ─────────────
let T = 24, ox = 0, oy = 0;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
}
function draw(now) {
  const w = canvas.width, h = canvas.height;
  T = Math.floor(Math.min(w / g.cols, h / g.rows)); ox = Math.floor((w - T * g.cols) / 2); oy = Math.floor((h - T * g.rows) / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a11'; ctx.fillRect(0, 0, w, h);
  if (!g.map.length) return;
  const sh = g.shake > 0 && !reduced ? g.shake * T * 0.5 : 0;
  ctx.translate(ox + (Math.random() - 0.5) * sh, oy + (Math.random() - 0.5) * sh);
  const t = now / 1000, reveal = g.fx.reveal > 0;
  // sol + murs
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
    const v = g.map[y][x], px = x * T, py = y * T;
    if (v === 0) { ctx.fillStyle = (x + y) % 2 ? '#0c121d' : '#0e1522'; ctx.fillRect(px, py, T, T); continue; }
    const gr = ctx.createLinearGradient(px, py, px, py + T);
    gr.addColorStop(0, v === 2 && reveal ? '#7a5a2a' : '#2b3646'); gr.addColorStop(1, v === 2 && reveal ? '#4a3414' : '#1a2230');
    ctx.fillStyle = gr; ctx.fillRect(px, py, T, T);
    ctx.fillStyle = 'rgba(53,220,255,0.16)'; ctx.fillRect(px, py, T, Math.max(1, T * 0.07));
    if (v === 2) { // fissures discrètes
      ctx.strokeStyle = reveal ? '#ffd27a' : 'rgba(160,180,205,0.42)'; ctx.lineWidth = Math.max(1, T * 0.05); ctx.beginPath();
      ctx.moveTo(px + T * 0.25, py + T * 0.15); ctx.lineTo(px + T * 0.5, py + T * 0.45); ctx.lineTo(px + T * 0.35, py + T * 0.7); ctx.moveTo(px + T * 0.5, py + T * 0.45); ctx.lineTo(px + T * 0.78, py + T * 0.62); ctx.stroke();
    }
  }
  // boussole
  if (g.fx.boussole > 0 && g.path) { ctx.fillStyle = 'rgba(53,220,255,0.85)'; g.path.forEach(([x, y], i) => { if ((i + Math.floor(t * 6)) % 2 === 0) { ctx.beginPath(); ctx.arc((x + 0.5) * T, (y + 0.5) * T, T * 0.11, 0, 7); ctx.fill(); } }); }
  // portes
  for (const d of g.doorsList) {
    const c = COLORS[d.c].hex, a = d.cool > 0 ? 0.22 : 0.75 + Math.sin(t * 4 + d.x) * 0.25;
    ctx.globalAlpha = a; ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = T * 0.6;
    if (d.horiz) ctx.fillRect((d.x + 0.38) * T, d.y * T + 2, T * 0.24, T - 4); else ctx.fillRect(d.x * T + 2, (d.y + 0.38) * T, T - 4, T * 0.24);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }
  // sortie : la machine
  const ex = (g.exit.x + 0.5) * T, ey = (g.exit.y + 0.5) * T;
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = i ? 'rgba(53,220,255,0.8)' : '#d6b06a'; ctx.lineWidth = T * (0.1 - i * 0.02); ctx.beginPath(); ctx.arc(ex, ey, T * (0.42 - i * 0.11), t * (i + 1), t * (i + 1) + 4.6); ctx.stroke(); }
  // robots
  for (const b of g.bots) { if (b.dead > 0) continue; ctx.fillStyle = '#ff8a3a'; ctx.shadowColor = '#ff8a3a'; ctx.shadowBlur = T * 0.5; ctx.fillRect((b.x - 0.28) * T, (b.y - 0.28) * T, T * 0.56, T * 0.56); ctx.shadowBlur = 0; ctx.fillStyle = '#1a0d04'; ctx.fillRect((b.x - 0.16) * T, (b.y - 0.1) * T, T * 0.1, T * 0.1); ctx.fillRect((b.x + 0.06) * T, (b.y - 0.1) * T, T * 0.1, T * 0.1); }
  // tirs + particules
  for (const s of g.bullets) { ctx.fillStyle = s.mine ? '#ffffff' : '#ff8a3a'; ctx.shadowColor = s.mine ? '#35dcff' : '#ff8a3a'; ctx.shadowBlur = T * 0.5; ctx.beginPath(); ctx.arc(s.x * T, s.y * T, T * 0.11, 0, 7); ctx.fill(); }
  ctx.shadowBlur = 0;
  for (const q of g.parts) { ctx.globalAlpha = Math.min(1, q.life * 2); ctx.fillStyle = q.color; ctx.fillRect(q.x * T - 2, q.y * T - 2, Math.max(2, T * 0.1), Math.max(2, T * 0.1)); }
  ctx.globalAlpha = 1;
  // joueur
  const p = g.p, pxl = p.x * T, pyl = p.y * T;
  ctx.globalAlpha = g.fx.passe > 0 ? 0.55 : p.stun > 0 ? 0.5 : 1;
  ctx.fillStyle = '#f3efe7'; ctx.shadowColor = g.shield ? '#ffd27a' : '#35dcff'; ctx.shadowBlur = T * 0.7;
  ctx.beginPath(); ctx.arc(pxl, pyl, T * 0.3, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#d6b06a'; ctx.beginPath(); ctx.arc(pxl + p.dx * T * 0.2, pyl + p.dy * T * 0.2, T * 0.11, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
  // brouillard
  if (g.fx.brouillard > 0) { const f = ctx.createRadialGradient(pxl, pyl, T * 1.2, pxl, pyl, T * 3.6); f.addColorStop(0, 'rgba(4,6,12,0)'); f.addColorStop(1, 'rgba(4,6,12,0.97)'); ctx.fillStyle = f; ctx.fillRect(-ox, -oy, w, h); }
}
function hud() {
  $('h-time').textContent = Math.max(0, Math.ceil(g.time)); $('h-time').classList.toggle('low', g.time < 12);
  $('h-score').textContent = g.score; $('h-doors').textContent = g.doors; $('h-level').textContent = g.level;
  const fx = Object.keys(g.fx).map((k) => `${FX_NAMES[k] || k} ${Math.ceil(g.fx[k])} s`); if (g.shield) fx.push('clé d\'or');
  $('h-fx').textContent = fx.length ? fx.join(' · ') : 'aucun';
}
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (g.running && !g.paused) { update(dt); hud(); }
  draw(now);
  requestAnimationFrame(frame);
}

// ───────────── Classements : serveur si disponible, sinon navigateur ─────────────
const API = './api/scores', LS = 'dedale-scores';
let scores = [], fromServer = false, sortKey = 'score', myId = null;
async function loadScores() {
  try { const r = await fetch(API, { headers: { Accept: 'application/json' } }); if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw 0; scores = await r.json(); fromServer = true; }
  catch { fromServer = false; try { scores = JSON.parse(localStorage.getItem(LS) || '[]'); } catch { scores = []; } }
  renderScores();
}
async function saveScore(entry) {
  if (fromServer) { try { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) }); if (r.ok) { scores = await r.json(); return renderScores(); } } catch { /* on retombe sur le classement local */ } fromServer = false; }
  scores.push(entry); scores.sort((a, b) => b.score - a.score); scores = scores.slice(0, 100);
  try { localStorage.setItem(LS, JSON.stringify(scores)); } catch { /* stockage indisponible */ }
  renderScores();
}
function renderScores() {
  $('lb-source').textContent = fromServer ? 'Classement du serveur, commun à tous les joueurs.' : 'Classement enregistré dans ce navigateur (serveur de scores indisponible).';
  const list = $('lb'); list.textContent = '';
  const rows = [...scores].sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0)).slice(0, 10);
  if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Aucune partie enregistrée. À vous !'; return list.append(li); }
  for (const r of rows) {
    const li = document.createElement('li'); if (r.id && r.id === myId) li.className = 'me';
    const name = document.createElement('span'); name.textContent = r.pseudo;
    const mode = document.createElement('small'); mode.textContent = r.mode === 'robots' ? ' · robots' : '';
    name.append(mode);
    const val = document.createElement('strong'); val.textContent = r[sortKey] || 0;
    li.append(name, val); list.append(li);
  }
}
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  sortKey = b.dataset.sort; document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b))); renderScores();
});

// ───────────── Début, fin, commandes ─────────────
function start(pseudo, mode) {
  ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.();
  Object.assign(g, { running: true, paused: false, pseudo, mode, level: 1, score: 0, time: LEVEL_TIME, total: 0, doors: 0, shots: 0, walls: 0, shift: rnd(EFFECTS.length), shiftT: 0, shield: false });
  build(1); $('overlay').hidden = true; canvas.focus(); startMusic(); hud();
  toast('Trouvez la machine dorée !');
}
function gameOver() {
  g.running = false; sfx.over(); clearInterval(musicTimer);
  myId = `${Date.now()}-${rnd(1e6)}`;
  saveScore({ id: myId, pseudo: g.pseudo, mode: g.mode, score: g.score, doors: g.doors, level: g.level, walls: g.walls, shots: g.shots, date: new Date().toISOString() });
  $('o-title').textContent = 'Le temps est écoulé';
  $('o-text').textContent = `${g.pseudo}, vous avez atteint le niveau ${g.level} avec ${g.score} points : ${g.doors} portes franchies, ${g.walls} murs cassés, ${g.shots} tirs.`;
  $('btn-start').textContent = 'Rejouer'; $('overlay').hidden = false; $('btn-start').focus();
  onOver?.();
}
$('start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const pseudo = $('pseudo').value.trim().slice(0, 16) || 'Nuitudiant';
  try { localStorage.setItem('dedale-pseudo', pseudo); } catch { /* sans importance */ }
  start(pseudo, new FormData(e.target).get('mode'));
});
try { $('pseudo').value = localStorage.getItem('dedale-pseudo') || ''; } catch { /* sans importance */ }

const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
addEventListener('keydown', (e) => {
  if (e.target.closest('input, button, dialog')) return;
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) shoot(g.p.dx, g.p.dy);
  else if (e.code === 'KeyP' && g.running) { g.paused = !g.paused; toast(g.paused ? 'Pause' : 'Reprise'); }
  else keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
  const mx = ((e.clientX - r.left) * k - ox) / T, my = ((e.clientY - r.top) * k - oy) / T;
  shoot(mx - g.p.x, my - g.p.y);
});
document.querySelectorAll('.pad button').forEach((b) => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (k === 'Space') shoot(g.p.dx, g.p.dy); else keys.add(k); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => keys.delete(k));
});
$('btn-help').addEventListener('click', () => $('help').showModal());
$('btn-sound').addEventListener('click', (e) => { soundOn = !soundOn; e.target.setAttribute('aria-pressed', String(soundOn)); e.target.textContent = `Son : ${soundOn ? 'oui' : 'non'}`; });
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden && g.running) g.paused = true; });

resize(); build(1); loadScores(); requestAnimationFrame(frame);

// ───────────── Disquette, la mascotte : elle explique par écrit ce que le jeu signale par le son ─────────────
let onFx = null, onOver = null;
import('./mascotte.js').then(({ initMascotte }) => {
  const m = initMascotte({ page: 'dedale' });
  const help = { label: "Voir l’aide", run: () => $('help').showModal() };
  const BAD = { inverse: 'Commandes inversées : gauche et droite, haut et bas sont échangés', miroir: 'Points inversés : chaque porte vous retire des points', glu: 'Glu : vous avancez au ralenti' };
  let best = 0; try { best = Math.max(0, ...JSON.parse(localStorage.getItem('dedale-scores') || '[]').map((r) => r.score || 0)); } catch { best = 0; }
  setTimeout(() => m.say('Avant de jouer : Espace tire. Un mur fissuré cède et ouvre un raccourci, un mur plein vous fait perdre du temps.', { prio: 2, once: 'dedale', actions: [help] }), 900);
  // blocage : le formulaire refuse de partir sans pseudo ; Disquette propose de le remplir
  $('pseudo').addEventListener('invalid', () => m.say('Il manque un pseudo pour lancer la partie et entrer au classement. Je peux en mettre un pour vous.', { prio: 3, mood: 'worry', actions: [{ label: 'Jouer sous « Nuitudiant »', primary: true, run: () => { $('pseudo').value = 'Nuitudiant'; $('start-form').requestSubmit(); } }] }));
  onFx = (name, secs) => { if (BAD[name]) m.say(`${BAD[name]} pendant ${secs} secondes.`, { prio: 3, mood: 'worry' }); else m.say(`Effet « ${FX_NAMES[name] || name} » pendant ${secs} secondes.`, { prio: 1 }); };
  onOver = () => {
    if (g.score > best) { m.say(`Nouveau record personnel : ${g.score} points (l'ancien était de ${best}).`, { prio: 2, mood: 'happy' }); best = g.score; }
    else m.say(`${g.score} points. Votre record reste ${best}. Les séquences de portes cachées rapportent gros : elles sont dans l'aide.`, { prio: 2, actions: [help] });
  };
  m.setIdle(() => (g.running && !g.paused ? { text: 'Le chrono tourne et vous ne bougez plus ! Flèches ou Z Q S D pour avancer, Espace pour tirer.' } : { text: 'Prêt ? Entrée lance la partie. Le mode « robots » ajoute des adversaires qui tirent.', actions: [help] }));
  m.setHelp(() => ({ text: 'But : trouver la machine dorée avant la fin du chrono. Chaque porte a un effet, parfois caché. Tirez dans les murs fissurés pour créer des raccourcis.', actions: [help] }));
});
