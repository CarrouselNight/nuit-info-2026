// Sous la galerie : deux ascenseurs de verre mènent à la Réserve des Ratés (de vraies inventions qui ont échoué)
// et au Mémorial des Épreuves (ce que l'Humanité a traversé, et l'œuvre qui y a répondu).
// Chaque lieu est un « niveau » : sa propre zone de marche, ses obstacles, son éclairage. Il n'est construit qu'à la première descente.
import * as THREE from 'three';
import { RATES, EPREUVES } from './depths-data.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function initDepths(w) {
  const { scene, state, M, box, glass, blob, fit, loadModel, canvasTexture, wallText, plaque, proxies, obstacles, animated, renderer, sun, hemi, fills, stops, EYE, SANS, SERIF, reducedMotion } = w;
  const Y = -30; // altitude des lieux souterrains
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); scene.add(mesh); return mesh; };
  const glow = (hex, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const MC = [13, -10]; // centre du Mémorial

  const levels = [
    { id: 'rates', y: Y, name: 'Réserve des Ratés', floor: 'Niveau −1', lift: [-5, -13.4], out: [-2.3, 0], color: 0xff5a4a,
      inside: (x, z) => x > -19 && x < -2.1 && z > -23.5 && z < -3.5,
      light: { at: [-10.5, -13.5], sun: [0xffe2c0, 3.2], hemi: [0x6a3a30, 0x1a0c0a, 1.1], fog: [0x070404, 0.011] },
      intro: "Bienvenue dans la réserve. Tout ce qui est ici a vraiment existé, et a vraiment raté. Un musée des réussites se doit de garder ses échecs.", build: buildRates },
    { id: 'memorial', y: Y, name: 'Mémorial des Épreuves', floor: 'Niveau −2', lift: [5, -13.4], out: [1.9, 0.8], color: 0x9fd0ff,
      inside: (x, z) => Math.hypot(x - MC[0], z - MC[1]) < 9.5,
      light: { at: MC, sun: [0xcfe0ff, 1.5], hemi: [0x34487a, 0x0a0e18, 1.25], fog: [0x02040a, 0.012] },
      intro: "Ici, on parle bas. Chaque colonne de lumière est une épreuve traversée. Touchez-en une : un fil vous montrera l'œuvre qui y a répondu.", build: buildMemorial },
  ];
  w.levels = levels;

  // ───────────── Éclairage propre aux niveaux ─────────────
  let saved = null;
  const black = new THREE.Color(0x000000);
  function applyLight(L) {
    const l = L.light;
    sun.position.set(l.at[0] + 5, Y + 18, l.at[1] + 4); sun.target.position.set(l.at[0], Y, l.at[1]); sun.target.updateMatrixWorld();
    sun.color.set(l.sun[0]); sun.intensity = l.sun[1];
    hemi.color.set(l.hemi[0]); hemi.groundColor.set(l.hemi[1]); hemi.intensity = l.hemi[2];
    scene.environmentIntensity = 0.05; scene.background = black;
    scene.fog.color.set(l.fog[0]); scene.fog.density = l.fog[1];
    for (const f of fills) f.intensity = 0;
    renderer.shadowMap.needsUpdate = true;
  }
  function setLevel(L) {
    if (L === state.level) return;
    if (!state.level && L) saved = { pos: sun.position.clone(), target: sun.target.position.clone(), sc: sun.color.clone(), si: sun.intensity, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), hi: hemi.intensity,
      env: scene.environmentIntensity, bg: scene.background, fc: scene.fog.color.clone(), fd: scene.fog.density, fills: fills.map((f) => f.intensity) };
    state.level = L;
    if (L) return applyLight(L);
    if (!saved) return;
    sun.position.copy(saved.pos); sun.target.position.copy(saved.target); sun.target.updateMatrixWorld(); sun.color.copy(saved.sc); sun.intensity = saved.si;
    hemi.color.copy(saved.hc); hemi.groundColor.copy(saved.hg); hemi.intensity = saved.hi;
    scene.environmentIntensity = saved.env; scene.background = saved.bg; scene.fog.color.copy(saved.fc); scene.fog.density = saved.fd;
    fills.forEach((f, i) => { f.intensity = saved.fills[i]; });
    saved = null; renderer.shadowMap.needsUpdate = true;
  }
  w.setLevel = (L) => { setLevel(L); refreshFloors(); };
  w.applyLevel = () => { if (state.level) applyLight(state.level); };

  // ───────────── Trajet en ascenseur ─────────────
  let riding = false, ac = null;
  function hum(up) {
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(up ? 70 : 110, t); o.frequency.linearRampToValueAtTime(up ? 110 : 70, t + 1.1);
      a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.07, t + 0.2); a.gain.linearRampToValueAtTime(0.0001, t + 1.2);
      o.connect(a).connect(ac.destination); o.start(t); o.stop(t + 1.25);
      const d = ac.createOscillator(), g = ac.createGain(); d.type = 'triangle'; d.frequency.value = 880; g.gain.setValueAtTime(0.05, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
      d.connect(g).connect(ac.destination); d.start(t + 1.2); d.stop(t + 1.7); } catch { /* pas de son */ }
  }
  // plateau lumineux qui accompagne le visiteur pendant le trajet
  const pad = new THREE.Group();
  pad.add(new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.06, 40), M.frame));
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.045, 8, 48), glow(0xffffff)); padRing.rotation.x = Math.PI / 2; padRing.position.y = 0.05; pad.add(padRing);
  pad.visible = false; scene.add(pad);
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  const blackout = async (on, ms) => { $('fade').classList.toggle('quick', true); $('fade').classList.toggle('on', on); await wait(ms); };
  // déplace la caméra verticalement dans la cabine pendant `dur` secondes
  function glide(x, z, y0, y1, yaw, dur) {
    return new Promise((done) => {
      let t = 0;
      w.cameraOverride = (dt) => {
        t = Math.min(dur, t + dt); const k = ease(t / dur);
        state.pos.set(x, y0 + (y1 - y0) * k, z); state.yaw = yaw; state.pitch = 0;
        w.camera.position.copy(state.pos); w.camera.rotation.set(0, yaw, 0);
        pad.position.set(x, state.pos.y - EYE, z);
        if (t >= dur) { w.cameraOverride = null; done(); }
        return true;
      };
    });
  }
  function refreshFloors() { for (const b of document.querySelectorAll('#floors button')) b.setAttribute('aria-current', String(b.dataset.floor === (state.level?.id || 'galerie'))); }
  async function ride(L) {
    if (riding || state.zone || w.cameraOverride || L === state.level) return;
    riding = true; w.closeInfo(); state.tween = null; document.body.classList.add('riding');
    const from = state.level, start = (from || L).lift, end = (L || from).lift;
    const y0 = EYE + (from ? from.y : 0), y1 = EYE + (L ? L.y : 0), dir = Math.sign(y1 - y0) || -1;
    const out = L ? L.out : [0, 2.1], yaw = Math.atan2(-out[0], -out[1]);
    $('fade-text').textContent = L ? `${L.floor} · ${L.name}` : 'Niveau 0 · La galerie';
    padRing.material.color.set((L || from).color).multiplyScalar(2);
    if (L && !L.built) { L.built = true; try { await L.build(L); } catch (err) { console.error(err); } }
    if (reducedMotion) {
      $('fade').classList.add('on'); await wait(150); setLevel(L);
      state.pos.set(end[0] + out[0], y1, end[1] + out[1]); state.yaw = yaw; state.pitch = 0;
      await wait(150); $('fade').classList.remove('on');
    } else {
      // appelé de loin (boutons d'étage, liste, maquette) : on se retrouve d'abord dans la cabine
      if (Math.hypot(state.pos.x - start[0], state.pos.z - start[1]) > 3.2) { await blackout(true, 220); state.pos.set(start[0], y0, start[1]); state.yaw = yaw; state.pitch = 0; await blackout(false, 200); }
      pad.visible = true; hum(!L);
      // départ : la cabine s'enfonce (ou s'élève), le noir du puits arrive
      const leave = glide(start[0], start[1], y0, y0 + dir * 3.2, yaw, 1.1);
      await wait(550); await blackout(true, 420); await leave;
      setLevel(L); refreshFloors();
      // arrivée : on émerge dans la cabine d'en bas (ou d'en haut) et on ralentit
      const arrive = glide(end[0], end[1], y1 - dir * 4.5, y1, yaw, 1.7);
      await blackout(false, 300); await arrive;
      pad.visible = false; $('fade').classList.remove('quick');
      // on sort de la cabine
      w.travel(new THREE.Vector3(end[0] + out[0], y1, end[1] + out[1]), null);
    }
    riding = false; document.body.classList.remove('riding'); refreshFloors();
    w.say?.(L ? L.name : 'La galerie', L ? L.intro : 'De retour dans la galerie.');
  }
  w.takeLift = (id) => ride(levels.find((l) => l.id === id) || null);

  // cabine de verre + bouton d'appel ; sert en haut comme en bas
  function cabin(L, y, down) {
    const [x, z] = L.lift, col = glow(L.color);
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) box(0.1, 2.8, 0.1, M.frame, x + dx, y + 1.4, z + dz);
    box(2.4, 0.12, 2.4, M.frame, x, y + 2.86, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.04, 8, 48), col); ring.rotation.x = Math.PI / 2; add(ring, x, y + 0.03, z);
    const open = down ? L.out : [0, 1]; // côté laissé ouvert pour entrer
    if (Math.abs(open[0]) < Math.abs(open[1])) { glass(2.2, 2.8, x, y + 1.4, z - Math.sign(open[1]) * 1.1, 'z'); glass(2.2, 2.8, x - 1.1, y + 1.4, z, 'x'); glass(2.2, 2.8, x + 1.1, y + 1.4, z, 'x'); }
    else { glass(2.2, 2.8, x - Math.sign(open[0]) * 1.1, y + 1.4, z, 'x'); glass(2.2, 2.8, x, y + 1.4, z - 1.1, 'z'); glass(2.2, 2.8, x, y + 1.4, z + 1.1, 'z'); }
    const bx = x + (down ? Math.sign(L.out[0] || 1) * 1.55 : 1.55), bz = z + (down ? 1.45 : 1.5);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.0, 14), M.metal), bx, y + 0.5, bz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 24), col), bx, y + 1.04, bz);
    obstacles.push({ x: bx, z: bz, r: 0.2, lv: down ? L.id : undefined });
    const p = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.8, 2.6)); p.position.set(x, y + 1.4, z); p.visible = false;
    p.userData.action = down ? `up-${L.id}` : `lift-${L.id}`; p.userData.lv = down ? L.id : undefined; proxies.push(p); scene.add(p);
    if (!down) {
      box(0.06, 0.9, 2.6, M.panel, x - 1.16, 3.5, z, { cast: false });
      wallText(2.5, 0.8, (ctx, cw, ch) => {
        ctx.textAlign = 'center'; ctx.fillStyle = `#${new THREE.Color(L.color).getHexString()}`; ctx.font = `600 ${ch * 0.2}px ${SANS}`; ctx.fillText(`ASCENSEUR · ${L.floor.toUpperCase()}`, cw / 2, ch * 0.3);
        ctx.fillStyle = '#f4efe6'; ctx.font = `400 ${ch * 0.36}px ${SERIF}`; ctx.fillText(L.name, cw / 2, ch * 0.78);
      }, x - 1.12, 3.5, z, Math.PI / 2);
    }
  }
  // les étages, toujours visibles dans l'interface : un clic appelle l'ascenseur
  const floors = $('floors');
  const floorBtn = (id, num, name, hex, go) => {
    const b = document.createElement('button'); b.dataset.floor = id; b.style.setProperty('--c', hex);
    b.innerHTML = `<strong>${num}</strong><span>${name}</span>`; b.setAttribute('aria-label', `Étage ${num} : ${name}`);
    b.addEventListener('click', go); floors.append(b);
  };
  floorBtn('galerie', '0', 'Galerie', '#d2ab60', () => ride(null));
  for (const L of levels) floorBtn(L.id, L.floor.replace('Niveau ', ''), L.name, `#${new THREE.Color(L.color).getHexString()}`, () => ride(L));
  refreshFloors();
  for (const L of levels) {
    cabin(L, 0, false);
    w.actions[`lift-${L.id}`] = () => ride(L);
    w.actions[`up-${L.id}`] = () => ride(null);
    const li = document.createElement('li'), b = document.createElement('button');
    b.innerHTML = `<span class="y" style="color:#${new THREE.Color(L.color).getHexString()}">▼</span><span>${L.name} <small>· ascenseur</small></span>`;
    b.addEventListener('click', () => ride(state.level === L ? null : L));
    li.append(b); $('place-list').append(li);
  }

  // ───────────── La Réserve des Ratés ─────────────
  async function buildRates(L) {
    cabin(L, Y, true);
    const tex = w.texLoader.load('./textures/concrete_floor_02_diff.webp'); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    const floorM = new THREE.MeshStandardMaterial({ map: tex, color: 0x9a9a9a, roughness: 0.95 });
    const wallM = new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.95 });
    const tarpM = new THREE.MeshStandardMaterial({ color: 0x3b4230, roughness: 1 });
    const crateTex = (label) => canvasTexture(256, 256, (ctx, s) => {
      ctx.fillStyle = '#8a6a43'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = `rgba(${60 + Math.random() * 40},${40 + Math.random() * 25},20,0.35)`; ctx.fillRect(0, i * s / 5, s, s / 5 - 4); }
      ctx.strokeStyle = 'rgba(40,26,12,0.8)'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, s - 10, s - 10);
      ctx.fillStyle = 'rgba(20,14,8,0.85)'; ctx.font = `800 ${label.length > 7 ? 34 : 46}px ${SANS}`; ctx.textAlign = 'center'; ctx.fillText(label, s / 2, s / 2 + 14);
    });
    const crateM = ['FRAGILE', 'RATÉ', 'À REVOIR', 'NE PAS OUVRIR'].map((t) => new THREE.MeshStandardMaterial({ map: crateTex(t), roughness: 0.85 }));
    // une caisse : chaque face porte l'étiquette entière
    const crate = (sx, sy, sz, mat, x, y, z, rotY = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); m.rotation.y = rotY; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const X0 = -19.5, X1 = -1.5, Z0 = -24, Z1 = -3, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, H = 6;
    const off = { cast: false };
    box(X1 - X0, 0.3, Z1 - Z0, floorM, cx, Y - 0.15, cz, { cast: false, tile: 5 });
    box(X1 - X0, 0.3, Z1 - Z0, wallM, cx, Y + H + 0.15, cz, off);
    box(0.3, H, Z1 - Z0, wallM, X0 - 0.15, Y + H / 2, cz, off); box(0.3, H, Z1 - Z0, wallM, X1 + 0.15, Y + H / 2, cz, off);
    box(X1 - X0, H, 0.3, wallM, cx, Y + H / 2, Z0 - 0.15, off); box(X1 - X0, H, 0.3, wallM, cx, Y + H / 2, Z1 + 0.15, off);
    // bandes de chantier, néons, gyrophare de secours
    const stripes = canvasTexture(256, 64, (ctx, cw, ch) => { for (let i = -2; i < 10; i++) { ctx.fillStyle = i % 2 ? '#e8b923' : '#17181b'; ctx.beginPath(); ctx.moveTo(i * 40, 0); ctx.lineTo(i * 40 + 40, 0); ctx.lineTo(i * 40, ch); ctx.lineTo(i * 40 - 40, ch); ctx.fill(); } });
    stripes.wrapS = THREE.RepeatWrapping; stripes.repeat.set(6, 1);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 - 1, 0.35), new THREE.MeshBasicMaterial({ map: stripes }));
    band.rotation.x = -Math.PI / 2; add(band, cx, Y + 0.012, Z1 - 1.1);
    const neonM = glow(0xfff1d0, 2.2), neons = [];
    for (const z of [-20, -13.5, -7]) neons.push(add(new THREE.Mesh(new THREE.BoxGeometry(5, 0.07, 0.12), neonM.clone()), cx, Y + H - 0.25, z));
    const beacon = add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), glow(0xff2a1a, 3)), X1 - 0.35, Y + 4.3, -13.4);
    wallText(9, 2.4, (ctx, cw, ch) => {
      ctx.fillStyle = 'rgba(230,224,210,0.9)'; ctx.font = `800 ${ch * 0.3}px ${SANS}`; ctx.fillText('RÉSERVE DES RATÉS', 0, ch * 0.34);
      ctx.fillStyle = '#e8b923'; ctx.font = `600 ${ch * 0.11}px ${SANS}`; ctx.fillText('INVENTIONS RÉELLES · 2006 — 2025 · AUCUNE N\'EST INVENTÉE', 4, ch * 0.56);
      ctx.fillStyle = 'rgba(230,224,210,0.75)'; ctx.font = `italic 400 ${ch * 0.13}px ${SERIF}`; ctx.fillText('Ce qui n\'a pas marché, et ce qu\'on y a appris.', 4, ch * 0.82);
    }, X0 + 0.03, Y + 4.2, cz, Math.PI / 2);
    // décor : piles de caisses, objets bâchés, rayonnage
    const R = (a, b) => a + Math.random() * (b - a);
    for (const [px, pz, n] of [[-11.4, -9.4, 4], [-13.2, -8.4, 2], [-10.2, -17.6, 3], [-3.4, -20.6, 3], [-3.4, -6.4, 2], [-14, -8.8, 2]]) {
      for (let i = 0; i < n; i++) { const s = R(0.8, 1.15); crate(s, s * 0.8, s, crateM[(i + n) % 4], px + R(-0.12, 0.12), Y + s * 0.4 + i * 0.86, pz + R(-0.12, 0.12), R(-0.4, 0.4)); }
      obstacles.push({ x: px, z: pz, r: 0.85, lv: L.id }); blob(px, Y + 0.012, pz, 2.2, 2.2, 0.5);
    }
    for (const [px, pz, sx, sy, sz] of [[-7.4, -10.2, 1.6, 1.3, 1.1], [-13.2, -17.4, 1.2, 1.9, 1.2], [-5.4, -17.8, 2.2, 1.0, 1.2]]) {
      const t = add(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), tarpM), px, Y, pz); t.scale.set(sx, sy, sz); t.castShadow = true; t.receiveShadow = true;
      obstacles.push({ x: px, z: pz, r: Math.max(sx, sz) * 0.9, lv: L.id });
    }
    // les 8 ratés, posés sur leur caisse
    const spots = [[-17.4, -20.5, 'x'], [-17.4, -15.6, 'x'], [-17.4, -10.8, 'x'], [-17.4, -6.0, 'x'], [-12.6, -22.0, 'z'], [-8.0, -22.0, 'z'], [-12.6, -5.0, '-z'], [-8.0, -5.0, '-z']];
    await Promise.all(RATES.map(async (ex, k) => {
      const [x, z, face] = spots[k], rot = face === 'x' ? Math.PI / 2 : face === 'z' ? 0 : Math.PI;
      const model = await loadModel(ex.model).then((m) => fit(m, { height: ex.h })).catch(() => null);
      crate(1.25, 0.8, 1.25, crateM[k % 4], x, Y + 0.4, z, rot);
      blob(x, Y + 0.012, z, 2.2, 2.2, 0.5); obstacles.push({ x, z, r: 0.95, lv: L.id });
      if (model) { model.position.set(x, Y + 0.8, z); model.rotation.y = rot; scene.add(model); }
      const fx = Math.sin(rot), fz = Math.cos(rot); // direction du regard de l'objet
      plaque(ex, x + fx * 1.15 + fz * 0.95, z + fz * 1.15 - fx * 0.95, rot, Y, L.id);
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9 + ex.h, 1.5)); p.position.set(x, Y + (0.9 + ex.h) / 2, z); p.visible = false;
      p.userData.action = `rate-${k}`; p.userData.lv = L.id; proxies.push(p); scene.add(p);
      w.actions[`rate-${k}`] = () => {
        w.travel(new THREE.Vector3(x + fx * 2.7, EYE + Y, z + fz * 2.7), new THREE.Vector3(x, Y + 0.8 + ex.h * 0.5, z));
        w.setTour?.(-1);
        w.showInfo({ year: ex.year, name: ex.name, tagline: `${ex.tagline} · invention réelle, ratée`, text: ex.text }, false);
      };
    }));
    // le gyrophare colore toute la réserve par pulsations ; un néon grésille
    const base = new THREE.Color(0x6a3a30), hot = new THREE.Color(0xd0402a);
    animated.push((dt, t) => {
      if (state.level !== L) return;
      const k = reducedMotion ? 0.3 : 0.5 + 0.5 * Math.sin(t * 2.4);
      hemi.color.copy(base).lerp(hot, k * 0.7); beacon.scale.setScalar(0.8 + k * 0.5);
      neons[1].visible = reducedMotion || Math.sin(t * 31) > -0.86;
    });
  }

  // ───────────── Le Mémorial des Épreuves ─────────────
  const tourIndex = (id) => {
    const i = stops.findIndex((s) => s.ex.model === id); if (i >= 0) return i;
    const j = (w.wingTour || []).findIndex((x) => x.wg.exhibits[x.k].model === id); return j >= 0 ? stops.length + j : -1;
  };
  function buildMemorial(L) {
    cabin(L, Y, true);
    const [cx, cz] = MC, H = 9;
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0e15, roughness: 1, side: THREE.BackSide });
    add(new THREE.Mesh(new THREE.CylinderGeometry(10.3, 10.3, H, 64, 1, true), dark), cx, Y + H / 2, cz);
    const top = new THREE.Mesh(new THREE.CircleGeometry(10.3, 64), new THREE.MeshStandardMaterial({ color: 0x06080d, roughness: 1 })); top.rotation.x = Math.PI / 2; add(top, cx, Y + H, cz);
    const walk = new THREE.Mesh(new THREE.RingGeometry(7, 10.3, 72), new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.7 })); walk.rotation.x = -Math.PI / 2; walk.receiveShadow = true; add(walk, cx, Y, cz);
    // miroir d'eau noire
    const water = new THREE.Mesh(new THREE.CircleGeometry(7, 72), new THREE.MeshStandardMaterial({ color: 0x010203, roughness: 0.03, metalness: 0.7, envMapIntensity: 0.25 })); water.rotation.x = -Math.PI / 2; add(water, cx, Y - 0.04, cz);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(7, 0.025, 6, 96), glow(0xdfe8ff, 1.2)); rim.rotation.x = Math.PI / 2; add(rim, cx, Y + 0.01, cz);
    obstacles.push({ x: cx, z: cz, r: 6.6, lv: L.id });
    wallText(9, 1.7, (ctx, cw, ch) => {
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(223,232,255,0.85)'; ctx.font = `italic 400 ${ch * 0.2}px ${SERIF}`;
      ctx.fillText('« Malgré des évènements parfois terribles,', cw / 2, ch * 0.36); ctx.fillText('l\'Humanité a trouvé un moyen de vivre. »', cw / 2, ch * 0.66);
    }, cx + 10.2, Y + 5.6, cz, -Math.PI / 2);

    // une colonne de lumière par épreuve, au bord de l'eau
    const threadGeo = new THREE.BufferGeometry(); threadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
    const thread = new THREE.Points(threadGeo, new THREE.PointsMaterial({ map: w.softSprite(), size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    thread.frustumCulled = false; thread.visible = false; scene.add(thread);
    const holoM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    let ghost = null, drawn = 0, active = -1;
    const cols = EPREUVES.map((e, k) => {
      const a = k * Math.PI / 4, x = cx + Math.cos(a) * 7.55, z = cz + Math.sin(a) * 7.55;
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(e.color).multiplyScalar(2.6), transparent: true, opacity: 0.7, depthWrite: false });
      const col = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 6.6, 20, 1, true), m), x, Y + 3.4, z); col.userData.noAO = true;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 24), M.panel), x, Y + 0.07, z);
      obstacles.push({ x, z, r: 0.45, lv: L.id });
      const lx = cx + Math.cos(a) * 8.75, lz = cz + Math.sin(a) * 8.75;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(512, 180, (ctx, cw, ch) => {
        ctx.textAlign = 'center'; ctx.fillStyle = e.css; ctx.font = `600 34px ${SANS}`; ctx.fillText(e.years.toUpperCase(), cw / 2, 54);
        ctx.fillStyle = '#eef2fb'; ctx.font = `400 ${e.name.length > 22 ? 44 : 54}px ${SERIF}`; ctx.fillText(e.name, cw / 2, 128);
      }) }));
      label.rotation.order = 'YXZ'; label.rotation.set(-Math.PI / 2, Math.atan2(lx - cx, lz - cz), 0); // à plat, lisible depuis le bord
      add(label, lx, Y + 0.02, lz); label.userData.noAO = true;
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 1.3)); p.position.set(x, Y + 1.6, z); p.visible = false;
      p.userData.action = `ep-${k}`; p.userData.lv = L.id; proxies.push(p); scene.add(p);
      w.actions[`ep-${k}`] = () => touch(k);
      return { e, x, z, m, col };
    });
    async function touch(k) {
      const { e, x, z } = cols[k]; active = k;
      // le fil : une courbe de lumière de la colonne jusqu'au centre du miroir d'eau
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, Y + 6.2, z), new THREE.Vector3((x + cx) / 2, Y + 8.2, (z + cz) / 2), new THREE.Vector3(cx, Y + 3.0, cz));
      const pos = threadGeo.attributes.position; curve.getPoints(89).forEach((p, i) => pos.setXYZ(i, p.x, p.y, p.z)); pos.needsUpdate = true;
      thread.material.color.set(e.color); thread.visible = true; drawn = reducedMotion ? 90 : 0; threadGeo.setDrawRange(0, drawn);
      w.setTour?.(-1);
      const n = tourIndex(e.answer);
      w.showInfo({ year: e.years, name: e.name, tagline: 'Une épreuve traversée', text: `${e.text} ${e.reply}` }, false, n >= 0 ? { label: 'Voir cette œuvre dans le musée', fn: () => w.focusTour(n) } : null);
      // l'œuvre qui a répondu apparaît en hologramme au-dessus de l'eau
      if (ghost) { scene.remove(ghost); ghost = null; }
      const model = await loadModel(e.answer).then((m) => fit(m, { height: 1.9 })).catch(() => null);
      if (!model || active !== k) return;
      const mat = holoM.clone(); mat.color.set(e.color);
      model.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.userData.noAO = true; } });
      model.position.set(cx, Y + 1.3, cz); scene.add(model); ghost = model;
    }
    animated.push((dt, t) => {
      if (state.level !== L) return;
      if (thread.visible && drawn < 90) { drawn = Math.min(90, drawn + dt * 70); threadGeo.setDrawRange(0, Math.floor(drawn)); }
      cols.forEach((c, i) => { c.m.opacity = (i === active ? 0.98 : 0.62) + (reducedMotion ? 0 : Math.sin(t * 1.3 + i) * 0.08); });
      if (ghost && !reducedMotion) { ghost.position.y = Y + 1.3 + Math.sin(t * 0.8) * 0.08; ghost.rotation.y += dt * 0.25; }
    });
  }
}
