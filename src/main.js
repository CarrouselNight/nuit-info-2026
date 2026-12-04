import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EXHIBITS, MUSEUM } from './exhibits.js';
import { initGame } from './game.js';
import { initDecor } from './decor.js';
import { initWings } from './wings.js';
import { startWarp } from './warp.js';
import { initExtras } from './extras.js';
import { initDepths } from './depths.js';
import { initFlight } from './flight.js';
import './renard.js'; // Espace : un renard vient jouer sur l'écran
import { initMaquette } from './maquette.js';
import { initMuseumMascot } from './mascotte-musee.js';
import { initBattle } from './battle.js';

const world = {}; // tout ce que le mini-jeu a besoin de connaître du musée
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
// venu de la page d'accueil par la machine : le tunnel continue pendant le chargement
const arriving = params.has('arrive') && !reducedMotion;
const arrivalWarp = arriving ? startWarp(document.getElementById('loader-warp')) : null;
if (arriving) { arrivalWarp.setSpeed(7); document.getElementById('loader-text').textContent = 'Arrivée en 2046…'; }

// ───────────────────────── Dimensions de la galerie (mètres) ─────────────────────────
const HALL = 8;        // demi-largeur de la nef
const BAY = 10.5;      // fond des alcôves
const ZMIN = -22, ZMAX = 22;
const H = 9;           // hauteur sous plafond
const BAY_H = 5.5;     // hauteur des alcôves
const BAYS = [6, -2, -10];
const EYE = 1.65;

// ───────────────────────── Rendu ─────────────────────────
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // scène statique : ombres calculées une seule fois

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb8d8);
scene.fog = new THREE.FogExp2(0xc8d8ea, 0.0022); // brume de distance : les tours lointaines s'estompent
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 6000);
camera.rotation.order = 'YXZ';

// ───────────────────────── Chargement ─────────────────────────
const manager = new THREE.LoadingManager();
const barFill = document.getElementById('bar-fill');
const loaderText = document.getElementById('loader-text');
manager.onProgress = (_u, done, total) => { barFill.style.width = `${Math.round((done / total) * 100)}%`; };
const texLoader = new THREE.TextureLoader(manager);
const gltfLoader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

function tex(name, srgb = false) {
  const t = texLoader.load(`./textures/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbr(name, opts = {}) {
  const arm = tex(`${name}_arm`);
  return new THREE.MeshStandardMaterial({
    map: tex(`${name}_diff`, true), normalMap: tex(`${name}_nor`),
    aoMap: arm, roughnessMap: arm, roughness: 1, metalness: 0, ...opts,
  });
}

// ───────────────────────── Matériaux ─────────────────────────
const M = {
  floor: pbr('concrete_floor_02', { roughness: 0.3, color: 0x39424f, envMapIntensity: 1.5, normalScale: new THREE.Vector2(0.15, 0.15), transparent: true }),
  frame: new THREE.MeshStandardMaterial({ color: 0xc9cfd8, roughness: 0.72, metalness: 0.05, roughnessMap: tex('concrete_floor_02_arm'), normalMap: tex('concrete_floor_02_nor'), normalScale: new THREE.Vector2(0.1, 0.1) }),
  panel: new THREE.MeshStandardMaterial({ color: 0x0f141b, roughness: 0.2, metalness: 0.55, envMapIntensity: 1.4 }),
  marble: new THREE.MeshStandardMaterial({ color: 0xc4cad3, roughness: 0.22, metalness: 0.02 }),
  pane: new THREE.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.12, roughness: 0.03, metalness: 0, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.85 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a35a, roughness: 0.28, metalness: 1 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }),
  velvet: new THREE.MeshStandardMaterial({ color: 0x6d0f18, roughness: 0.95 }),
  led: new THREE.MeshBasicMaterial({ color: 0xfff0d6 }),
  cyan: new THREE.MeshBasicMaterial({ color: 0x35dcff }),
};
M.paint = M.panel;
M.floor.map = null; M.floor.aoMap = null; // sol uni et satiné : on ne garde que le grain et les reflets
M.led.color.multiplyScalar(4); // assez lumineux pour déclencher le halo
M.cyan.color.multiplyScalar(2.2);

// UV en mètres : les textures gardent la même échelle partout
function worldUV(geo, tile, ox = 0, oy = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    let u, v;
    if (ax > 0.5) { u = p.getZ(i); v = p.getY(i); }
    else if (ay > 0.5) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, (u + ox) / tile, (v + oy) / tile);
  }
  uv.needsUpdate = true;
  return geo;
}
function box(w, h, d, mat, x, y, z, { tile = 3, cast = true, receive = true } = {}) {
  const g = worldUV(new THREE.BoxGeometry(w, h, d), tile, x + z, y);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  scene.add(m);
  return m;
}

// ───────────────────────── Texte sur canvas ─────────────────────────
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; }
    else line = t;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", Helvetica, Arial, sans-serif';

function wallText(wm, hm, draw, x, y, z, rotY) {
  const pxm = 200;
  const t = canvasTexture(Math.round(wm * pxm), Math.round(hm * pxm), draw);
  const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), mat);
  m.position.set(x, y, z); m.rotation.y = rotY;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// ───────────────────────── Architecture ─────────────────────────
// Une galerie de verre suspendue dans le ciel : ossature blanche, vitrages, grandes arches extérieures.
const panes = new THREE.Group(); // tous les vitrages (masqués en mode éco)
scene.add(panes);
function glass(w, h, x, y, z, axis) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.pane);
  if (axis === 'x') m.rotation.y = Math.PI / 2;
  if (axis === 'y') m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z); m.userData.noAO = true; m.renderOrder = 2;
  panes.add(m);
  return m;
}
const thin = { cast: false, receive: false };
let mirror = null;

function buildArchitecture() {
  // Sol clair + terrasse qui déborde à l'extérieur
  const fg = new THREE.PlaneGeometry(BAY * 2 + 0.8, ZMAX - ZMIN + 0.8);
  fg.rotateX(-Math.PI / 2);
  worldUV(fg, 4);
  // grandes dalles de pierre sombre : léger écart de teinte d'une dalle à l'autre, joints fins
  const slabs = canvasTexture(1024, 1024, (ctx, w) => {
    const n = 4, c = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 200 + Math.random() * 45;
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`; ctx.fillRect(x * c, y * c, c, c);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},255,0.02)`; ctx.beginPath(); ctx.ellipse(x * c + Math.random() * c, y * c + Math.random() * c, 20 + Math.random() * 90, 6 + Math.random() * 30, Math.random() * 3, 0, 7); ctx.fill(); }
    }
    ctx.strokeStyle = 'rgba(20,24,30,0.9)'; ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(i * c, 0); ctx.lineTo(i * c, w); ctx.moveTo(0, i * c); ctx.lineTo(w, i * c); ctx.stroke(); }
  });
  slabs.wrapS = slabs.wrapT = THREE.RepeatWrapping;
  M.floor.map = slabs;
  const floor = new THREE.Mesh(fg, M.floor);
  floor.receiveShadow = true; floor.name = 'floor'; floor.renderOrder = -1;
  scene.add(floor);
  // sous le sol poli, un miroir : la galerie s'y reflète (qualité haute uniquement)
  mirror = new Reflector(new THREE.PlaneGeometry(BAY * 2 + 0.8, ZMAX - ZMIN + 0.8), { textureWidth: 1024, textureHeight: 1024, clipBias: 0.003, color: 0x7d8794 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.006; mirror.userData.noAO = true;
  scene.add(mirror);
  box(25.5, 0.7, 48.5, M.frame, 0, -0.36, 0, { cast: false });
  // liseré lumineux autour de la terrasse (quatre bandes fines, pour que le dessous reste sombre vu d'en bas)
  for (const sx of [-1, 1]) box(0.12, 0.1, 48.74, M.cyan, sx * 12.81, -0.74, 0, thin);
  for (const sz of [-1, 1]) box(25.74, 0.1, 0.12, M.cyan, 0, -0.74, sz * 24.31, thin);

  for (const s of [-1, 1]) {
    // Pylônes blancs entre les alcôves, avec un filet de lumière
    for (const z of [10, 2, -6, -14]) {
      box(2.5, H, 2.5, M.frame, s * 9.25, H / 2, z);
      box(0.04, H - 1.4, 0.1, M.cyan, s * 7.985, H / 2, z, thin);
    }
    // Vitrages du hall d'entrée et du fond
    // (découpés autour des portes qui mènent aux passerelles, en z = ±18,2)
    glass(5.45, H, s * HALL, H / 2, 13.975, 'x');
    glass(2.3, H, s * HALL, H / 2, 20.85, 'x');
    glass(2.3, H, s * HALL, H / 2, -20.85, 'x');
    glass(1.45, H, s * HALL, H / 2, -15.975, 'x');
    for (const zc of [18.2, -18.2]) glass(3, H - 3.6, s * HALL, (H + 3.6) / 2, zc, 'x');
    for (const z of [13.9, 16.7, 19.7, 22, -16.7, -19.7, -22]) box(0.14, H, 0.14, M.frame, s * HALL, H / 2, z);
    // Alcôves : fond sombre, toit blanc, bandeau LED, vitrage haut
    for (const c of BAYS) {
      box(0.08, BAY_H, 5.5, M.panel, s * (BAY - 0.04), BAY_H / 2, c);
      box(2.5, 0.16, 5.5, M.frame, s * 9.25, BAY_H + 0.08, c);
      box(0.05, 0.04, 5.3, M.led, s * (BAY - 0.14), BAY_H - 0.06, c, thin);
      box(0.05, 0.02, 5.3, M.cyan, s * (BAY - 0.1), 0.012, c, thin);
      glass(5.5, H - BAY_H, s * HALL, (H + BAY_H) / 2, c, 'x');
    }
    // Sablière haute, rail d'éclairage, lignes lumineuses au sol
    box(0.3, 0.3, 44.4, M.frame, s * HALL, H + 0.15, 0);
    box(0.07, 0.07, 40, M.metal, s * 5.2, H - 0.06, 0, { cast: false });
    box(0.06, 0.014, 43.6, M.cyan, s * 7.72, 0.007, 0, thin);
  }

  // Toit de verre porté par des poutres blanches
  glass(16, 44, 0, H + 0.02, 0, 'y');
  for (let z = -22; z <= 22; z += 4) box(16.6, 0.45, 0.22, M.frame, 0, H + 0.24, z, { receive: false });
  box(0.22, 0.45, 44.4, M.frame, 0, H + 0.24, 0, { receive: false });

  // Fond de la galerie : vitrage + grand panneau sombre derrière la machine
  glass(16, H, 0, H / 2, ZMIN, 'z');
  for (const x of [-8, -5.6, 5.6, 8]) box(0.2, H, 0.2, M.frame, x, H / 2, ZMIN);
  box(11, 7.6, 0.08, M.panel, 0, 3.8, ZMIN + 0.05);

  // Entrée : deux vantaux vitrés qui s'ouvrent sur la faille quand le casse-musée démarre
  world.doors = [-1, 1].map((s) => {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(8, H), M.pane);
    p.position.y = H / 2; p.userData.noAO = true; p.renderOrder = 2; g.add(p);
    for (const [w, h, x, y] of [[8, 0.18, 0, 0.09], [8, 0.18, 0, H - 0.09], [0.18, H, -3.91, H / 2], [0.18, H, 3.91, H / 2], [0.1, H, 0, H / 2]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), M.frame);
      f.position.set(x, y, 0); f.castShadow = true; g.add(f);
    }
    g.position.set(s * 4, 0, ZMAX); g.userData.noAO = false;
    scene.add(g);
    return g;
  });

  // Grandes arches extérieures qui enjambent la galerie
  for (const z of [-21.5, -12, -4, 4, 12, 21.5]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector3(-14.5 + 29 * t, 16 * 4 * t * (1 - t) - 1.6, z)); }
    const arch = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.32, 10), M.frame);
    arch.castShadow = true;
    scene.add(arch);
  }
  box(0.4, 0.4, 44, M.frame, 0, 14.4, 0, { receive: false });

  // Frise des années incrustée dans le sol : 2006 → 2046
  for (let year = 2006; year <= 2046; year += 5) {
    const t = canvasTexture(256, 96, (ctx, w, h) => {
      ctx.fillStyle = '#35dcff'; ctx.fillRect(0, h - 10, w, 6);
      ctx.fillStyle = '#e8eef5'; ctx.font = `700 64px ${SANS}`; ctx.textAlign = 'center';
      ctx.fillText(String(year), w / 2, 62);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set(2.7, 0.006, 14 - (year - 2006) * 0.8); m.userData.noAO = true;
    scene.add(m);
  }

  // Panneaux suspendus du hall
  box(0.08, 3.5, 10.7, M.panel, HALL - 0.12, 6.3, 14.2);
  wallText(10, 3, (ctx, w, h) => {
    ctx.fillStyle = '#f4efe6';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `400 ${h * 0.2}px ${SERIF}`;
    ctx.fillText('Musée des Réussites', 0, h * 0.3);
    ctx.fillText("de l'Humanité", 0, h * 0.55);
    ctx.fillStyle = '#d2ab60';
    ctx.font = `600 ${h * 0.09}px ${SANS}`;
    ctx.fillText('2 0 0 6   —   2 0 4 6', 4, h * 0.76);
  }, HALL - 0.17, 6.3, 14.2, -Math.PI / 2);

  box(0.08, 4.0, 8.2, M.panel, -HALL + 0.12, 6.4, 15.4);
  wallText(7.5, 3.4, (ctx, w, h) => {
    ctx.fillStyle = '#d2ab60';
    ctx.font = `600 ${h * 0.055}px ${SANS}`;
    ctx.fillText('S O U V E N I R S   D U   F U T U R', 0, h * 0.1);
    ctx.fillStyle = '#f4efe6';
    ctx.font = `400 ${h * 0.085}px ${SERIF}`;
    let y = wrapText(ctx, "Nous revenons de 2046. Là-bas, malgré des épreuves parfois terribles, l'Humanité a trouvé le moyen de vivre et de grandir avec intelligence.", 0, h * 0.26, w * 0.98, h * 0.115);
    ctx.fillStyle = '#b9c0cc';
    ctx.font = `400 ${h * 0.062}px ${SANS}`;
    wrapText(ctx, "Nos souvenirs s'effacent déjà. Cette galerie suspendue conserve ce que nous avons pu rapporter : des inventions, des découvertes et quelques hasards heureux.", 0, y + h * 0.05, w * 0.95, h * 0.09);
  }, -HALL + 0.17, 6.4, 15.4, Math.PI / 2);

  wallText(9, 2.4, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(244,239,230,0.94)';
    ctx.font = `400 ${h * 0.62}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('2046', w / 2, h * 0.62);
    ctx.fillStyle = '#c9a35a';
    ctx.font = `600 ${h * 0.085}px ${SANS}`;
    ctx.fillText("T O U T   R E S T E   À   I N V E N T E R", w / 2, h * 0.88);
  }, 0, 6.1, ZMIN + 0.1, 0);
}

// Mer de nuages sous le musée
function addClouds() {
  const t = canvasTexture(512, 512, (ctx, w, h) => {
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 30 + Math.random() * 90;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { // raccord sans couture
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7);
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0xffffff });
  const layers = [-70, -95].map((y, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), i ? mat : mat.clone());
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.userData.noAO = true; m.renderOrder = -1;
    scene.add(m);
    return m;
  });
  layers[0].material.map = t.clone(); layers[0].material.map.repeat.set(5, 5); layers[0].material.opacity = 0.75;
  world.clouds = layers;
  if (!reducedMotion) animated.push((dt) => { layers[0].material.map.offset.x += dt * 0.0012; layers[1].material.map.offset.y += dt * 0.0008; });
}

// ───────────────────────── Mobilier fait en code ─────────────────────────
function woodMaterial() {
  const t = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b98a55'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * h;
      ctx.strokeStyle = `rgba(${90 + Math.random() * 60},${55 + Math.random() * 40},${25 + Math.random() * 25},${0.06 + Math.random() * 0.12})`;
      ctx.lineWidth = 0.5 + Math.random() * 2.2;
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (Math.random() - 0.5) * 14, w * 0.7, y + (Math.random() - 0.5) * 14, w, y + (Math.random() - 0.5) * 8);
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}
function bench(x, z, wood) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.09, 2.4), wood);
  seat.position.y = 0.44; g.add(seat);
  for (const dz of [-0.9, 0.9]) {
    for (const dx of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), M.metal);
      leg.position.set(dx, 0.2, dz); g.add(leg);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.04), M.metal);
    bar.position.set(0, 0.02, dz); g.add(bar);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, 0, z);
  scene.add(g);
  blob(x, 0.004, z, 1.0, 2.9, 0.5);
  obstacles.push({ x, z: z - 0.7, r: 0.55 }, { x, z: z + 0.7, r: 0.55 }, { x, z, r: 0.55 });
}
function stanchions(cx, cz, radius) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = THREE.MathUtils.degToRad(-65 + i * 26);
    pts.push(new THREE.Vector3(cx + Math.sin(a) * radius, 0, cz + Math.cos(a) * radius));
  }
  const profile = [[0.16, 0], [0.16, 0.025], [0.05, 0.05], [0.022, 0.09], [0.022, 0.86], [0.035, 0.88], [0.035, 0.9], [0.022, 0.92], [0.05, 0.96], [0.03, 1.0], [0, 1.01]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const postGeo = new THREE.LatheGeometry(profile, 24);
  for (const p of pts) {
    const post = new THREE.Mesh(postGeo, M.brass);
    post.position.copy(p); post.castShadow = true; post.receiveShadow = true;
    scene.add(post);
    blob(p.x, 0.004, p.z, 0.5, 0.5, 0.45);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i].clone().setY(0.88), b = pts[i + 1].clone().setY(0.88);
    const mid = a.clone().lerp(b, 0.5).setY(0.62);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.02, 8), M.velvet);
    rope.castShadow = true;
    scene.add(rope);
  }
}

// Ombre de contact douce posée sous les objets
let blobTex;
function blob(x, y, z, w, d, opacity = 0.5) {
  blobTex ??= canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  m.userData.noAO = true;
  scene.add(m);
}

// ───────────────────────── Lumière ─────────────────────────
const sun = new THREE.DirectionalLight(0xfff3e2, 4.6);
sun.position.set(9, 30, 6);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 26, bottom: -26, near: 1, far: 70 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
sun.shadow.mapSize.set(4096, 4096);
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xf2f5ff, 0xc9bfb2, 1.0);
scene.add(hemi);

const spotHeadGeo = new THREE.CylinderGeometry(0.07, 0.085, 0.24, 16);
const spots = [];
function spot(from, to, intensity = 260, angle = 0.42, tier = 'key') {
  const s = new THREE.SpotLight(0xffe2bd, intensity, 22, angle, 0.65, 1.6);
  s.userData.tier = tier; spots.push(s);
  s.position.copy(from); s.target.position.copy(to);
  scene.add(s, s.target);
  const head = new THREE.Mesh(spotHeadGeo, M.metal);
  head.position.copy(from);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
  scene.add(head);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), M.led);
  lens.position.copy(from).addScaledVector(to.clone().sub(from).normalize(), 0.125);
  lens.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().sub(from).normalize());
  scene.add(lens);
  return s;
}

// Mode léger : les spots sont remplacés par des nappes de lumière peintes et deux lumières d'appoint
const pools = new THREE.Group();
scene.add(pools);
let poolTex;
function lightPool(s, z) {
  poolTex ??= canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 40, 0, 64, 64, 70);
    g.addColorStop(0, 'rgba(255,226,189,1)'); g.addColorStop(0.5, 'rgba(255,226,189,0.35)'); g.addColorStop(1, 'rgba(255,226,189,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, BAY_H),
    new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  m.position.set(s * (BAY - 0.045), BAY_H / 2, z); m.rotation.y = s === -1 ? Math.PI / 2 : -Math.PI / 2;
  m.userData.noAO = true;
  pools.add(m);
}
const fills = [-1, 1].map((s) => {
  const d = new THREE.DirectionalLight(0xffe6c8, 0.7);
  d.position.set(-s * 6, 7, 2); d.target.position.set(s * 6, 0, 0);
  scene.add(d, d.target);
  return d;
});

// ───────────────────────── Œuvres ─────────────────────────
const obstacles = [];
const proxies = [];
const stops = []; // points de vue de la visite
const animated = [];

const modelCache = new Map();
function loadModel(name) {
  if (!modelCache.has(name)) modelCache.set(name, new Promise((resolve, reject) => gltfLoader.load(`./models/${name}.glb`, (g) => resolve(g.scene), undefined, reject)));
  return modelCache.get(name).then((scene) => scene.clone());
}
function fit(obj, { height, width }) {
  const b = new THREE.Box3().setFromObject(obj);
  const size = b.getSize(new THREE.Vector3());
  const s = height ? height / size.y : width / Math.max(size.x, size.z);
  obj.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
  const holder = new THREE.Group();
  holder.add(obj);
  holder.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = maxAniso; }
  });
  return holder;
}

function plaque(ex, x, z, rotY, y = 0, lv) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), M.metal);
  post.position.y = 0.46; g.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.02, 24), M.metal);
  foot.position.y = 0.01; g.add(foot);
  const t = canvasTexture(1024, 640, (ctx, w, h) => {
    ctx.fillStyle = '#121418'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d2ab60'; ctx.font = `600 64px ${SANS}`; ctx.fillText(String(ex.year).split('').join(' '), 60, 120);
    ctx.fillStyle = '#f4efe6'; ctx.font = `400 96px ${SERIF}`;
    let y = wrapText(ctx, ex.name, 60, 250, w - 120, 104);
    ctx.fillStyle = '#b9b1a3'; ctx.font = `italic 400 50px ${SERIF}`;
    y = wrapText(ctx, ex.tagline, 60, y + 6, w - 120, 60);
    ctx.fillStyle = '#d2ab60'; ctx.fillRect(60, y + 4, 120, 4);
    ctx.fillStyle = '#e4ddd0'; ctx.font = `400 30px ${SANS}`;
    wrapText(ctx, ex.text, 60, y + 60, w - 120, 40);
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.03, 0.61), M.brass);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5625), new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.016;
  const top = new THREE.Group(); top.add(frame, face);
  top.position.set(0, 1.0, 0.05); top.rotation.x = 0.8;
  g.add(top);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, y, z); g.rotation.y = rotY;
  scene.add(g);
  blob(x, y + 0.004, z, 0.55, 0.55, 0.5);
  obstacles.push({ x, z, r: 0.3, lv });
}

async function placeExhibit(ex) {
  const model = fit(await loadModel(ex.model), { height: ex.height });
  const s = ex.side === 'L' ? -1 : ex.side === 'R' ? 1 : 0;
  const x = s * 9.2, z = ex.z;
  const facing = s === -1 ? Math.PI / 2 : s === 1 ? -Math.PI / 2 : 0;
  const p = ex.plinth;

  // Socle
  let top = p.h, foot;
  if (p.round) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, p.h, 64), M.marble);
    cyl.position.set(x, p.h / 2, z); cyl.castShadow = cyl.receiveShadow = true; scene.add(cyl);
    foot = p.r;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(p.r + 0.03, p.r + 0.03, 0.03, 64), M.cyan);
    ring.position.set(x, 0.015, z); scene.add(ring);
    blob(x, 0.004, z, p.r * 3, p.r * 3, 0.55);
  } else {
    box(p.w, p.h, p.d, M.marble, x, p.h / 2, z, { tile: 1.6 });
    box(p.w + 0.06, 0.03, p.d + 0.06, M.cyan, x, 0.015, z, thin);
    foot = Math.max(p.w, p.d) * 0.62;
    blob(x, 0.004, z, p.w * 1.7, p.d * 1.7, 0.55);
  }
  obstacles.push({ x, z, r: foot + 0.25 });

  model.position.set(x, top, z);
  model.rotation.y = facing + (ex.yaw || 0);
  scene.add(model);
  const parts = [model];
  const bb = new THREE.Box3().setFromObject(model);
  const size = bb.getSize(new THREE.Vector3());
  blob(x, top + 0.003, z, Math.max(size.x, 0.3) * 1.25, Math.max(size.z, 0.3) * 1.25, 0.6);

  // Vitrine
  if (ex.glass) {
    const gh = ex.height + 0.22, gw = p.w - 0.08, gd = p.d - 0.08;
    const g = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), M.glass);
    g.position.set(x, top + gh / 2, z); g.userData.noAO = true; g.renderOrder = 5;
    scene.add(g);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(g.geometry), new THREE.LineBasicMaterial({ color: 0xcfd6dc, transparent: true, opacity: 0.55 }));
    edge.position.copy(g.position); scene.add(edge);
    parts.push(g, edge);
    box(p.w + 0.01, 0.02, p.d + 0.01, M.brass, x, top + 0.01, z, { cast: false });
  }

  // Éclairage d'accent + point de vue
  const center = new THREE.Vector3(x, top + ex.height * 0.5, z);
  let view;
  if (s !== 0) {
    spot(new THREE.Vector3(s * 5.2, H - 0.2, z + 1.2), center, 260, 0.5);
    spot(new THREE.Vector3(s * 5.2, H - 0.2, z - 1.6), new THREE.Vector3(s * 10.3, 3.4, z - 0.5), 170, 0.62, 'wash');
    lightPool(s, z);
    const dist = Math.max(3.4, ex.height * 1.7 + 1.6);
    view = new THREE.Vector3(x - s * dist, EYE, z + 0.35);
    plaque(ex, s * 7.55, z + 1.95, facing);
    bayTitle(ex, s, z);
  } else if (ex.side === 'C') {
    spot(new THREE.Vector3(-5.2, H - 0.2, z + 3), center, 130, 0.3);
    spot(new THREE.Vector3(5.2, H - 0.2, z + 3), center, 130, 0.3);
    view = new THREE.Vector3(0.9, EYE, z + 3.6);
    plaque(ex, 1.75, z + 0.95, 0);
  } else {
    spot(new THREE.Vector3(-5.2, H - 0.2, z + 7), center, 210, 0.42);
    spot(new THREE.Vector3(5.2, H - 0.2, z + 7), center, 210, 0.42);
    view = new THREE.Vector3(0, EYE, z + 8.2);
    plaque(ex, 3.3, z + 4.3, 0);
    stanchions(x, z, 3.75);
    obstacles.push({ x, z, r: 3.9 });
  }

  // Zone cliquable
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(Math.max(size.x, 0.8), size.y + top, Math.max(size.z, 0.8)));
  proxy.position.set(x, (size.y + top) / 2, z); proxy.visible = false; proxy.userData.index = stops.length;
  proxies.push(proxy); scene.add(proxy);
  const stop = { ex, view, target: center, parts, lights: [], box: new THREE.Box3().setFromObject(proxy) };
  stops.push(stop);

  if (ex.vapor) parts.push(addVapor(x, top, z, size));
  if (ex.glow) { const g = addGlow(new THREE.Vector3(x, top + ex.height * 0.56, z + 0.25)); parts.push(g.points); stop.lights.push(g.light); }
}

function bayTitle(ex, s, z) {
  // titre en haut à gauche de l'alcôve, pour ne jamais passer derrière l'objet
  wallText(2.5, 2.0, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(244,239,230,0.95)';
    ctx.font = `400 ${h * 0.4}px ${SERIF}`;
    ctx.fillText(String(ex.year), 0, h * 0.36);
    ctx.fillStyle = 'rgba(244,239,230,0.92)';
    ctx.font = `400 ${h * 0.125}px ${SERIF}`;
    const y = wrapText(ctx, ex.name, 4, h * 0.56, w - 8, h * 0.15);
    ctx.fillStyle = '#c9a35a';
    ctx.font = `600 ${h * 0.058}px ${SANS}`;
    wrapText(ctx, ex.tagline.toUpperCase(), 4, y + h * 0.01, w - 8, h * 0.08);
  }, s * (BAY - 0.05), 4.2, z - s * 1.35, s === -1 ? Math.PI / 2 : -Math.PI / 2);
}

// Vapeur d'azote : petites particules qui débordent du socle (pas de rotation de l'objet)
function softSprite() {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
}
function addVapor(x, top, z, size) {
  const N = 90;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const seeds = Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, t: Math.random(), sp: 0.12 + Math.random() * 0.1, r: 0.2 + Math.random() * 0.25 }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: softSprite(), size: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, opacity: 0.5 }));
  pts.frustumCulled = false;
  scene.add(pts);
  const update = (dt) => {
    for (let i = 0; i < N; i++) {
      const sd = seeds[i];
      sd.t += dt * sd.sp; if (sd.t > 1) { sd.t = 0; sd.a = Math.random() * Math.PI * 2; }
      const t = sd.t;
      // sort au pied de l'appareil, glisse sur le socle puis retombe le long du marbre
      const rad = sd.r + t * 0.95;
      const y = top + 0.12 - Math.max(0, t - 0.55) * 1.5 + Math.sin(t * 9 + sd.a) * 0.015;
      pos[i * 3] = x + Math.cos(sd.a) * rad;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z + Math.sin(sd.a) * rad;
      const f = Math.sin(Math.min(1, t) * Math.PI) * 0.16;
      col[i * 3] = f * 0.9; col[i * 3 + 1] = f * 0.97; col[i * 3 + 2] = f;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  update(0);
  if (!reducedMotion) animated.push(update);
  return pts;
}
function addGlow(p) {
  const light = new THREE.PointLight(0x58e6ff, 7, 9, 1.8);
  light.position.copy(p).add(new THREE.Vector3(0, 0, 0.9));
  scene.add(light);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([p.x, p.y, p.z + 0.35]), 3));
  const mat = new THREE.PointsMaterial({ map: softSprite(), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x39cfe8, opacity: 0.2 });
  const points = new THREE.Points(geo, mat);
  scene.add(points);
  animated.push((_dt, t) => {
    if (light.userData.off) { light.intensity = 0; return; }
    const k = reducedMotion ? 0 : Math.sin(t * 1.3);
    light.intensity = 7 + k * 1.5; mat.opacity = 0.2 + k * 0.05;
  });
  return { points, light };
}

// Poussières dans le rayon de soleil
function addDust() {
  const N = 500;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = -6.5 + Math.random() * 8; pos[i * 3 + 1] = 0.3 + Math.random() * 8.4; pos[i * 3 + 2] = -19 + Math.random() * 37; }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: softSprite(), size: 0.035, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff2d8, opacity: 0.55 }));
  scene.add(pts);
  if (!reducedMotion) animated.push((dt, t) => {
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 1] -= dt * 0.03; pos[i * 3] += Math.sin(t * 0.3 + i) * dt * 0.01;
      if (pos[i * 3 + 1] < 0.2) pos[i * 3 + 1] = 8.8;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

// Rayons de lumière sous la verrière (plans très légers, alignés sur le soleil)
const shafts = new THREE.Group();
function addShafts() {
  const dir = sun.position.clone().normalize();
  const len = (H + 0.4) / dir.y;
  const t = canvasTexture(32, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.08, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0xfff1d6 });
  for (let z = -17; z <= 17; z += 2) {
    const g = new THREE.PlaneGeometry(5.8, len);
    const m = new THREE.Mesh(g, mat);
    // le plan pend de la verrière et suit la direction du soleil
    const topC = new THREE.Vector3(0, H + 0.4, z);
    const botC = topC.clone().addScaledVector(dir, -len);
    m.position.copy(topC).lerp(botC, 0.5);
    const up = topC.clone().sub(botC).normalize();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const zAxis = new THREE.Vector3().crossVectors(xAxis, up).normalize();
    const xFix = new THREE.Vector3().crossVectors(up, zAxis).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xFix, up, zAxis));
    m.userData.noAO = true;
    shafts.add(m);
  }
  shafts.userData.noAO = true;
  scene.add(shafts);
}

// ───────────────────────── Déplacement ─────────────────────────
const state = { yaw: 0, pitch: -0.03, pos: new THREE.Vector3(0, EYE, 19.6), tween: null, jump: 0, zone: null, speed: 3.6 };
function inside(x, z) {
  if (state.zone && (z < state.zone.zmin || z > state.zone.zmax)) return false;
  if (state.level) return state.level.inside(x, z);
  if (!state.zone && world.wingInside?.(x, z)) return true;
  if (z < ZMIN + 0.8 || z > ZMAX - 0.8) return false;
  if (Math.abs(x) <= HALL - 0.55) return true;
  if (Math.abs(x) <= BAY - 0.6) for (const c of BAYS) if (Math.abs(z - c) <= 2.2) return true;
  return false;
}
function tryMove(nx, nz) {
  for (const o of obstacles) {
    if (o.lv !== state.level?.id) continue; // chaque niveau a ses propres obstacles
    const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + 0.32;
    if (d < min && d > 1e-4) { nx = o.x + (dx / d) * min; nz = o.z + (dz / d) * min; }
  }
  if (inside(nx, nz)) { state.pos.x = nx; state.pos.z = nz; }
  else if (inside(nx, state.pos.z)) state.pos.x = nx;
  else if (inside(state.pos.x, nz)) state.pos.z = nz;
}
function lookAngles(from, to) {
  const d = to.clone().sub(from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.2, 1.2) };
}
function travel(pos, target, onDone) {
  // la destination décide du niveau : galerie (aucun) ou l'un des lieux souterrains
  // (les deux sous-sols sont à la même profondeur : on garde celui où l'on est, sinon celui qui contient la destination)
  const under = (world.levels || []).filter((l) => Math.abs(pos.y - (EYE + l.y)) < 1);
  world.setLevel?.(under.find((l) => l === state.level) || under.find((l) => l.inside(pos.x, pos.z)) || under[0] || null);
  const to = { pos: pos.clone(), ...(target ? lookAngles(pos, target) : { yaw: state.yaw, pitch: state.pitch }) };
  if (reducedMotion) { state.pos.copy(to.pos); state.yaw = to.yaw; state.pitch = to.pitch; state.tween = null; onDone?.(); return; }
  const from = { pos: state.pos.clone(), yaw: state.yaw, pitch: state.pitch };
  let dy = to.yaw - from.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const dur = THREE.MathUtils.clamp(from.pos.distanceTo(to.pos) / 5.5, 0.7, 3.2);
  state.tween = { from, to, dy, dur, t: 0, onDone };
}

const keys = new Set();
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', (e) => {
  if (e.target.closest('button, select, input')) { if (e.key === 'Escape') closeInfo(); return; }
  if (MOVE_KEYS.includes(e.code)) { keys.add(e.code); state.tween = null; e.preventDefault(); }
  if (e.key === 'Escape') closeInfo();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let drag = null;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const PICK_RANGE = 10; // mètres
function pick(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  // au-delà de quelques mètres, un clic vise le sol : on ne sélectionne plus une œuvre à l'autre bout de la salle
  const hit = raycaster.intersectObjects(proxies, false).find((h) => h.object.userData.lv === state.level?.id && h.distance < (h.object.userData.reach ?? PICK_RANGE));
  if (hit?.object.userData.action) return { action: hit.object.userData.action };
  if (hit) return { index: hit.object.userData.index };
  const fp = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), EYE - state.pos.y), fp) && fp.distanceTo(state.pos) < 40) return { floor: fp };
  return null;
}
canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch { /* refusé quand la souris est verrouillée par le jeu */ }
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) {
    if (e.pointerType === 'mouse') { const p = pick(e); canvas.style.cursor = p && !p.floor ? 'pointer' : 'grab'; }
    return;
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) { drag.moved = true; state.tween = null; }
  if (drag.moved) {
    const k = 0.0032 * (camera.fov / 62);
    state.yaw -= dx * k; state.pitch = THREE.MathUtils.clamp(state.pitch - dy * k, -1.2, 1.2);
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (world.cameraOverride) { drag = null; return; } // en vol ou en combat, un clic ne déplace pas le visiteur
  if (drag && !drag.moved && performance.now() - drag.t < 500) {
    const p = pick(e);
    if (world.onClick?.(p)) { /* le jeu a pris le clic */ }
    else if (p?.action) world.actions[p.action]?.();
    else if (p?.index !== undefined) focusStop(p.index);
    else if (p?.floor) {
      let { x, z } = p.floor;
      if (state.level) { if (state.level.inside(x, z)) travel(new THREE.Vector3(x, state.pos.y, z), null); drag = null; return; }
      if (!state.zone && world.wingInside?.(x, z)) { travel(new THREE.Vector3(x, EYE, z), null); drag = null; return; }
      x = THREE.MathUtils.clamp(x, -BAY + 0.7, BAY - 0.7); z = THREE.MathUtils.clamp(z, ZMIN + 1, ZMAX - 1);
      if (!inside(x, z)) x = THREE.MathUtils.clamp(x, -HALL + 0.7, HALL - 0.7);
      travel(new THREE.Vector3(x, EYE, z), null);
    }
  }
  drag = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camera.fov = THREE.MathUtils.clamp(camera.fov + Math.sign(e.deltaY) * 3, 28, 72);
  camera.updateProjectionMatrix();
}, { passive: false });

function updateMovement(dt) {
  if (world.cameraOverride?.(dt)) return; // vol en navette, ascenseur : la caméra est pilotée ailleurs
  const tw = state.tween;
  if (tw) {
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    const k = tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - (-2 * tw.t + 2) ** 3 / 2;
    state.pos.lerpVectors(tw.from.pos, tw.to.pos, k);
    state.yaw = tw.from.yaw + tw.dy * k;
    state.pitch = tw.from.pitch + (tw.to.pitch - tw.from.pitch) * k;
    if (tw.t >= 1) { state.tween = null; tw.onDone?.(); }
  } else if (keys.size) {
    const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const st = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    state.yaw += turn * dt * 1.7;
    if (f || st) {
      const sp = state.speed * dt / Math.hypot(f, st);
      const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
      tryMove(state.pos.x + (-sin * f + cos * st) * sp, state.pos.z + (-cos * f - sin * st) * sp);
    }
  }
  camera.position.copy(state.pos);
  camera.position.y += state.jump;
  camera.rotation.set(state.pitch, state.yaw, 0);
}

// ───────────────────────── Interface ─────────────────────────
const $ = (id) => document.getElementById(id);
const info = $('info'), listPanel = $('panel-list'), list = $('exhibit-list');
let current = -1, tourIndex = -1;
const tourTotal = () => stops.length + (world.wingTour?.length || 0);
// étape n de la visite guidée : d'abord la galerie, ensuite les salles thématiques (leur porte s'ouvre toute seule)
function focusTour(n) {
  if (state.zone) return;
  const total = tourTotal(); n = ((n % total) + total) % total;
  if (n < stops.length) focusStop(n); else world.showWingExhibit(n - stops.length);
}
world.setTour = (n) => { tourIndex = n; current = -1; [...list.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-current', 'false')); };
function focusStop(i) {
  if (state.zone) return; // pas de visite pendant une partie
  i = (i + stops.length) % stops.length;
  current = i; tourIndex = i;
  const s = stops[i];
  travel(s.view, s.target, () => world.activate?.(s));
  showInfo(s.ex, true);
  [...list.querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
}
let infoGo = null;
function showInfo(d, canRun, go) {
  $('info-year').textContent = d.year;
  $('info-title').textContent = d.name;
  $('info-tagline').textContent = d.tagline;
  $('info-text').textContent = d.text;
  $('info-run').hidden = !canRun;
  infoGo = go?.fn || null; $('info-go').hidden = !go; if (go) $('info-go').textContent = go.label;
  world.onInfo?.(d);
  $('info-count').textContent = tourIndex >= 0 ? `Visite guidée · ${tourIndex + 1} / ${tourTotal()}` : '';
  info.hidden = false;
}
function closeInfo() { info.hidden = true; }
function buildUI() {
  stops.sort((a, b) => a.ex.year - b.ex.year);
  proxies.forEach((p) => { p.userData.index = stops.findIndex((s) => s.target.x === p.position.x && s.target.z === p.position.z); });
  stops.forEach((s, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.innerHTML = `<span class="y">${s.ex.year}</span><span>${s.ex.name}</span>`;
    b.addEventListener('click', () => focusStop(i));
    li.append(b); list.append(li);
  });
  $('btn-list').addEventListener('click', () => {
    listPanel.hidden = !listPanel.hidden;
    $('btn-list').setAttribute('aria-expanded', String(!listPanel.hidden));
  });
  $('info-close').addEventListener('click', closeInfo);
  $('info-go').addEventListener('click', () => infoGo?.());
  $('info-run').addEventListener('click', () => { if (current >= 0) world.activate?.(stops[current]); });
  $('next').addEventListener('click', () => focusTour(tourIndex + 1));
  $('prev').addEventListener('click', () => focusTour(tourIndex - 1));
  $('tour').addEventListener('click', () => focusTour(tourIndex < 0 ? 0 : tourIndex + 1));
  $('quality').addEventListener('change', (e) => { autoQuality = e.target.value === 'auto'; settle = 0; acc = 0; frames = 0; setQuality(autoQuality ? guessQuality() : e.target.value); });
}

// ───────────────────────── Qualité ─────────────────────────
let composer, gtao, bloom, lens, quality = 'high', autoQuality = true, useComposer = true;
let acc = 0, frames = 0, settle = 0;
function buildComposer() {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, 1, 1);
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  // les éléments transparents ne doivent pas projeter d'occlusion
  const ov = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = () => { ov(); scene.traverse((o) => { if (o.userData.noAO) o.visible = false; }); };
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.6, 3.0);
  composer.addPass(bloom);
  // « objectif » : netteté accentuée, vignette, grain fin et très légère aberration chromatique en bord d'image
  lens = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2(1, 1) }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 px; uniform float time; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec2 ca = d * r2 * 0.004;
        vec3 c = vec3(texture2D(tDiffuse, vUv + ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ca).b);
        vec3 n = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb
               + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
        c = max(c + clamp((c * 4.0 - n) * 0.34, -0.3, 0.3), 0.0);
        c *= 1.0 - r2 * 0.5;
        c += (hash(vUv * 1000.0 + time) - 0.5) * 0.02 * (0.35 + c);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  composer.addPass(lens);
  composer.addPass(new OutputPass());
}
function setQuality(q) {
  quality = q;
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(world.retro ? 0.2 : q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.25) : q === 'low' ? Math.min(dpr, 0.8) : 0.6);
  const lite = q === 'low' || q === 'eco';
  useComposer = !lite;
  gtao.enabled = q === 'high';
  shafts.visible = !lite;
  if (mirror) { mirror.visible = q === 'high'; M.floor.opacity = q === 'high' ? 0.88 : 1; }
  scene.backgroundIntensity = lite ? 1.0 : 1.25;
  // lumières : toutes en haute, une par objet en moyenne, aucune en léger (nappes peintes à la place)
  for (const s of spots) s.visible = q === 'high' || (q === 'medium' && s.userData.tier === 'key');
  pools.visible = q !== 'high';
  for (const f of fills) f.visible = lite;
  if (scene.environment) hemi.intensity = lite ? 1.0 : 0.7;
  scene.environmentIntensity = q === 'eco' ? 0 : 0.6;
  if (q === 'eco') hemi.intensity = 1.4;
  const sm = q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.needsUpdate = true;
  panes.visible = q !== 'eco';
  world.applyNight?.();
  world.applyLevel?.();
  $('quality').value = autoQuality ? 'auto' : (q === 'eco' ? 'low' : q);
  resize();
}
// première estimation d'après la carte graphique, affinée ensuite par la mesure des images par seconde
function guessQuality() {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 'eco';
  if (/intel|mali|adreno|powervr|apple gpu/i.test(gpu) && !/arc/i.test(gpu)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return 'low';
  return 'high';
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  const pr = renderer.getPixelRatio(); lens.uniforms.px.value.set(1 / (w * pr), 1 / (h * pr));
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ───────────────────────── Environnement capturé dans la salle ─────────────────────────
function captureEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(quality === 'high' ? 512 : 256, { type: THREE.HalfFloatType });
  const cube = new THREE.CubeCamera(0.1, 100, cubeRT);
  cube.position.set(0, 2.2, 1.5);
  shafts.visible = false;
  const hadMirror = mirror?.visible; if (mirror) mirror.visible = false;
  renderer.shadowMap.needsUpdate = true;
  cube.update(renderer, scene);
  if (mirror) mirror.visible = hadMirror;
  const env = pmrem.fromCubemap(cubeRT.texture).texture;
  scene.environment = env;
  scene.environmentIntensity = quality === 'eco' ? 0 : 0.6;
  hemi.intensity = quality === 'eco' ? 1.4 : quality === 'low' ? 1.0 : 0.7;
  shafts.visible = quality === 'high' || quality === 'medium';
  cubeRT.dispose(); pmrem.dispose();
}

// ───────────────────────── Démarrage ─────────────────────────
Object.assign(world, {
  THREE, scene, camera, renderer, canvas, state, stops, proxies, obstacles, animated, M, box, blob, fit, loadModel,
  canvasTexture, softSprite, travel, closeInfo, wallText, wrapText, spot, sun, hemi, fills, captureEnvironment, glass, plaque, showInfo, texLoader, actions: {}, reducedMotion, H, HALL, BAY, BAYS, BAY_H, ZMIN, ZMAX, EYE, SERIF, SANS,
});

async function init() {
  buildComposer();
  buildArchitecture();
  addDust();
  addClouds();

  // ciel : 4K sur les machines qui suivent, 2K sinon ; ombres adoucies en qualité haute
  const startQ = params.get('q') || guessQuality();
  if (startQ === 'high') renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (startQ === 'low' || startQ === 'eco') { // machines modestes : matériaux allégés dès le départ
    for (const m of [M.frame, M.floor]) { m.normalMap = null; m.roughnessMap = null; }
    M.frame.roughness = 0.45;
  }
  const sky = texLoader.load(`./textures/${startQ === 'high' || startQ === 'medium' ? 'sky_4k' : 'sky_2k'}.webp`);
  sky.mapping = THREE.EquirectangularReflectionMapping; sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky; world.skyTex = sky;

  const jobs = EXHIBITS.map((ex) => placeExhibit(ex));
  // Accueil : comptoir, robot guide, plantes
  jobs.push(loadModel('comptoir').then((m) => {
    const o = fit(m, { width: 3.4 }); o.position.set(6.2, 0, 14.6); o.rotation.y = -Math.PI / 2; scene.add(o);
    blob(6.2, 0.004, 14.6, 2.6, 4.6, 0.55); obstacles.push({ x: 6.4, z: 13.6, r: 1.1 }, { x: 6.4, z: 15.6, r: 1.1 }, { x: 6.4, z: 14.6, r: 1.1 });
  }));
  jobs.push(loadModel('robot').then((m) => {
    const o = fit(m, { height: 1.3 }); o.position.set(3.4, 0, 16.6); o.rotation.y = -0.35; scene.add(o); world.robot = o;
    blob(3.4, 0.004, 16.6, 0.95, 0.95, 0.6); obstacles.push({ x: 3.4, z: 16.6, r: 0.45 });
    spot(new THREE.Vector3(5.2, H - 0.2, 19), new THREE.Vector3(3.4, 0.8, 16.6), 120, 0.3);
  }));
  jobs.push(loadModel('plante').then((m) => {
    const base = fit(m, { height: 2.1 });
    [[-4.6, 21.1, 1.7], [-7.0, 12.2, 3.1], [7.0, 12.2, 0.6]].forEach(([x, z, r], i) => {
      const o = i === 0 ? base : base.clone();
      o.position.set(x, 0, z); o.rotation.y = r; scene.add(o);
      blob(x, 0.004, z, 1.3, 1.3, 0.6); obstacles.push({ x, z, r: 0.45 });
    });
  }));
  // Éclairage du hall d'accueil
  spot(new THREE.Vector3(5.2, H - 0.2, 13), new THREE.Vector3(8, 4.6, 15.6), 220, 0.75, 'wash');
  spot(new THREE.Vector3(-5.2, H - 0.2, 13), new THREE.Vector3(-8, 3.6, 15.6), 220, 0.7, 'wash');

  jobs.push(initGame(world));
  jobs.push(initDecor(world));
  initWings(world);

  await Promise.all(jobs);
  await new Promise((r) => { if (!manager.isLoading) r(); else manager.onLoad = r; setTimeout(r, 4000); });

  buildUI();
  world.focusTour = focusTour; world.refreshQuality = () => setQuality(quality); world.quality = () => quality;
  initExtras(world);
  initDepths(world);
  initFlight(world);
  initMaquette(world);
  initBattle(world);
  if (params.get('q')) autoQuality = false;
  setQuality(startQ);
  updateMovement(0);
  captureEnvironment();
  renderer.shadowMap.needsUpdate = true;

  // point de vue imposé par l'URL (utile pour les captures) : ?view=x,z,yaw,pitch
  if (params.get('view')) {
    const [x, z, yaw = 0, pitch = 0] = params.get('view').split(',').map(Number);
    state.pos.set(x, EYE, z); state.yaw = yaw; state.pitch = pitch;
  }
  if (params.get('stop')) focusStop(Number(params.get('stop')));

  loaderText.textContent = 'Bienvenue.';
  if (arriving) {
    // sortie du tunnel : éclair blanc qui se dissipe et champ de vision qui se resserre
    const flash = document.createElement('div'); flash.id = 'arrival-flash'; document.body.append(flash);
    camera.fov = 104; camera.updateProjectionMatrix();
    let k = 0;
    const settle = (dt) => { k = Math.min(1, k + dt / 1.8); camera.fov = 104 - 42 * (1 - (1 - k) ** 3); camera.updateProjectionMatrix(); if (k >= 1) animated.splice(animated.indexOf(settle), 1); };
    animated.push(settle);
    requestAnimationFrame(() => requestAnimationFrame(() => { flash.style.opacity = '0'; }));
    setTimeout(() => { flash.remove(); arrivalWarp.stop(); }, 1800);
    $('loader').remove();
  } else {
    $('loader').classList.add('done');
    setTimeout(() => $('loader').remove(), 1200);
  }
  window.__museum = { scene, camera, renderer, state, stops, focusStop, focusTour, setQuality, world };
  world.mascot = initMuseumMascot({ world, state, stops, focusTour, setQuality, params }); // Disquette, la mascotte
  renderer.setAnimationLoop(frame);
}

// boucle de rendu + réglage automatique de la qualité
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  updateMovement(dt);
  for (const a of animated) a(dt, t);
  if (!reducedMotion) lens.uniforms.time.value = t % 10;
  if (useComposer) composer.render(dt); else renderer.render(scene, camera);
  world.afterRender?.();

  if (autoQuality && document.visibilityState === 'visible') {
    settle += dt;
    if (settle > 2.5) { acc += dt; frames++; }
    if (acc >= 1.5) {
      const fps = frames / acc;
      const down = { high: 'medium', medium: 'low', low: 'eco' }[quality];
      if (fps < 28 && down) { setQuality(down); settle = 0; }
      else autoQuality = false, $('quality').value = 'auto';
      acc = 0; frames = 0;
    }
  }
}

init().catch((err) => {
  console.error(err);
  loaderText.textContent = "Le musée n'a pas pu s'ouvrir sur cet appareil (WebGL indisponible ou fichiers manquants).";
});
