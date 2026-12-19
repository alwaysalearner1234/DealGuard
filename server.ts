import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  handleArenaDownload,
  handleArenaSave,
  handleArenaStatus,
  handleArenaValidate,
  handleGetEmails,
  handleTriageBatch,
  handleTriageSingle,
} from './src/server/apiHandlers.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/emails', (req: Request, res: Response) => handleGetEmails(req, res));
  app.post('/api/triage/single', (req: Request, res: Response) => handleTriageSingle(req, res));
  app.post('/api/triage/batch', (req: Request, res: Response) => handleTriageBatch(req, res));
  app.post('/api/arena/save', (req: Request, res: Response) => handleArenaSave(req, res));
  app.get('/api/arena/status', (req: Request, res: Response) => handleArenaStatus(req, res));
  app.get('/api/arena/download', (req: Request, res: Response) => handleArenaDownload(req, res));
  app.post('/api/arena/validate', (req: Request, res: Response) => handleArenaValidate(req, res));

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DealGuard server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
