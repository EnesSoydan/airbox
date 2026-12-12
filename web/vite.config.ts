/// <reference types="vitest/config" />
import { cpSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { DIR_RE, FILE_RE } from './src/recognize/collect';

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

      // Faz 6 veri toplama: her örnek ayrı dosya, samples/air/collect/<gün>/<oturum>/ (git'e girmez).
      const airDir = resolve(samplesDir, 'air');
      const readBody = (req: import('node:http').IncomingMessage) =>
        new Promise<string>((ok) => {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => ok(body));
        });
      server.middlewares.use('/__collect', async (req, res) => {
        // GET /__collect/stats: gün gün harf ve kelime örneği sayısı
        if (req.method === 'GET' && req.url === '/stats') {
          const days: Record<string, { letter: number; word: number }> = {};
          const root = resolve(airDir, 'collect');
          if (existsSync(root))
            for (const day of readdirSync(root))
              for (const sess of readdirSync(resolve(root, day))) {
                const mode = sess.endsWith('-letter') ? 'letter' : 'word';
                const n = readdirSync(resolve(root, day, sess)).filter((f) => f.endsWith('.json')).length;
                (days[day] ??= { letter: 0, word: 0 })[mode] += n;
              }
          res.setHeader('content-type', 'application/json');
          return res.end(JSON.stringify(days));
        }
        if (req.method !== 'POST' || (req.url !== '/' && req.url !== '/delete')) {
          res.statusCode = 405;
          return res.end();
        }
        const b = JSON.parse(await readBody(req)) as { dir: string; file: string; sample?: unknown };
        if (!DIR_RE.test(b.dir) || !FILE_RE.test(b.file)) {
          res.statusCode = 400;
          return res.end('geçersiz yol');
        }
        const dir = resolve(airDir, b.dir);
        if (req.url === '/delete') {
          // rmSync({ force: true }) Node 24 / Windows'ta Türkçe harfli adı sessizce silmiyor; unlinkSync siliyor.
          const f = resolve(dir, b.file);
          if (existsSync(f)) unlinkSync(f);
          return res.end('silindi');
        }
        mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, b.file), JSON.stringify(b.sample));
        res.end(`samples/air/${b.dir}/${b.file}`);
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
