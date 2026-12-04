// Le vol en navette : le vaisseau suspendu sous la verrière se décroche, sort par le toit et fait le tour du musée,
// sous les passerelles, entre les îles, jusqu'à la station orbitale, puis revient s'accrocher. Caméra de poursuite, commentaire de Néo.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

export function initFlight(w) {
  const { scene, camera, state, animated, proxies, obstacles, M, renderer, wallText, SANS, SERIF } = w;
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3([
    P(0, 6.6, 6.5), P(2.6, 9.5, 7.6), P(3.2, 15, 8), P(14, 22, 16), P(38, 20, 34), P(60, 14, 10), P(70, 8, -30), P(48, -6, -48),
    P(15, -7, -30), P(15, -7, 0), P(15, -6, 30), P(0, 4, 52), P(-40, 16, 44), P(-80, 30, 10), P(-60, 90, -120), P(60, 230, -300),
    P(150, 300, -380), P(120, 200, -200), P(40, 70, -60), P(8, 24, -4), P(3.2, 15, 8), P(2.6, 9.5, 7.6), P(0, 6.6, 6.5),
  ], false, 'catmullrom', 0.4);
  const DURATION = 105;
  const LINES = [
    [0.01, 'Bienvenue à bord. Le vaisseau se décroche : nous sortons par la verrière.'],
    [0.07, 'Sous nos ailes, la galerie de verre et ses quatre pavillons reliés par les passerelles.'],
    [0.2, 'Attention la tête : nous passons sous les passerelles.'],
    [0.34, 'À gauche, les îles flottantes et leurs cascades. Les navettes font le tour du musée toute la journée.'],
    [0.5, 'Cap sur la station orbitale. D\'ici, les tours de la ville percent à peine les nuages.'],
    [0.66, 'La station. C\'est de là-haut que partent les cabines vers la Lune.'],
    [0.84, 'Retour au musée. Merci d\'avoir volé avec nous.'],
  ];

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
  const tan = new THREE.Vector3(), pos = new THREE.Vector3(), camGoal = new THREE.Vector3(), look = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0), ORIGIN = new THREE.Vector3();
  const NOSE = new THREE.Quaternion().setFromAxisAngle(UP, w.shipNose ?? Math.PI / 2); // sens du nez du modèle par rapport à sa direction de vol

  function start() {
    const ship = w.ship;
    if (f || !ship || state.zone || state.level) return;
    w.closeInfo(); state.tween = null;
    f = { t: 0, said: 0, home: { p: ship.group.position.clone(), q: ship.group.quaternion.clone() }, fog: scene.fog.density, cam: camera.position.clone() };
    for (const c of ship.cables) c.visible = false;
    scene.fog.density = 0.0009; // on voit loin : la station doit rester visible
    document.body.classList.add('flying'); $('skip-flight').hidden = false;
    w.cameraOverride = tick;
  }
  function end() {
    if (!f) return;
    const ship = w.ship;
    ship.group.position.copy(f.home.p); ship.group.quaternion.copy(f.home.q);
    for (const c of ship.cables) c.visible = true;
    scene.fog.density = f.fog; renderer.shadowMap.needsUpdate = true;
    document.body.classList.remove('flying'); $('skip-flight').hidden = true;
    w.cameraOverride = null; f = null;
    camera.fov = 62; camera.updateProjectionMatrix();
  }
  function tick(dt) {
    f.t += dt;
    const k = Math.min(1, f.t / DURATION);
    const u = k * k * (3 - 2 * k) * 0.35 + k * 0.65;          // départ et arrivée en douceur
    path.getPointAt(u, pos); path.getTangentAt(u, tan);
    const ship = w.ship.group;
    ship.position.copy(pos);
    m4.lookAt(tan, ORIGIN, UP); q.setFromRotationMatrix(m4);   // l'avant (−Z de la matrice) suit la trajectoire
    ship.quaternion.copy(q).multiply(NOSE);
    // caméra de poursuite : derrière et un peu au-dessus, avec un léger retard
    camGoal.copy(pos).addScaledVector(tan, -11).addScaledVector(UP, 3.2);
    if (f.t < 0.05) f.cam.copy(camGoal); else f.cam.lerp(camGoal, Math.min(1, dt * 2.2));
    camera.position.copy(f.cam);
    look.copy(pos).addScaledVector(tan, 6); camera.lookAt(look);
    while (f.said < LINES.length && u >= LINES[f.said][0]) { w.say?.('Néo, à bord', LINES[f.said][1]); f.said++; }
    if (f.t > 1.5 && f.t < 1.6) renderer.shadowMap.needsUpdate = true; // l'ombre du vaisseau quitte le sol de la galerie
    if (k >= 1) end();
    return true;
  }
  w.actions.flight = start;
  w.startFlight = start;
  $('skip-flight').addEventListener('click', end);
  addEventListener('keydown', (e) => { if (f && e.key === 'Escape') end(); });
  const li = document.createElement('li'), b = document.createElement('button');
  b.innerHTML = '<span class="y" style="color:#35dcff">▲</span><span>Vol en navette <small>· tour du musée, 1 min 45</small></span>';
  b.addEventListener('click', start); li.append(b); $('place-list').append(li);
  animated.push((dt, t) => { btn.position.y = 1.04 + Math.sin(t * 3) * 0.008; });
}
