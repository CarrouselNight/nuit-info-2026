import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';

// Outil de développement : la page tools/thumbs.html rend chaque modèle 3D en image
// et l'envoie ici pour l'enregistrer dans public/thumbs/. Inactif dans le site construit.
const saveThumbs = {
  name: 'save-thumbs',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__thumb', (req, res) => {
      const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
      if (req.method !== 'POST' || !/^[a-z0-9_-]+$/i.test(name)) { res.statusCode = 400; return res.end('bad request'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        mkdirSync('public/thumbs', { recursive: true });
        writeFileSync(`public/thumbs/${name}.webp`, Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  base: './',
  plugins: [saveThumbs],
  // en développement, /api et /mcp sont relayés vers le serveur du musée s'il tourne (npm start)
  server: { proxy: { '/api': 'http://localhost:3000', '/mcp': 'http://localhost:3000' } },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        musee: resolve(__dirname, 'musee.html'),
        dedale: resolve(__dirname, 'dedale.html'),
        copilote: resolve(__dirname, 'copilote.html'),
      },
    },
  },
});
