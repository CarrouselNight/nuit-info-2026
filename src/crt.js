// Filtre « vieil écran » : visible seulement aux commandes du vaisseau. Actif par défaut, mémorisé, désactivable.
import './crt.css';

const KEY = 'mrh-ecran';
let api = null;
export function initCrt() {
  if (api) return api;
  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch { /* stockage indisponible : filtre actif */ }
  const el = document.createElement('div'); el.className = 'crt'; el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  const apply = () => document.documentElement.classList.toggle('crt-on', on);
  apply();
  api = { isOn: () => on, set(v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* sans importance */ } apply(); } };
  return api;
}
