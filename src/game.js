// Casse-musée : un casse-briques en vue à la première personne, joué dans la galerie.
// Les œuvres sont les briques, la faille s'ouvre derrière le joueur, la raquette renvoie la balle là où l'on regarde.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

export async function initGame(w) {
  const { scene, camera, renderer, canvas, state, stops, proxies, obstacles, animated, M, fit, loadModel, canvasTexture, softSprite, blob, H, HALL, BAY, BAYS, BAY_H, ZMIN, ZMAX, EYE, SANS } = w;

  // ───────────── Réglages ─────────────
  const ZONE = { zmin: 14.6, zmax: 20.9 };       // zone où le joueur défend la faille
  const BALL_R = 0.22, SPEED0 = 13, SPEED_MAX = 21;
  const REACH = 1.45;                             // portée de la raquette autour du joueur
  const POWERS = {
    bomb: { label: 'Balle explosive', color: 0xff5a2a },
    double: { label: 'Double balle', color: 0x4fb8ff },
    bigball: { label: 'Balle géante', color: 0x57e06a },
    bigracket: { label: 'Raquette géante', color: 0xffc94a },
  };

  const g = {
    active: false, over: false, lives: 3, score: 0, t0: 0, balls: [], pickups: [], spawnIn: 6,
    explosive: 0, bigBall: 0, bigRacket: 0, vy: 0, swing: 0, doorK: 0, doorTarget: 0, serveBall: null,
  };

  // ───────────── Sons (synthétisés, aucun fichier) ─────────────
  let audio;
  function beep(freq, dur = 0.08, type = 'square', vol = 0.06, slide = 0) {
    if (!audio) return;
    const o = audio.createOscillator(), a = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a).connect(audio.destination); o.start(t); o.stop(t + dur);
  }
  function crash(vol = 0.25, dur = 0.5) {
    if (!audio) return;
    const n = audio.sampleRate * dur, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = audio.createBufferSource(), a = audio.createGain(), f = audio.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 900; a.gain.value = vol;
    src.buffer = buf; src.connect(f).connect(a).connect(audio.destination); src.start();
  }

  // ───────────── Bouton + totem au logo casse-briques ─────────────
  const BX = -3.6, BZ = 13.2;
  const logo = canvasTexture(768, 1024, (ctx, cw, ch) => {
    ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, cw, ch);
    const cols = ['#ff5a4a', '#ffb347', '#ffe66d', '#57e06a', '#4fb8ff', '#b388ff'];
    const bw = 104, bh = 46, gap = 12, x0 = (cw - (6 * bw + 5 * gap)) / 2;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
      if ((r === 3 && (c === 2 || c === 3)) || (r === 4 && c > 0 && c < 5)) continue; // briques déjà cassées
      ctx.fillStyle = cols[(r + c) % 6];
      ctx.beginPath(); ctx.roundRect(x0 + c * (bw + gap), 90 + r * (bh + gap), bw, bh, 8); ctx.fill();
    }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cw * 0.56, 470, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 6; ctx.setLineDash([10, 16]);
    ctx.beginPath(); ctx.moveTo(cw * 0.56, 470); ctx.lineTo(cw * 0.44, 620); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#3fd6e6'; ctx.beginPath(); ctx.roundRect(cw * 0.3, 640, cw * 0.4, 30, 15); ctx.fill();
    ctx.fillStyle = '#f4efe6'; ctx.textAlign = 'center';
    ctx.font = `800 96px ${SANS}`; ctx.fillText('CASSE-MUSÉE', cw / 2, 810);
    ctx.fillStyle = '#c9a35a'; ctx.font = `600 40px ${SANS}`;
    ctx.fillText('Appuyez sur le bouton rouge', cw / 2, 890);
    ctx.fillStyle = '#8f96a3'; ctx.font = `400 32px ${SANS}`;
    ctx.fillText('et cassez toutes les œuvres', cw / 2, 945);
  });
  const totem = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.9, 0.16), M.metal);
  totem.position.set(BX, 1.45, BZ - 1.1); totem.castShadow = totem.receiveShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.6), new THREE.MeshBasicMaterial({ map: logo }));
  face.position.set(BX, 1.5, BZ - 1.1 + 0.085);
  scene.add(totem, face);
  blob(BX, 0.004, BZ - 1.1, 2.9, 0.9, 0.55);
  obstacles.push({ x: BX - 0.6, z: BZ - 1.1, r: 0.5 }, { x: BX + 0.6, z: BZ - 1.1, r: 0.5 }, { x: BX, z: BZ, r: 0.45 });
  const btnProxy = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 1.0));
  btnProxy.position.set(BX, 0.7, BZ); btnProxy.visible = false; btnProxy.userData.action = 'game';
  proxies.push(btnProxy); scene.add(btnProxy);

  // ───────────── Modèles Meshy ─────────────
  const pickupModels = {};
  let racket = null;
  const hand = new THREE.Group(); // pivot de la raquette, accroché à la caméra
  hand.visible = false;
  camera.add(hand); scene.add(camera);
  const load = (name, opts) => loadModel(name).then((m) => fit(m, opts)).catch(() => null);
  const [mBtn, mRacket, mBomb, mFlask, mTrophy, mBall] = await Promise.all([
    load('bouton', { height: 1.0 }), load('raquette', { height: 0.8 }), load('bombe', { height: 0.55 }),
    load('fiole', { height: 0.6 }), load('trophee', { height: 0.62 }), load('balle', { height: BALL_R * 2 }),
  ]);
  let ballModel = null;
  if (mBall) {
    // la balle est centrée sur son pivot et luit de ses propres couleurs
    mBall.children[0].position.y -= BALL_R;
    mBall.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.noAO = true; if (o.material.map) { o.material.emissiveMap = o.material.map; o.material.emissive.set(0xffffff); o.material.emissiveIntensity = 0.9; } } });
    ballModel = mBall;
  }
  if (mBtn) { mBtn.position.set(BX, 0, BZ); scene.add(mBtn); blob(BX, 0.004, BZ, 1.1, 1.1, 0.6); }
  if (mRacket) {
    racket = mRacket;
    racket.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.noAO = true; } });
    racket.userData.noAO = true;
    racket.rotation.y = -0.96; // l'avant-bras part vers le joueur et sort de l'écran en bas à droite
    hand.add(racket);
  }
  // pouvoir « double balle » fait en code : deux billes brillantes
  const twin = new THREE.Group();
  for (const dx of [-0.14, 0.14]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x2a7fd0, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.4 }));
    b.position.set(dx, 0.2, 0); twin.add(b);
  }
  Object.assign(pickupModels, { bomb: mBomb, double: twin, bigball: mFlask, bigracket: mTrophy });

  // ───────────── La faille derrière le mur d'entrée ─────────────
  const riftMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float t;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(2.4, 1.4);
        float r = length(p), a = atan(p.y, p.x);
        float sw = n(vec2(a * 2.0 + r * 5.0 - t * 0.9, r * 3.0 - t * 0.5)) * 0.6 + n(vec2(a * 5.0 - t * 0.4, r * 8.0 + t)) * 0.4;
        vec3 c = mix(vec3(0.02, 0.0, 0.06), vec3(0.45, 0.1, 0.9), smoothstep(0.25, 0.8, sw));
        c += vec3(0.1, 0.7, 1.0) * pow(sw, 4.0) * 1.6;
        c *= smoothstep(0.0, 0.5, r);              // cœur noir
        c += vec3(0.9, 0.5, 1.0) * smoothstep(0.16, 0.1, abs(r - 0.2)) * 0.5;
        gl_FragColor = vec4(c * 2.2, 1.0);
      }`,
  });
  const rift = new THREE.Mesh(new THREE.PlaneGeometry(46, 26), riftMat);
  rift.position.set(0, 5, ZMAX + 3.2); rift.rotation.y = Math.PI; rift.visible = false; rift.userData.noAO = true;
  scene.add(rift);

  // ───────────── Balles ─────────────
  const ballGeo = new THREE.SphereGeometry(BALL_R, 24, 16);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffc070, emissiveIntensity: 2.4, roughness: 0.3 });
  const ballMatBomb = new THREE.MeshStandardMaterial({ color: 0xffd0b0, emissive: 0xff3a10, emissiveIntensity: 3.2, roughness: 0.3 });
  const haloTex = softSprite();
  function makeBall() {
    // vraie balle modélisée (Meshy) ; à défaut, une sphère lumineuse
    const mesh = new THREE.Group();
    const core = ballModel ? ballModel.clone() : new THREE.Mesh(ballGeo, ballMat);
    mesh.add(core);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffb060, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(BALL_R * 7); halo.userData.noAO = true; mesh.add(halo);
    mesh.userData = { core, halo, spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6) };
    scene.add(mesh);
    const b = { mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), speed: SPEED0, cool: 0, targetY: 1.8, held: false };
    g.balls.push(b);
    return b;
  }
  function removeBall(b) { scene.remove(b.mesh); g.balls.splice(g.balls.indexOf(b), 1); }
  const forward = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function holdBall() {
    const b = makeBall(); b.held = true; g.serveBall = b;
    tip('Clic ou Entrée pour lancer la balle · visez avec le regard');
  }
  function serve() {
    const b = g.serveBall; if (!b) return;
    camera.getWorldDirection(forward);
    if (forward.z > -0.35) { forward.z = -0.35; forward.normalize(); }
    b.vel.copy(forward).multiplyScalar(b.speed); b.held = false; b.cool = 0.25; g.serveBall = null;
    g.swing = 1; beep(520, 0.07); tip('');
  }

  // ───────────── Éclats ─────────────
  const SH = 700;
  const shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.11), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), SH);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shards.frustumCulled = false; shards.castShadow = false;
  const sd = Array.from({ length: SH }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0, s: 1 }));
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < SH; i++) { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix); shards.setColorAt(i, col.set(0xffffff)); }
  scene.add(shards);
  let shardCursor = 0;
  const PALETTE = [0xc9a35a, 0xe8e4da, 0x8a8f98, 0x3fd6e6, 0x2b2f36, 0xb5651d];
  function burst(box, count, power = 6, palette = PALETTE) {
    for (let i = 0; i < count; i++) {
      const k = shardCursor = (shardCursor + 1) % SH, s = sd[k];
      s.p.set(THREE.MathUtils.lerp(box.min.x, box.max.x, Math.random()), THREE.MathUtils.lerp(box.min.y, box.max.y, Math.random()), THREE.MathUtils.lerp(box.min.z, box.max.z, Math.random()));
      s.v.set(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(power * (0.4 + Math.random()));
      s.w.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
      s.life = 2.2 + Math.random() * 1.6; s.s = 0.6 + Math.random() * 2.2;
      shards.setColorAt(k, col.set(palette[(Math.random() * palette.length) | 0]));
    }
    shards.instanceColor.needsUpdate = true;
  }
  function updateShards(dt) {
    let any = false;
    for (let i = 0; i < SH; i++) {
      const s = sd[i]; if (s.life <= 0) continue;
      any = true; s.life -= dt;
      s.v.y -= 14 * dt; s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.06) { s.p.y = 0.06; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.5); }
      if (Math.abs(s.p.x) > BAY - 0.1) { s.p.x = Math.sign(s.p.x) * (BAY - 0.1); s.v.x *= -0.4; }
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
      dummy.position.copy(s.p); dummy.rotation.copy(s.r);
      dummy.scale.setScalar(s.life <= 0 ? 0 : s.s * Math.min(1, s.life * 2)); dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    }
    if (any) shards.instanceMatrix.needsUpdate = true;
  }

  // ───────────── Œuvres = briques ─────────────
  const hpFor = (ex) => (ex.id === 'machine' ? 4 : ex.glass ? 1 : 2);
  function resetExhibits() {
    for (const s of stops) {
      s.hp = hpFor(s.ex); s.alive = true;
      for (const p of s.parts) p.visible = true;
      for (const l of s.lights) l.userData.off = false;
    }
    renderer.shadowMap.needsUpdate = true;
  }
  function damage(s, dmg) {
    if (!s.alive) return;
    s.hp -= dmg;
    if (s.hp > 0) { burst(s.box, 14, 4); g.score += 10; beep(300, 0.09, 'triangle', 0.08); return; }
    s.alive = false;
    for (const p of s.parts) p.visible = false;
    for (const l of s.lights) l.userData.off = true;
    burst(s.box, s.ex.id === 'machine' ? 220 : 110, s.ex.id === 'machine' ? 11 : 7.5);
    crash(0.3, s.ex.id === 'machine' ? 0.9 : 0.5); beep(160, 0.3, 'sawtooth', 0.07, -110);
    g.score += 100 * hpFor(s.ex);
    renderer.shadowMap.needsUpdate = true;
    g.spawnIn = Math.min(g.spawnIn, 1.2); // une œuvre cassée fait vite tomber un pouvoir
    if (stops.every((x) => !x.alive)) win();
  }
  function explode(at) {
    crash(0.4, 0.8); beep(90, 0.5, 'sawtooth', 0.1, -50);
    const bx = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(1.5, 1.5, 1.5));
    burst(bx, 60, 10, [0xff5a2a, 0xffc94a, 0xffffff, 0x2b2f36]);
    for (const s of stops) if (s.alive && s.box.distanceToPoint(at) < 7.5) damage(s, 3);
  }

  // ───────────── Surbrillance des cibles ─────────────
  // chaque œuvre encore debout luit, porte un cadre lumineux et une flèche au-dessus d'elle
  const markGeo = new THREE.ConeGeometry(0.22, 0.45, 4);
  const markMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd23a).multiplyScalar(3) });
  function buildMarks(s) {
    const size = s.box.getSize(new THREE.Vector3()), c = s.box.getCenter(new THREE.Vector3());
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x + 0.15, size.y + 0.1, size.z + 0.15)), new THREE.LineBasicMaterial({ color: 0xffd23a, transparent: true }));
    frame.position.copy(c);
    const arrow = new THREE.Mesh(markGeo, markMat);
    arrow.rotation.x = Math.PI; arrow.position.set(c.x, s.box.max.y + 0.7, c.z); arrow.userData.noAO = true;
    const mats = [];
    s.parts[0].traverse((o) => { if (o.isMesh && o.material?.isMeshStandardMaterial) mats.push(o.material); });
    s.marks = { frame, arrow, mats, baseY: s.box.max.y + 0.7 };
    frame.visible = arrow.visible = false;
    scene.add(frame, arrow);
  }
  function setHighlights(on) {
    for (const s of stops) {
      if (!s.marks) buildMarks(s);
      for (const m of s.marks.mats) {
        if (on && !m.emissiveMap && m.map) { m.emissiveMap = m.map; m.needsUpdate = true; }
        m.emissive.set(on ? 0xffffff : 0x000000); m.emissiveIntensity = on ? 0.4 : 1;
      }
      s.marks.frame.visible = s.marks.arrow.visible = on && s.alive;
    }
  }
  function updateHighlights(t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    for (const s of stops) {
      if (!s.marks) continue;
      const on = s.alive && !g.over;
      s.marks.frame.visible = s.marks.arrow.visible = on;
      if (!on) continue;
      s.marks.arrow.position.y = s.marks.baseY + Math.sin(t * 3 + s.box.min.z) * 0.12;
      s.marks.frame.material.opacity = 0.45 + pulse * 0.55;
      for (const m of s.marks.mats) m.emissiveIntensity = 0.28 + pulse * 0.4;
    }
  }

  // ───────────── Pouvoirs au sol ─────────────
  const ringGeo = new THREE.RingGeometry(0.42, 0.55, 40);
  function spawnPickup() {
    const type = Object.keys(POWERS)[(Math.random() * 4) | 0];
    const src = pickupModels[type]; if (!src) return;
    const grp = new THREE.Group();
    const m = src.clone(); m.position.y = 0.35; grp.add(m);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(POWERS[type].color).multiplyScalar(2.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.userData.noAO = true; grp.add(ring);
    let x, z, tries = 0;
    do { x = (Math.random() * 2 - 1) * 6.2; z = ZONE.zmin + 0.6 + Math.random() * (ZONE.zmax - ZONE.zmin - 1.2); }
    while (tries++ < 20 && (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.7) || Math.hypot(x - state.pos.x, z - state.pos.z) < 2));
    grp.position.set(x, 0, z); scene.add(grp);
    g.pickups.push({ type, grp, m, life: 14 });
  }
  function take(p) {
    beep(660, 0.08); setTimeout(() => beep(990, 0.12), 80);
    if (p.type === 'bomb') g.explosive = 3;
    if (p.type === 'bigball') g.bigBall = 16;
    if (p.type === 'bigracket') g.bigRacket = 16;
    if (p.type === 'double') {
      const live = g.balls.filter((b) => !b.held);
      if (!live.length && g.serveBall) g.extraOnServe = true;
      for (const b of live.slice(0, 3)) {
        const nb = makeBall(); nb.pos.copy(b.pos); nb.speed = b.speed; nb.targetY = 1.2 + Math.random() * 2;
        nb.vel.copy(b.vel); nb.vel.x = -b.vel.x + (Math.random() - 0.5) * 3; nb.vel.y += (Math.random() - 0.5) * 3;
        nb.vel.setLength(nb.speed);
      }
    }
    tip(`${POWERS[p.type].label} !`, 1800);
    scene.remove(p.grp); g.pickups.splice(g.pickups.indexOf(p), 1);
  }

  // ───────────── Interface ─────────────
  const hud = $('game-hud'), msg = $('g-msg');
  let tipTimer;
  function tip(text, ms) { $('g-tip').textContent = text; clearTimeout(tipTimer); if (ms) tipTimer = setTimeout(() => { $('g-tip').textContent = ''; }, ms); }
  function refreshHud() {
    $('g-lives').textContent = `Vies : ${'●'.repeat(Math.max(0, g.lives))}${'○'.repeat(Math.max(0, 3 - g.lives))}`;
    $('g-score').textContent = g.score;
    $('g-left').textContent = `Œuvres restantes : ${stops.filter((s) => s.alive).length}`;
    const pw = [];
    if (g.explosive) pw.push(`Explosive ×${g.explosive}`);
    if (g.bigBall > 0) pw.push(`Balle géante ${Math.ceil(g.bigBall)} s`);
    if (g.bigRacket > 0) pw.push(`Raquette géante ${Math.ceil(g.bigRacket)} s`);
    $('g-powers').textContent = pw.join(' · ');
  }
  function showMsg(title, text) {
    $('g-msg-title').textContent = title; $('g-msg-text').textContent = text; msg.hidden = false;
    document.exitPointerLock?.(); $('g-again').focus();
  }

  // ───────────── Déroulé d'une partie ─────────────
  function start() {
    if (g.active && !g.over) return;
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
    w.closeInfo();
    for (const b of [...g.balls]) removeBall(b);
    for (const p of g.pickups) scene.remove(p.grp);
    Object.assign(g, { active: true, over: false, lives: 3, score: 0, t0: performance.now(), pickups: [], spawnIn: 7, explosive: 0, bigBall: 0, bigRacket: 0, vy: 0, serveBall: null, doorTarget: 1, extraOnServe: false });
    w.memory?.suspend(true); // les hologrammes redeviennent solides : ce sont les cibles
    resetExhibits();
    setHighlights(true);
    w.closeWings?.(); // les portes des salles se ferment : la balle reste dans la galerie
    msg.hidden = true; hud.hidden = false; document.body.classList.add('playing');
    rift.visible = true; hand.visible = true;
    // téléportation immédiate dans la zone de jeu, d'où que l'on parte (salle, sous-sol, bout de la galerie)
    w.setLevel?.(null); state.tween = null; state.speed = 6.5;
    state.pos.set(0, EYE, 18.6); state.yaw = 0; state.pitch = 0.03; state.jump = 0;
    state.zone = ZONE;
    const fade = document.getElementById('fade'); document.getElementById('fade-text').textContent = 'Casse-musée';
    if (!w.reducedMotion) { fade.classList.add('on', 'quick'); setTimeout(() => fade.classList.remove('on'), 260); setTimeout(() => fade.classList.remove('quick'), 800); }
    if (matchMedia('(pointer: fine)').matches) canvas.requestPointerLock?.()?.catch?.(() => {});
    holdBall(); refreshHud(); beep(440, 0.1); setTimeout(() => beep(660, 0.14), 110);
  }
  function quit() {
    g.active = false; g.over = false;
    for (const b of [...g.balls]) removeBall(b);
    for (const p of g.pickups) scene.remove(p.grp);
    g.pickups = []; g.serveBall = null; g.doorTarget = 0;
    resetExhibits();
    hud.hidden = true; msg.hidden = true; hand.visible = false; document.body.classList.remove('playing');
    state.zone = null; state.speed = 3.6;
    setHighlights(false);
    w.memory?.suspend(false);
    w.restoreWings?.();
    document.exitPointerLock?.(); tip('');
  }
  function win() {
    g.over = true;
    const secs = Math.round((performance.now() - g.t0) / 1000);
    g.score += g.lives * 250 + Math.max(0, 300 - secs) * 2;
    for (const b of [...g.balls]) removeBall(b);
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.08), i * 130));
    refreshHud();
    showMsg('Musée pulvérisé !', `Toutes les œuvres ont volé en éclats en ${secs} s. Score final : ${g.score}.`);
  }
  function lose() {
    g.over = true;
    beep(220, 0.5, 'sawtooth', 0.08, -150);
    showMsg('La faille a tout avalé', `Score : ${g.score}. Il restait ${stops.filter((s) => s.alive).length} œuvre(s) debout.`);
  }
  function jump() {
    if (g.over || state.tween) return;
    const max = g.active ? 2 : 1; // double saut pendant le casse-musée, saut simple en visite
    if (state.jump === 0) g.jumps = 0;
    if (g.jumps >= max) return;
    g.jumps++; g.vy = g.jumps === 2 ? 6.0 : 6.4;
    beep(g.jumps === 2 ? 520 : 380, 0.05, 'sine', 0.04, 200);
  }

  $('play').addEventListener('click', start);
  $('g-again').addEventListener('click', start);
  $('g-repair').addEventListener('click', quit);
  $('g-quit').addEventListener('click', quit);
  $('g-jump').addEventListener('click', jump);
  w.onClick = (p) => {
    if (g.active) { if (!g.over) { if (matchMedia('(pointer: fine)').matches && !document.pointerLockElement) canvas.requestPointerLock?.()?.catch?.(() => {}); return true; } return true; }
    if (p?.action === 'game') { start(); return true; }
    return false;
  };
  // en jeu, n'importe quel clic sur la scène lance la balle (même souris verrouillée)
  canvas.addEventListener('pointerdown', () => { if (g.active && !g.over && g.serveBall && !state.tween) serve(); });
  addEventListener('keydown', (e) => {
    if (!g.active) { if (e.code === 'Space' && !e.target.closest('button, select, input')) { e.preventDefault(); jump(); } }
    if (!g.active || g.over) { if (e.code === 'KeyE' && !g.active && Math.hypot(state.pos.x - BX, state.pos.z - BZ) < 2.5) start(); return; }
    if (e.code === 'Space') { e.preventDefault(); jump(); }
    if ((e.code === 'Enter' || e.code === 'KeyE') && !e.target.closest('button')) serve();
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    state.yaw -= e.movementX * 0.0023;
    state.pitch = THREE.MathUtils.clamp(state.pitch - e.movementY * 0.0023, -1.2, 1.2);
  });

  // ───────────── Physique de la balle ─────────────
  const inBayZ = (z, r) => BAYS.some((c) => Math.abs(z - c) < 2.75 - r);
  function stepBall(b, dt, r) {
    const px = b.pos.x, py = b.pos.y, pz = b.pos.z;
    b.pos.addScaledVector(b.vel, dt);
    // sol, plafond, mur du fond
    if (b.pos.y < r) { b.pos.y = r; b.vel.y = Math.abs(b.vel.y); beep(240, 0.03, 'sine', 0.03); }
    if (b.pos.y > H - r) { b.pos.y = H - r; b.vel.y = -Math.abs(b.vel.y); }
    if (b.pos.z < ZMIN + r) { b.pos.z = ZMIN + r; b.vel.z = Math.abs(b.vel.z); b.targetY = 1.1 + Math.random() * 2.3; beep(240, 0.03, 'sine', 0.03); }
    // murs latéraux et alcôves
    const ax = Math.abs(b.pos.x), sx = Math.sign(b.pos.x);
    if (ax > HALL - r) {
      const open = inBayZ(b.pos.z, r) && b.pos.y < BAY_H - r;
      if (open) { if (ax > BAY - r) { b.pos.x = sx * (BAY - r); b.vel.x = -sx * Math.abs(b.vel.x); } }
      else if (Math.abs(px) > HALL - r) { // déjà dans l'alcôve : on tape un pilier ou le linteau
        b.pos.set(px, py, pz);
        if (py + b.vel.y * dt >= BAY_H - r) b.vel.y = -Math.abs(b.vel.y); else b.vel.z = -b.vel.z;
      } else { b.pos.x = sx * (HALL - r); b.vel.x = -sx * Math.abs(b.vel.x); beep(240, 0.03, 'sine', 0.03); }
    }
    // œuvres
    for (const s of stops) {
      if (!s.alive) continue;
      const bx = s.box;
      const cx = THREE.MathUtils.clamp(b.pos.x, bx.min.x, bx.max.x), cy = THREE.MathUtils.clamp(b.pos.y, bx.min.y, bx.max.y), cz = THREE.MathUtils.clamp(b.pos.z, bx.min.z, bx.max.z);
      tmp.set(b.pos.x - cx, b.pos.y - cy, b.pos.z - cz);
      const d = tmp.length();
      if (d >= r) continue;
      if (d < 1e-4) tmp.copy(b.vel).negate(); // balle entrée dans la boîte : on repart en arrière
      tmp.normalize();
      const vn = b.vel.dot(tmp);
      if (vn < 0) b.vel.addScaledVector(tmp, -2 * vn);
      b.pos.addScaledVector(tmp, r - d + 0.01);
      if (g.explosive > 0) { g.explosive--; explode(b.pos.clone()); } else damage(s, 1);
      b.speed = Math.min(SPEED_MAX, b.speed + 0.35);
      break;
    }
    // raquette : renvoie la balle là où l'on regarde
    if (b.cool <= 0 && b.vel.z > 0) {
      camera.getWorldDirection(forward);
      tmp2.copy(camera.position).addScaledVector(forward, 0.7); tmp2.y -= 0.15;
      const reach = REACH * (g.bigRacket > 0 ? 1.7 : 1) + r;
      if (b.pos.distanceTo(tmp2) < reach) {
        if (forward.z > -0.35) { forward.z = -0.35; forward.normalize(); }
        b.speed = Math.min(SPEED_MAX, b.speed + 0.5);
        b.vel.copy(forward).multiplyScalar(b.speed); b.cool = 0.3; g.swing = 1; g.score += 5;
        beep(520 + Math.random() * 80, 0.07);
      }
    }
    // au retour, la balle vise une hauteur jouable (parfois il faut sauter)
    if (b.vel.z > 0 && b.pos.z > 2) b.vel.y += (b.targetY - b.pos.y) * 3.2 * dt;
    // jamais de balle qui tourne en rond sur la largeur
    const minZ = 0.4 * b.speed;
    if (Math.abs(b.vel.z) < minZ) b.vel.z = (b.vel.z < 0 ? -1 : 1) * minZ;
    b.vel.setLength(b.speed);
  }

  // ───────────── Boucle ─────────────
  const doorBase = w.doors.map((d) => d.position.x);
  const restPos = new THREE.Vector3(0.42, -0.62, -0.58);
  animated.push((dt, t) => {
    // vantaux du mur d'entrée
    if (g.doorK !== g.doorTarget) {
      g.doorK = THREE.MathUtils.clamp(g.doorK + Math.sign(g.doorTarget - g.doorK) * dt / 1.8, 0, 1);
      const k = g.doorK * g.doorK * (3 - 2 * g.doorK);
      w.doors.forEach((d, i) => { d.position.x = doorBase[i] + (i ? 1 : -1) * 8.6 * k; });
      if (g.doorK === 0) rift.visible = false;
    }
    if (rift.visible) riftMat.uniforms.t.value = t;
    updateShards(dt);
    // saut (aussi pendant la visite)
    if (g.vy !== 0 || state.jump > 0) {
      state.jump += g.vy * dt; g.vy -= 17 * dt;
      if (state.jump <= 0) { state.jump = 0; g.vy = 0; g.jumps = 0; }
    }
    if (!g.active) return;
    updateHighlights(t);
    // raquette en main
    if (racket) {
      g.swing = Math.max(0, g.swing - dt * 3.2);
      const sw = Math.sin(g.swing * Math.PI);
      const big = g.bigRacket > 0 ? 1.6 : 1;
      hand.scale.setScalar(THREE.MathUtils.lerp(hand.scale.x, big, 0.15));
      hand.position.set(restPos.x - sw * 0.16, restPos.y + sw * 0.1 + Math.sin(t * 1.8) * 0.006, restPos.z - sw * 0.22);
      hand.rotation.set(-0.12 - sw * 0.8, sw * 0.45, -0.1 - sw * 0.2);
    }
    if (g.over) return;

    g.bigBall = Math.max(0, g.bigBall - dt); g.bigRacket = Math.max(0, g.bigRacket - dt);
    const scale = g.bigBall > 0 ? 2.3 : 1, r = BALL_R * scale;
    for (const b of [...g.balls]) {
      b.mesh.userData.halo.material.color.set(g.explosive > 0 ? 0xff3a10 : 0xffb060);
      if (!b.held && !w.reducedMotion) { const c = b.mesh.userData.core, sp = b.mesh.userData.spin; c.rotation.x += sp.x * dt; c.rotation.y += sp.y * dt; }
      b.mesh.scale.setScalar(THREE.MathUtils.lerp(b.mesh.scale.x, scale, 0.2));
      if (b.held) {
        camera.getWorldDirection(forward);
        b.pos.copy(camera.position).addScaledVector(forward, 2.3); b.pos.y -= 0.3;
      } else {
        b.cool -= dt;
        const steps = Math.max(1, Math.ceil((b.speed * dt) / 0.25));
        for (let i = 0; i < steps; i++) stepBall(b, dt / steps, r);
        if (b.pos.z > ZMAX - 0.3) { // tombée dans la faille
          removeBall(b); beep(200, 0.25, 'sawtooth', 0.06, -120);
          continue;
        }
      }
      b.mesh.position.copy(b.pos);
    }
    if (!g.balls.length && !g.over) {
      g.lives--;
      if (g.lives <= 0) lose(); else { holdBall(); if (g.extraOnServe) g.extraOnServe = false; }
    }

    // pouvoirs
    g.spawnIn -= dt;
    if (g.spawnIn <= 0) { if (g.pickups.length < 2) spawnPickup(); g.spawnIn = 8 + Math.random() * 5; }
    for (const p of [...g.pickups]) {
      p.life -= dt;
      p.m.position.y = 0.35 + Math.sin(t * 2.4 + p.grp.position.x) * 0.08;
      if (!w.reducedMotion) p.m.rotation.y += dt * 1.4;
      p.grp.visible = p.life > 3 || Math.sin(t * 16) > 0; // clignote avant de disparaître
      if (Math.hypot(p.grp.position.x - state.pos.x, p.grp.position.z - state.pos.z) < 1.15) take(p);
      else if (p.life <= 0) { scene.remove(p.grp); g.pickups.splice(g.pickups.indexOf(p), 1); }
    }
    refreshHud();
  });

  for (const s of stops) { s.hp = hpFor(s.ex); s.alive = true; }
  w.game = { start, quit, state: g, serve };
}
