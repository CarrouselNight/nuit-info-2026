// Disquette dans le musée 3D : elle réagit à l'état réel de la visite.
//   arrivée · souvenir sauvé (réussite) · visiteur bloqué contre un obstacle (blocage) · affichage qui rame · 30 s sans activité
// Elle sert aussi de guide pour un parcours préparé par le copilote (musee.html?parcours=a,b,c).
import { initMascotte } from './mascotte.js';

export function initMuseumMascot({ world, state, stops, focusTour, setQuality, params }) {
  const m = initMascotte({ page: 'musee' });
  const $ = (id) => document.getElementById(id);
  const all = () => [
    ...stops.map((s, i) => ({ id: s.ex.model, name: s.ex.name, n: i, x: s.target.x, z: s.target.z })),
    ...(world.wingTour || []).map((t, k) => ({ id: t.wg.exhibits[t.k].model, name: t.wg.exhibits[t.k].name, n: stops.length + k, x: t.wg.cx, z: t.wg.cz })),
  ];
  const missing = () => all().filter((o) => !world.memory?.has(o.id));
  const nearest = () => missing().sort((a, b) => Math.hypot(a.x - state.pos.x, a.z - state.pos.z) - Math.hypot(b.x - state.pos.x, b.z - state.pos.z))[0];
  const busy = () => !!(state.zone || world.cameraOverride);
  setInterval(() => m.hide(busy()), 400); // pendant un jeu, un vol ou un combat, elle s'efface

  const goNearest = { label: 'M\'emmener à la plus proche', primary: true, run: () => { const o = nearest(); if (o) focusTour(o.n); } };
  const tour = { label: 'Visite guidée', run: () => $('tour').click() };
  const openList = { label: 'Liste des œuvres', run: () => { if ($('btn-list').getAttribute('aria-expanded') !== 'true') $('btn-list').click(); } };

  // ── parcours préparé par le copilote : Disquette guide d'étape en étape
  const path = (params.get('parcours') || '').split(',').map((id) => all().find((o) => o.id === id)).filter(Boolean).slice(0, 6);
  function step(i) {
    const o = path[i]; focusTour(o.n);
    m.say(`Parcours du Conservateur · étape ${i + 1} sur ${path.length} : « ${o.name} ».`, { force: true, sticky: true, mood: 'happy', actions: [
      i < path.length - 1 ? { label: 'Étape suivante', primary: true, run: () => step(i + 1) } : { label: 'Terminer le parcours', primary: true, run: () => m.say('Parcours terminé. Les œuvres vues sont sauvegardées ; le reste du musée vous attend.', { force: true, mood: 'happy', actions: [tour] }) },
      { label: 'Quitter le parcours', run: () => {} },
    ] });
  }
  const one = all().find((o) => o.id === params.get('oeuvre'));

  // 1. arrivée
  setTimeout(() => {
    if (path.length) return step(0);
    if (one) { focusTour(one.n); return m.say(`Vous voici devant « ${one.name} ». Sa fiche est ouverte à gauche.`, { force: true, mood: 'happy' }); }
    m.say('Bienvenue en 2046. Cliquez sur le sol pour avancer, glissez pour regarder. Chaque œuvre approchée est sauvegardée dans ma mémoire.', { prio: 2, once: 'musee', actions: [tour, openList] });
  }, 2200);

  // 2. réussite : un souvenir vient d'être sauvé
  world.onMemory = (count, total) => {
    const left = total - count;
    if (count === 1) m.say('Premier souvenir sauvegardé ! Il suffit d\'approcher une œuvre à moins de cinq mètres.', { prio: 2, mood: 'happy', once: 'premier-souvenir' });
    else if (left === 0) m.say(`Sauvegarde complète : ${total} souvenirs sur ${total}. La machine du fond de la galerie vous ramène en 2026.`, { prio: 3, mood: 'happy' });
    else if (count % 5 === 0) m.say(`${count} souvenirs sauvegardés sur ${total}. Encore ${left}.`, { prio: 2, mood: 'happy', actions: [goNearest] });
    else m.say(`Souvenir sauvegardé (${count} sur ${total}).`, { prio: 1, mood: 'happy' });
  };

  // 3. blocage : on appuie sur une touche de déplacement mais on n'avance plus
  const held = new Set(), MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  addEventListener('keydown', (e) => { if (MOVE.includes(e.code)) held.add(e.code); });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  let px = state.pos.x, pz = state.pos.z, stuck = 0, lastStuck = -1e9;
  setInterval(() => {
    const moved = Math.hypot(state.pos.x - px, state.pos.z - pz); px = state.pos.x; pz = state.pos.z;
    stuck = held.size && !busy() && moved < 0.03 ? stuck + 0.5 : 0;
    if (stuck >= 1.5 && performance.now() - lastStuck > 20000) {
      lastStuck = performance.now(); stuck = 0;
      m.say('Vous butez contre un mur, une vitrine ou une porte fermée. Les portes des salles s\'ouvrent avec le bouton lumineux posé à côté. Sinon, je vous y dépose.', { prio: 3, mood: 'worry', actions: [goNearest, openList] });
    }
  }, 500);

  // 4. aide utile : si l'affichage rame, proposer d'alléger les graphismes en un clic
  let frames = 0, slow = 0, told = false;
  const count = () => { frames++; requestAnimationFrame(count); }; requestAnimationFrame(count);
  setInterval(() => {
    const fps = frames / 4; frames = 0;
    if (document.hidden || told || busy()) { slow = 0; return; }
    const q = world.quality?.();
    slow = fps < 20 && q !== 'low' && q !== 'eco' ? slow + 1 : 0;
    if (slow >= 2) { told = true; m.say(`L'affichage rame (environ ${Math.round(fps)} images par seconde). Je peux alléger les graphismes : le musée reste le même, en plus fluide.`, { prio: 3, mood: 'worry', actions: [{ label: 'Passer en qualité basse', primary: true, run: () => { setQuality('low'); $('quality').value = 'low'; } }] }); }
  }, 4000);

  // 5. inactivité
  m.setIdle(() => {
    if (busy()) return null;
    const o = nearest(), left = missing().length;
    return o ? { text: `Un doute sur la suite ? Il reste ${left} souvenir${left > 1 ? 's' : ''} à sauver. Le plus proche : « ${o.name} ».`, actions: [goNearest, tour] }
      : { text: 'Tout est sauvegardé. La machine à remonter le temps, au fond de la galerie, vous ramène en 2026.', actions: [{ label: 'Aller à la machine', primary: true, run: () => focusTour(stops.length - 1) }] };
  });
  // ── Disquette, agent IA : le petit modèle local du serveur choisit un outil du serveur MCP du musée, et le musée obéit
  const NOMS = { montrer_oeuvre: 'montrer_oeuvre', detail_oeuvre: 'detail_oeuvre', ouvrir_salle: 'ouvrir_salle', changer_ambiance: 'changer_ambiance', prendre_photo: 'prendre_photo', lancer_casse_musee: 'lancer_casse_musee', lister_oeuvres: 'lister_oeuvres' };
  async function callAgent(body) {
    const code = await world.pilot?.ensure();
    if (!code) return { text: 'Mon cerveau d\'agent tourne sur le serveur du musée, et il ne répond pas ici. Je garde mes conseils habituels.', mood: 'worry' };
    let r = null;
    try { const res = await fetch('./api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, code }), signal: AbortSignal.timeout(80000) }); if (res.ok) r = await res.json(); } catch { r = null; }
    if (!r?.phrase) return { text: 'Le serveur n\'a pas répondu à temps. Réessayez, ou utilisez les boutons du musée.', mood: 'worry' };
    const args = Object.entries(r.arguments || {}).map(([k, v]) => `${k}=${v}`).join(', ');
    const how = r.mode === 'ia' ? `choisi par le modèle local ${r.modele} en ${(r.duree_ms / 1000).toFixed(1)} s${r.raison ? ` (${r.raison})` : ''}` : `choisi sans IA (${r.raison})`;
    return { text: r.phrase, mood: r.erreur ? 'worry' : 'happy',
      note: NOMS[r.outil] ? `Outil MCP : ${r.outil}(${args}) · ${how}` : `Aucun outil MCP appelé · ${how}`,
      actions: r.confirmer ? [{ label: 'Oui, lancer le casse-musée', primary: true, run: async () => m.answer(await callAgent({ confirmer: 'lancer_casse_musee' })) }, { label: 'Non, je visite', run: () => {} }] : [] };
  }
  m.setAgent((text) => callAgent({ message: text }), { placeholder: 'emmène-moi voir la batterie', hint: 'Exemples : « emmène-moi voir la batterie », « mets la nuit », « prends une photo », « c\'est quoi le vaccin ARN ? », « on joue ? ». Je passe par le serveur MCP du musée.' });

  // aide à la demande
  m.setHelp(() => ({ text: 'Clic sur le sol : avancer. Glisser : regarder. Z Q S D ou flèches : marcher. Espace : sauter. Le bouton « Œuvres » ouvre une liste utilisable au clavier. Les portes des salles ont un bouton lumineux.', actions: [goNearest, tour, openList] }));
  return m;
}
