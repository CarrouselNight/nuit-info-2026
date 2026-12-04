// Les « plus » du musée : la voix de Néo, le retour en 2006, la carte postale, les souvenirs qui s'effacent,
// le retour en 2026 par la machine, et le pilotage de la visite par une IA (via le serveur MCP du musée).
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};

export function initExtras(w) {
  const { state, stops, animated, renderer } = w;
  const total = stops.length + (w.wingTour?.length || 0);

  // petit synthé 8 bits pour les effets (aucun fichier son)
  let ac = null;
  function beep(freqs, d = 0.09, type = 'square', v = 0.05) {
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { return; }
    freqs.forEach((f, i) => { const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + i * d; o.type = type; o.frequency.value = f; a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); });
  }

  // ───────────── 1. La voix de Néo (synthèse vocale du navigateur, sans clé ni serveur) ─────────────
  const synth = window.speechSynthesis;
  let voiceOn = store.get('mrh-voice', false);
  function speak(text) {
    if (!voiceOn || !synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 1.03;
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith('fr'));
    if (v) u.voice = v;
    synth.speak(u);
  }
  const bVoice = $('btn-voice');
  if (!synth) bVoice.hidden = true;
  const showVoice = () => { bVoice.setAttribute('aria-pressed', String(voiceOn)); bVoice.textContent = voiceOn ? 'Voix : oui' : 'Voix : non'; };
  bVoice.addEventListener('click', () => {
    voiceOn = !voiceOn; store.set('mrh-voice', voiceOn); showVoice();
    if (voiceOn) speak('Bonjour, je suis Néo. Je vous raconte la visite.'); else synth.cancel();
  });
  showVoice();
  w.onSay = (_who, text) => speak(text);

  // ───────────── 2. Retour en 2006 : le musée en basse définition ─────────────
  let retro = false;
  function setRetro(on) {
    if (retro === on) return;
    retro = on; w.retro = on;
    document.body.classList.toggle('retro', on);
    w.refreshQuality();
    $('btn-retro').textContent = on ? 'Revenir en 2046' : 'Remonter en 2006';
    beep(on ? [660, 523, 392, 262] : [262, 392, 523, 660, 784]);
    w.say?.(on ? 'Année 2006' : 'Année 2046', on ? 'Bienvenue en 2006 : 320 pixels de large et beaucoup d\'imagination. Tout ce musée reste à inventer.' : 'Retour en 2046, en haute définition.');
  }
  w.setRetro = setRetro;
  $('btn-retro').addEventListener('click', () => setRetro(!retro));
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
  let typed = [];
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select')) return;
    typed.push(e.code); typed = typed.slice(-10);
    if (typed.length === 10 && KONAMI.every((k, i) => typed[i] === k)) setRetro(!retro);
    if (typed.slice(-4).map((c) => c.replace(/Digit|Numpad/, '')).join('') === '2006') setRetro(true);
  });

  // ───────────── 3. Carte postale de 2046 ─────────────
  let wantPhoto = false;
  $('btn-photo').addEventListener('click', () => { wantPhoto = true; });
  w.takePhoto = () => { wantPhoto = true; };
  w.afterRender = () => {
    if (!wantPhoto) return; wantPhoto = false;
    const src = renderer.domElement, W = 1600, H = Math.round(W * src.height / src.width), pad = 46, foot = 150;
    const c = document.createElement('canvas'); c.width = W + pad * 2; c.height = H + pad + foot;
    const x = c.getContext('2d');
    x.fillStyle = '#f6f1e7'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = !retro;
    x.drawImage(src, pad, pad, W, H);
    x.strokeStyle = '#c9a35a'; x.lineWidth = 3; x.strokeRect(pad - 8, pad - 8, W + 16, H + 16);
    x.fillStyle = '#1c1a15'; x.font = 'italic 400 62px Georgia, serif'; x.fillText(retro ? 'J\'ai visité 2006' : 'J\'ai visité 2046', pad, H + pad + 82);
    x.fillStyle = '#7a6a45'; x.font = '600 24px "Segoe UI", Arial, sans-serif';
    x.fillText('MUSÉE DES RÉUSSITES DE L\'HUMANITÉ  ·  LA NUIT DE L\'INFO 2026', pad, H + pad + 122);
    x.textAlign = 'right'; x.fillText(new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), c.width - pad, H + pad + 122);
    c.toBlob((blob) => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'carte-postale-2046.png';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
    beep([1200, 900], 0.05, 'square', 0.04);
    w.say?.('Carte postale', 'Photo prise : la carte postale est dans vos téléchargements.');
  };

  // ───────────── 4. Les souvenirs s'effacent ─────────────
  // Une œuvre pas encore vue n'est qu'un hologramme qui grésille. S'en approcher la « sauve » : elle retrouve sa matière.
  const seen = new Set(store.get('mrh-seen', []));
  const holo = new THREE.MeshBasicMaterial({ color: 0x35dcff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  const items = [];
  let suspended = false;
  function ghost(it, on) {
    it.model.traverse((o) => {
      if (!o.isMesh) return;
      if (on) { o.userData.real ??= o.material; o.material = holo; o.userData.noAO = true; }
      else if (o.userData.real) { o.material = o.userData.real; o.userData.noAO = false; }
    });
    it.ghost = on; renderer.shadowMap.needsUpdate = true;
  }
  function refresh() {
    const n = Math.min(seen.size, total);
    $('mem-count').textContent = `Souvenirs sauvés : ${n} / ${total}`;
    $('mem-count').classList.toggle('full', n >= total);
  }
  function save(it, quiet) {
    if (seen.has(it.id)) return;
    seen.add(it.id); store.set('mrh-seen', [...seen]);
    if (it.ghost) ghost(it, false);
    refresh();
    if (!quiet) { w.onMemory?.(Math.min(seen.size, total), total); beep([784, 1047, 1319], 0.07, 'triangle', 0.05); $('mem-count').classList.remove('pulse'); requestAnimationFrame(() => $('mem-count').classList.add('pulse')); }
    if (seen.size >= total) w.say?.('Néo, robot guide', 'Tous les souvenirs sont sauvés. Entrez dans la machine à remonter le temps pour rentrer en 2026.');
  }
  w.memory = {
    register(id, model, pos) { const it = { id, model, pos, ghost: false }; items.push(it); if (!seen.has(id) && !suspended) ghost(it, true); },
    save(id) { const it = items.find((x) => x.id === id); if (it) save(it); },
    has: (id) => seen.has(id),
    // pendant le casse-musée, tout redevient solide pour que les cibles soient bien visibles
    suspend(on) { suspended = on; for (const it of items) if (!seen.has(it.id)) ghost(it, !on); },
  };
  for (const s of stops) w.memory.register(s.ex.model, s.parts[0], s.target);
  refresh();
  $('btn-forget').addEventListener('click', () => {
    seen.clear(); store.set('mrh-seen', []);
    for (const it of items) if (!suspended) ghost(it, true);
    refresh(); w.say?.('Néo, robot guide', 'Tout est oublié. Les œuvres redeviennent des hologrammes : à vous de les sauver.');
  });
  let tick = 0;
  animated.push((dt, t) => {
    holo.opacity = w.reducedMotion ? 0.3 : 0.24 + Math.sin(t * 9) * 0.05 + (Math.sin(t * 47) > 0.92 ? 0.22 : 0);
    tick += dt; if (tick < 0.25 || suspended || state.zone || state.level || w.cameraOverride) return; tick = 0;
    for (const it of items) if (it.ghost && Math.hypot(state.pos.x - it.pos.x, state.pos.z - it.pos.z) < 4.8) save(it);
  });
  if (seen.size < total) setTimeout(() => { if (!state.zone) w.say?.('Néo, robot guide', 'Nos souvenirs de 2046 s\'effacent : les œuvres ne sont plus que des hologrammes. Approchez-vous de chacune pour la sauver.'); }, 3500);

  // ───────────── 5. La boucle se referme : la machine nous ramène en 2026 ─────────────
  const bHome = $('info-home');
  w.onInfo = (d) => { bHome.hidden = d.id !== 'machine'; speak(`${d.name}, ${d.year}. ${d.text}`); };
  bHome.addEventListener('click', () => {
    beep([523, 659, 784, 1047, 1319], 0.08, 'triangle', 0.06);
    const flash = document.createElement('div'); flash.id = 'arrival-flash'; flash.style.opacity = '0'; flash.style.transition = 'opacity .8s ease-in';
    document.body.append(flash); requestAnimationFrame(() => { flash.style.opacity = '1'; });
    setTimeout(() => { location.href = './index.html?retour=1#retour'; }, w.reducedMotion ? 0 : 900);
  });

  // ───────────── 6. Pilotage par une IA ─────────────
  // Le serveur du musée (npm start) expose un serveur MCP. Une IA qui connaît le code affiché ici peut diriger cette visite.
  let es = null;
  const bPilot = $('btn-pilot');
  const indexOf = (id) => {
    const i = stops.findIndex((s) => s.ex.model === id || s.ex.id === id); if (i >= 0) return i;
    const j = (w.wingTour || []).findIndex((x) => x.wg.exhibits[x.k].model === id); return j >= 0 ? stops.length + j : -1;
  };
  function run(cmd) {
    if (state.zone && cmd.action !== 'message') return; // on ne coupe pas une partie en cours
    switch (cmd.action) {
      case 'oeuvre': { const n = indexOf(cmd.id); if (n >= 0) w.focusTour(n); break; }
      case 'salle': if (cmd.salle === 'galerie') w.focusTour(0); else w.openRoom?.(cmd.salle); break;
      case 'ambiance': if (cmd.ambiance === '2006') setRetro(true); else { setRetro(false); if (cmd.ambiance !== '2046') w.setNight?.(cmd.ambiance === 'nuit'); } break;
      case 'photo': wantPhoto = true; break;
      case 'casse_musee': w.game?.start(); break;
      case 'message': w.say?.('Assistant IA', String(cmd.texte || '').slice(0, 240)); break;
      default: break;
    }
  }
  // Disquette (agent IA) a besoin du même canal : elle l'ouvre discrètement, avec son propre code
  let agentCode = null, agentEs = null;
  w.pilot = { async ensure() {
    if (agentEs && agentEs.readyState === 1) return agentCode;
    try { const r = await fetch('./api/visite/ping'); if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error(); } catch { return null; }
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    agentCode = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => abc[b % abc.length]).join('');
    agentEs?.close(); agentEs = new EventSource(`./api/visite/events?code=${agentCode}`);
    agentEs.onmessage = (e) => { try { run(JSON.parse(e.data)); } catch { /* message illisible : ignoré */ } };
    return new Promise((ok) => { const t = setTimeout(() => ok(null), 5000); agentEs.onopen = () => { clearTimeout(t); ok(agentCode); }; });
  } };
  bPilot.addEventListener('click', async () => {
    if (es) { es.close(); es = null; bPilot.setAttribute('aria-pressed', 'false'); bPilot.textContent = 'Pilotage IA'; return; }
    try { const r = await fetch('./api/visite/ping'); if (!r.ok) throw new Error(); }
    catch { return w.say?.('Pilotage IA', 'Indisponible ici : il faut lancer le serveur du musée (npm run build, puis npm start).'); }
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => abc[b % abc.length]).join('');
    es = new EventSource(`./api/visite/events?code=${code}`);
    es.onmessage = (e) => { try { run(JSON.parse(e.data)); } catch { /* message illisible : ignoré */ } };
    bPilot.setAttribute('aria-pressed', 'true'); bPilot.textContent = `Code IA : ${code}`;
    w.say?.('Pilotage IA', `Cette visite peut être dirigée par une IA branchée sur le serveur MCP du musée. Donnez-lui ce code : ${code}.`);
  });
}
