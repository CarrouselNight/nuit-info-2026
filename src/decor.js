// Décor et interactions du musée : le monde extérieur de 2046 (îles, tours, dirigeable, navettes, station),
// le mobilier et les pièces suspendues, la mise en marche des œuvres, le robot guide, le globe et le mode nuit.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

export async function initDecor(w) {
  const { scene, camera, renderer, state, stops, proxies, obstacles, animated, M, fit, loadModel, canvasTexture, softSprite, blob, H, HALL, SANS, reducedMotion } = w;

  const load = (name, opts) => loadModel(name).then((m) => fit(m, opts)).catch(() => null);
  const noShadow = (o) => { o.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } }); return o; };
  const clickable = (x, y, z, sx, sy, sz, action) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz));
    p.position.set(x, y, z); p.visible = false; p.userData.action = action;
    proxies.push(p); scene.add(p);
  };

  const [ile, tours, dirigeable, navette, vaisseau, banc, arbre, globe, borne, station] = await Promise.all([
    load('ile', { height: 30 }), load('tours', { height: 150 }), load('dirigeable', { width: 46 }), load('navette', { width: 6.5 }),
    load('vaisseau', { width: 7.5 }), load('banc-futur', { width: 2.7 }), load('arbre', { height: 4.4 }), load('globe', { height: 2.3 }),
    load('borne', { height: 1.35 }), load('station', { width: 150 }),
  ]);

  // ───────────── Le monde extérieur ─────────────
  const outside = new THREE.Group();
  scene.add(outside);
  const bobbing = [];
  if (ile) {
    noShadow(ile);
    [[-82, -6, 0, 1.2, 0.4], [86, 6, -52, 1.6, 2.2], [-72, 14, -84, 2.1, 4.0], [30, -14, 66, 0.9, 5.2], [-30, 10, 74, 1.2, 1.1], [112, 22, 40, 2.6, 3.3]].forEach(([x, y, z, s, r], i) => {
      const o = i ? ile.clone() : ile;
      o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = r;
      outside.add(o); bobbing.push({ o, y, ph: i * 1.7, amp: 0.6 * s });
    });
  }
  w.islands = bobbing; // le combat spatial écarte celles qui gêneraient autour du boss
  const towers = []; w.towers = towers; // le vaisseau s'y écrase s'il les touche
  if (tours) {
    noShadow(tours);
    [[-190, -100, -120, 1, 0], [210, -110, -40, 1.25, 2], [-150, -105, 170, 0.9, 4], [120, -95, 230, 1.1, 1], [20, -115, -300, 1.5, 3], [-320, -110, 20, 1.4, 5], [330, -100, 160, 1.2, 2.6]].forEach(([x, y, z, s, r], i) => {
      const o = i ? tours.clone() : tours;
      o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = r; outside.add(o); towers.push(o);
    });
  }
  if (station) { noShadow(station); station.position.set(180, 330, -420); station.rotation.set(1.0, 0.4, 0.3); outside.add(station); }
  const flyers = [];
  w.flyers = flyers; // le vol en navette s'en sert comme cibles pour ses roquettes
  if (dirigeable) {
    noShadow(dirigeable);
    const pivot = new THREE.Group(); pivot.add(dirigeable); outside.add(pivot);
    flyers.push({ pivot, kind: 'line', z: -75, y: 26, speed: 5, x: -120, span: 420 });
  }
  if (navette) {
    noShadow(navette);
    [[66, 78, 17, 10, 0], [58, 66, 24, -8, 2.1], [84, 96, 13, 7, 4.2], [104, 122, 32, -6, 1.0]].forEach(([rx, rz, y, speed, ph], i) => {
      const pivot = new THREE.Group(); pivot.add(i ? navette.clone() : navette); outside.add(pivot);
      flyers.push({ pivot, kind: 'loop', rx, rz, y, speed, a: ph });
    });
  }
  const FLY_YAW = { line: Math.PI / 2, loop: 0 }; // orientation des modèles par rapport à leur trajectoire
  function placeFlyers(dt, t) {
    for (const f of flyers) {
      if (f.kind === 'line') {
        f.x += f.speed * dt; if (f.x > f.span / 2) f.x = -f.span / 2;
        f.pivot.position.set(f.x, f.y + Math.sin(t * 0.3) * 0.8, f.z);
        f.pivot.rotation.y = FLY_YAW.line;
      } else {
        f.a += (f.speed / ((f.rx + f.rz) / 2)) * dt;
        const x = Math.cos(f.a) * f.rx, z = Math.sin(f.a) * f.rz;
        f.pivot.position.set(x, f.y + Math.sin(t * 0.8 + f.a) * 0.5, z);
        const dx = -Math.sin(f.a) * f.rx * Math.sign(f.speed), dz = Math.cos(f.a) * f.rz * Math.sign(f.speed);
        f.pivot.rotation.y = Math.atan2(dx, dz) + FLY_YAW.loop;
        f.pivot.rotation.z = -0.18 * Math.sign(f.speed);
      }
    }
  }
  placeFlyers(0, 0);

  // ───────────── Décor intérieur ─────────────
  // Vaisseau suspendu sous la verrière
  if (vaisseau) {
    const g = new THREE.Group();
    vaisseau.position.y = -1; g.add(vaisseau);
    g.position.set(0, 6.6, 6.5); g.rotation.set(0.08, 0.5, -0.1);
    scene.add(g);
    const cables = [];
    for (const [x, z] of [[-1.6, 5.2], [1.6, 5.4], [0, 8.2]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.2, 6), M.metal);
      c.position.set(x, H - 1.6, z); scene.add(c); cables.push(c);
    }
    w.ship = { group: g, cables }; // utilisé par le vol en navette
  }
  if (banc) {
    [[0, 9.4, 0], [0, -10.2, Math.PI]].forEach(([x, z, r], i) => {
      const o = i ? banc.clone() : banc;
      // le banc est posé dans le sens de la galerie
      const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
      o.rotation.y = (sz.x > sz.z ? Math.PI / 2 : 0) + r; o.position.set(x, 0, z); scene.add(o);
      blob(x, 0.004, z, 1.2, 3.0, 0.5);
      obstacles.push({ x, z: z - 0.8, r: 0.55 }, { x, z: z + 0.8, r: 0.55 }, { x, z, r: 0.55 });
    });
  }
  if (arbre) {
    [[4.8, 21.0, 0.3], [6.5, -21.0, 2.0], [-6.5, -21.0, 4.4]].forEach(([x, z, r], i) => {
      const o = i ? arbre.clone() : arbre;
      o.position.set(x, 0, z); o.rotation.y = r; scene.add(o);
      blob(x, 0.004, z, 1.6, 1.6, 0.55); obstacles.push({ x, z, r: 0.6 });
    });
  }
  const GX = -6.0, GZ = 14.9;
  let globeSpin = 0;
  if (globe) {
    globe.position.set(GX, 0, GZ); scene.add(globe);
    blob(GX, 0.004, GZ, 1.8, 1.8, 0.55); obstacles.push({ x: GX, z: GZ, r: 0.85 });
    clickable(GX, 1.15, GZ, 1.8, 2.3, 1.8, 'globe');
  }
  const KX = 4.6, KZ = 12.3;
  if (borne) {
    borne.position.set(KX, 0, KZ); scene.add(borne);
    blob(KX, 0.004, KZ, 0.9, 0.9, 0.55); obstacles.push({ x: KX, z: KZ, r: 0.45 });
    clickable(KX, 0.7, KZ, 0.9, 1.4, 0.9, 'night');
  }
  // le robot est chargé par le musée : on attend qu'il soit en place pour le rendre cliquable
  (async () => { for (let i = 0; i < 200 && !w.robot; i++) await new Promise((r) => setTimeout(r, 100)); if (w.robot) clickable(w.robot.position.x, 0.65, w.robot.position.z, 0.9, 1.3, 0.9, 'robot'); })();

  // ───────────── Particules partagées ─────────────
  const PN = 900;
  const pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 3);
  const pd = Array.from({ length: PN }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color(), g: 0 }));
  for (let i = 0; i < PN; i++) pp[i * 3 + 1] = -99;
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const points = new THREE.Points(pgeo, new THREE.PointsMaterial({ map: softSprite(), size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
  points.frustumCulled = false; scene.add(points);
  let pcur = 0;
  function emit(x, y, z, vx, vy, vz, color, life = 1.5, g = 0) {
    const i = pcur = (pcur + 1) % PN, d = pd[i];
    pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z;
    d.v.set(vx, vy, vz); d.life = d.max = life; d.c.set(color); d.g = g;
  }
  function updateParticles(dt) {
    for (let i = 0; i < PN; i++) {
      const d = pd[i]; if (d.life <= 0) continue;
      d.life -= dt; d.v.y += d.g * dt;
      pp[i * 3] += d.v.x * dt; pp[i * 3 + 1] += d.v.y * dt; pp[i * 3 + 2] += d.v.z * dt;
      const k = d.life <= 0 ? 0 : Math.sin((d.life / d.max) * Math.PI) * 0.7;
      pc[i * 3] = d.c.r * k; pc[i * 3 + 1] = d.c.g * k; pc[i * 3 + 2] = d.c.b * k;
      if (d.life <= 0) pp[i * 3 + 1] = -99;
    }
    pgeo.attributes.position.needsUpdate = true; pgeo.attributes.color.needsUpdate = true;
  }
  const R = (a = 1) => (Math.random() - 0.5) * a;

  // étiquette flottante (mot, mesure…)
  function label(text, color = '#9ff3ff', size = 0.5) {
    const t = canvasTexture(512, 128, (ctx, cw, ch) => {
      ctx.font = `700 76px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = color; ctx.shadowBlur = 18; ctx.fillStyle = color; ctx.fillText(text, cw / 2, ch / 2);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    s.scale.set(size * 4, size, 1); s.userData.noAO = true;
    scene.add(s);
    return s;
  }

  // ───────────── Mise en marche des œuvres ─────────────
  const running = []; // effets en cours : { t, dur, tick(dt, k), end() }
  function run(dur, tick, end) { running.push({ t: 0, dur, tick, end }); }
  const DEMOS = {
    brumisateur(s, c, dir) { // brume fraîche qui tombe de la tête du lampadaire
      run(4.5, () => { for (let i = 0; i < 5; i++) emit(c.x + dir * 0.5 + R(0.5), s.box.max.y - 0.5, c.z + R(0.6), dir * 0.5 + R(0.6), -0.5 + R(0.3), R(0.6), 0xbfeaff, 2.4, -0.5); });
    },
    cryo(s, c) { // souffle d'azote
      for (let i = 0; i < 260; i++) { const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 3; emit(c.x, c.y + R(0.6), c.z, Math.cos(a) * v, R(1.2), Math.sin(a) * v, 0xc8f4ff, 1.6 + Math.random(), -0.8); }
      run(2.5, () => { for (let i = 0; i < 3; i++) emit(c.x + R(0.8), c.y + 0.4, c.z + R(0.8), R(0.4), -0.6, R(0.4), 0xdff8ff, 1.5, -0.4); });
    },
    batterie(s, c) { // étincelles d'énergie
      run(3.5, (dt, k) => { for (let i = 0; i < 4; i++) { const a = k * 18 + i * 1.57; emit(c.x + Math.cos(a) * 0.8, s.box.min.y + 0.7 + k * 1.6, c.z + Math.sin(a) * 0.8, 0, 0.9, 0, 0xffa53a, 0.9); } });
    },
    traducteur(s, c, dir) { // les langues s'envolent
      const words = ['Bonjour', 'Hello', 'Hola', '你好', 'مرحبا', 'Olá', 'नमस्ते', 'Hallo'];
      const labs = words.map((wd, i) => { const l = label(wd, ['#9ff3ff', '#ffd98a', '#c9b8ff'][i % 3], 0.34); l.position.set(c.x + dir * 0.7, c.y, c.z + R(2.2)); l.userData.d = i * 0.28; return l; });
      run(4.6, (dt, k) => { labs.forEach((l) => { const t = Math.max(0, k * 4.6 - l.userData.d); l.position.y = c.y + t * 0.6; l.material.opacity = t <= 0 ? 0 : Math.min(1, t * 2) * Math.max(0, 1 - t / 2.4); }); },
        () => labs.forEach((l) => { scene.remove(l); l.material.map.dispose(); l.material.dispose(); }));
    },
    potager(s, c) { // les plants poussent
      const m = s.parts[0];
      run(3.2, (dt, k) => {
        m.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.14 * (1 + Math.sin(k * 30) * 0.08));
        for (let i = 0; i < 2; i++) emit(c.x + R(0.9), c.y + R(0.5), c.z + R(0.9), R(0.2), 0.7, R(0.2), i ? 0xc77dff : 0x7dff8a, 1.4);
      }, () => m.scale.setScalar(1));
    },
    miroir(s, c, dir) { // balayage du scanner + mesures
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.04), M.cyan);
      bar.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; bar.userData.noAO = true; scene.add(bar);
      const l1 = label('72 bpm', '#7dffb0', 0.3), l2 = label('Tout va bien', '#9ff3ff', 0.3);
      l1.position.set(c.x + dir * 0.6, c.y + 0.5, c.z + 1.15); l2.position.set(c.x + dir * 0.6, c.y + 0.1, c.z + 1.15);
      run(4, (dt, k) => {
        bar.position.set(c.x + dir * 0.35, s.box.min.y + 0.5 + (0.5 + 0.5 * Math.sin(k * Math.PI * 4 - Math.PI / 2)) * 1.5, c.z);
        l1.material.opacity = l2.material.opacity = k > 0.45 ? Math.min(1, (k - 0.45) * 6) * Math.min(1, (1 - k) * 6) : 0;
      }, () => { scene.remove(bar, l1, l2); });
    },
    drone(s, c) { // décollage dans la vitrine
      const m = s.parts[0], y0 = m.position.y;
      run(4.5, (dt, k) => { const e = Math.sin(k * Math.PI); m.position.y = y0 + e * 0.13 + Math.sin(k * 40) * 0.004 * e; m.rotation.z = Math.sin(k * 9) * 0.07 * e; },
        () => { m.position.y = y0; m.rotation.z = 0; });
    },
    machine(s, c) { // le portail s'emballe
      const lab = label('2046 → 2026', '#9ff3ff', 0.6); lab.position.set(c.x, s.box.max.y + 0.5, c.z + 0.6);
      run(5, (dt, k) => {
        for (let i = 0; i < 6; i++) { const a = k * 26 + i * 1.047, r = 1.5 - k * 0.6; emit(c.x + Math.cos(a) * r, c.y + 0.2 + Math.sin(a) * r, c.z + 0.6, -Math.cos(a) * 0.8, -Math.sin(a) * 0.8, 1.2, 0x58e6ff, 1.0); }
        lab.material.opacity = Math.min(1, k * 4) * Math.min(1, (1 - k) * 4);
      }, () => scene.remove(lab));
    },
  };
  w.activate = (s) => {
    if (!s || s.busy || state.zone || s.alive === false) return;
    const fn = DEMOS[s.ex.id]; if (!fn) return;
    s.busy = true;
    const dir = s.target.x < -1 ? 1 : s.target.x > 1 ? -1 : 0; // côté de la nef
    fn(s, s.target, dir);
    run(5, () => {}, () => { s.busy = false; });
  };

  // ───────────── Bulle du robot et du globe ─────────────
  let bubbleTimer;
  w.say = say;
  function say(who, text) {
    $('bubble-who').textContent = who; $('bubble-text').textContent = text; $('bubble').hidden = false;
    w.onSay?.(who, text);
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { $('bubble').hidden = true; }, 7000);
  }
  const ROBOT = [
    "Bienvenue ! Je suis Néo, le guide du musée. Cliquez sur une œuvre : je la mets en marche pour vous.",
    'Astuce : le bouton « Visite guidée » vous emmène d\'œuvre en œuvre, dans l\'ordre des années.',
    'La borne blanche, là-bas, fait tomber la nuit sur le musée. Les lumières de 2046 valent le détour.',
    "Regardez dehors : les navettes font le tour de la galerie, et le dirigeable solaire passe toutes les minutes.",
    "Envie de tout casser ? Le gros bouton rouge lance le casse-musée. Je ne vous ai rien dit.",
    "Tout ce que vous voyez ici reste à inventer. C'est à vous de jouer.",
  ];
  const GLOBE = [
    'Terre, 2046 : les villes se rafraîchissent grâce aux brumisateurs urbains, apparus dès 2029.',
    "Terre, 2046 : une maison sur trois stocke son énergie solaire dans une batterie au sel.",
    'Terre, 2046 : les vergers sont pollinisés avec l\'aide de micro-drones, aux côtés des abeilles.',
    'Terre, 2046 : on se comprend dans plus de 300 langues grâce au traducteur d\'oreille.',
  ];
  let ri = 0, gi = 0, robotYaw = null;
  w.actions.robot = () => {
    say('Néo, robot guide', ROBOT[ri++ % ROBOT.length]);
    robotYaw = Math.atan2(state.pos.x - w.robot.position.x, state.pos.z - w.robot.position.z);
    for (let i = 0; i < 24; i++) emit(w.robot.position.x + R(0.5), 1.4 + R(0.3), w.robot.position.z + R(0.5), R(0.6), 0.8, R(0.6), 0x58e6ff, 1.1);
  };
  w.actions.globe = () => { globeSpin = 7; say('Le globe', GLOBE[gi++ % GLOBE.length]); };

  // ───────────── Mode nuit ─────────────
  const starGeo = new THREE.BufferGeometry();
  const sp = new Float32Array(1800 * 3);
  for (let i = 0; i < 1800; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < -0.1) v.y = -v.y; v.multiplyScalar(3000); sp.set([v.x, v.y, v.z], i * 3); }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false }));
  stars.visible = false; stars.frustumCulled = false; scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe8ff).multiplyScalar(1.6) }));
  moon.position.set(-900, 900, -1700); moon.visible = false; scene.add(moon);
  const day = { sunI: w.sun.intensity, sunC: w.sun.color.clone(), hemiC: w.hemi.color.clone(), hemiG: w.hemi.groundColor.clone(), exposure: renderer.toneMappingExposure };
  let night = false;
  const nightColor = new THREE.Color(0x04060c);
  w.applyNight = () => {
    if (!night) return;
    w.hemi.intensity *= 0.32;
  };
  function setNight(on) {
    night = on;
    scene.background = on ? nightColor : (w.skyTex || new THREE.Color(0x9fb8d8));
    stars.visible = moon.visible = on;
    w.sun.intensity = on ? 0.55 : day.sunI; w.sun.color.copy(on ? new THREE.Color(0x9db8ff) : day.sunC);
    w.hemi.color.copy(on ? new THREE.Color(0x3a5488) : day.hemiC); w.hemi.groundColor.copy(on ? new THREE.Color(0x1a2030) : day.hemiG);
    renderer.toneMappingExposure = on ? day.exposure * 1.25 : day.exposure;
    for (const c of w.clouds || []) c.material.color.set(on ? 0x1c2a4a : 0xffffff);
    M.pane.opacity = on ? 0.18 : 0.12;
    scene.fog?.color.set(on ? 0x070b14 : 0xc8d8ea);
    scene.environment = null; scene.environmentIntensity = 0.3;
    w.captureEnvironment(); w.applyNight();
    renderer.shadowMap.needsUpdate = true;
    $('btn-night').setAttribute('aria-pressed', String(on)); $('btn-night').textContent = on ? 'Jour' : 'Nuit';
  }
  w.setNight = setNight;
  w.actions.night = () => { setNight(!night); say('Borne jour / nuit', night ? 'La nuit tombe sur le musée suspendu.' : 'Le jour se lève sur 2046.'); };
  $('btn-night').addEventListener('click', () => setNight(!night));

  // ───────────── Boucle ─────────────
  animated.push((dt, t) => {
    if (!reducedMotion) {
      placeFlyers(dt, t);
      for (const b of bobbing) b.o.position.y = b.y + Math.sin(t * 0.25 + b.ph) * b.amp;
      if (station) station.rotation.y += dt * 0.02;
    }
    if (globe && globeSpin > 0.01) { globe.rotation.y += globeSpin * dt; globeSpin *= Math.exp(-dt * 0.9); }
    if (robotYaw !== null && w.robot) {
      let d = robotYaw - w.robot.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      w.robot.rotation.y += d * Math.min(1, dt * 5);
    }
    for (let i = running.length - 1; i >= 0; i--) {
      const r = running[i]; r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      r.tick(dt, k);
      if (k >= 1) { r.end?.(); running.splice(i, 1); }
    }
    updateParticles(dt);
  });
}
