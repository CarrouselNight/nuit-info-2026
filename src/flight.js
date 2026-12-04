// Le vol en navette : le vaisseau suspendu sous la verrière se décroche, sort par le toit et fait le tour du musée,
// sous les passerelles, entre les îles, jusqu'à la station orbitale, puis revient s'accrocher. Caméra de poursuite, commentaire de Néo.
// Pilote automatique par défaut. « P » (ou le bouton « Piloter ») donne les commandes au visiteur ; « P » de nouveau rend la main
// au pilote automatique, qui rejoint la trajectoire au point le plus proche. Dans les deux modes, on tire des roquettes
// (Espace, clic sur la scène ou bouton « Roquette ») sur les cibles holographiques et sur les engins qui volent autour du musée.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const smooth = (k) => k * k * (3 - 2 * k);

export function initFlight(w) {
  const { scene, camera, state, animated, proxies, obstacles, M, renderer, wallText, softSprite, SANS, SERIF } = w;
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3([
    P(0, 6.6, 6.5), P(2.6, 9.5, 7.6), P(3.2, 15, 8), P(14, 22, 16), P(38, 20, 34), P(60, 14, 10), P(70, 8, -30), P(48, -6, -48),
    P(15, -7, -30), P(15, -7, 0), P(15, -6, 30), P(0, 4, 52), P(-40, 16, 44), P(-80, 30, 10), P(-60, 90, -120), P(60, 230, -300),
    P(150, 300, -380), P(120, 200, -200), P(40, 70, -60), P(8, 24, -4), P(3.2, 15, 8), P(2.6, 9.5, 7.6), P(0, 6.6, 6.5),
  ], false, 'catmullrom', 0.4);
  const DURATION = 105;
  const ease = (k) => smooth(k) * 0.35 + k * 0.65;            // départ et arrivée en douceur
  const SAMPLES = path.getSpacedPoints(800);                     // pour retrouver la trajectoire après le pilotage manuel
  const LINES = [
    [0.01, 'Bienvenue à bord. Le vaisseau se décroche : nous sortons par la verrière.'],
    [0.07, 'Sous nos ailes, la galerie de verre et ses quatre pavillons reliés par les passerelles.'],
    [0.2, 'Attention la tête : nous passons sous les passerelles.'],
    [0.34, 'À gauche, les îles flottantes et leurs cascades. Les navettes font le tour du musée toute la journée.'],
    [0.5, 'Cap sur la station orbitale. D\'ici, les tours de la ville percent à peine les nuages.'],
    [0.66, 'La station. C\'est de là-haut que partent les cabines vers la Lune.'],
    [0.84, 'Retour au musée. Merci d\'avoir volé avec nous.'],
  ];
  // zone de vol en pilotage manuel : au-delà, le vaisseau fait demi-tour tout seul
  const LIMIT_R = 650, LIMIT_TOP = 460, LIMIT_LOW = -110;

  // borne d'embarquement sous le vaisseau
  const BX = 2.0, BZ = 8.6;
  const add = (m, x, y, z) => { m.position.set(x, y, z); scene.add(m); return m; };
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.0, 14), M.metal), BX, 0.5, BZ);
  const btn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x35dcff).multiplyScalar(2.2) })), BX, 1.04, BZ);
  obstacles.push({ x: BX, z: BZ, r: 0.22 });
  wallText(1.5, 0.42, (ctx, cw, ch) => {
    ctx.fillStyle = 'rgba(10,14,20,0.9)'; ctx.beginPath(); ctx.roundRect(0, 0, cw, ch, 18); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#35dcff'; ctx.font = `600 ${ch * 0.26}px ${SANS}`; ctx.fillText('EMBARQUEMENT', cw / 2, ch * 0.4);
    ctx.fillStyle = '#f4efe6'; ctx.font = `400 ${ch * 0.3}px ${SERIF}`; ctx.fillText('Vol autour du musée', cw / 2, ch * 0.8);
  }, BX, 1.5, BZ, 0);
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9)); proxy.position.set(BX, 0.9, BZ); proxy.visible = false; proxy.userData.action = 'flight';
  proxies.push(proxy); scene.add(proxy);

  let f = null; // vol en cours
  const tan = new THREE.Vector3(), pos = new THREE.Vector3(), camGoal = new THREE.Vector3(), look = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0), ORIGIN = new THREE.Vector3(), FWD_AXIS = new THREE.Vector3(0, 0, 1), Y_AXIS = new THREE.Vector3(0, 1, 0);
  const NOSE = new THREE.Quaternion().setFromAxisAngle(UP, w.shipNose ?? Math.PI / 2); // sens du nez du modèle par rapport à sa direction de vol
  const fwd = new THREE.Vector3(0, 0, 1);       // direction de vol
  const frameQ = new THREE.Quaternion();        // repère du vaisseau (sans le décalage du modèle) : +Z vers l'avant, +X vers la gauche
  const bankQ = new THREE.Quaternion(), pathQ = new THREE.Quaternion();
  const prevPos = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();

  // repère orienté selon la direction de vol, incliné de « bank » autour de l'axe avant (virage)
  function frameFrom(dir, bank, out) {
    m4.lookAt(dir, ORIGIN, UP); out.setFromRotationMatrix(m4);      // l'avant (+Z du repère) suit la trajectoire
    if (bank) out.multiply(bankQ.setFromAxisAngle(FWD_AXIS, bank));
    return out;
  }

  // ───────────── Commandes ─────────────
  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'boost', ShiftRight: 'boost' };
  const keysIn = {}, padIn = {};
  const held = (k) => keysIn[k] || padIn[k];
  const releaseAll = () => {
    for (const o of [keysIn, padIn]) for (const k in o) o[k] = false;
    document.querySelectorAll('#flight-hud .on').forEach((b) => b.classList.remove('on'));
  };
  // en phase de capture : pendant le vol, ces touches ne vont ni au visiteur à pied ni au casse-musée (Espace = saut)
  addEventListener('keydown', (e) => {
    if (!f || e.target.closest?.('input, select, textarea')) return;
    if (e.code === 'KeyP') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) setManual(!f.manual); return; }
    if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); keysIn.fire = true; return; }
    const k = KEYMAP[e.code];
    if (k && f.manual) { e.preventDefault(); e.stopPropagation(); keysIn[k] = true; }
  }, true);
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') { keysIn.fire = false; if (f) e.preventDefault(); }
    const k = KEYMAP[e.code]; if (k) keysIn[k] = false;
  }, true);
  addEventListener('blur', releaseAll);

  // un clic sur la scène (sans glisser) pendant le vol tire une roquette…
  let press = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { press = f ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (f && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6 && performance.now() - press.t < 500) fire();
    press = null;
  });
  // … et ne déplace pas le visiteur resté au sol
  const prevClick = w.onClick;
  w.onClick = (p) => (f ? true : prevClick ? prevClick(p) : false);

  // ───────────── Interface du vol ─────────────
  const hud = $('flight-hud'), modeBtn = $('fh-mode'), keysHint = $('fh-keys'), scoreEl = $('fh-score'), aim = $('fh-aim');
  const HINT_AUTO = '<kbd>P</kbd> piloter · <kbd>Espace</kbd> ou clic : roquette · <kbd>Échap</kbd> fin du vol';
  const HINT_MANUAL = '<kbd>Z</kbd><kbd>S</kbd> ou <kbd>↑</kbd><kbd>↓</kbd> monter, descendre · <kbd>Q</kbd><kbd>D</kbd> ou <kbd>←</kbd><kbd>→</kbd> virer · <kbd>Maj</kbd> turbo · <kbd>Espace</kbd> ou clic : roquette · <kbd>P</kbd> pilote auto';
  function showMode(manual) {
    document.body.classList.toggle('piloting', manual);
    modeBtn.setAttribute('aria-pressed', String(manual));
    modeBtn.innerHTML = manual ? 'Pilote auto <kbd>P</kbd>' : 'Piloter <kbd>P</kbd>';
    keysHint.innerHTML = manual ? HINT_MANUAL : HINT_AUTO;
  }
  modeBtn.addEventListener('click', () => { if (f) setManual(!f.manual); modeBtn.blur(); });
  for (const b of hud.querySelectorAll('[data-k]')) {
    const k = b.dataset.k;
    const off = () => { padIn[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); padIn[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch { /* sans importance */ } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  $('fh-fire').addEventListener('click', (e) => { if (e.detail === 0) fire(); }); // Entrée au clavier ; au doigt et à la souris, c'est « pointerdown »

  // ───────────── Bruitages (synthèse, aucun fichier son) ─────────────
  let ac = null, noise = null;
  function sfx(kind, vol = 1) {
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { return; }
    const t = ac.currentTime, g = ac.createGain(); g.connect(ac.destination);
    if (kind === 'launch') {
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
      g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g); o.start(t); o.stop(t + 0.36);
    } else {
      if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const n = ac.createBufferSource(), lp = ac.createBiquadFilter(); n.buffer = noise; lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(80, t + 0.9);
      g.gain.setValueAtTime(Math.max(0.0002, 0.3 * vol), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      n.connect(lp).connect(g); n.start(t); n.stop(t + 1);
    }
  }

  // ───────────── Effets : traînées et étincelles (un seul nuage de points, recyclé) ─────────────
  let fx = null;
  function effects() {
    if (fx) return fx;
    const N = 1600;
    const geo = new THREE.BufferGeometry();
    const posA = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const colA = new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posA); geo.setAttribute('color', colA);
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: softSprite(), size: 1.3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    points.frustumCulled = false; points.visible = false; scene.add(points);
    const glow = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
    fx = {
      N, points, posA, colA, vel: new Float32Array(N * 3), base: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), next: 0, alive: 0,
      body: new THREE.CylinderGeometry(0.11, 0.11, 1.0, 10),
      nose: new THREE.ConeGeometry(0.11, 0.32, 10),
      noseMat: new THREE.MeshStandardMaterial({ color: 0xd8402c, roughness: 0.45, metalness: 0.2 }),
      flameMat: new THREE.SpriteMaterial({ map: softSprite(), color: glow(0xffb050, 4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
      // boule de feu et fumée en mélange normal : elles restent visibles sur un ciel de jour, où l'additif se fond dans le blanc
      fireMat: new THREE.SpriteMaterial({ map: softSprite(), color: 0xff6a1f, depthWrite: false, transparent: true }),
      smokeMat: new THREE.SpriteMaterial({ map: softSprite(), color: 0x3b3633, depthWrite: false, transparent: true }),
      flashMat: new THREE.SpriteMaterial({ map: softSprite(), color: glow(0xfff0cc, 5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    };
    return fx;
  }
  function emit(p, vx, vy, vz, life, r, g, b) {
    const e = fx, i = e.next; e.next = (i + 1) % e.N;
    e.posA.array.set([p.x, p.y, p.z], i * 3); e.vel.set([vx, vy, vz], i * 3); e.base.set([r, g, b], i * 3);
    e.life[i] = e.max[i] = life;
  }
  function stepEffects(dt) {
    const e = fx, P3 = e.posA.array, C = e.colA.array, V = e.vel, B = e.base, drag = Math.max(0, 1 - dt * 1.6);
    let alive = 0;
    for (let i = 0; i < e.N; i++) {
      if (e.life[i] <= 0) continue;
      const j = i * 3;
      e.life[i] -= dt;
      if (e.life[i] <= 0) { C[j] = C[j + 1] = C[j + 2] = 0; continue; }
      alive++;
      P3[j] += V[j] * dt; P3[j + 1] += V[j + 1] * dt; P3[j + 2] += V[j + 2] * dt;
      V[j] *= drag; V[j + 1] *= drag; V[j + 2] *= drag;
      const k = e.life[i] / e.max[i];
      C[j] = B[j] * k; C[j + 1] = B[j + 1] * k; C[j + 2] = B[j + 2] * k;
    }
    if (alive || e.alive) { e.posA.needsUpdate = true; e.colA.needsUpdate = true; }
    e.alive = alive;
  }

  // ───────────── Cibles : anneaux holographiques le long du parcours et autour du musée ─────────────
  const targets = [];
  function buildTargets() {
    const ringGeo = new THREE.TorusGeometry(2.3, 0.15, 10, 44), coreGeo = new THREE.IcosahedronGeometry(0.75, 1);
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a3d).multiplyScalar(2.2) });
    const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(2.6) });
    const spots = [];
    [0.13, 0.19, 0.25, 0.31, 0.38, 0.45, 0.58, 0.71, 0.78, 0.86].forEach((u, i) => {
      path.getPointAt(u, pos); path.getTangentAt(u, tan);
      tmp.crossVectors(tan, UP).normalize();
      spots.push({ p: pos.clone().addScaledVector(tmp, (i % 2 ? 1 : -1) * (9 + (i % 3) * 3)).addScaledVector(UP, 2 + (i % 3) * 2), n: tan.clone() });
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      spots.push({ p: P(Math.cos(a) * 95, 18 + (i % 3) * 14, Math.sin(a) * 95), n: P(-Math.sin(a), 0, Math.cos(a)) });
    }
    for (const s of spots) {
      const g = new THREE.Group(), core = new THREE.Mesh(coreGeo, coreMat);
      g.add(new THREE.Mesh(ringGeo, ringMat), core);
      g.position.copy(s.p); g.lookAt(tmp.copy(s.p).add(s.n)); g.visible = false; scene.add(g);
      targets.push({ g, core, alive: true, down: 0, ph: Math.random() * 6 });
    }
  }

  // ───────────── Roquettes et explosions ─────────────
  const rockets = [], booms = [], downed = [], box = new THREE.Box3();
  function fire() {
    if (!f || f.cool > 0) return;
    f.cool = 0.28;
    const e = effects(), ship = w.ship.group;
    const g = new THREE.Group(), nose = new THREE.Mesh(e.nose, e.noseMat), flame = new THREE.Sprite(e.flameMat);
    nose.position.y = 0.66; flame.position.y = -0.62; flame.scale.setScalar(0.9);
    g.add(new THREE.Mesh(e.body, M.metal), nose, flame);
    f.side = -f.side; // une roquette sous chaque aile, à tour de rôle
    tmp.set(1, 0, 0).applyQuaternion(frameQ); tmp2.set(0, 1, 0).applyQuaternion(frameQ);
    g.position.copy(ship.position).addScaledVector(tmp, 1.8 * f.side).addScaledVector(tmp2, -1.1).addScaledVector(fwd, 1.5);
    const vel = fwd.clone().multiplyScalar(85).add(f.vel);
    g.quaternion.setFromUnitVectors(Y_AXIS, tmp.copy(vel).normalize());
    scene.add(g);
    rockets.push({ g, flame, vel, life: 0, prev: g.position.clone() });
    sfx('launch');
  }
  function explode(p, s) {
    const e = effects();
    const smoke = new THREE.Sprite(e.smokeMat.clone()), fireS = new THREE.Sprite(e.fireMat.clone()), flash = new THREE.Sprite(e.flashMat.clone());
    [smoke, fireS, flash].forEach((o, i) => { o.position.copy(p); o.scale.setScalar(0.1); o.renderOrder = i; }); // fumée derrière, éclair devant
    scene.add(smoke, fireS, flash);
    booms.push({ smoke, fireS, flash, t: 0, s });
    const n = Math.min(110, Math.round(45 * s));
    for (let i = 0; i < n; i++) {
      tmp.randomDirection().multiplyScalar((12 + Math.random() * 22) * Math.sqrt(s));
      emit(p, tmp.x, tmp.y, tmp.z, 0.6 + Math.random() * 0.8, 2.4, 1.3 + Math.random() * 0.5, 0.35);
    }
    sfx('boom', Math.min(1, clamp(70 / Math.max(1, camera.position.distanceTo(p)), 0.15, 1) * s));
  }
  // distance au carré entre le point c et le segment [a, b] (trajet de la roquette pendant l'image)
  function segDist2(a, b, c) {
    tmp2.subVectors(b, a);
    const l2 = tmp2.lengthSq(), s = l2 ? clamp(tmp3.subVectors(c, a).dot(tmp2) / l2, 0, 1) : 0;
    return tmp3.copy(a).addScaledVector(tmp2, s).distanceToSquared(c);
  }
  // sphères des engins volants du décor, calculées une fois par image tant qu'une roquette est en l'air
  const spheres = [];
  function measureFlyers() {
    spheres.length = 0;
    for (const fl of w.flyers || []) {
      if (!fl.pivot.visible) continue;
      box.setFromObject(fl.pivot);
      const size = box.getSize(tmp3);
      spheres.push({ fl, c: box.getCenter(new THREE.Vector3()), r: Math.max(size.x, size.y, size.z) * 0.4 + 1 });
    }
  }
  function hitTest(a, b) {
    for (const t of targets) {
      if (t.alive && segDist2(a, b, t.g.position) < 2.9 * 2.9) {
        return { at: t.g.position.clone(), s: 1.3, onHit: () => { t.alive = false; t.down = 6; t.g.visible = false; } };
      }
    }
    for (const sph of spheres) {
      const { fl, c, r } = sph;
      if (!fl.pivot.visible || segDist2(a, b, c) >= r * r) continue;
      const big = r > 8;
      return { at: c.clone(), s: big ? 3.2 : 2.2, onHit: () => {
        fl.pivot.visible = false; downed.push({ pivot: fl.pivot, t: big ? 15 : 10 });
        if (!f.saidHit) { f.saidHit = true; w.say?.('Néo, à bord', big ? 'Le dirigeable ! Rassurez-vous : en 2046, il vole sans passagers et les drones de maintenance le reconstruisent en un quart d\'heure… ou presque.' : 'Touché ! Pas d\'inquiétude : les navettes de tourisme tournent à vide, et les drones de maintenance les remettent en service en quelques secondes.'); }
      } };
    }
    return null;
  }
  function dropBoom(b) { for (const o of [b.smoke, b.fireS, b.flash]) { scene.remove(o); o.material.dispose(); } }
  function stepWeapons(dt, t) {
    const e = fx;
    if (rockets.length) measureFlyers();
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life += dt; r.prev.copy(r.g.position);
      tmp.copy(r.vel).normalize(); r.vel.addScaledVector(tmp, 45 * dt); // la roquette accélère
      r.g.position.addScaledVector(r.vel, dt);
      r.flame.scale.setScalar(0.75 + Math.random() * 0.55);
      tmp2.copy(r.g.position).addScaledVector(tmp, -0.8);
      for (let k = 0; k < 2; k++) emit(tmp2, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, 0.55 + Math.random() * 0.4, 1.5, 0.75, 0.32);
      const hit = hitTest(r.prev, r.g.position);
      if (hit || r.life > 2.6) {
        explode(hit ? hit.at : r.g.position, hit ? hit.s : 1);
        if (hit) { hit.onHit(); f.score++; scoreEl.textContent = `Cibles touchées : ${f.score}`; scoreEl.hidden = false; }
        scene.remove(r.g); rockets.splice(i, 1);
      }
    }
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i];
      b.t += dt;
      const k = Math.min(1, b.t / 0.8), ks = Math.min(1, b.t / 1.8);
      b.fireS.scale.setScalar(b.s * (2 + 8 * (1 - (1 - k) ** 3))); b.fireS.material.opacity = (1 - k) ** 1.5;
      b.flash.scale.setScalar(b.s * 14 * Math.min(1, b.t / 0.08)); b.flash.material.opacity = Math.max(0, 1 - b.t / 0.22);
      b.smoke.scale.setScalar(b.s * (3 + 11 * (1 - (1 - ks) ** 2))); b.smoke.material.opacity = 0.75 * Math.min(1, b.t / 0.15) * (1 - ks);
      if (ks >= 1) { dropBoom(b); booms.splice(i, 1); }
    }
    for (const tg of targets) {
      if (tg.alive) { tg.core.scale.setScalar(1 + Math.sin(t * 4 + tg.ph) * 0.15); tg.core.rotation.y += dt * 1.4; continue; }
      tg.down -= dt; if (tg.down <= 0) { tg.alive = true; tg.g.visible = true; }
    }
    for (let i = downed.length - 1; i >= 0; i--) { if ((downed[i].t -= dt) <= 0) { downed[i].pivot.visible = true; downed.splice(i, 1); } }
    if (e) stepEffects(dt);
  }
  function clearWeapons() {
    for (const r of rockets) scene.remove(r.g);
    for (const b of booms) dropBoom(b);
    for (const d of downed) d.pivot.visible = true;
    rockets.length = booms.length = downed.length = 0;
    for (const tg of targets) { tg.g.visible = false; tg.alive = true; tg.down = 0; }
    if (fx) { fx.life.fill(0); fx.colA.array.fill(0); fx.colA.needsUpdate = true; fx.points.visible = false; fx.alive = 0; }
  }

  // ───────────── Pilote automatique et pilotage manuel ─────────────
  function kFromU(u) { // inverse de ease(), par dichotomie
    let a = 0, b = 1;
    for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (ease(m) < u) a = m; else b = m; }
    return (a + b) / 2;
  }
  function setManual(on) {
    if (!f || f.manual === on) return;
    const ship = w.ship.group;
    if (on) {
      f.blend = null;
      f.pilot = { h: Math.atan2(fwd.x, fwd.z), c: clamp(Math.asin(clamp(fwd.y, -1, 1)), -1.2, 1.2), turn: 0, bank: 0, speed: clamp(f.vel.length(), 14, 40), warned: false };
      w.say?.('Néo, à bord', 'À vous les commandes ! Appuyez sur P pour me rendre la main.');
    } else {
      // le pilote automatique rejoint la trajectoire au point le plus proche, en douceur
      let best = 0, bd = Infinity;
      SAMPLES.forEach((p, i) => { const d = p.distanceToSquared(ship.position); if (d < bd) { bd = d; best = i; } });
      const u = best / (SAMPLES.length - 1);
      f.t = kFromU(u) * DURATION;
      f.said = LINES.findIndex(([at]) => at > u); if (f.said < 0) f.said = LINES.length;
      f.blend = { t: 0, dur: clamp(Math.sqrt(bd) / 35, 1.2, 4), p: ship.position.clone(), q: frameQ.clone() };
      w.say?.('Néo, à bord', 'Le pilote automatique reprend la main : je nous ramène sur le parcours.');
    }
    f.manual = on;
    releaseAll();
    showMode(on);
  }
  function autopilot(dt) {
    f.t += dt;
    const k = Math.min(1, f.t / DURATION), u = ease(k);
    path.getPointAt(u, pos); path.getTangentAt(u, tan);
    const ship = w.ship.group;
    frameFrom(tan, 0, frameQ);
    if (f.blend) {
      const b = f.blend; b.t += dt;
      const s = smooth(Math.min(1, b.t / b.dur));
      ship.position.lerpVectors(b.p, pos, s);
      pathQ.copy(frameQ); frameQ.slerpQuaternions(b.q, pathQ, s);
      if (b.t >= b.dur) f.blend = null;
    } else ship.position.copy(pos);
    fwd.set(0, 0, 1).applyQuaternion(frameQ);
    while (f.said < LINES.length && u >= LINES[f.said][0]) { w.say?.('Néo, à bord', LINES[f.said][1]); f.said++; }
    return k >= 1;
  }
  function pilot(dt) {
    const p = f.pilot, sp = w.ship.group.position;
    const turnIn = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), climbIn = (held('up') ? 1 : 0) - (held('down') ? 1 : 0);
    p.turn += (turnIn - p.turn) * Math.min(1, dt * 4);
    p.h -= p.turn * 1.1 * dt;
    if (climbIn) p.c = clamp(p.c + climbIn * 0.85 * dt, -1.2, 1.2);
    else p.c -= p.c * Math.min(1, dt * 0.6); // le vaisseau revient doucement à l'horizontale
    const dist = Math.hypot(sp.x, sp.z);
    if (dist > LIMIT_R || sp.y > LIMIT_TOP || sp.y < LIMIT_LOW) { // hors zone : demi-tour vers le musée
      const d = Math.atan2(-sp.x, -sp.z) - p.h;
      p.h += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 1.2);
      p.c += ((sp.y > LIMIT_TOP ? -0.4 : sp.y < LIMIT_LOW ? 0.4 : 0) - p.c) * Math.min(1, dt * 1.5);
      if (!p.warned) { p.warned = true; w.say?.('Néo, à bord', 'Limite de la zone de vol : je nous ramène vers le musée.'); }
    } else if (dist < LIMIT_R - 60 && sp.y < LIMIT_TOP - 40 && sp.y > LIMIT_LOW + 30) p.warned = false;
    p.speed += ((held('boost') ? 46 : 20) - p.speed) * Math.min(1, dt * 1.4);
    fwd.set(Math.sin(p.h) * Math.cos(p.c), Math.sin(p.c), Math.cos(p.h) * Math.cos(p.c));
    sp.addScaledVector(fwd, p.speed * dt);
    p.bank += (p.turn * 0.8 - p.bank) * Math.min(1, dt * 5); // le vaisseau s'incline dans les virages
    frameFrom(fwd, p.bank, frameQ);
  }

  function start() {
    const ship = w.ship;
    if (f || !ship || state.zone || state.level || w.cameraOverride) return; // pas pendant un ascenseur ou un combat
    w.closeInfo(); state.tween = null;
    f = {
      t: 0, said: 0, home: { p: ship.group.position.clone(), q: ship.group.quaternion.clone() }, fog: scene.fog.density, cam: camera.position.clone(),
      view: { yaw: state.yaw, pitch: state.pitch }, snap: true, manual: false, pilot: null, blend: null, vel: new THREE.Vector3(), cool: 0, side: 1, score: 0, saidHit: false,
    };
    for (const c of ship.cables) c.visible = false;
    scene.fog.density = 0.0009; // on voit loin : la station doit rester visible
    if (!targets.length) buildTargets();
    for (const tg of targets) tg.g.visible = true;
    effects().points.visible = true;
    releaseAll(); showMode(false);
    scoreEl.hidden = true; hud.hidden = false;
    document.body.classList.add('flying'); $('skip-flight').hidden = false;
    w.cameraOverride = tick;
  }
  function end() {
    if (!f) return;
    const ship = w.ship;
    ship.group.position.copy(f.home.p); ship.group.quaternion.copy(f.home.q);
    for (const c of ship.cables) c.visible = true;
    scene.fog.density = f.fog; renderer.shadowMap.needsUpdate = true;
    state.yaw = f.view.yaw; state.pitch = f.view.pitch; // un glisser pendant le vol ne doit pas changer le regard du visiteur
    clearWeapons(); releaseAll();
    document.body.classList.remove('flying', 'piloting'); $('skip-flight').hidden = true; hud.hidden = true;
    w.cameraOverride = null; f = null;
    camera.fov = 62; camera.updateProjectionMatrix();
  }
  function tick(dt) {
    const ship = w.ship.group;
    prevPos.copy(ship.position);
    const done = f.manual ? (pilot(dt), false) : autopilot(dt);
    ship.quaternion.copy(frameQ).multiply(NOSE);
    if (dt > 0) f.vel.subVectors(ship.position, prevPos).divideScalar(dt);
    // caméra de poursuite : derrière et un peu au-dessus, avec un léger retard
    camGoal.copy(ship.position).addScaledVector(fwd, -11).addScaledVector(UP, 3.2);
    if (f.snap) { f.cam.copy(camGoal); f.snap = false; } else f.cam.lerp(camGoal, Math.min(1, dt * 2.2));
    camera.position.copy(f.cam);
    look.copy(ship.position).addScaledVector(fwd, 6); camera.lookAt(look);
    const fov = f.manual && held('boost') ? 72 : 62; // le turbo élargit le champ de vision
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    // armes
    f.cool -= dt;
    if (held('fire')) fire();
    stepWeapons(dt, performance.now() / 1000);
    // viseur : là où partent les roquettes
    tmp.copy(ship.position).addScaledVector(fwd, 90).project(camera);
    aim.hidden = tmp.z > 1;
    if (!aim.hidden) aim.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px)`;
    f.t2 = (f.t2 || 0) + dt;
    if (f.t2 > 1.5 && f.t2 - dt <= 1.5) renderer.shadowMap.needsUpdate = true; // l'ombre du vaisseau quitte le sol de la galerie
    if (done) end();
    return true;
  }
  w.actions.flight = start;
  w.startFlight = start;
  $('skip-flight').addEventListener('click', end);
  addEventListener('keydown', (e) => { if (f && e.key === 'Escape') end(); });
  const li = document.createElement('li'), b = document.createElement('button');
  b.innerHTML = '<span class="y" style="color:#35dcff">▲</span><span>Vol en navette <small>· tour du musée, pilotable</small></span>';
  b.addEventListener('click', start); li.append(b); $('place-list').append(li);
  animated.push((dt, t) => { btn.position.y = 1.04 + Math.sin(t * 3) * 0.008; });
}
