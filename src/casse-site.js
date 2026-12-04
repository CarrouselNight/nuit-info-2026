// Le Casse-site : un casse-briques dont les briques sont les vrais éléments de la page d'accueil.
// Images, titres, étiquettes et textes du catalogue se font démolir un par un, écran après écran.
export function startCasseSite() {
  if (document.getElementById('smash')) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement, zone = document.getElementById('inventions');
  const SEL = '.card:not([hidden]) .card-art, .card:not([hidden]) h3, .card:not([hidden]) .card-tagline, .card:not([hidden]) .card-text, .card:not([hidden]) .tag, .chip, .section-head h2, .section-lead, .count';

  // ── habillage : canvas par-dessus la page + bandeau de score
  const wrap = document.createElement('div'); wrap.id = 'smash';
  wrap.innerHTML = `<canvas></canvas>
    <div class="smash-hud" role="status" aria-live="polite"><strong>Casse-site</strong><span id="smash-score">0</span><span id="smash-lives"></span><button id="smash-quit">Réparer la page</button></div>
    <p class="smash-tip" id="smash-tip">Souris ou flèches pour la raquette · clic ou Espace pour lancer · Échap pour arrêter</p>`;
  document.body.append(wrap);
  // les cartes doivent être à leur place définitive avant d'être mesurées
  document.body.classList.add('smashing');
  document.querySelectorAll('.reveal').forEach((n) => n.classList.add('in'));
  const canvas = wrap.querySelector('canvas'), ctx = canvas.getContext('2d');
  const prevOverflow = root.style.overflow, prevBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto'; root.style.overflow = 'hidden';
  zone.scrollIntoView({ block: 'start' });

  let W = 0, H = 0, bricks = [], parts = [], score = 0, lives = 3, screens = 0, held = true, over = false, raf = 0, last = performance.now();
  const TOP = 70;
  const pad = { x: innerWidth / 2, w: 150, h: 12 };
  const ball = { x: 0, y: 0, vx: 0, vy: 0, r: 9, speed: 520 };
  const keys = new Set();
  let ac = null;
  const beep = (f, d = 0.06) => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime; o.type = 'square'; o.frequency.value = f; a.gain.setValueAtTime(0.04, t); a.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); } catch { /* pas de son */ } };

  function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; collect(); }
  function collect() {
    bricks = [...zone.querySelectorAll(SEL)].filter((el) => !el.classList.contains('smashed'))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((b) => b.r.width > 8 && b.r.top >= TOP && b.r.bottom <= H - 120);
  }
  function hud() {
    wrap.querySelector('#smash-score').textContent = `Score : ${score}`;
    wrap.querySelector('#smash-lives').textContent = `Vies : ${'●'.repeat(Math.max(0, lives))}`;
  }
  function tip(t) { wrap.querySelector('#smash-tip').textContent = t; }
  function burst(r, color) { if (reduced) return; for (let i = 0; i < 12; i++) parts.push({ x: r.left + Math.random() * r.width, y: r.top + Math.random() * r.height, vx: (Math.random() - 0.5) * 320, vy: -Math.random() * 260, life: 0.7, color }); }

  function nextScreen() {
    const before = scrollY;
    scrollTo(0, scrollY + Math.round(H * 0.7));
    collect(); screens++;
    const end = zone.getBoundingClientRect().bottom < H * 0.45;
    if (!bricks.length && (scrollY === before || end)) return finish('Page démolie !', `Il ne reste plus rien du catalogue. Score : ${score}.`);
    if (!bricks.length) return nextScreen();
    held = true; ball.speed = Math.min(820, ball.speed + 40); tip('Écran suivant : clic ou Espace pour relancer');
  }
  function finish(title, text) { over = true; held = true; tip(`${title} ${text} Cliquez sur « Réparer la page » pour tout remettre.`); wrap.querySelector('#smash-quit').focus(); }

  function step(dt) {
    const dir = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    pad.x = Math.max(pad.w / 2, Math.min(W - pad.w / 2, pad.x + dir * 900 * dt));
    const py = H - 46;
    if (held) { ball.x = pad.x; ball.y = py - ball.r - 2; return; }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < TOP + ball.r) { ball.y = TOP + ball.r; ball.vy = Math.abs(ball.vy); }
    if (ball.vy > 0 && ball.y + ball.r >= py && ball.y < py + pad.h && Math.abs(ball.x - pad.x) < pad.w / 2 + ball.r) {
      const k = (ball.x - pad.x) / (pad.w / 2);            // l'angle dépend de l'endroit touché sur la raquette
      const a = -Math.PI / 2 + k * 1.05;
      ball.vx = Math.cos(a) * ball.speed; ball.vy = Math.sin(a) * ball.speed; beep(440);
    }
    for (let i = 0; i < bricks.length; i++) {
      const r = bricks[i].r;
      const cx = Math.max(r.left, Math.min(ball.x, r.right)), cy = Math.max(r.top, Math.min(ball.y, r.bottom));
      const dx = ball.x - cx, dy = ball.y - cy;
      if (dx * dx + dy * dy > ball.r * ball.r) continue;
      if (Math.abs(dx) > Math.abs(dy)) ball.vx = Math.sign(dx || 1) * Math.abs(ball.vx); else ball.vy = Math.sign(dy || 1) * Math.abs(ball.vy);
      bricks[i].el.classList.add('smashed'); burst(r, getComputedStyle(bricks[i].el).getPropertyValue('--accent') || '#d6b06a');
      bricks.splice(i, 1); score += 10; hud(); beep(660 + Math.random() * 300);
      break;
    }
    if (!bricks.length) return nextScreen();
    if (ball.y > H + 30) {
      lives--; hud(); beep(160, 0.25);
      if (lives <= 0) return finish('Partie terminée.', `Score : ${score}.`);
      held = true; tip('Balle perdue : clic ou Espace pour relancer');
    }
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(4,6,12,0.28)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(53,220,255,0.35)'; ctx.lineWidth = 1;
    for (const b of bricks) ctx.strokeRect(b.r.left + 0.5, b.r.top + 0.5, b.r.width, b.r.height);
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / 0.7); ctx.fillStyle = p.color.trim() || '#d6b06a'; ctx.fillRect(p.x, p.y, 5, 5); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#35dcff'; ctx.shadowColor = '#35dcff'; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.roundRect(pad.x - pad.w / 2, H - 46, pad.w, pad.h, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  }
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.033); last = now;
    if (!over) { step(dt / 2); if (!over) step(dt / 2); }
    for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; }
    parts = parts.filter((p) => p.life > 0);
    draw();
    raf = requestAnimationFrame(frame);
  }
  function launch() { if (!held || over) return; held = false; const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.7; ball.vx = Math.cos(a) * ball.speed; ball.vy = Math.sin(a) * ball.speed; tip(''); beep(520); }
  function quit() {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true);
    document.querySelectorAll('.smashed').forEach((el) => el.classList.remove('smashed'));
    root.style.overflow = prevOverflow; root.style.scrollBehavior = prevBehavior; wrap.remove();
    document.body.classList.remove('smashing');
    dispatchEvent(new CustomEvent('mrh:casse-fini')); // la mascotte revient
    document.getElementById('btn-smash')?.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); return quit(); }
    if (e.target.closest?.('#smash-quit')) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); launch(); }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); keys.add(e.code); }
  }
  function onKeyUp(e) { keys.delete(e.code); }
  addEventListener('resize', resize); addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);
  canvas.addEventListener('pointermove', (e) => { pad.x = e.clientX; });
  canvas.addEventListener('pointerdown', (e) => { pad.x = e.clientX; launch(); });
  wrap.querySelector('#smash-quit').addEventListener('click', quit);

  resize(); hud();
  if (!bricks.length) nextScreen();
  raf = requestAnimationFrame(frame);
}
