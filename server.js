// Petit serveur du musée, sans dépendance : sert le site construit (dist/) et le classement du Dédale.
//   npm run build && npm start        (port 3000 par défaut, ou variable PORT)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = resolve('dist');
const DATA = resolve('data/scores.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.ico': 'image/x-icon' };

let scores = [];
try { if (existsSync(DATA)) scores = JSON.parse(readFileSync(DATA, 'utf8')); } catch { scores = []; }

// On ne garde que des valeurs propres : pseudo court sans balises, nombres bornés.
const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
function clean(e) {
  const pseudo = String(e.pseudo ?? '').replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, 16);
  if (!pseudo) return null;
  return { id: String(e.id ?? '').replace(/[^0-9-]/g, '').slice(0, 32), pseudo, mode: e.mode === 'robots' ? 'robots' : 'solo',
    score: int(e.score, 1e6), doors: int(e.doors, 1e5), level: int(e.level, 999), walls: int(e.walls, 1e5), shots: int(e.shots, 1e6), date: new Date().toISOString() };
}
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/scores') {
    if (req.method === 'GET') return json(res, 200, scores);
    if (req.method === 'POST') {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 2000) return json(res, 413, { error: 'trop long' }); }
      let entry; try { entry = clean(JSON.parse(body)); } catch { entry = null; }
      if (!entry) return json(res, 400, { error: 'score invalide' });
      scores.push(entry); scores.sort((a, b) => b.score - a.score); scores = scores.slice(0, 200);
      await mkdir(resolve('data'), { recursive: true }); await writeFile(DATA, JSON.stringify(scores));
      return json(res, 200, scores);
    }
    return json(res, 405, { error: 'méthode non autorisée' });
  }
  // fichiers statiques, sans jamais sortir de dist/
  let rel = normalize(decodeURIComponent(url.pathname));
  while (rel.startsWith('/') || rel.startsWith(sep)) rel = rel.slice(1);
  let file = join(ROOT, rel || 'index.html');
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  if (!extname(file)) file = join(file, 'index.html');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': /\.(glb|webp|hdr|jpg|png)$/.test(file) ? 'public, max-age=86400' : 'no-cache' });
    res.end(data);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Page introuvable'); }
}).listen(PORT, () => console.log(`Musée en ligne sur http://localhost:${PORT}`));
