// La maquette vivante : dans le hall, une table porte le musée entier en miniature.
// Un point blanc suit le visiteur, les œuvres sauvées s'allument en or, et un clic sur une salle y emmène.
// Si le serveur du musée tourne, les autres visiteurs apparaissent en lueurs violettes.
import * as THREE from 'three';

export function initMaquette(w) {
  const { scene, state, stops, proxies, obstacles, animated, M, blob, canvasTexture, EYE, SANS } = w;
  const TX = -1.9, TZ = 16.6, TOP = 0.95, S = 1 / 42; // position de la table, échelle de la maquette
  const basic = (hex, opacity = 1) => new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const tableAdd = (m, x, y, z) => { m.position.set(x, y, z); scene.add(m); return m; };

  // table
  tableAdd(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, TOP - 0.06, 24), M.frame), TX, (TOP - 0.06) / 2, TZ).castShadow = true;
  const top = tableAdd(new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.07, 2.0), M.panel), TX, TOP - 0.035, TZ); top.castShadow = true; top.receiveShadow = true;
  tableAdd(new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.02, 2.04), M.cyan), TX, TOP - 0.075, TZ);
  blob(TX, 0.004, TZ, 3.4, 2.7, 0.55);
  obstacles.push({ x: TX - 0.7, z: TZ, r: 0.95 }, { x: TX + 0.7, z: TZ, r: 0.95 });

  // maquette : tout est posé en coordonnées réelles du musée, puis réduit d'un seul coup
  const mini = new THREE.Group(); mini.position.set(TX, TOP + 0.004, TZ); mini.scale.setScalar(S); scene.add(mini);
  const put = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.userData.noAO = true; mini.add(mesh); return mesh; };
  const edges = (geo, hex) => new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: hex }));
  const nave = new THREE.BoxGeometry(16, 9, 44);
  put(new THREE.Mesh(nave, basic(0x35dcff, 0.14)), 0, 4.5, 0); put(edges(nave, 0xe8f6ff), 0, 4.5, 0);
  for (const s of [-1, 1]) for (const c of [6, -2, -10]) { const g = new THREE.BoxGeometry(2.5, 5.5, 5.5); put(new THREE.Mesh(g, basic(0x35dcff, 0.2)), s * 9.25, 2.75, c); put(edges(g, 0x9fe9ff), s * 9.25, 2.75, c); }
  const zones = [{ id: 'galerie', name: 'Galerie', x: 0, z: 0, hex: 0x35dcff, size: [16, 44] }];
  for (const wg of w.wings || []) {
    put(new THREE.Mesh(new THREE.SphereGeometry(10.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), basic(wg.color, 0.4)), wg.cx, 0, wg.cz);
    put(new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 0.5, 32), basic(wg.color, 0.9)), wg.cx, 0.25, wg.cz);
    put(new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 3), basic(0xdfe8f2, 0.9)), wg.side * 15, 0.25, wg.cz);
    zones.push({ id: wg.id, name: wg.name, x: wg.cx, z: wg.cz, hex: wg.color, size: [21, 21] });
  }
  // les deux lieux souterrains : deux pastilles au bord de la table
  for (const L of w.levels || []) {
    const x = L.id === 'rates' ? -40 : 40, z = 36;
    put(new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 0.5, 28), basic(L.color, 0.9)), x, 0.25, z);
    zones.push({ id: L.id, name: `${L.floor} · ${L.name}`, x, z, hex: L.color, size: [11, 11], lift: true });
  }
  // étiquettes et zones cliquables
  for (const zn of zones) {
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: canvasTexture(512, 96, (ctx, cw, ch) => {
      ctx.textAlign = 'center'; ctx.font = `700 ${zn.name.length > 24 ? 34 : 44}px ${SANS}`; ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(4,6,10,0.9)'; ctx.strokeText(zn.name, cw / 2, 62);
      ctx.fillStyle = `#${new THREE.Color(zn.hex).getHexString()}`; ctx.fillText(zn.name, cw / 2, 62);
    }) }));
    label.scale.set(0.62, 0.116, 1); label.userData.noAO = true;
    label.position.set(TX + zn.x * S, TOP + (zn.id === 'galerie' ? 0.38 : zn.lift ? 0.13 : 0.3), TZ + zn.z * S); scene.add(label);
    const p = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.24, zn.size[0] * S), 0.34, Math.max(0.24, zn.size[1] * S)));
    p.position.set(TX + zn.x * S, TOP + 0.17, TZ + zn.z * S); p.visible = false; p.userData.action = `mini-${zn.id}`; proxies.push(p); scene.add(p);
    w.actions[`mini-${zn.id}`] = () => {
      if (zn.lift) return w.takeLift?.(zn.id);
      if (zn.id === 'galerie') return w.travel(new THREE.Vector3(0, EYE, 3), new THREE.Vector3(0, 1.5, -2));
      return w.openRoom?.(zn.id);
    };
  }
  // un point par œuvre : cyan tant que le souvenir s'efface, or une fois sauvé
  const dotGeo = new THREE.SphereGeometry(0.75, 10, 8), cyan = basic(0x35dcff), gold = basic(0xffd27a);
  const dots = stops.map((s) => ({ id: s.ex.model, m: put(new THREE.Mesh(dotGeo, cyan), s.target.x, 1.6, s.target.z) }));
  for (const wg of w.wings || []) wg.exhibits.forEach((ex, k) => { const [x, z] = wg.at((k + 0.5) * Math.PI / 3, 6.4); dots.push({ id: ex.model, m: put(new THREE.Mesh(dotGeo, cyan), x, 1.6, z) }); });
  // le visiteur
  const me = put(new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), basic(0xffffff)), 0, 3, 0);
  const halo = put(new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 28), basic(0xffffff, 0.8)), 0, 1.2, 0); halo.rotation.x = -Math.PI / 2;
  // les autres visiteurs (si le serveur tourne)
  const others = Array.from({ length: 12 }, () => { const m = put(new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), basic(0xb388ff)), 0, 3, 0); m.visible = false; return m; });
  const myId = Math.random().toString(36).slice(2, 12);
  let online = false;
  fetch('./api/visite/ping').then((r) => { online = r.ok; }).catch(() => { online = false; });
  async function presence() {
    if (!online || document.hidden) return;
    try {
      const r = await fetch('./api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: myId, x: state.pos.x, z: state.pos.z, lv: state.level?.id || '' }) });
      const list = r.ok ? await r.json() : [];
      others.forEach((m, i) => { const o = list[i]; m.visible = !!o; if (o) m.position.set(o.x, 3, o.z); });
    } catch { online = false; }
  }
  setInterval(presence, 2500);

  let tick = 0;
  animated.push((dt, t) => {
    const lv = state.level;
    me.position.set(lv ? (lv.id === 'rates' ? -40 : 40) : state.pos.x, 3, lv ? 36 : state.pos.z);
    halo.position.set(me.position.x, 1.2, me.position.z); halo.scale.setScalar(1 + (w.reducedMotion ? 0 : 0.25 * Math.sin(t * 4)));
    tick += dt; if (tick < 0.5) return; tick = 0;
    for (const d of dots) d.m.material = w.memory?.has(d.id) ? gold : cyan;
  });
}
