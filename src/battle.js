// La défense du musée : on pilote le vaisseau, on abat dix chasseurs-graines, puis Gaïa surgit des nuages,
// referme ses pétales sur le musée et combat en trois phases. À la fin, elle ne meurt pas : elle se calme, et l'histoire s'explique.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = (a = 1) => (Math.random() - 0.5) * a;

export function initBattle(w) {
  const { scene, camera, state, animated, renderer, sun, hemi, loadModel, fit, softSprite, canvasTexture, proxies, obstacles, M, wallText, SANS, SERIF } = w;
  const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const NOSE = new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2);   // nez du vaisseau du joueur
  const ENEMY_NOSE = new THREE.Quaternion().setFromAxisAngle(UP, w.enemyNose ?? Math.PI / 2);
  const BR = 70, BOSS_Y = -22;                                              // rayon et hauteur du bulbe de Gaïa
  const GOAL = 10, PHASE_HP = 34;
  let b = null;                                                              // partie en cours

  // ───────────── Sons et musique (synthétisés) ─────────────
  let ac = null, musicTimer = null;
  function tone(f, d = 0.1, type = 'square', v = 0.05, slide = 0, delay = 0) {
    if (!ac) return;
    const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, f + slide), t + d);
    a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d);
  }
  function noise(d = 0.4, v = 0.2, low = 400) {
    if (!ac) return;
    const n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), a = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low * 6; a.gain.value = v;
    s.buffer = buf; s.connect(f).connect(a).connect(ac.destination); s.start();
  }
  const sfx = {
    pew: () => tone(1250, 0.09, 'sawtooth', 0.03, -900), zap: () => tone(420, 0.14, 'square', 0.025, -260),
    boom: (big) => { noise(big ? 1.1 : 0.5, big ? 0.4 : 0.26, big ? 180 : 320); tone(big ? 70 : 110, big ? 0.9 : 0.4, 'sawtooth', 0.09, -50); },
    hit: () => { tone(160, 0.2, 'square', 0.08, -90); noise(0.15, 0.15, 500); }, ding: () => tone(1900, 0.05, 'triangle', 0.035),
    roar: () => { tone(95, 2.2, 'sawtooth', 0.14, -55); tone(61, 2.4, 'square', 0.09, -25); noise(1.8, 0.2, 120); },
    beam: () => tone(210, 2.2, 'sawtooth', 0.06, 160), alarm: () => { tone(880, 0.12, 'square', 0.05); tone(660, 0.12, 'square', 0.05, 0, 0.16); },
  };
  function music(kind) {
    clearInterval(musicTimer); if (!kind) return;
    const bass = kind === 'boss' ? [55, 55, 65.4, 55, 51.9, 55, 73.4, 69.3] : kind === 'calm' ? [130.8, 164.8, 196, 164.8] : [73.4, 73.4, 87.3, 73.4, 65.4, 73.4, 98, 87.3];
    const lead = kind === 'boss' ? [440, 415, 440, 523, 494, 440, 392, 415] : [587, 698, 880, 698, 784, 698, 587, 523];
    let i = 0;
    musicTimer = setInterval(() => {
      if (!b || b.paused) return;
      if (kind === 'calm') { if (i % 4 === 0) { tone(bass[(i / 4) % 4], 2.4, 'sine', 0.05); tone(bass[(i / 4) % 4] * 1.5, 2.4, 'sine', 0.03); } i++; return; }
      tone(bass[Math.floor(i / 2) % 8], 0.16, 'sawtooth', 0.045);
      if (i % 2 === 0) noise(0.05, 0.05, 1200);
      if (i % 4 === 2) noise(0.12, 0.09, 300);
      if (i % 8 === 0 || i % 8 === 3 || i % 8 === 6) tone(lead[Math.floor(i / 8 * 3) % 8], 0.2, 'square', 0.022);
      i++;
    }, kind === 'boss' ? 118 : kind === 'calm' ? 500 : 135);
  }

  // ───────────── Tirs (instances) ─────────────
  const NB = 220;
  const bolts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.34, 9), new THREE.MeshBasicMaterial({ color: 0xffffff }), NB);
  bolts.frustumCulled = false; bolts.visible = false; bolts.userData.noAO = true; scene.add(bolts);
  const bd = Array.from({ length: NB }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, mine: false, dmg: 0, homing: 0, hp: 0 }));
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < NB; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); bolts.setMatrixAt(i, dummy.matrix); bolts.setColorAt(i, col.set(0xffffff)); }
  let bcur = 0;
  function fire(from, dir, speed, mine, color, dmg = 1, homing = 0) {
    const k = bcur = (bcur + 1) % NB, s = bd[k];
    s.p.copy(from); s.v.copy(dir).setLength(speed); s.life = homing ? 9 : 2.4; s.mine = mine; s.dmg = dmg; s.homing = homing; s.hp = homing ? 1 : 0;
    bolts.setColorAt(k, col.set(color).multiplyScalar(2.4)); bolts.instanceColor.needsUpdate = true;
    return s;
  }
  // ───────────── Explosions (particules) ─────────────
  const NP = 900, pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 3);
  const pd = Array.from({ length: NP }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color(), g: 0 }));
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const parts = new THREE.Points(pgeo, new THREE.PointsMaterial({ map: softSprite(), size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
  parts.frustumCulled = false; parts.visible = false; scene.add(parts);
  let pcur = 0;
  function spark(p, n, color, speed = 30, life = 1, g = 0, spread = 0) {
    for (let i = 0; i < n; i++) {
      const k = pcur = (pcur + 1) % NP, d = pd[k];
      pp[k * 3] = p.x + R(spread); pp[k * 3 + 1] = p.y + R(spread); pp[k * 3 + 2] = p.z + R(spread);
      d.v.randomDirection().multiplyScalar(speed * (0.25 + Math.random())); d.life = d.max = life * (0.5 + Math.random()); d.c.set(color); d.g = g;
    }
  }
  function boom(p, big) { spark(p, big ? 90 : 46, 0xffb347, big ? 70 : 38, big ? 1.8 : 1.0); spark(p, big ? 50 : 20, 0xffffff, big ? 40 : 22, 0.6); spark(p, 24, 0xff4a2a, 18, 1.4, -6); sfx.boom(big); if (b) b.shake = Math.max(b.shake, big ? 1 : 0.35); }

  // ───────────── Obstacles solides : les tours et les îles ─────────────
  // Chaque modèle est découpé une fois en petits cubes (2,5 m) : une case occupée = de la matière. Le test de collision
  // ramène la position du vaisseau dans le repère du modèle et regarde la case, sans calcul lourd.
  const grids = new Map(), solids = [], sq = new THREE.Vector3();
  function gridFor(mesh) {
    const g = mesh.geometry; if (grids.has(g)) return grids.get(g);
    g.computeBoundingBox(); const bb = g.boundingBox, c = 2.5 / (mesh.matrixWorld.getMaxScaleOnAxis() || 1);
    const nx = Math.ceil((bb.max.x - bb.min.x) / c) + 1, ny = Math.ceil((bb.max.y - bb.min.y) / c) + 1, nz = Math.ceil((bb.max.z - bb.min.z) / c) + 1;
    const data = new Uint8Array(nx * ny * nz), pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3();
    const mark = (v) => { data[Math.floor((v.x - bb.min.x) / c) + nx * (Math.floor((v.y - bb.min.y) / c) + ny * Math.floor((v.z - bb.min.z) / c))] = 1; };
    for (let t = 0; t + 2 < n; t += 3) {
      A.fromBufferAttribute(pos, idx ? idx.getX(t) : t); B.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1); C.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2);
      const steps = Math.min(8, Math.max(1, Math.ceil(Math.max(A.distanceTo(B), A.distanceTo(C), B.distanceTo(C)) / c))); // les grands triangles sont échantillonnés
      for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) { const u = i / steps, v = j / steps; P.copy(A).multiplyScalar(1 - u - v).addScaledVector(B, u).addScaledVector(C, v); mark(P); }
    }
    const G = { bb, c, nx, ny, nz, data, center: bb.getCenter(new THREE.Vector3()), radius: bb.getSize(new THREE.Vector3()).length() / 2 };
    grids.set(g, G); return G;
  }
  function buildSolids() {
    if (solids.length) return;
    const addSolid = (root, name) => { root.updateWorldMatrix(true, true); root.traverse((o) => { if (o.isMesh) solids.push({ root, mesh: o, G: gridFor(o), inv: new THREE.Matrix4(), center: new THREE.Vector3(), r2: 0, name }); }); };
    for (const t of w.towers || []) addSolid(t, 'une tour');
    for (const i of w.islands || []) addSolid(i.o, 'une île');
  }
  // les îles bougent doucement : on remet à jour leur repère à chaque image (13 objets, c'est négligeable)
  function refreshSolids() {
    for (const s of solids) {
      s.inv.copy(s.mesh.matrixWorld).invert(); s.center.copy(s.G.center).applyMatrix4(s.mesh.matrixWorld);
      const r = s.G.radius * s.mesh.matrixWorld.getMaxScaleOnAxis() + 6; s.r2 = r * r;
    }
  }
  function solidAt(pw) {
    for (const s of solids) {
      if (!s.root.visible || pw.distanceToSquared(s.center) > s.r2) continue;
      const G = s.G; sq.copy(pw).applyMatrix4(s.inv);
      const i = Math.floor((sq.x - G.bb.min.x) / G.c), j = Math.floor((sq.y - G.bb.min.y) / G.c), k = Math.floor((sq.z - G.bb.min.z) / G.c);
      // la case du vaisseau et ses voisines : cela lui donne à peu près sa demi-envergure
      for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) for (let d = -1; d <= 1; d++) {
        const x = i + a, y = j + e, z = k + d;
        if (x >= 0 && y >= 0 && z >= 0 && x < G.nx && y < G.ny && z < G.nz && G.data[x + G.nx * (y + G.ny * z)]) return s;
      }
    }
    return null;
  }
  const prevPos = new THREE.Vector3(), probe = new THREE.Vector3();
  // teste le trajet parcouru pendant l'image, par pas de 2 m, pour ne pas traverser un mur à grande vitesse
  function crashTest(from, to) {
    const n = Math.min(8, Math.max(1, Math.ceil(from.distanceTo(to) / 2)));
    for (let i = 1; i <= n; i++) { const s = solidAt(probe.lerpVectors(from, to, i / n)); if (s) return s; }
    return null;
  }

  // ───────────── Gaïa, construite en code pour être entièrement animée ─────────────
  // Redresse un modèle généré : son plus grand axe devient vertical, son extrémité la plus large va en bas.
  function upright(model) {
    const s = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()), g = new THREE.Group(); g.add(model);
    if (s.x > s.y && s.x >= s.z) model.rotation.z = Math.PI / 2; else if (s.z > s.y && s.z > s.x) model.rotation.x = -Math.PI / 2;
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), h = bb.max.y - bb.min.y, p = new THREE.Vector3();
    let lo = 0, hi = 0, nlo = 0, nhi = 0;
    g.traverse((o) => { if (!o.isMesh) return; const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i += 5) { p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const k = (p.y - bb.min.y) / h, r = Math.hypot(p.x - c.x, p.z - c.z); if (k < 0.2) { lo += r; nlo++; } else if (k > 0.8) { hi += r; nhi++; } } });
    if (nlo && nhi && hi / nhi > lo / nlo) { const flip = new THREE.Group(); g.rotation.x = Math.PI; flip.add(g); return flip; }
    return g;
  }

  let boss = null;
  // Gaïa : trois modèles détaillés (corps, pétale, tentacule) animés par le code.
  async function buildBoss() {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    const q = w.quality?.() || 'medium', lite = q === 'low' || q === 'eco' ? '-lite' : ''; // modèles allégés sur les petites cartes graphiques
    const [bodyM, petalM0, tentM0] = await Promise.all(['gaia-corps', 'gaia-petale', 'gaia-tentacule'].map((n) => loadModel(n + lite).catch(() => null)));
    const uT = { value: 0 }, glowMats = [], v = new THREE.Vector3();
    const noCast = (o) => o.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
    // les veines de la texture luisent : la couleur d'émission est multipliée par la texture elle-même
    const glowing = (o, k = 1) => o.traverse((c) => { if (c.isMesh && c.material.map) { c.material = c.material.clone(); c.material.emissiveMap = c.material.map; c.material.emissive.set(0xff3fa4); c.material.emissiveIntensity = 0.2 * k; c.material.userData.k = k; glowMats.push(c.material); } });

    // — le corps : il respire (léger gonflement le long des normales)
    let eyeZ = BR - 4, eyeY = 4, bodyMap = null;
    if (bodyM) {
      const body = fit(bodyM, { width: BR * 2.3 }); noCast(body); glowing(body);
      const bb = new THREE.Box3().setFromObject(body), size = bb.getSize(v);
      body.position.y = -size.y / 2 + 14; eyeZ = bb.max.z - 14; eyeY = 14 + size.y * 0.06; // le bulbe est remonté : le musée doit tenir entièrement dedans
      body.traverse((c) => {
        if (!c.isMesh) return; bodyMap ??= c.material.map;
        c.material.onBeforeCompile = (sh) => { sh.uniforms.uT = uT; sh.vertexShader = `uniform float uT;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * (sin(uT * 1.7 + position.y * 9.0) * 0.012 + sin(uT * 2.9 + position.x * 13.0) * 0.006);'); };
      });
      g.add(body);
    }
    // cœur sombre : garantit que le musée reste caché à l'intérieur, quel que soit le modèle
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(bodyM ? 60 : BR, 3), new THREE.MeshStandardMaterial({ color: 0x1a120d, roughness: 1 })); if (bodyM) { core.scale.y = 0.8; core.position.y = 22; } g.add(core);

    // — six pétales carnassiers articulés
    const petals = [];
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, outer = new THREE.Group(), hinge = new THREE.Group();
      outer.position.set(Math.cos(a) * 54, 44, Math.sin(a) * 54); outer.rotation.y = -a;
      if (petalM0) {
        const p = fit(upright(petalM0.clone()), { height: 112 }); noCast(p); glowing(p, 0.6);
        const sz = new THREE.Box3().setFromObject(p).getSize(v);
        p.rotation.y = (sz.z < sz.x ? Math.PI / 2 : 0) + (w.petalFlip ? Math.PI : 0); // la face rouge regarde l'intérieur
        hinge.add(p);
      } else { const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshStandardMaterial({ color: 0x2f6a35, roughness: 0.8 })); leaf.scale.set(3.2, 46, 24); leaf.position.y = 44; hinge.add(leaf); }
      outer.add(hinge); g.add(outer); petals.push(hinge);
    }

    // — huit tentacules souples : un seul maillage, courbé en continu par le shader
    const tents = [];
    for (let i = 0; i < 8 && tentM0; i++) {
      const a = i * Math.PI / 4 + 0.39, root = new THREE.Group();
      root.position.set(Math.cos(a) * BR * 0.78, -26, Math.sin(a) * BR * 0.78); root.rotation.set(0, -a, -1.25);
      const tm = fit(tentM0.clone(), { height: 125 }); noCast(tm);
      const u = { uT, uPh: { value: i * 1.37 }, uAmp: { value: 0.08 }, uSp: { value: 1 }, uY0: { value: 0 }, uH: { value: 1 } };
      tm.traverse((c) => {
        if (!c.isMesh) return;
        c.geometry.computeBoundingBox(); u.uY0.value = c.geometry.boundingBox.min.y; u.uH.value = c.geometry.boundingBox.max.y - c.geometry.boundingBox.min.y;
        const m = c.material.clone(); if (m.map) { m.emissiveMap = m.map; m.emissive.set(0xff3fa4); m.emissiveIntensity = 0.2; m.userData.k = 1.2; glowMats.push(m); }
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, u);
          sh.vertexShader = `uniform float uT; uniform float uPh; uniform float uAmp; uniform float uSp; uniform float uY0; uniform float uH;\n${sh.vertexShader}`.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n float th = clamp((position.y - uY0) / uH, 0.0, 1.0); float tk = th * th * uH * uAmp;\n transformed.x += (sin(uT * uSp + uPh + th * 5.0) + 0.5 * sin(uT * uSp * 1.9 + uPh * 2.0 + th * 9.0)) * tk;\n transformed.z += cos(uT * uSp * 0.8 + uPh * 1.7 + th * 4.0) * tk * 0.8;');
        };
        m.customProgramCacheKey = () => 'gaia-tentacule';
        c.material = m; c.frustumCulled = false;
      });
      root.add(tm); g.add(root); tents.push({ u });
    }

    // — l'œil : globe veiné, iris détaillé, pupille qui se dilate, cornée brillante, deux paupières d'écorce
    const eye = new THREE.Group(); eye.position.set(0, eyeY, eyeZ); g.add(eye);
    const ball = new THREE.Group(); eye.add(ball);
    ball.add(new THREE.Mesh(new THREE.SphereGeometry(15, 40, 28), new THREE.MeshStandardMaterial({ roughness: 0.18, map: canvasTexture(1024, 512, (ctx, cw, ch) => {
      ctx.fillStyle = '#f0e6cf'; ctx.fillRect(0, 0, cw, ch);
      for (let i = 0; i < 160; i++) { ctx.strokeStyle = `rgba(${150 + Math.random() * 60},${30 + Math.random() * 30},${50 + Math.random() * 30},${0.25 + Math.random() * 0.4})`; ctx.lineWidth = 0.5 + Math.random() * 2.2; let x = Math.random() * cw, y = Math.random() * ch; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 7; k++) { x += R(60); y += R(44); ctx.lineTo(x, y); } ctx.stroke(); }
    }) })));
    const irisTex = w.texLoader.load('./textures/iris.webp'); irisTex.colorSpace = THREE.SRGBColorSpace; irisTex.center.set(0.5, 0.5); irisTex.repeat.set(0.82, 0.82);
    const irisM = new THREE.MeshBasicMaterial({ map: irisTex });
    const iris = new THREE.Mesh(new THREE.SphereGeometry(15.25, 40, 20, 0, Math.PI * 2, 0, 0.62), irisM); iris.rotation.x = Math.PI / 2; ball.add(iris);
    // la calotte de l'iris reçoit la texture comme un disque vu de face
    { const p = iris.geometry.attributes.position, uv = iris.geometry.attributes.uv, rr = Math.sin(0.62) * 15.25; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / rr * 0.5, 0.5 + p.getZ(i) / rr * 0.5); uv.needsUpdate = true; }
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(3.3, 40), new THREE.MeshBasicMaterial({ color: 0x000000 })); pupil.position.z = 15.3; ball.add(pupil);
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(15.6, 40, 28), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0, metalness: 0.2, envMapIntensity: 2.5, depthWrite: false })); cornea.userData.noAO = true; ball.add(cornea);
    const glint = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); glint.position.set(3.4, 4.2, 15.75); ball.add(glint);
    const lidM = new THREE.MeshStandardMaterial({ color: bodyMap ? 0xffffff : 0x2a3a26, map: bodyMap, roughness: 0.95, side: THREE.DoubleSide });
    const lidUp = new THREE.Mesh(new THREE.SphereGeometry(16.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lidM), lidDown = new THREE.Mesh(new THREE.SphereGeometry(16.3, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidM);
    eye.add(lidUp, lidDown);

    // rayon de l'œil et onde de choc
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3fa4, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.visible = false; beam.userData.noAO = true; scene.add(beam);
    const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 80), new THREE.MeshBasicMaterial({ color: 0xff8ad0, transparent: true, depthWrite: false })); wave.visible = false; wave.rotation.x = Math.PI / 2; scene.add(wave);

    boss = { g, uT, glowMats, petals, eye, eyeZ, ball, iris: irisM, pupil, lidUp, lidDown, beam, wave, tents, open: 1, lid: 0, hp: PHASE_HP * 3, phase: 1, t: 0, attack: 2, beamT: 6, beamOn: 0, beamDir: new THREE.Vector3(0, 0, 1), spore: 4, minion: 3, shift: 0, calm: 0, y: -300, petal: -1.05, flash: 0, recoil: 0, whip: 0,
      eyeW: new THREE.Vector3(), color: new THREE.Color(0xff3fa4), tint: new THREE.Color(0xffffff) };
  }
  const EYE_TINTS = [0xffffff, 0xffb070, 0xff4a3a];
  const EYE_COLORS = [0xff3fa4, 0xff8a2a, 0xff2a2a]; // couleur des veines et du rayon selon la phase

  // ───────────── Ennemis ─────────────
  let enemyModel = null;
  const enemies = [];
  function spawnEnemy(near) {
    if (!enemyModel) return;
    const m = enemyModel.clone(); scene.add(m);
    const e = { m, p: new THREE.Vector3(), v: new THREE.Vector3(), hp: 2, fire: 1.5 + Math.random() * 2, ph: Math.random() * 10, born: 0 };
    if (near) e.p.copy(near).add(new THREE.Vector3(R(40), R(30), R(40)));
    else e.p.copy(b.p.pos).addScaledVector(b.fwd, 260).add(new THREE.Vector3(R(260), 30 + R(90), R(260)));
    e.p.y = clamp(e.p.y, 10, 230); m.position.copy(e.p); m.scale.setScalar(0.01);
    spark(e.p, 26, 0xff3fa4, 26, 0.7);
    enemies.push(e);
  }
  function killEnemy(e) {
    boom(e.p, false); scene.remove(e.m); enemies.splice(enemies.indexOf(e), 1);
    b.hp = Math.min(100, b.hp + 5);
    if (b.mode === 'fight') { b.kills++; if (b.kills >= GOAL) bossIntro(); else msg(`Chasseur abattu · ${b.kills} / ${GOAL}`, 1300); }
  }

  // ───────────── Interface ─────────────
  let msgTimer;
  function msg(text, ms = 2200, big = false) { const el = $('b-msg'); el.textContent = text; el.classList.toggle('big', big); el.classList.add('show'); clearTimeout(msgTimer); msgTimer = setTimeout(() => el.classList.remove('show'), ms); }
  function hud() {
    $('b-hp').style.width = `${clamp(b.hp, 0, 100)}%`; $('b-hp').classList.toggle('low', b.hp < 30);
    $('b-kills').textContent = b.mode === 'fight' || b.mode === 'takeoff' ? `Chasseurs abattus : ${b.kills} / ${GOAL}` : '';
    $('b-boss').hidden = !(boss && boss.g.visible && b.mode !== 'bossIntro' && b.mode !== 'victory');
    if (boss) { $('b-boss-hp').style.width = `${clamp(boss.hp / (PHASE_HP * 3) * 100, 0, 100)}%`; $('b-phase').textContent = `Phase ${boss.phase} / 3`; }
  }
  const marks = Array.from({ length: 8 }, () => { const d = document.createElement('i'); $('b-marks').append(d); return d; });
  const proj = new THREE.Vector3();
  function mark(i, world, isBoss) {
    const d = marks[i]; proj.copy(world).project(camera);
    const behind = proj.z > 1; let x = proj.x, y = proj.y;
    if (behind) { x = -x; y = -y; }
    const off = behind || Math.abs(x) > 0.94 || Math.abs(y) > 0.9;
    if (off) { const k = 0.9 / Math.max(Math.abs(x), Math.abs(y), 0.001); x *= k; y *= k; }
    d.style.display = 'block'; d.className = `${off ? 'off' : 'on'}${isBoss ? ' boss' : ''}`;
    d.style.left = `${(x * 0.5 + 0.5) * 100}%`; d.style.top = `${(-y * 0.5 + 0.5) * 100}%`;
    d.style.transform = `translate(-50%,-50%) rotate(${off ? Math.atan2(-y, x) : 0}rad)`;
  }

  // ───────────── Ambiance du ciel ─────────────
  let sky0 = null;
  function tint(k, calm = 0) { // k : 0 = normal, 1 = ciel de combat ; calm : 1 = lumière dorée de la fin
    if (!sky0) return;
    scene.backgroundIntensity = sky0.bg * (1 - 0.72 * k) * (1 + 0.25 * calm);
    scene.fog.color.copy(sky0.fog).lerp(col.set(0x2a0d14), k).lerp(col.set(0xffe2b0), calm * 0.6);
    scene.fog.density = 0.0009 + 0.0006 * k;
    sun.intensity = sky0.sun * (1 - 0.5 * k) * (1 + 0.25 * calm); sun.color.copy(sky0.sunC).lerp(col.set(0xff7a5a), k * 0.7).lerp(col.set(0xffd9a0), calm * 0.7);
    hemi.intensity = sky0.hemi * (1 - 0.45 * k);
  }

  // ───────────── Déroulé ─────────────
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), camGoal = new THREE.Vector3(), ORIGIN = new THREE.Vector3();
  const keys = new Set();
  async function start(atBoss) {
    const ship = w.ship;
    if (b || !ship || state.zone || state.level || w.cameraOverride) return;
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { ac = null; }
    w.closeInfo(); state.tween = null;
    enemyModel ??= await loadModel('ennemi').then((m) => { const h = fit(m, { width: 11 }); h.children[0].quaternion.premultiply(ENEMY_NOSE); h.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); return h; }).catch(() => null);
    if (!boss) await buildBoss();
    buildSolids();
    // téléportation : le vaisseau apparaît directement en l'air, au-dessus du parvis, déjà lancé
    const spawn = new THREE.Vector3(0, 78, 150);
    b = { mode: 'fight', t: 0, hp: 100, kills: 0, shake: 0, paused: false, cool: 0, side: 1, spawn: 2.5, stick: { x: 0, y: 0 }, firing: false, mouseT: 0, mx: 0, my: 0, roll: 0, hurtT: 0, tp: 1,
      p: { pos: spawn.clone(), yaw: 0, pitch: 0, speed: 58 }, fwd: new THREE.Vector3(0, 0, -1), cam: spawn.clone().add(new THREE.Vector3(0, 5, 17)),
      home: { p: ship.group.position.clone(), q: ship.group.quaternion.clone(), s: ship.group.scale.clone() }, said: 0, story: 0 };
    ship.group.position.copy(spawn); renderer.shadowMap.needsUpdate = true; // son ombre quitte la galerie
    sky0 = { bg: scene.backgroundIntensity, fog: scene.fog.color.clone(), fogD: scene.fog.density, sun: sun.intensity, sunC: sun.color.clone(), hemi: hemi.intensity };
    for (const c of ship.cables) c.visible = false;
    bolts.visible = parts.visible = true; scene.fog.density = 0.0009;
    document.body.classList.add('flying', 'battling'); $('battle').hidden = false; $('b-end').hidden = true; $('b-story').textContent = '';
    if (matchMedia('(pointer: fine)').matches) renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
    w.cameraOverride = tick; music('fight');
    const tpEl = $('b-tp'); tpEl.classList.remove('show'); requestAnimationFrame(() => tpEl.classList.add('show')); // éclair de téléportation
    spark(spawn, 70, 0x35dcff, 46, 0.9); tone(180, 0.5, 'sawtooth', 0.05, 900); tone(1200, 0.25, 'triangle', 0.04, -600, 0.35);
    msg('Des graines hostiles approchent : défendez le musée', 3200, true);
    if (atBoss) { b.kills = GOAL; b.p.pos.set(0, 60, 230); b.p.yaw = 0; b.p.pitch = 0; b.p.speed = 62; b.mode = 'fight'; bossIntro(); }
  }
  function cleanup() {
    for (const e of [...enemies]) scene.remove(e.m); enemies.length = 0;
    for (const s of bd) s.life = 0;
    for (let i = 0; i < NB; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); bolts.setMatrixAt(i, dummy.matrix); } bolts.instanceMatrix.needsUpdate = true;
    for (const d of marks) d.style.display = 'none';
    if (boss) { boss.g.visible = false; boss.beam.visible = false; boss.wave.visible = false; }
  }
  function end() {
    if (!b) return;
    const ship = w.ship; cleanup(); music(null);
    for (const i of w.islands || []) i.o.visible = true;
    ship.group.position.copy(b.home.p); ship.group.quaternion.copy(b.home.q); ship.group.scale.copy(b.home.s); ship.group.visible = true; for (const c of ship.cables) c.visible = true;
    tint(0); scene.fog.density = sky0.fogD; scene.backgroundIntensity = sky0.bg; sky0 = null;
    bolts.visible = parts.visible = false; renderer.shadowMap.needsUpdate = true;
    document.body.classList.remove('flying', 'battling'); $('battle').hidden = true; document.exitPointerLock?.();
    camera.fov = 62; camera.updateProjectionMatrix();
    w.cameraOverride = null; b = null;
  }
  function bossIntro() {
    b.mode = 'bossIntro'; b.t = 0; for (const e of [...enemies]) { boom(e.p, false); scene.remove(e.m); } enemies.length = 0;
    Object.assign(boss, { hp: PHASE_HP * 3, phase: 1, t: 0, attack: 3, beamT: 7, beamOn: 0, spore: 5, minion: 4, shift: 0, calm: 0, y: -300, petal: -1.05, lid: 1, flash: 0, recoil: 0, whip: 0 });
    for (const i of w.islands || []) i.o.visible = Math.hypot(i.o.position.x, i.o.position.z) > 140;
    boss.g.visible = true; boss.g.position.set(0, -300, 0); boss.color.set(EYE_COLORS[0]); boss.tint.set(EYE_TINTS[0]);
    music(null); sfx.alarm(); msg('Quelque chose monte sous les nuages…', 3500, true);
    setTimeout(() => { if (b?.mode === 'bossIntro') { sfx.roar(); music('boss'); } }, 2600);
  }
  function die() {
    b.mode = 'dead'; boom(b.p.pos, true); boom(b.p.pos, true); w.ship.group.visible = false; music(null); document.exitPointerLock?.(); // le vaisseau disparaît dans l'explosion
    $('b-end').hidden = false; $('b-end-title').textContent = 'Vaisseau détruit'; $('b-end-text').textContent = boss.g.visible ? 'Gaïa est encore debout. Visez l\'œil quand il est ouvert.' : `${b.kills} chasseurs abattus sur ${GOAL}.`;
    $('b-retry').hidden = false; $('b-retry').focus();
  }
  function hurt(n) { if (b.mode === 'dead' || b.mode === 'victory' || b.hurtT > 0) return; b.hp -= n; b.hurtT = 0.25; b.shake = Math.max(b.shake, 0.6); sfx.hit(); $('b-hit').classList.remove('show'); requestAnimationFrame(() => $('b-hit').classList.add('show')); if (b.hp <= 0) die(); }

  const STORY = [
    [2.5, 'Le tir cesse. Son œil ne brûle plus.'],
    [7.5, 'Elle ne voulait pas nous détruire.'],
    [12.5, 'Pendant quarante ans, nous avons pris sans compter. Elle a fini par se défendre.'],
    [19, 'Les inventions de ce musée ne sont pas des trophées. Ce sont des réparations.'],
    [25.5, 'La planète n\'est pas notre ennemie. C\'est la seule maison que nous ayons.'],
    [32, 'Préservons-la.'],
  ];
  function victory() {
    b.mode = 'victory'; b.t = 0; b.story = 0; for (const e of [...enemies]) { spark(e.p, 30, 0xff9ad5, 20, 1.2); scene.remove(e.m); } enemies.length = 0;
    for (const s of bd) s.life = 0; boss.beam.visible = false; boss.beamOn = 0;
    music('calm'); for (const d of marks) d.style.display = 'none';
  }

  // ───────────── Boucle ─────────────
  function tick(dt) {
    b.t += dt; const t = b.t, p = b.p, ship = w.ship.group;
    b.hurtT = Math.max(0, b.hurtT - dt); b.shake = Math.max(0, b.shake - dt * 1.6);
    const control = b.mode === 'fight' || b.mode === 'boss' || b.mode === 'shift';
    // — pilotage
    const st = b.stick;
    if (control) {
      const kx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const ky = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
      // clavier : le manche répond tout de suite et revient au centre dès qu'on lâche
      st.x = kx ? clamp(st.x + kx * dt * 9, -1, 1) : st.x * Math.max(0, 1 - dt * 10);
      st.y = ky ? clamp(st.y + ky * dt * 9, -1, 1) : st.y * Math.max(0, 1 - dt * 10);
      // souris : le nez suit directement le geste, comme une visée
      p.yaw -= b.mx * 0.0024; p.pitch = clamp(p.pitch - b.my * 0.0024, -1.15, 1.15);
      b.lean = clamp((b.lean || 0) * Math.max(0, 1 - dt * 6) + b.mx * 0.012, -1, 1); b.mx = 0; b.my = 0;
      b.mouseT = Math.max(0, b.mouseT - dt);
      if (!ky && b.mouseT <= 0) p.pitch *= Math.max(0, 1 - dt * 0.9); // sans ordre, le vaisseau se remet à plat
      // Q et D : esquive. Le vaisseau se couche sur l'aile et glisse de côté, en plus de virer
      const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      b.slide = (b.slide || 0) + (side - (b.slide || 0)) * Math.min(1, dt * 9);
      const turbo = keys.has('ShiftLeft') || keys.has('ShiftRight');
      p.speed += ((turbo ? 104 : 58 - 18 * Math.max(Math.abs(st.x), Math.abs(st.y))) - p.speed) * Math.min(1, dt * 2.4); // on ralentit dans les virages : ils sont plus serrés
    } else if (b.mode === 'takeoff') { st.x = 0; st.y = 0; p.speed += (62 - p.speed) * Math.min(1, dt * 0.6); if (t > 3.2) { b.mode = 'fight'; b.t = 0; } }
    else { st.x += ((b.mode === 'victory' ? 0.22 : 0.3) - st.x) * Math.min(1, dt * 2); st.y += (0 - st.y) * Math.min(1, dt * 2); p.pitch *= 1 - Math.min(1, dt * 0.8); p.speed += ((b.mode === 'victory' ? 34 : 48) - p.speed) * Math.min(1, dt); }
    if (b.mode !== 'dead') {
      p.yaw -= st.x * 2.5 * dt; p.pitch = clamp(p.pitch + st.y * 1.9 * dt, -1.15, 1.15);
      // limites de l'arène : demi-tour automatique
      const far = Math.hypot(p.pos.x, p.pos.z) > 360;
      if (far) { let d = Math.atan2(p.pos.x, p.pos.z) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 1.6); }
      if (p.pos.y > 270) p.pitch -= dt * 1.6; if (p.pos.y < -40) p.pitch += dt * 1.8;
      const inBoss = boss?.g.visible && boss.y > -200;
      if (!inBoss && Math.abs(p.pos.x) < 56 && Math.abs(p.pos.z) < 40 && p.pos.y < 26 && b.mode !== 'takeoff') { p.pitch = Math.max(p.pitch, 0.3); p.pos.y += 26 * dt; }
      b.fwd.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
      prevPos.copy(p.pos);
      p.pos.addScaledVector(b.fwd, p.speed * dt);
      if (control && b.slide) { tmp.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); p.pos.addScaledVector(tmp, b.slide * 46 * dt); } // glissade latérale de l'esquive
      // tours et îles : on s'y écrase. Hors des phases jouables, le pilote automatique passe simplement au-dessus.
      refreshSolids(); b.grace = Math.max(0, (b.grace ?? 1.2) - dt);
      const wall = crashTest(prevPos, p.pos);
      if (wall && control && b.grace <= 0) { p.pos.copy(prevPos); die(); $('b-end-text').textContent = `Vous avez percuté ${wall.name}. Elles sont solides : contournez-les, ou passez au-dessus.`; return true; }
      if (wall && !control) { p.pos.y += 60 * dt; p.pitch = Math.max(p.pitch, 0.25); b.grace = 1.5; }
      if (inBoss) { // on ne traverse ni le bulbe ni le bouton de pétales : le vaisseau s'écarte tout seul avant de toucher
        for (const [cy, rad] of [[BOSS_Y + boss.y + 10, BR + 10], [boss.y + 86, 46]]) {
          tmp.set(p.pos.x, p.pos.y - cy, p.pos.z); const d = tmp.length();
          if (d < rad + 34) { const side = Math.sign(Math.sin(p.yaw) * p.pos.z - Math.cos(p.yaw) * p.pos.x) || 1; p.yaw += side * dt * 1.5 * (1 - (d - rad) / 34); }
          if (d < rad) { p.pos.addScaledVector(tmp.normalize(), rad - d); if (control) hurt(8); }
        }
      }
      b.roll += (clamp(st.x + (b.lean || 0), -1, 1) * 0.8 + (control ? (b.slide || 0) * 0.7 : 0) - b.roll) * Math.min(1, dt * 8);
      euler.set(p.pitch, p.yaw, -b.roll); ship.quaternion.setFromEuler(euler).multiply(NOSE); ship.position.copy(p.pos);
      if (b.tp > 0) { // apparition : le vaisseau se matérialise et le champ de vision se resserre
        b.tp = Math.max(0, b.tp - dt * 1.7); ship.scale.copy(b.home.s).multiplyScalar(1 - 0.9 * b.tp * b.tp);
        camera.fov = 62 + 34 * b.tp * b.tp; camera.updateProjectionMatrix();
      }
    }
    // — caméra
    if (b.mode === 'bossIntro') {
      const a = t * 0.22 + 0.6; camGoal.set(Math.sin(a) * 185, 60 + t * 6, Math.cos(a) * 185); b.cam.lerp(camGoal, Math.min(1, dt * 1.5)); camera.position.copy(b.cam);
      tmp.set(0, clamp(boss.y + 30, -60, 40), 0); camera.lookAt(tmp);
    } else if (b.mode === 'victory' && t > 8) {
      const a = t * 0.07 + 2; camGoal.set(Math.sin(a) * 195, 95, Math.cos(a) * 195); b.cam.lerp(camGoal, Math.min(1, dt * 0.6)); camera.position.copy(b.cam);
      tmp.set(0, clamp(boss.y, -40, 10), 0); camera.lookAt(tmp);
    } else {
      camGoal.copy(p.pos).addScaledVector(b.fwd, -15).addScaledVector(UP, 4);
      b.cam.lerp(camGoal, 1 - Math.exp(-dt * 10)); camera.position.copy(b.cam);
      tmp.copy(p.pos).addScaledVector(b.fwd, 40); camera.lookAt(tmp); camera.rotateZ(-b.roll * 0.22);
    }
    if (b.shake > 0 && !w.reducedMotion) { camera.position.x += R(b.shake * 1.6); camera.position.y += R(b.shake * 1.6); }

    // — tir du joueur, avec une légère aide à la visée
    b.cool -= dt;
    if (control && b.firing && b.cool <= 0) {
      b.cool = 0.14; b.side = -b.side;
      tmp.copy(b.fwd); let best = 0.982;
      const aim = (pos, vel) => { tmp2.copy(pos).sub(p.pos); const d = tmp2.length(); if (vel) tmp2.addScaledVector(vel, d / 330); tmp2.normalize(); const dot = tmp2.dot(b.fwd); if (dot > best && d < 520) { best = dot; tmp.copy(tmp2); } };
      for (const e of enemies) aim(e.p, e.v);
      for (const s of bd) if (s.life > 0 && s.homing) aim(s.p, s.v);
      if (boss?.g.visible && b.mode === 'boss') aim(boss.eyeW, null);
      tmp2.crossVectors(b.fwd, UP).normalize().multiplyScalar(b.side * 2.6).add(p.pos);
      fire(tmp2, tmp, 330, true, 0x6ff3ff); sfx.pew();
    }
    // — ennemis
    if (b.mode === 'fight') { b.spawn -= dt; if (b.spawn <= 0 && enemies.length < Math.min(3, GOAL - b.kills)) { spawnEnemy(); b.spawn = 2.2; } }
    for (const e of [...enemies]) {
      e.born = Math.min(1, e.born + dt * 2); e.m.scale.setScalar(e.born);
      tmp.copy(p.pos).addScaledVector(b.fwd, 80); tmp.x += Math.cos(e.ph + t * 0.45) * 70; tmp.y += Math.sin(e.ph * 1.7 + t * 0.35) * 34; tmp.z += Math.sin(e.ph + t * 0.45) * 70;
      tmp.sub(e.p).setLength(47); e.v.lerp(tmp, Math.min(1, dt * 1.3)); e.p.addScaledVector(e.v, dt); e.m.position.copy(e.p);
      m4.lookAt(tmp2.copy(e.v).normalize(), ORIGIN, UP); q.setFromRotationMatrix(m4); e.m.quaternion.slerp(q, Math.min(1, dt * 4));
      e.fire -= dt; tmp.copy(p.pos).sub(e.p); const dist = tmp.length();
      if (control && e.fire <= 0 && dist < 260 && tmp2.copy(e.v).normalize().dot(tmp.normalize()) > 0.55) {
        e.fire = 1.5 + Math.random() * 1.4; tmp.copy(p.pos).addScaledVector(b.fwd, p.speed * dist / 170 * 0.8).sub(e.p).normalize(); tmp.x += R(0.05); tmp.y += R(0.05);
        fire(e.p, tmp, 170, false, 0xff3fa4, 8); sfx.zap();
      }
      if (dist < 9 && control) { hurt(15); killEnemy(e); }
    }
    // — Gaïa
    if (boss?.g.visible) bossTick(dt, control);
    // — tirs
    for (let i = 0; i < NB; i++) {
      const s = bd[i]; if (s.life <= 0) continue;
      s.life -= dt;
      if (s.homing) { tmp.copy(p.pos).sub(s.p).setLength(s.homing); s.v.lerp(tmp, Math.min(1, dt * 1.4)); }
      s.p.addScaledVector(s.v, dt);
      if (s.mine) {
        for (const e of enemies) if (e.p.distanceToSquared(s.p) < 64) { s.life = 0; e.hp -= s.dmg; spark(s.p, 8, 0x6ff3ff, 16, 0.4); sfx.ding(); if (e.hp <= 0) killEnemy(e); break; }
        if (s.life > 0) for (const o of bd) if (o.life > 0 && o.homing && o.p.distanceToSquared(s.p) < 49) { s.life = 0; o.life = 0; boom(o.p, false); break; }
        if (s.life > 0 && boss?.g.visible && (b.mode === 'boss' || b.mode === 'shift')) {
          if (s.p.distanceToSquared(boss.eyeW) < 17 * 17) {
            s.life = 0;
            if (boss.open > 0.55 && b.mode === 'boss') { boss.hp -= s.dmg; boss.flash = 1; boss.recoil = 1; spark(s.p, 10, 0xffffff, 26, 0.5); sfx.ding(); }
            else { spark(s.p, 6, 0x9bd08a, 14, 0.4); if (!b.hint && b.mode === 'boss') { b.hint = true; msg('Paupière fermée : attendez que l\'œil s\'ouvre', 2600); } }
          } else { tmp.set(s.p.x, s.p.y - (BOSS_Y + boss.y + 10), s.p.z); if (tmp.lengthSq() < (BR - 2) ** 2) { s.life = 0; spark(s.p, 5, 0x9bd08a, 12, 0.35); } }
        }
      } else if (control && s.p.distanceToSquared(p.pos) < (s.homing ? 36 : 20)) { s.life = 0; spark(s.p, 12, 0xff3fa4, 20, 0.5); hurt(s.dmg); }
      if (s.life <= 0) dummy.scale.setScalar(0);
      else { dummy.position.copy(s.p); dummy.quaternion.setFromUnitVectors(Z, tmp.copy(s.v).normalize()); if (s.homing) dummy.scale.set(7, 7, 0.75); else dummy.scale.set(1, 1, s.mine ? 1 : 0.8); }
      dummy.updateMatrix(); bolts.setMatrixAt(i, dummy.matrix);
    }
    bolts.instanceMatrix.needsUpdate = true;
    // — particules
    for (let i = 0; i < NP; i++) {
      const d = pd[i]; if (d.life <= 0) continue;
      d.life -= dt; d.v.y += d.g * dt; d.v.multiplyScalar(1 - Math.min(1, dt * 0.9));
      pp[i * 3] += d.v.x * dt; pp[i * 3 + 1] += d.v.y * dt; pp[i * 3 + 2] += d.v.z * dt;
      const k = d.life <= 0 ? 0 : d.life / d.max; pc[i * 3] = d.c.r * k; pc[i * 3 + 1] = d.c.g * k; pc[i * 3 + 2] = d.c.b * k;
      if (d.life <= 0) pp[i * 3 + 1] = -9999;
    }
    pgeo.attributes.position.needsUpdate = true; pgeo.attributes.color.needsUpdate = true;
    // — marqueurs et affichage
    let mi = 0;
    if (control) { for (const e of enemies) if (mi < 7) mark(mi++, e.p, false); if (boss?.g.visible && b.mode !== 'bossIntro') mark(mi++, boss.eyeW, true); }
    for (; mi < marks.length; mi++) marks[mi].style.display = 'none';
    hud();
    if (b.mode === 'takeoff' && t > 1.4 && t < 1.5) renderer.shadowMap.needsUpdate = true;
    return true;
  }

  function bossTick(dt, control) {
    const B = boss, p = b.p, t = (B.t += dt);
    // montée, pétales, ciel
    if (b.mode === 'bossIntro') {
      const k = clamp(b.t / 7.5, 0, 1), e = k * k * (3 - 2 * k);
      B.y = -300 + 300 * e; B.petal = b.t < 7 ? -1.05 : -1.05 + clamp((b.t - 7) / 1.6, 0, 1) * 1.62; tint(clamp(b.t / 5, 0, 1));
      if (b.t > 3 && b.t < 9) { b.shake = Math.max(b.shake, 0.25); if (Math.random() < 0.3) { tmp.set(R(110), B.y + BOSS_Y + 40 + R(30), R(110)); spark(tmp, 6, 0xdfe8f2, 30, 1.6, -8, 20); } }
      if (b.t > 8.6 && !B.snapped) { B.snapped = true; noise(0.5, 0.35, 200); b.shake = 1; msg('GAÏA — elle a avalé le musée', 3600, true); }
      B.lid = b.t < 10 ? 1 : 1 - clamp((b.t - 10) / 1.2, 0, 1);
      if (b.t > 12) { b.mode = 'boss'; b.t = 0; B.snapped = false; msg('Phase 1 — visez l\'œil quand il est ouvert', 3200, true); p.pos.set(0, 40, 270); p.yaw = 0; p.pitch = 0; b.cam.copy(p.pos).add(tmp.set(0, 4, 15)); }
    } else if (b.mode === 'victory') {
      const k = clamp(b.t / 6, 0, 1); B.calm = k; tint(1 - clamp(b.t / 14, 0, 1), clamp((b.t - 6) / 12, 0, 1));
      B.lid = b.t < 30 ? 0.25 + 0.2 * Math.sin(b.t * 0.6) * (1 - k) : clamp((b.t - 30) / 3, 0.25, 1);
      if (b.t > 3 && b.t < 14 && Math.random() < 0.5) { tmp.copy(B.eyeW); tmp.y -= 8; spark(tmp, 1, 0x7fd0ff, 3, 2.6, -22, 5); }                 // une larme
      if (b.t > 12) { B.petal += (-1.15 - B.petal) * Math.min(1, dt * 0.5); if (Math.random() < 0.7) { tmp.set(R(120), B.y + BOSS_Y + 30 + R(40), R(120)); spark(tmp, 2, Math.random() < 0.5 ? 0xff9ad5 : 0xffe9a8, 9, 5, 2.5, 30); } } // elle fleurit
      if (b.t > 18) B.y -= dt * 11;
      while (b.story < STORY.length && b.t >= STORY[b.story][0]) { const el = $('b-story'); el.textContent = STORY[b.story][1]; el.classList.remove('show'); requestAnimationFrame(() => el.classList.add('show')); w.onSay?.('', STORY[b.story][1]); b.story++; }
      if (b.t > 38 && !B.finished) {
        B.finished = true; $('fade-text').textContent = 'Le musée est sauf.'; $('fade').classList.add('on');
        setTimeout(() => { B.finished = false; end(); bloom(); $('fade').classList.remove('on'); w.say?.('Néo, robot guide', 'Gaïa s\'est rendormie, et le musée a fleuri. À nous de la mériter.'); }, 1800);
      }
    } else if (b.mode === 'shift') {
      B.shift -= dt; B.lid = 1; const k = 1 - clamp(B.shift / 2.6, 0, 1);
      B.wave.visible = true; B.wave.position.set(0, B.y + BOSS_Y + 4, 0); B.wave.scale.setScalar(BR + k * 420); B.wave.material.opacity = 1 - k;
      if (B.shift <= 0) { b.mode = 'boss'; B.wave.visible = false; B.attack = 1.2; B.beamT = 3.5; }
    }
    B.g.position.y = B.y + BOSS_Y;
    let d = Math.atan2(p.pos.x, p.pos.z) - B.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); B.g.rotation.y += d * Math.min(1, dt * (b.mode === 'victory' ? 0.15 : 0.55));
    const still = b.mode === 'victory' ? 0.4 : 1; // les pétales frémissent, et se crispent quand elle est touchée
    B.petals.forEach((h, i) => { h.rotation.z = B.petal + (Math.sin(t * 1.3 + i * 1.1) * 0.035 + Math.sin(t * 7 + i) * 0.012 * (B.phase - 1)) * still - B.flash * 0.05; });
    // clignement
    if (b.mode === 'boss') { const cyc = B.phase === 3 ? 6.2 : 7.6, u = t % cyc, shut = B.phase === 3 ? 1.1 : 1.7; B.lid = u < cyc - shut - 0.6 ? Math.max(0, B.lid - dt * 4) : u < cyc - 0.3 ? Math.min(1, B.lid + dt * 4) : Math.max(0, B.lid - dt * 4); }
    B.open = 1 - B.lid; B.lidUp.rotation.x = -1.2 + B.lid * 1.6; B.lidDown.rotation.x = 1.2 - B.lid * 1.6;
    // l'œil suit le vaisseau ; sa couleur dit la phase
    B.eye.getWorldPosition(B.eyeW);
    B.ball.lookAt(p.pos); B.flash = Math.max(0, (B.flash || 0) - dt * 5);
    B.color.lerp(col.set(b.mode === 'victory' ? 0x6fd8c8 : EYE_COLORS[B.phase - 1]), Math.min(1, dt * 1.5));
    B.tint.lerp(col.set(b.mode === 'victory' ? 0x9ff5e6 : EYE_TINTS[B.phase - 1]), Math.min(1, dt * 1.5));
    B.iris.color.copy(B.tint).multiplyScalar(1.1 + B.flash * 1.6);
    B.pupil.scale.setScalar(b.mode === 'victory' ? 1.55 : B.beamOn > 0 ? 0.4 : 1 + Math.sin(t * 2.2) * 0.14 - B.flash * 0.4);
    B.recoil = Math.max(0, B.recoil - dt * 4); B.eye.position.z = B.eyeZ - B.recoil * 2.5;
    // les veines luisent : plus fort à chaque phase, éclair quand elle est touchée, presque éteintes à la fin
    B.uT.value = t;
    const glowK = b.mode === 'victory' ? 0.06 + 0.14 * (1 - B.calm) : 0.16 + 0.07 * B.phase + 0.07 * Math.sin(t * (1.4 + B.phase)) + B.flash * 0.9;
    for (const m of B.glowMats) { m.emissiveIntensity = glowK * (m.userData.k || 1); m.emissive.copy(B.color); }
    // tentacules : ondulation ample, qui s'emballe avec la colère et fouette au moment des salves
    B.whip = Math.max(0, B.whip - dt * 1.6);
    const amp = b.mode === 'victory' ? 0.03 + 0.07 * (1 - B.calm) : 0.07 + B.phase * 0.025 + B.whip * 0.09, sp = b.mode === 'victory' ? 0.45 : 0.8 + B.phase * 0.35 + B.whip;
    for (const tn of B.tents) { tn.u.uAmp.value += (amp - tn.u.uAmp.value) * Math.min(1, dt * 3); tn.u.uSp.value += (sp - tn.u.uSp.value) * Math.min(1, dt * 2); }
    B.g.scale.setScalar(1 + Math.sin(t * 1.6) * 0.005 * B.phase + B.flash * 0.004);
    if (b.mode !== 'boss' || !control) { B.beam.visible = false; return; }

    // changements de phase
    const want = B.hp > PHASE_HP * 2 ? 1 : B.hp > PHASE_HP ? 2 : 3;
    if (B.hp <= 0) return victory();
    if (want !== B.phase) {
      B.phase = want; b.mode = 'shift'; B.shift = 2.6; B.beamOn = 0; B.beam.visible = false; sfx.roar(); b.shake = 1; b.hp = Math.min(100, b.hp + 20);
      for (const s of bd) if (!s.mine) s.life = 0;
      msg(want === 2 ? 'Phase 2 — Gaïa appelle ses graines' : 'Phase 3 — elle est furieuse', 3200, true);
      for (let i = 0; i < want; i++) spawnEnemy(tmp.copy(B.eyeW).addScaledVector(b.fwd, -60));
      return;
    }
    // salves
    B.attack -= dt;
    if (B.attack <= 0 && B.open > 0.5 && B.beamOn <= 0) {
      B.attack = [2.5, 2.0, 1.45][B.phase - 1]; B.whip = 1; const n = 2 + B.phase, dist = B.eyeW.distanceTo(p.pos);
      for (let i = 0; i < n; i++) setTimeout(() => { if (!b || b.mode !== 'boss') return; tmp.copy(b.p.pos).addScaledVector(b.fwd, b.p.speed * dist / 175 * (0.7 + i * 0.12)).sub(B.eyeW).normalize(); tmp.x += R(0.03); tmp.y += R(0.03); fire(B.eyeW, tmp, 175, false, 0xffb347, 9); sfx.zap(); }, i * 170);
    }
    // rayon balayant (phases 2 et 3) : fin trait d'annonce, puis rayon plein
    if (B.phase >= 2) {
      B.beamT -= dt;
      if (B.beamT <= 0 && B.beamOn <= 0 && B.open > 0.5) { B.beamOn = 3.4; B.beamT = B.phase === 3 ? 6.5 : 9; B.beamDir.copy(p.pos).sub(B.eyeW).normalize(); sfx.beam(); }
      if (B.beamOn > 0) {
        B.beamOn -= dt; const live = B.beamOn < 2.2;
        tmp.copy(p.pos).sub(B.eyeW).normalize(); B.beamDir.lerp(tmp, Math.min(1, dt * (B.phase === 3 ? 0.9 : 0.55))).normalize();
        const L = 700; B.beam.visible = true; B.beam.position.copy(B.eyeW).addScaledVector(B.beamDir, L / 2); B.beam.quaternion.setFromUnitVectors(UP, B.beamDir);
        B.beam.scale.set(live ? 5 + Math.sin(t * 40) * 0.8 : 0.5, L, live ? 5 + Math.sin(t * 40) * 0.8 : 0.5); B.beam.material.opacity = live ? 0.85 : 0.5; B.beam.material.color.copy(B.color);
        if (live) { tmp.copy(p.pos).sub(B.eyeW); const along = tmp.dot(B.beamDir); if (along > 0 && tmp.addScaledVector(B.beamDir, -along).length() < 8) hurt(11); }
        if (B.beamOn <= 0) B.beam.visible = false;
      }
    }
    // graines chercheuses (phase 3) et renforts
    if (B.phase === 3) { B.spore -= dt; if (B.spore <= 0) { B.spore = 5; for (let i = 0; i < 2; i++) { tmp.set(R(1), 0.6 + Math.random(), R(1)).normalize(); fire(tmp2.copy(B.eyeW).addScaledVector(tmp, 20), tmp, 42, false, 0x9bff6a, 13, 42); } } }
    if (B.phase >= 2) { B.minion -= dt; if (B.minion <= 0) { B.minion = 13; if (enemies.length < B.phase) spawnEnemy(tmp.copy(B.eyeW).add(tmp2.set(R(80), 40, R(80)))); } }
  }

  // après la victoire, le musée garde une trace : des arbres ont poussé sur la terrasse
  let bloomed = false;
  async function bloom() {
    if (bloomed) return; bloomed = true;
    const tree = await loadModel('arbre').then((m) => fit(m, { height: 2.6 })).catch(() => null); if (!tree) return;
    [[-11.4, 14], [-11.4, 0], [-11.4, -8], [11.4, 14], [11.4, 0], [11.4, -8], [-11.4, 22.6], [11.4, 22.6], [-11.4, -22.6], [11.4, -22.6]].forEach(([x, z], i) => { const o = i ? tree.clone() : tree; o.position.set(x, 0, z); o.rotation.y = i * 1.7; scene.add(o); });
    renderer.shadowMap.needsUpdate = true;
  }

  // ───────────── Commandes et accès ─────────────
  addEventListener('keydown', (e) => {
    if (!b) return;
    if (e.code === 'Space') { e.preventDefault(); b.firing = true; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)) { e.preventDefault(); keys.add(e.code); }
  }, true);
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && b) b.firing = false; });
  document.addEventListener('mousemove', (e) => { if (!b || document.pointerLockElement !== renderer.domElement || !['fight', 'boss', 'shift'].includes(b.mode)) return; b.mx += e.movementX; b.my += e.movementY; b.mouseT = 1.2; });
  renderer.domElement.addEventListener('pointerdown', () => { if (!b) return; b.firing = true; if (matchMedia('(pointer: fine)').matches && !document.pointerLockElement && b.mode !== 'dead') renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('pointerup', () => { if (b) b.firing = false; });
  $('b-leave').addEventListener('click', end); $('b-quit').addEventListener('click', end);
  $('b-retry').addEventListener('click', () => { const again = boss?.g.visible; end(); start(again); });

  // La mission n'est annoncée nulle part : trois petits boutons sans étiquette, au pied du grand panneau du fond.
  // Il faut les allumer tous les trois pour que le vaisseau se décroche. Presque un œuf de Pâques.
  const EX = 4.55, EY = 1.18, EZ = -21.89, lit = [false, false, false], caps = [];
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.02), M.metal); plate.position.set(EX, EY, EZ - 0.005); scene.add(plate);
  wallText(0.4, 0.035, (ctx, cw, ch) => { ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(244,239,230,0.55)'; ctx.font = `600 ${ch * 0.8}px ${SANS}`; ctx.fillText('H A N G A R  ·  N E  P A S  T O U C H E R', cw / 2, ch * 0.8); }, EX, EY - 0.115, EZ + 0.012, 0);
  for (let i = 0; i < 3; i++) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.03, 18), new THREE.MeshBasicMaterial({ color: 0x4a1512 }));
    cap.rotation.x = Math.PI / 2; cap.position.set(EX + (i - 1) * 0.12, EY, EZ + 0.02); cap.userData.noAO = true; scene.add(cap); caps.push(cap);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.12)); hit.position.copy(cap.position); hit.visible = false; hit.userData.action = `hangar-${i}`; proxies.push(hit); scene.add(hit);
    w.actions[`hangar-${i}`] = () => {
      if (b) return;
      lit[i] = !lit[i]; cap.material.color.set(lit[i] ? 0xff3a2a : 0x4a1512).multiplyScalar(lit[i] ? 2.4 : 1); cap.position.z = EZ + (lit[i] ? 0.012 : 0.02);
      if (lit.every(Boolean)) setTimeout(() => { lit.fill(false); caps.forEach((c) => { c.material.color.set(0x4a1512); c.position.z = EZ + 0.02; }); start(false); }, 700);
    };
  }
  w.startBattle = start; w.battleState = () => b; w.bossState = () => boss;
}
