// Les quatre pavillons thématiques : une porte à bouton dans la galerie, une passerelle extérieure,
// puis une salle ronde sous dôme, décorée selon son thème. Les modèles d'une salle ne sont chargés
// qu'à l'ouverture de sa porte, pour que le musée reste léger.
import * as THREE from 'three';
import { WINGS } from './wings-data.js';

const $ = (id) => document.getElementById(id);

export function initWings(w) {
  const { scene, state, M, box, glass, blob, fit, loadModel, canvasTexture, softSprite, wallText, plaque, proxies, obstacles, animated, H, HALL, EYE, SANS, SERIF, reducedMotion } = w;
  const R = 10.5;        // rayon d'un pavillon
  const BR = 14;         // longueur d'une passerelle
  const DOOR_H = 3.6;
  const thin = { cast: false, receive: false };
  const load = (name, opts) => loadModel(name).then((m) => fit(m, opts)).catch(() => null);
  const glow = (hex, k = 2.2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); scene.add(mesh); return mesh; };

  // ───────────── Sols thématiques ─────────────
  const FLOORS = {
    nature(ctx, s) {
      ctx.fillStyle = '#1b3324'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(${40 + Math.random() * 50},${90 + Math.random() * 90},${45 + Math.random() * 40},0.25)`;
        ctx.beginPath(); ctx.arc(Math.random() * s, Math.random() * s, 6 + Math.random() * 26, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = '#b9b29c'; ctx.lineWidth = s * 0.05; ctx.setLineDash([s * 0.035, s * 0.008]);
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.3, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    },
    sciences(ctx, s) {
      ctx.fillStyle = '#0c2529'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(56,214,196,0.55)'; ctx.lineWidth = 2;
      const r = 28, hh = r * Math.sqrt(3);
      for (let y = 0; y < s + hh; y += hh / 2) for (let x = ((y / (hh / 2)) % 2) * r * 1.5; x < s + r * 3; x += r * 3) {
        ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3)); ctx.closePath(); ctx.stroke();
      }
      ctx.strokeStyle = '#38d6c4'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.17, 0, 7); ctx.stroke();
    },
    espace(ctx, s) {
      ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
      [0.12, 0.2, 0.29, 0.39, 0.46].forEach((k, i) => {
        ctx.strokeStyle = 'rgba(255,170,90,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s / 2, s / 2, s * k, 0, 7); ctx.stroke();
        const a = i * 2.1; ctx.fillStyle = ['#c9c2b5', '#e0b070', '#4f9bff', '#d2562a', '#d9b98a'][i];
        ctx.beginPath(); ctx.arc(s / 2 + Math.cos(a) * s * k, s / 2 + Math.sin(a) * s * k, 9 + i * 2, 0, 7); ctx.fill();
      });
    },
    numerique(ctx, s) {
      ctx.fillStyle = '#07060f'; ctx.fillRect(0, 0, s, s);
      ctx.lineWidth = 2;
      for (let i = 0; i <= 32; i++) {
        ctx.strokeStyle = i % 4 ? 'rgba(179,136,255,0.28)' : 'rgba(53,220,255,0.7)';
        ctx.beginPath(); ctx.moveTo(i * s / 32, 0); ctx.lineTo(i * s / 32, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * s / 32); ctx.lineTo(s, i * s / 32); ctx.stroke();
      }
      ctx.strokeStyle = '#b388ff'; ctx.lineWidth = 5;
      for (let i = 0; i < 26; i++) {
        let x = Math.round(Math.random() * 32) * s / 32, y = Math.round(Math.random() * 32) * s / 32;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { if (k % 2) x += (Math.round(Math.random() * 6) - 3) * s / 32; else y += (Math.round(Math.random() * 6) - 3) * s / 32; ctx.lineTo(x, y); }
        ctx.stroke(); ctx.fillStyle = '#35dcff'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
      }
    },
  };

  // ───────────── Particules d'ambiance (une nappe par salle) ─────────────
  const sprite = softSprite();
  function ambience(cx, cz, color, n, size) {
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, r = 1.5 + Math.random() * 8;
      pos.set([cx + Math.cos(a) * r, 0.4 + Math.random() * 6.5, cz + Math.sin(a) * r], i * 3); seed[i] = Math.random() * 7;
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: sprite, size, color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(pts);
    return { pts, pos, seed, geo, n };
  }

  // ───────────── Construction d'une aile ─────────────
  const rimGeo = (() => { // arête du dôme, réutilisée pour toutes les nervures
    const c = new THREE.CatmullRomCurve3([[R, 0], [R, 4.2], [R * 0.78, 7.0], [R * 0.4, 8.7], [0.05, 9.4]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    return { tube: new THREE.TubeGeometry(c, 30, 0.13, 8), profile: [new THREE.Vector2(R, 4.2), ...c.getPoints(26).filter((p) => p.y > 4.25).map((p) => new THREE.Vector2(Math.max(p.x, 0.02), p.y))] };
  })();

  function buildWing(cfg) {
    const s = cfg.side, cz = cfg.z, cx = s * (HALL + BR + R);
    const wg = { ...cfg, cx, cz, open: false, loaded: false, doorK: 0, doorTarget: 0, spin: [], bob: [], props: [] };
    const col = glow(cfg.color);
    const a0 = s === -1 ? 0 : Math.PI;                 // direction du portail (vers la galerie)
    const at = (ang, rad) => [cx + Math.cos(a0 + ang) * rad, cz - Math.sin(a0 + ang) * rad];
    wg.at = at;

    // Porte de la galerie : linteau, enseigne, deux vantaux coulissants, bouton
    box(0.3, 0.3, 3.3, M.frame, s * HALL, DOOR_H + 0.15, cz);
    box(0.07, 0.72, 3.3, M.panel, s * (HALL - 0.2), DOOR_H + 0.42, cz, { cast: false });
    wallText(3.2, 0.68, (ctx, cw, ch) => {
      ctx.textAlign = 'center';
      ctx.fillStyle = cfg.css; ctx.font = `600 ${ch * 0.2}px ${SANS}`; ctx.fillText(cfg.theme.toUpperCase().split('').join(' '), cw / 2, ch * 0.3);
      ctx.fillStyle = '#f4efe6'; ctx.font = `400 ${ch * 0.42}px ${SERIF}`; ctx.fillText(cfg.name, cw / 2, ch * 0.8);
    }, s * (HALL - 0.25), DOOR_H + 0.42, cz, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    wg.leaves = [-1, 1].map((k) => {
      const g = new THREE.Group();
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, DOOR_H, 1.5), M.panel); p.position.y = DOOR_H / 2; p.castShadow = true; g.add(p);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.09, DOOR_H - 0.5, 0.06), col); line.position.set(0, DOOR_H / 2, -k * 0.6); g.add(line);
      g.position.set(s * HALL, 0, cz + k * 0.75); g.userData.z0 = cz + k * 0.75; g.userData.k = k;
      scene.add(g);
      return g;
    });
    const bx = s * (HALL - 0.55), bz = cz + 2.15;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.0, 16), M.metal), bx, 0.5, bz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 28), M.frame), bx, 1.03, bz);
    wg.btn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 28), col), bx, 1.08, bz);
    obstacles.push({ x: bx, z: bz, r: 0.22 });
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.8)); proxy.position.set(bx, 0.7, bz); proxy.visible = false;
    proxy.userData.action = `wing-${cfg.id}`; proxies.push(proxy); scene.add(proxy);
    w.actions[`wing-${cfg.id}`] = () => openWing(wg);

    // Passerelle extérieure : tablier, garde-corps vitrés, arceaux
    const mx = s * (HALL + BR / 2);
    box(BR + 0.5, 0.3, 3.0, M.floor, mx, -0.138, cz, { cast: false });
    for (const k of [-1, 1]) {
      box(BR + 0.5, 0.5, 0.2, M.frame, mx, -0.12, cz + k * 1.6, { cast: false });
      box(BR, 0.02, 0.06, col, mx, 0.03, cz + k * 1.38, thin);
      const g = glass(BR, 1.1, mx, 0.56, cz + k * 1.5, 'z');
      g.rotation.y = 0;
      box(BR, 0.06, 0.08, M.frame, mx, 1.14, cz + k * 1.5, thin);
    }
    for (const dx of [2.2, 5.6, 9.0, 12.4]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.09, 8, 36, Math.PI), M.frame);
      hoop.rotation.y = Math.PI / 2; add(hoop, s * (HALL + dx), 0, cz);
    }

    // Pavillon : socle, sol, parois, dôme, nervures, portail
    add(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R - 3.5, 2.6, 56), M.frame), cx, -1.32, cz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.62, 0.07, 8, 72), col); ring.rotation.x = Math.PI / 2; add(ring, cx, -0.3, cz);
    const ft = canvasTexture(1024, 1024, (ctx, sz) => FLOORS[cfg.id](ctx, sz));
    const lit = cfg.id !== 'nature';
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 72), new THREE.MeshStandardMaterial({ map: ft, roughness: cfg.id === 'nature' ? 0.9 : 0.35, emissiveMap: lit ? ft : null, emissive: lit ? 0xffffff : 0x000000, emissiveIntensity: 0.7 }));
    floor.rotation.x = -Math.PI / 2; add(floor, cx, 0.012, cz);

    const gap = 0.38, tp = s === -1 ? Math.PI / 2 : Math.PI * 1.5; // angle du portail dans le repère des cylindres
    let wallMat = M.pane, domeMat = M.pane;
    if (cfg.id === 'espace') wallMat = domeMat = new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.DoubleSide });
    if (cfg.id === 'numerique') wallMat = domeMat = new THREE.MeshStandardMaterial({ color: 0x6a4cff, transparent: true, opacity: 0.26, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 4.2, 64, 1, true, tp + gap / 2, Math.PI * 2 - gap), wallMat);
    wall.userData.noAO = wallMat.transparent; wall.renderOrder = 2; add(wall, cx, 2.1, cz);
    const dome = new THREE.Mesh(new THREE.LatheGeometry(rimGeo.profile, 56), domeMat);
    dome.userData.noAO = domeMat.transparent; dome.renderOrder = 2; add(dome, cx, 0, cz);
    for (let i = 0; i < 12; i++) {
      const rib = new THREE.Mesh(rimGeo.tube, M.frame);
      rib.rotation.y = a0 + (i + 0.5) * Math.PI / 6; add(rib, cx, 0, cz);
    }
    const [px, pz] = at(0, R);
    for (const k of [-1, 1]) box(0.3, 4.2, 0.3, M.frame, px, 2.1, pz + k * 2.0);
    box(0.34, 0.5, 4.3, M.frame, px, 4.35, pz);
    wallText(3.6, 0.5, (ctx, cw, ch) => { ctx.textAlign = 'center'; ctx.fillStyle = cfg.css; ctx.font = `700 ${ch * 0.62}px ${SANS}`; ctx.fillText(cfg.name.toUpperCase(), cw / 2, ch * 0.72); },
      px - s * 0.19, 4.35, pz, s > 0 ? -Math.PI / 2 : Math.PI / 2);

    wg.amb = ambience(cx, cz, cfg.color, 110, cfg.id === 'nature' ? 0.09 : 0.07);
    CENTER[cfg.id](wg, col);
    return wg;
  }

  // ───────────── Pièce centrale de chaque salle (faite en code, visible dès l'arrivée) ─────────────
  const CENTER = {
    nature(wg) {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(3.3, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f5d3a, roughness: 1 }));
      mound.scale.y = 0.2; add(mound, wg.cx, 0.01, wg.cz);
      const pond = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.95, 64), new THREE.MeshStandardMaterial({ color: 0x1b6f7d, roughness: 0.06, metalness: 0.35, envMapIntensity: 1.8 }));
      pond.rotation.x = -Math.PI / 2; add(pond, wg.cx, 0.03, wg.cz);
      obstacles.push({ x: wg.cx, z: wg.cz, r: 3.9 });
    },
    sciences(wg, col) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.4, 48), M.marble), wg.cx, 0.2, wg.cz);
      const helix = new THREE.Group();
      const N = 34, mA = glow(0x38d6c4, 1.8), mB = glow(0xff5fa8, 1.8), mR = new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.3 });
      const sph = new THREE.SphereGeometry(0.17, 14, 10), rung = new THREE.CylinderGeometry(0.045, 0.045, 2.0, 8);
      const A = new THREE.InstancedMesh(sph, mA, N), B = new THREE.InstancedMesh(sph, mB, N), Rg = new THREE.InstancedMesh(rung, mR, N);
      const d = new THREE.Object3D();
      for (let i = 0; i < N; i++) {
        const a = i * 0.42, y = 0.8 + i * 0.19;
        d.rotation.set(0, 0, 0); d.position.set(Math.cos(a), y, Math.sin(a)); d.updateMatrix(); A.setMatrixAt(i, d.matrix);
        d.position.set(-Math.cos(a), y, -Math.sin(a)); d.updateMatrix(); B.setMatrixAt(i, d.matrix);
        d.position.set(0, y, 0); d.rotation.set(0, -a, Math.PI / 2); d.updateMatrix(); Rg.setMatrixAt(i, d.matrix);
      }
      helix.add(A, B, Rg); add(helix, wg.cx, 0, wg.cz);
      wg.spin.push({ o: helix, v: 0.25 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.05, 8, 64), col); ring.rotation.x = Math.PI / 2; add(ring, wg.cx, 0.42, wg.cz);
      obstacles.push({ x: wg.cx, z: wg.cz, r: 2.2 });
    },
    espace(wg, col) {
      [[3.3, 0.5, 0.2], [4.5, -0.35, 0.5], [5.7, 0.2, -0.3]].forEach(([r, rx, rz]) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 96), col);
        t.rotation.set(Math.PI / 2 + rx, 0, rz); add(t, wg.cx, 4.1, wg.cz); wg.spin.push({ o: t, v: 0.05 + r * 0.01, axis: 'z' });
      });
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.3, 48), M.panel), wg.cx, 0.15, wg.cz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.05, 8, 64), col); ring.rotation.x = Math.PI / 2; add(ring, wg.cx, 0.32, wg.cz);
      // étoiles peintes à l'intérieur du dôme
      const n = 700, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.05; v.normalize().multiplyScalar(9.6); p.set([wg.cx + v.x, v.y * 0.95, wg.cz + v.z], i * 3); }
      const st = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.9 }));
      scene.add(st);
      obstacles.push({ x: wg.cx, z: wg.cz, r: 2.0 });
    },
    numerique(wg, col) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 0.35, 6), M.panel), wg.cx, 0.175, wg.cz);
      [[2.4, 6.6], [1.7, 7.1], [3.1, 6.1]].forEach(([r, y], i) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 80), i === 1 ? glow(0x35dcff) : col);
        t.rotation.x = Math.PI / 2; add(t, wg.cx, y, wg.cz); wg.bob.push({ o: t, y, ph: i * 2 });
      });
      const hex = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.05, 6, 6), glow(0x35dcff)); hex.rotation.x = Math.PI / 2; add(hex, wg.cx, 0.37, wg.cz);
      obstacles.push({ x: wg.cx, z: wg.cz, r: 2.0 });
    },
  };

  // ───────────── Contenu chargé à l'ouverture ─────────────
  function placeDecor(model, wg, ang, rad, { y = 0, r = 0.7, face = true, spinY = 0, shadow = 1.6 } = {}) {
    const [x, z] = wg.at(ang, rad);
    model.position.set(x, y, z);
    model.rotation.y = face ? Math.atan2(wg.cx - x, wg.cz - z) + spinY : spinY;
    scene.add(model); wg.props.push(model);
    if (y < 0.5) { blob(x, 0.02, z, shadow, shadow, 0.5); if (r) obstacles.push({ x, z, r }); }
    return model;
  }
  const clones = (m, n) => Array.from({ length: n }, (_, i) => (i ? m.clone() : m));
  const step = Math.PI / 3;

  const DECOR = {
    async nature(wg) {
      const [tree, flowers, shrooms, plant, small] = await Promise.all([load('d_arbre_geant', { height: 7.6 }), load('d_fleurs', { height: 1.3 }), load('d_champignons', { height: 0.9 }), load('plante', { height: 2.0 }), load('arbre', { height: 3.6 })]);
      if (tree) placeDecor(tree, wg, 0, 0, { y: 0.45, r: 0, face: false });
      if (flowers) clones(flowers, 9).forEach((m, i) => (i < 5 ? placeDecor(m, wg, (i + 1) * step, 8.9, { r: 0.6 }) : placeDecor(m, wg, i * 1.57 + 0.4, 2.9, { r: 0, spinY: i, y: 0.3 })));
      if (shrooms) clones(shrooms, 6).forEach((m, i) => placeDecor(m, wg, i * 1.05 + 0.2, i % 2 ? 2.1 : 9.4, { r: 0, spinY: i * 2, y: i % 2 ? 0.5 : 0 }));
      if (plant) clones(plant, 5).forEach((m, i) => placeDecor(m, wg, (i + 1) * step + 0.28, 9.3, { r: 0.4, spinY: i }));
      if (small) clones(small, 4).forEach((m, i) => placeDecor(m, wg, (i + 1.5) * step - 0.3 + (i > 1 ? step : 0), 9.0, { r: 0.5, spinY: i * 1.3 }));
    },
    async sciences(wg) {
      const [micro, bench, flask] = await Promise.all([load('d_microscope', { height: 2.6 }), load('d_paillasse', { width: 2.6 }), load('fiole', { height: 1.0 })]);
      if (micro) clones(micro, 2).forEach((m, i) => placeDecor(m, wg, (i ? 4 : 2) * step, 8.8, { r: 0.9 }));
      if (bench) clones(bench, 3).forEach((m, i) => placeDecor(m, wg, (1 + i * 2) * step, 8.9, { r: 1.2, shadow: 2.6 }));
      if (flask) clones(flask, 4).forEach((m, i) => placeDecor(m, wg, i * 1.57 + 0.8, 2.75, { r: 0.35, shadow: 0.8 }));
    },
    async espace(wg) {
      const [astro, engine, station, ship] = await Promise.all([load('d_astronaute', { height: 2.2 }), load('d_moteur', { height: 2.7 }), load('station', { width: 4.2 }), load('vaisseau', { width: 4 })]);
      // Mars : une sphère peinte (rouille, plaines sombres, cratères, calottes polaires)
      const mt = canvasTexture(1024, 512, (ctx, cw, ch) => {
        ctx.fillStyle = '#b5532a'; ctx.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 420; i++) {
          const x = Math.random() * cw, y = Math.random() * ch, r = 10 + Math.random() * 70;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r), dark = Math.random() < 0.45;
          g.addColorStop(0, dark ? 'rgba(92,40,22,0.35)' : 'rgba(226,138,84,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
        for (let i = 0; i < 90; i++) {
          const x = Math.random() * cw, y = ch * 0.15 + Math.random() * ch * 0.7, r = 2 + Math.random() * 9;
          ctx.strokeStyle = 'rgba(70,30,16,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
          ctx.fillStyle = 'rgba(235,160,110,0.18)'; ctx.beginPath(); ctx.arc(x + 1, y + 1, r * 0.8, 0, 7); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(64,26,14,0.6)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(cw * 0.3, ch * 0.55); ctx.bezierCurveTo(cw * 0.4, ch * 0.5, cw * 0.5, ch * 0.6, cw * 0.62, ch * 0.54); ctx.stroke();
        for (const [y0, y1] of [[0, ch * 0.07], [ch * 0.94, ch]]) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(y0 ? 0 : 1, 'rgba(255,255,255,0)'); g.addColorStop(y0 ? 1 : 0, 'rgba(255,255,255,0.95)'); ctx.fillStyle = g; ctx.fillRect(0, y0, cw, y1 - y0); }
      });
      const marsBall = new THREE.Mesh(new THREE.SphereGeometry(1.7, 48, 32), new THREE.MeshStandardMaterial({ map: mt, roughness: 1 }));
      marsBall.rotation.z = 0.44; marsBall.position.set(wg.cx, 4.1, wg.cz); scene.add(marsBall); wg.spin.push({ o: marsBall, v: 0.08 });
      if (astro) clones(astro, 2).forEach((m, i) => placeDecor(m, wg, (i ? 4 : 2) * step, 8.7, { r: 0.6 }));
      if (engine) placeDecor(engine, wg, 3 * step, 8.5, { r: 1.2, shadow: 2.4 });
      if (station) { placeDecor(station, wg, 1.2, 5.5, { y: 6.2, r: 0, face: false }); station.rotation.x = 0.9; wg.spin.push({ o: station, v: 0.12 }); }
      if (ship) { placeDecor(ship, wg, 4.4, 5.8, { y: 5.6, r: 0 }); ship.rotation.z = 0.25; }
    },
    async numerique(wg) {
      const [quant, rack, robot, kiosk] = await Promise.all([load('d_quantique', { height: 3.6 }), load('d_serveur', { height: 2.4 }), load('robot', { height: 1.3 }), load('borne', { height: 1.35 })]);
      if (quant) placeDecor(quant, wg, 0, 0, { y: 2.6, r: 0, face: false });
      // le classement du Dédale s'affiche en lettres de lumière au fond de la salle
      let scores = [];
      try { const r = await fetch('./api/scores'); if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(); scores = await r.json(); }
      catch { try { scores = JSON.parse(localStorage.getItem('dedale-scores') || '[]'); } catch { scores = []; } }
      const top = [...scores].sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 5);
      const board = canvasTexture(1024, 512, (ctx, cw, ch) => {
        ctx.fillStyle = 'rgba(8,6,18,0.86)'; ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = '#b388ff'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, cw - 16, ch - 16);
        ctx.fillStyle = '#35dcff'; ctx.font = `700 46px ${SANS}`; ctx.fillText('LE DÉDALE DU TEMPS · MEILLEURS SCORES', 44, 78);
        ctx.font = `500 50px ${SANS}`;
        if (!top.length) { ctx.fillStyle = '#d9d4ff'; ctx.fillText('Aucune partie enregistrée.', 44, 190); ctx.fillText('Jouez au Dédale depuis l\'accueil !', 44, 260); }
        top.forEach((r, i) => {
          const y = 162 + i * 68;
          ctx.fillStyle = i ? '#d9d4ff' : '#ffe66d'; ctx.textAlign = 'left'; ctx.fillText(`${i + 1}.  ${String(r.pseudo || '?').slice(0, 16)}`, 44, y);
          ctx.textAlign = 'right'; ctx.fillText(String(r.score || 0), cw - 44, y);
        });
      });
      const [bx, bz] = wg.at(Math.PI, 10.1);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: board, transparent: true }));
      panel.position.set(bx, 4.4, bz); panel.rotation.y = Math.atan2(wg.cx - bx, wg.cz - bz); panel.userData.noAO = true; scene.add(panel);
      if (rack) clones(rack, 10).forEach((m, i) => placeDecor(m, wg, (Math.floor(i / 2) + 1) * step + (i % 2 ? 0.13 : -0.13), 9.3, { r: 0.6 }));
      if (robot) placeDecor(robot, wg, 0.55, 3.4, { r: 0.45, shadow: 0.9 });
      if (kiosk) clones(kiosk, 2).forEach((m, i) => placeDecor(m, wg, i ? 2.1 : 4.2, 3.2, { r: 0.4, shadow: 0.8 }));
    },
  };

  async function loadWing(wg) {
    const ringGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.03, 40), plinthGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.9, 40);
    const jobs = wg.exhibits.map(async (ex, k) => {
      const model = await load(ex.model, { height: ex.h });
      const ang = (k + 0.5) * step, [x, z] = wg.at(ang, 6.4);
      wg.props.push(add(new THREE.Mesh(plinthGeo, M.marble), x, 0.45, z));
      add(new THREE.Mesh(ringGeo, glow(wg.color)), x, 0.03, z);
      blob(x, 0.02, z, 2.4, 2.4, 0.5);
      obstacles.push({ x, z, r: 0.85 });
      if (model) { model.position.set(x, 0.9, z); model.rotation.y = Math.atan2(wg.cx - x, wg.cz - z); scene.add(model); wg.props.push(model); w.memory?.register(ex.model, model, new THREE.Vector3(x, 0, z)); }
      const [qx, qz] = wg.at(ang + 0.27, 5.4);
      plaque(ex, qx, qz, Math.atan2(wg.cx - qx, wg.cz - qz));
      // clic : on s'approche et la fiche s'ouvre
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9 + ex.h, 1.6)); p.position.set(x, (0.9 + ex.h) / 2, z); p.visible = false;
      const key = `ex-${wg.id}-${k}`; p.userData.action = key; proxies.push(p); scene.add(p);
      const [vx, vz] = wg.at(ang, 4.3);
      w.actions[key] = () => {
        w.travel(new THREE.Vector3(vx, EYE, vz), new THREE.Vector3(x, 0.9 + ex.h * 0.5, z));
        w.setTour?.(w.stops.length + wg.base + k); // l'œuvre prend sa place dans la visite guidée
        w.memory?.save(ex.model);
        w.showInfo({ year: ex.year, name: ex.name, tagline: `${wg.name} · ${ex.tagline} · ${ex.real ? 'invention réelle' : 'souvenir du futur'}`, text: ex.text }, false,
          ex.model === 'e_trou_noir' ? { label: '▶ Mettre en marche le trou noir', fn: () => blackHole(wg, x, 0.9 + ex.h * 0.55, z) } : null);
      };
    });
    jobs.push(DECOR[wg.id](wg));
    await Promise.all(jobs);
    wg.loaded = true;
  }

  // ───────────── Le trou noir avale la salle ─────────────
  // Tout ce que contient l'Observatoire s'étire en spirale vers le trou noir, le visiteur aussi. Écran noir, puis tout revient intact.
  let swallowing = false;
  function blackHole(wg, hx, hy, hz) {
    if (swallowing || state.zone) return;
    swallowing = true; w.closeInfo(); state.tween = null;
    const camera = w.camera, hole = new THREE.Vector3(hx, hy, hz), v = new THREE.Vector3();
    const props = wg.props.map((o) => ({ o, p: o.position.clone(), s: o.scale.clone(), ry: o.rotation.y, d: Math.random() * 0.35 }));
    const ball = add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })), hx, hy, hz);
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.14, 10, 72), glow(0xff9a3a, 3)), hx, hy, hz); ring.rotation.x = 1.15;
    const ring2 = add(new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 8, 72), glow(0xffe0a0, 3)), hx, hy, hz); ring2.rotation.x = 1.3;
    let ac = null;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), a = ac.createGain(), t0 = ac.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(22, t0 + 5.4); a.gain.setValueAtTime(0.0001, t0); a.gain.linearRampToValueAtTime(0.12, t0 + 3.5); a.gain.linearRampToValueAtTime(0.0001, t0 + 5.6); o.connect(a).connect(ac.destination); o.start(t0); o.stop(t0 + 5.7); } catch { /* pas de son */ }
    const cam0 = camera.position.clone(), fov0 = camera.fov, D = 5.4;
    let t = 0, done = false;
    w.cameraOverride = (dt) => {
      t += dt; const k = Math.min(1, t / D), e = k * k * k;
      for (const q of props) {
        const kk = Math.max(0, Math.min(1, (k - q.d) / (1 - q.d))), ee = kk * kk;
        v.copy(q.p).sub(hole);
        const a = Math.atan2(v.z, v.x) + ee * 9, rad = Math.hypot(v.x, v.z) * (1 - ee);
        q.o.position.set(hole.x + Math.cos(a) * rad, hole.y + v.y * (1 - ee), hole.z + Math.sin(a) * rad);
        q.o.scale.copy(q.s).multiplyScalar(Math.max(0.02, 1 - ee)); q.o.rotation.y = q.ry + ee * 9;
      }
      ball.scale.setScalar(0.4 + e * 14); ring.scale.setScalar(1 + e * 8); ring2.scale.setScalar(1 + e * 8.5);
      ring.rotation.z += dt * (1 + e * 9); ring2.rotation.z -= dt * (0.6 + e * 6);
      camera.position.lerpVectors(cam0, hole, e * 0.93);
      if (!reducedMotion) { camera.position.x += (Math.random() - 0.5) * 0.1 * k; camera.position.y += (Math.random() - 0.5) * 0.1 * k; }
      camera.lookAt(hole); camera.fov = fov0 + e * 58; camera.updateProjectionMatrix();
      if (k >= 1 && !done) {
        done = true;
        $('fade-text').textContent = ''; $('fade').classList.add('on');
        setTimeout(() => {
          for (const q of props) { q.o.position.copy(q.p); q.o.scale.copy(q.s); q.o.rotation.y = q.ry; }
          scene.remove(ball, ring, ring2); camera.fov = fov0; camera.updateProjectionMatrix();
          w.cameraOverride = null; swallowing = false; $('fade').classList.remove('on'); ac?.close?.();
          w.say?.('Observatoire', "Rassurez-vous : ce n'était qu'une maquette. Un vrai trou noir, lui, ne rend jamais rien.");
        }, 1300);
      }
      return true;
    };
  }

  // Ouvre la porte d'une salle et attend que son contenu soit chargé (une seule fois).
  async function openWing(wg, thenGo, quiet) {
    if (state.zone) return false; // pas pendant une partie de casse-musée
    wg.doorTarget = 1; wg.open = true;
    if (!wg.loading && !quiet) w.say?.(wg.name, 'Ouverture de la porte… la salle se prépare.');
    await (wg.loading ??= loadWing(wg));
    if (!quiet) w.say?.(wg.name, wg.intro);
    if (thenGo) { const [x, z] = wg.at(0, R - 2.6); w.travel(new THREE.Vector3(x, EYE, z), new THREE.Vector3(wg.cx, 2.5, wg.cz)); }
    return true;
  }

  const wings = WINGS.map(buildWing);
  w.wings = wings;
  // visite guidée : toutes les œuvres des salles, à la suite de celles de la galerie
  let base = 0; for (const wg of wings) { wg.base = base; base += wg.exhibits.length; }
  w.wingTour = wings.flatMap((wg) => wg.exhibits.map((_, k) => ({ wg, k })));
  w.showWingExhibit = async (n) => {
    const { wg, k } = w.wingTour[n];
    if (!wg.loading) w.say?.(wg.name, wg.intro);
    if (await openWing(wg, false, true)) w.actions[`ex-${wg.id}-${k}`]?.();
  };
  w.openRoom = (id) => { const wg = wings.find((x) => x.id === id); if (wg) openWing(wg, true); };
  // casse-musée : les portes des salles se ferment le temps de la partie, puis retrouvent leur état
  w.closeWings = () => { for (const wg of wings) { wg.wasOpen = wg.open; wg.open = false; wg.doorTarget = 0; } };
  w.restoreWings = () => { for (const wg of wings) if (wg.wasOpen) { wg.open = true; wg.doorTarget = 1; } };
  w.wingInside = (x, z) => {
    for (const wg of wings) {
      if (!wg.open || wg.doorK < 0.6) continue;
      const lx = x * wg.side;
      if (lx >= 7.2 && lx <= HALL + BR + 1 && Math.abs(z - wg.cz) <= 1.15) return true;
      if (Math.hypot(x - wg.cx, z - wg.cz) <= R - 0.9) return true;
    }
    return false;
  };

  // accès clavier : les salles sont aussi dans le panneau « Œuvres »
  const list = $('room-list');
  for (const wg of wings) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.innerHTML = `<span class="y" style="color:${wg.css}">●</span><span>${wg.name} <small>· ${wg.theme}</small></span>`;
    b.addEventListener('click', () => openWing(wg, true));
    li.append(b); list.append(li);
  }

  animated.push((dt, t) => {
    for (const wg of wings) {
      if (wg.doorK !== wg.doorTarget) {
        wg.doorK = THREE.MathUtils.clamp(wg.doorK + Math.sign(wg.doorTarget - wg.doorK) * dt / 1.2, 0, 1);
        const k = wg.doorK * wg.doorK * (3 - 2 * wg.doorK);
        for (const l of wg.leaves) l.position.z = l.userData.z0 + l.userData.k * 1.45 * k;
      }
      wg.btn.position.y = 1.08 + (wg.open ? -0.03 : Math.sin(t * 3) * 0.008);
      if (reducedMotion || Math.hypot(state.pos.x - wg.cx, state.pos.z - wg.cz) > 45) continue;
      for (const sp of wg.spin) { if (sp.axis === 'z') sp.o.rotation.z += sp.v * dt; else sp.o.rotation.y += sp.v * dt; }
      for (const b of wg.bob) b.o.position.y = b.y + Math.sin(t * 0.9 + b.ph) * 0.18;
      const a = wg.amb;
      for (let i = 0; i < a.n; i++) {
        a.pos[i * 3 + 1] += (wg.id === 'numerique' ? 0.9 : 0.12 * Math.sin(t + a.seed[i])) * dt;
        a.pos[i * 3] += Math.sin(t * 0.5 + a.seed[i]) * dt * 0.15;
        if (a.pos[i * 3 + 1] > 7.4) a.pos[i * 3 + 1] = 0.3;
      }
      a.geo.attributes.position.needsUpdate = true;
    }
  });
}
