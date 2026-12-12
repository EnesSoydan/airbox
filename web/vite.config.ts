/// <reference types="vitest/config" />
import { cpSync, createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const samplesDir = resolve(__dirname, '..', 'samples');
const fixturesDir = resolve(__dirname, 'tests', 'fixtures');

/**
 * Yalnızca geliştirme sunucusu için yardımcılar:
 * - MediaPipe wasm dosyalarını public/mediapipe/wasm altına kopyalar.
 * - GET /samples/<dosya>: git'e girmeyen test videolarını sunar.
 * - POST /__fixture?name=<dosya>.json: el kaydını tests/fixtures altına yazar.
 */
function airboxDev(): Plugin {
  return {
    name: 'airbox-dev',
    buildStart() {
      const dst = resolve(__dirname, 'public', 'mediapipe', 'wasm');
      if (!existsSync(dst)) {
        cpSync(resolve(__dirname, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm'), dst, { recursive: true });
      }
    },
    configureServer(server) {
      server.middlewares.use('/samples/', (req, res, next) => {
        // basename: "../" ile klasör dışına çıkılmasın.
        const file = resolve(samplesDir, basename(decodeURIComponent((req.url ?? '').split('?')[0])));
        if (!existsSync(file)) return next();
        // Range desteği şart: tarayıcı videoda ileri atlamak (seek) için parça parça ister.
        const size = statSync(file).size;
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Accept-Ranges', 'bytes');
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
        if (!m) {
          res.setHeader('Content-Length', size);
          return createReadStream(file).pipe(res);
        }
        const start = m[1] ? Number(m[1]) : size - Number(m[2]);
        const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', end - start + 1);
        createReadStream(file, { start, end }).pipe(res);
      });

      server.middlewares.use('/__fixture', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        if (!/^[\w.-]+\.json$/.test(name)) {
          res.statusCode = 400;
          return res.end('geçersiz ad');
        }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          mkdirSync(fixturesDir, { recursive: true });
          writeFileSync(resolve(fixturesDir, name), body);
          res.end(`tests/fixtures/${name}`);
        });
      });

      // Faz 5 ölçümü: özet docs/olcumler/ altına (git'e girer), çizgiler samples/air/ altına (girmez, Faz 6 verisi).
      server.middlewares.use('/__measure', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          type Body = {
            name: string;
            markdown: string;
            trials: { expected: string; candidates: string[]; skipped?: boolean; strokes: unknown[] }[];
          };
          const b = JSON.parse(body) as Body;
          if (!/^[\w.-]+$/.test(b.name)) {
            res.statusCode = 400;
            return res.end('geçersiz ad');
          }
          const docs = resolve(__dirname, '..', 'docs', 'olcumler');
          const air = resolve(__dirname, '..', 'samples', 'air', b.name);
          mkdirSync(docs, { recursive: true });
          mkdirSync(air, { recursive: true });
          writeFileSync(resolve(docs, `${b.name}.md`), b.markdown);
          const light = b.trials.map(({ strokes: _s, ...t }) => t);
          writeFileSync(resolve(docs, `${b.name}.json`), JSON.stringify(light, null, 2));
          b.trials.forEach((t, i) => {
            if (t.skipped) return;
            const sample = { lang: 'tr', expected: t.expected, strokes: t.strokes };
            writeFileSync(resolve(air, `${String(i + 1).padStart(2, '0')}-${t.expected}.json`), JSON.stringify(sample));
          });
          res.end(`docs/olcumler/${b.name}.md, samples/air/${b.name}/`);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [airboxDev()],
  server: {
    // Faz 5: tanıma servisi (server/app.py). Aynı kökten gittiği için CORS gerekmez.
    proxy: { '/recognize': 'http://127.0.0.1:8000' },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        fps: resolve(__dirname, 'fps.html'),
        draw: resolve(__dirname, 'draw.html'),
        hands: resolve(__dirname, 'hands.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
