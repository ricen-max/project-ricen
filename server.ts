import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyRobloxUsernameAndGroup } from './lib/robloxCheck.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '16kb' }));

  app.all('/api/roblox/check', async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method tidak diizinkan.' });
      return;
    }

    const username =
      req.method === 'GET'
        ? typeof req.query.username === 'string'
          ? req.query.username
          : undefined
        : (req.body as { username?: unknown } | undefined)?.username;

    const result = await verifyRobloxUsernameAndGroup(username);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Ricen Pedia server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
