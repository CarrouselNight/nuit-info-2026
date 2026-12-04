// Le renard : la touche % le fait venir. Il fait d'abord le tour de l'écran en marchant sur les bords (murs et plafond
// compris), puis il joue avec le visiteur : il chasse la souris — le pointeur — et lui bondit dessus comme un renard qui
// mulote, saute à chaque % (salto tous les trois sauts), aime les caresses (clic), s'assoit puis s'endort si on l'oublie,
// et s'en va après deux clics rapides. % n'est utilisé par rien d'autre sur le site (Espace, flèches, ZQSD, 2006, Konami,
// Alt+M restent libres). Pendant les jeux (vol, combat, casse-musée, casse-site), il ne vient pas, et s'il est déjà là,
// il s'éclipse jusqu'à la fin de la partie. Il ne gêne jamais l'interface : pas de bond sur un bouton, et s'il en cache un,
// le clic passe au travers.
// Dessin vectoriel et sons synthétisés : aucun fichier à charger.

const BUSY = ['flying', 'playing', 'battling', 'smashing'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const busy = () => BUSY.some((c) => document.body.classList.contains(c));
// éléments de l'interface que le renard ne doit jamais bloquer (Disquette, la mascotte, comprise)
const UI = 'a[href], button, input, select, textarea, label, summary, [role="button"], [contenteditable], .mq';

const ORANGE = '#e8742c', DARK = '#b9551b', CREAM = '#f6e7d2', INK = '#24160f';
const leg = (fill) => `<rect x="-3.2" y="-2" width="6.4" height="26" rx="3.2" fill="${fill}"/><rect x="-3.2" y="13" width="6.4" height="11" rx="3.2" fill="${INK}"/>`;
const SVG = `<svg viewBox="0 0 120 90" width="120" height="90" aria-hidden="true">
  <g class="r-all">
    <g class="r-leg r-fb" transform="translate(44 62)">${leg(DARK)}</g>
    <g class="r-leg r-ff" transform="translate(82 62)">${leg(DARK)}</g>
    <g class="r-tail" transform="translate(34 54)">
      <path d="M2 0 C -10 0 -24 -4 -30 -15 C -34 -24 -30 -33 -22 -31 C -19 -20 -8 -9 6 -5 Z" fill="${ORANGE}"/>
      <path d="M-30 -15 C -34 -24 -30 -33 -22 -31 C -23 -27 -24 -23 -24 -19 C -26 -17 -28 -16 -30 -15 Z" fill="${CREAM}"/>
    </g>
    <path d="M30 56 C 30 46 44 43 60 44 C 74 45 86 45 90 52 C 93 60 82 68 60 68 C 42 68 30 64 30 56 Z" fill="${ORANGE}"/>
    <ellipse cx="84" cy="58" rx="6" ry="8" fill="${CREAM}"/>
    <g class="r-head" transform="translate(84 50)">
      <path d="M0 -12 L 2 -28 L 10 -16 Z" fill="${DARK}"/>
      <path d="M-6 -4 C -6 -14 4 -18 12 -16 C 20 -14 26 -10 32 -6 C 29 -3 22 -1 14 0 C 6 2 -4 2 -6 -4 Z" fill="${ORANGE}"/>
      <path d="M12 -1 C 20 -1 26 -3 31 -5 C 26 0 18 3 12 2 Z" fill="${CREAM}"/>
      <path d="M4 -14 L 9 -30 L 15 -15 Z" fill="${ORANGE}"/>
      <path d="M7 -17 L 9 -25 L 12 -17 Z" fill="${INK}"/>
      <ellipse class="r-eye" cx="15" cy="-10" rx="1.8" ry="2.2" fill="${INK}"/>
      <circle cx="32" cy="-6" r="2.2" fill="${INK}"/>
    </g>
    <g class="r-leg r-nb" transform="translate(40 63)">${leg(ORANGE)}</g>
    <g class="r-leg r-nf" transform="translate(78 63)">${leg(ORANGE)}</g>
  </g>
  <g class="r-curl" style="display:none">
    <ellipse cx="58" cy="74" rx="30" ry="13" fill="${ORANGE}"/>
    <path d="M30 76 C 30 90 72 93 94 82 C 86 87 54 89 40 80 Z" fill="${ORANGE}"/>
    <ellipse cx="90" cy="82" rx="7" ry="4.5" fill="${CREAM}"/>
    <ellipse cx="80" cy="67" rx="11" ry="8" fill="${ORANGE}"/>
    <path d="M73 62 L 75 51 L 82 60 Z" fill="${ORANGE}"/><path d="M75 59 L 76 54 L 79 59 Z" fill="${INK}"/>
    <path d="M80 67 q 3 2 6 0" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="91" cy="69" r="1.8" fill="${INK}"/>
  </g>
</svg>`;

const CSS = `
#renard { position: fixed; left: 0; top: 0; width: 120px; height: 90px; z-index: 60; transform-origin: 60px 86px; will-change: transform;
  cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: opacity .3s; }
#renard svg { display: block; overflow: visible; filter: drop-shadow(0 3px 4px rgba(0,0,0,.28)); }
#renard.hidden { opacity: 0; pointer-events: none; }
#renard.traverse { pointer-events: none; cursor: auto; }
.renard-bulle { position: fixed; left: 0; top: 0; z-index: 61; pointer-events: none; padding: 6px 11px; border-radius: 12px; background: #fff8ee; color: #2a1a10;
  font: 600 14px/1.3 "Segoe UI", system-ui, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.25); white-space: nowrap; transition: opacity .25s; }
.renard-bulle[hidden] { display: none; }
.renard-fx { position: fixed; z-index: 61; pointer-events: none; font: 700 20px/1 system-ui, sans-serif; animation: renard-monte 1.3s ease-out forwards; }
.renard-fx.z { color: #d9ecff; font-style: italic; font-size: 17px; text-shadow: 0 1px 3px rgba(0,0,0,.5); animation-duration: 2.2s; }
@keyframes renard-monte { from { transform: translate(-50%, 0) scale(.7); opacity: 0; } 15% { opacity: 1; } to { transform: translate(calc(-50% + var(--dx, 0px)), -70px) scale(1.15); opacity: 0; } }
`;

let fox = null; // créé à la première pression sur %

// % : Maj+ù en AZERTY, Maj+5 en QWERTY ; on lit le caractère (e.key), pas la position de la touche.
// Ctrl ou Cmd : raccourci du navigateur, ignoré ; AltGr (Ctrl+Alt) accepté pour les claviers qui en ont besoin.
addEventListener('keydown', (e) => {
  if (e.key !== '%' || e.repeat || e.isComposing || e.metaKey || (e.ctrlKey && !e.altKey)) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]') || busy()) return; // on tape du texte, ou on joue
  if (!fox) fox = createFox(); else fox.appel();
});

function createFox() {
  if (!document.getElementById('renard-css')) {
    const st = document.createElement('style'); st.id = 'renard-css'; st.textContent = CSS; document.head.append(st);
  }
  const el = document.createElement('div'); el.id = 'renard'; el.innerHTML = SVG;
  const bubble = document.createElement('div'); bubble.className = 'renard-bulle'; bubble.hidden = true; bubble.setAttribute('aria-hidden', 'true');
  document.body.append(el, bubble);
  const q = (s) => el.querySelector(s);
  const parts = { all: q('.r-all'), curl: q('.r-curl'), tail: q('.r-tail'), head: q('.r-head'), eye: q('.r-eye'), nf: q('.r-nf'), ff: q('.r-ff'), nb: q('.r-nb'), fb: q('.r-fb') };
  const PIV = { nf: [78, 63], ff: [82, 62], nb: [40, 63], fb: [44, 62], tail: [34, 54], head: [84, 50] };

  // ───────────── Sons ─────────────
  let ac = null;
  function yip(n = 2) {
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { return; }
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.11;
      o.type = 'triangle'; o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(1350, t + 0.07);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.1);
    }
  }

  // ───────────── État ─────────────
  const M = 4; // les pattes touchent le bord de l'écran
  const S = {
    mode: 'enter', x: -70, y: innerHeight - M, vx: 0, vy: 0, dir: 1, angle: 0, targetAngle: 0, spin: 0,
    phase: 0, gait: 0, t: 0, idle: 0, cool: 1.5, lap: 0, hops: 0, blink: 2, wander: null, pause: 0, crouch: 0, pounce: null,
    pose: 'stand', wag: 0, happy: 0, zzz: 0, lastTap: 0, hiddenForGame: false, sayTimer: 0, look: 0,
  };
  const ptr = { x: innerWidth / 2, y: innerHeight / 2, t: -1e9, ui: false };
  const now = () => performance.now() / 1000;
  const scale = () => (innerWidth < 640 ? 0.8 : 1.25);
  const floorY = () => innerHeight - M;

  function say(text, secs = 2.4) {
    bubble.textContent = text; bubble.hidden = false; S.sayTimer = secs;
  }
  function burst(char, n, cls = '') {
    const s = scale(), hx = S.x + S.dir * 30 * s, hy = S.y - 70 * s;
    for (let i = 0; i < n; i++) {
      const f = document.createElement('span'); f.className = `renard-fx ${cls}`; f.textContent = char;
      f.style.left = `${hx + (Math.random() - 0.5) * 30}px`; f.style.top = `${hy}px`; f.style.setProperty('--dx', `${(Math.random() - 0.5) * 50}px`);
      f.style.animationDelay = `${i * 0.12}s`; f.style.color = cls ? '' : '#ff5d7a';
      f.addEventListener('animationend', () => f.remove()); document.body.append(f);
    }
  }

  // ───────────── Entrées ─────────────
  // ce que le renard cache à cet endroit
  function under(x, y) { el.style.pointerEvents = 'none'; const u = document.elementFromPoint(x, y); el.style.pointerEvents = ''; return u; }
  function overUI(x, y, target) { return !!(target && !el.contains(target) ? target : under(x, y))?.closest?.(UI); }
  const onMove = (e) => {
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = now(); ptr.ui = overUI(e.clientX, e.clientY, e.target);
    el.classList.toggle('traverse', ptr.ui); // pointeur sur un bouton : le renard laisse passer le clic
  };
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onMove, { passive: true });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    // écran tactile (pas de survol) : un toucher sur le renard posé sur un bouton va au bouton
    const ui = under(e.clientX, e.clientY)?.closest?.(UI);
    if (ui) { ui.focus?.(); ui.click(); return; }
    const t = now();
    if (t - S.lastTap < 0.35) { leave(); return; }  // deux clics rapides : il s'en va
    S.lastTap = t;
    pet();
  });

  function wake() {
    if (S.mode !== 'sleep') return false;
    S.mode = 'play'; S.idle = 0; say(pick(['Hein ? Je ne dormais pas.', 'Mmh… déjà ?', '*bâille*'])); return true;
  }
  function grounded() { return S.mode === 'play' || S.mode === 'sit'; }
  function hop(power = 620) {
    S.vy = -power; S.vx = 0; S.mode = 'air'; S.pounce = null;
  }
  function pet() {
    if (S.mode === 'leave' || S.hiddenForGame) return;
    if (!wake()) say(pick(['♥', 'Encore des caresses !', 'Hihi, ça chatouille.', 'Je t\'aime bien, toi.']), 1.8);
    S.idle = 0; S.happy = 2.5; burst('♥', 3); yip(2);
    if (grounded() && !reduced) hop(420);
  }
  function appel() {
    if (S.mode === 'leave' || S.hiddenForGame) return;
    S.idle = 0;
    if (wake()) return;
    if (S.mode === 'lap' || S.mode === 'enter' || S.mode === 'air' || S.mode === 'crouch') return;
    S.hops++;
    if (reduced) { S.happy = 1.5; burst('♥', 1); return; }
    hop(S.hops % 3 === 0 ? 820 : 640);
    if (S.hops % 3 === 0) { S.spin = Math.PI * 2; say('Salto !', 1.4); } else if (Math.random() < 0.3) say('Hop !', 1);
  }
  function leave() {
    if (S.mode === 'leave') return;
    say(pick(['À plus ! % pour me rappeler.', 'Je file ! % si je te manque.']), 2.2);
    S.angle = S.targetAngle = 0; S.spin = 0;
    if (S.mode !== 'play' && S.mode !== 'sit' && S.mode !== 'sleep') { S.y = floorY(); S.vy = 0; }
    S.mode = 'leave'; S.dir = S.x < innerWidth / 2 ? -1 : 1;
  }
  function remove() {
    cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onMove);
    el.remove(); bubble.remove(); fox = null;
  }

  // ───────────── Tour de l'écran : sur les bords, dans le sens des aiguilles d'une montre vu du dedans ─────────────
  // bas (gauche → droite), mur droit (vers le haut), plafond (droite → gauche, la tête en bas), mur gauche (vers le bas)
  function lapPose(s) {
    const W = innerWidth - 2 * M, H = innerHeight - 2 * M;
    const segs = [W, H, W, H], L = 2 * (W + H), k = Math.floor(s / L);
    let i = 0, d = s - k * L;
    while (i < 3 && d > segs[i]) { d -= segs[i]; i++; }
    d = Math.min(d, segs[i]);
    const p = [[M + d, M + H], [M + W, M + H - d], [M + W - d, M], [M, M + d]][i];
    return { x: p[0], y: p[1], a: -(k * 4 + i) * Math.PI / 2, L }; // l'angle continue de tourner d'un tour à l'autre
  }

  // ───────────── Pose et dessin ─────────────
  const tf = (g, [px, py], deg, sy = 1, dx = 0, dy = 0) => g.setAttribute('transform', `translate(${px + dx} ${py + dy}) rotate(${deg})${sy !== 1 ? ` scale(1 ${sy})` : ''}`);
  const DEG = 180 / Math.PI;
  function draw(dt) {
    const s = scale(), t = S.t;
    const sleeping = S.mode === 'sleep';
    parts.all.style.display = sleeping ? 'none' : ''; parts.curl.style.display = sleeping ? '' : 'none';
    if (sleeping) {
      parts.curl.setAttribute('transform', `translate(60 86) scale(1 ${1 + Math.sin(t * 2.2) * 0.035}) translate(-60 -86)`);
    } else {
      const sw = Math.sin(S.phase), amp = S.gait;           // pattes : balancier selon l'allure
      let nf = -sw * amp, ff = sw * amp, nb = sw * amp, fb = -sw * amp, bodyY = -Math.abs(Math.cos(S.phase)) * 1.6 * Math.min(1, amp * 2), bodyR = 0, frontScale = 1, backScale = 1;
      let tail = -8 + Math.sin(t * (S.happy > 0 ? 16 : 5)) * (S.happy > 0 ? 16 : 6), head = 0;
      if (S.pose === 'crouch') { bodyY = 6; nf = ff = -0.75; nb = fb = 0.75; bodyR = Math.sin(t * 22) * 2; tail = 10 + Math.sin(t * 30) * 5; head = 4; }
      else if (S.pose === 'air') { nf = ff = -1.1; nb = fb = 1.0; tail = -18; head = -6; }
      else if (S.pose === 'sit') { bodyR = -14; nb = fb = -1.4; backScale = 0.6; nf = ff = 0.25; frontScale = 1.45; tail = 40 + Math.sin(t * (S.happy > 0 ? 14 : 3)) * (S.happy > 0 ? 14 : 5); head = S.look; }
      else if (S.pose === 'sniff') { head = 18 + Math.sin(t * 14) * 3; }
      parts.all.setAttribute('transform', `translate(0 ${bodyY}) rotate(${bodyR} 36 84)`);
      tf(parts.nf, PIV.nf, nf * DEG, frontScale); tf(parts.ff, PIV.ff, ff * DEG, frontScale);
      tf(parts.nb, PIV.nb, nb * DEG, backScale); tf(parts.fb, PIV.fb, fb * DEG, backScale);
      tf(parts.tail, PIV.tail, tail); tf(parts.head, PIV.head, head);
      S.blink -= dt; parts.eye.setAttribute('ry', S.blink < 0.12 ? '0.3' : '2.2'); if (S.blink < 0) S.blink = 2.5 + Math.random() * 3;
    }
    // l'angle affiché rejoint l'angle voulu en douceur (virages dans les coins, inclinaison en vol)
    S.angle += (S.targetAngle - S.angle) * Math.min(1, dt * 12);
    const a = S.angle + S.spin * -S.dir;
    el.style.transform = `translate(${S.x - 60}px, ${S.y - 86}px) rotate(${a}rad) scale(${S.dir * s}, ${s})`;
    if (!bubble.hidden) {
      bubble.style.transform = `translate(${clamp(S.x, 80, innerWidth - 80)}px, ${clamp(S.y - 96 * s, 40, innerHeight)}px) translate(-50%, -100%)`;
      S.sayTimer -= dt; if (S.sayTimer <= 0) bubble.hidden = true;
    }
  }

  // ───────────── Comportement ─────────────
  function walkTo(tx, speed, dt) {
    const dx = tx - S.x;
    if (Math.abs(dx) < 4) { S.gait += (0 - S.gait) * Math.min(1, dt * 8); return true; }
    S.dir = Math.sign(dx);
    S.x += S.dir * Math.min(Math.abs(dx), speed * dt);
    S.gait += ((speed > 160 ? 0.85 : 0.5) - S.gait) * Math.min(1, dt * 8);
    S.phase += speed * dt * 0.075;
    return false;
  }
  function play(dt) {
    const W = innerWidth, fy = floorY(), t = now();
    S.y = fy; S.targetAngle = 0; S.pose = 'stand';
    const active = t - ptr.t < 4;
    if (active) S.idle = 0; else S.idle += dt;
    S.cool -= dt;
    if (active && !reduced) {
      // la chasse : le pointeur est une souris
      const tx = clamp(ptr.x, 40, W - 40), dx = ptr.x - S.x, dist = Math.hypot(dx, ptr.y - (fy - 40));
      // jamais de bond sur l'interface : le visiteur vise un bouton, pas une souris
      if (S.cool <= 0 && !ptr.ui && Math.abs(dx) < 330 && dist > 50 && dist < 520) { S.mode = 'crouch'; S.crouch = 0.75; S.dir = Math.sign(dx) || S.dir; return; }
      if (Math.abs(dx) > 150) walkTo(tx - Math.sign(dx) * 120, Math.abs(dx) > 400 ? 300 : 170, dt);
      else { S.gait += (0 - S.gait) * Math.min(1, dt * 8); S.dir = Math.sign(dx) || S.dir; S.pose = S.cool > 0.8 ? 'sniff' : 'stand'; }
      return;
    }
    if (S.idle > 22) { S.mode = 'sleep'; S.zzz = 0; return; }
    if (S.idle > 7) { S.mode = 'sit'; return; }
    // promenade le long du bas de l'écran
    if (S.pause > 0) { S.pause -= dt; S.gait += (0 - S.gait) * Math.min(1, dt * 8); return; }
    if (S.wander === null) S.wander = clamp(S.x + (Math.random() - 0.5) * 500, 60, W - 60);
    if (walkTo(S.wander, 90, dt)) { S.wander = null; S.pause = 1 + Math.random() * 2; }
  }
  function step(dt) {
    S.t += dt; S.happy = Math.max(0, S.happy - dt);
    const W = innerWidth, fy = floorY(), s = scale();
    // pendant un jeu, il s'éclipse ; il revient par la gauche quand c'est fini
    if (busy() !== S.hiddenForGame) {
      S.hiddenForGame = busy(); el.classList.toggle('hidden', S.hiddenForGame); bubble.hidden = true;
      if (!S.hiddenForGame) { S.mode = 'enter'; S.x = -70; S.y = fy; S.angle = S.targetAngle = 0; S.spin = 0; }
    }
    if (S.hiddenForGame) return;
    switch (S.mode) {
      case 'enter':
        S.y = fy; S.dir = 1; S.pose = 'stand';
        if (walkTo(70, 260, dt) || S.x >= 70) {
          if (reduced) { S.mode = 'play'; say('Coucou !'); }
          else { S.mode = 'lap'; S.lap = S.x - M; say('Yip ! Je fais le tour du propriétaire.'); yip(2); }
        }
        break;
      case 'lap': {
        S.lap += 330 * dt; S.phase += 330 * dt * 0.075; S.gait = 0.85; S.dir = 1; S.pose = 'stand';
        const p = lapPose(S.lap);
        S.x = p.x; S.y = p.y; S.targetAngle = p.a;
        if (S.lap >= p.L + (70 - M)) { S.mode = 'play'; S.angle -= 2 * Math.PI * Math.round(S.angle / (2 * Math.PI)); S.targetAngle = 0; say('Hmm… ça sent la souris par ici.'); S.cool = 1; }
        break;
      }
      case 'play': play(dt); break;
      case 'sit': {
        S.pose = 'sit'; S.gait = 0; S.y = fy; S.targetAngle = 0;
        S.look = clamp((ptr.y - (S.y - 70)) / 12, -20, 12);
        if (Math.abs(ptr.x - S.x) > 20) S.dir = Math.sign(ptr.x - S.x); // il regarde le pointeur
        if (now() - ptr.t < 1) { S.mode = 'play'; S.idle = 0; }
        else { S.idle += dt; if (S.idle > 22) { S.mode = 'sleep'; S.zzz = 0; } }
        break;
      }
      case 'sleep':
        S.zzz -= dt; if (S.zzz <= 0) { S.zzz = 1.4; burst('z', 1, 'z'); }
        if (now() - ptr.t < 0.5 && Math.hypot(ptr.x - S.x, ptr.y - S.y) < 260) wake();
        break;
      case 'crouch':
        S.pose = 'crouch'; S.gait = 0; S.crouch -= dt;
        if (S.crouch <= 0) {
          // le bond : une parabole qui passe par la position actuelle du pointeur
          const tx = clamp(ptr.x, 30, W - 30), ty = clamp(ptr.y + 20 * s, 60, fy);
          const g = 2300, T = clamp(Math.hypot(tx - S.x, ty - S.y) / 700, 0.42, 0.85);
          S.vx = (tx - S.x) / T; S.vy = (ty - S.y - 0.5 * g * T * T) / T;
          S.pounce = { T, tx, ty, done: false }; S.mode = 'air'; S.dir = Math.sign(S.vx) || S.dir;
        }
        break;
      case 'air': {
        S.pose = 'air';
        S.vy += 2300 * dt; S.x += S.vx * dt; S.y += S.vy * dt;
        if (S.spin > 0) S.spin = Math.max(0, S.spin - dt * 11);
        S.targetAngle = -S.dir * Math.atan2(-S.vy, Math.abs(S.vx) + 200) * 0.7;
        const pz = S.pounce;
        if (pz && !pz.done && (pz.T -= dt) <= 0) {
          pz.done = true; S.vx *= 0.35;
          if (Math.hypot(ptr.x - S.x, ptr.y - (S.y - 40 * s)) < 90 * s) { say(pick(['Attrapée !', 'Je t\'ai eue, petite souris !', 'Hop ! Encore !']), 1.8); burst('♥', 2); yip(3); S.happy = 2; }
          else if (Math.random() < 0.5) say(pick(['Raté…', 'Elle est rapide, celle-là.', 'La prochaine fois !']), 1.6);
        }
        if (S.x < 30 || S.x > W - 30) { S.x = clamp(S.x, 30, W - 30); S.vx = 0; }
        if (S.y >= fy && S.vy > 0) { S.y = fy; S.vy = 0; S.vx = 0; S.spin = 0; S.mode = 'play'; S.cool = 2.2; S.targetAngle = 0; S.pounce = null; }
        break;
      }
      case 'leave':
        S.pose = 'stand'; S.y = fy;
        S.x += S.dir * 320 * dt; S.phase += 320 * dt * 0.075; S.gait = 0.85;
        if (S.x < -90 || S.x > W + 90) { remove(); return; }
        break;
    }
    if (S.mode !== 'lap' && S.mode !== 'air') S.x = clamp(S.x, S.mode === 'enter' || S.mode === 'leave' ? -100 : 30, S.mode === 'enter' || S.mode === 'leave' ? W + 100 : W - 30);
  }

  let last = performance.now(), raf = 0;
  function loop(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    step(dt);
    if (fox !== null || S.mode === 'leave') draw(dt);
    if (el.isConnected) raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  draw(0);
  return { appel };
}
