import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { STARTER_KIT_EMAILS } from './src/shared/starterKit.ts';
import { SyntheticEmail } from './src/shared/types.ts';
import {
  getArenaAnswersFilePath,
  loadArenaStatus,
  runBatchEvaluation,
  runSingleEmailPipeline,
} from './src/pipeline/arenaRunner.ts';
import { validateArenaAnswersPayload } from './src/pipeline/schemasAndValidation.ts';
import { formatFriendlyGeminiError } from './src/pipeline/aiReasoning.ts';

const PORT = 3000;
const MAX_TEXT_FIELD = 12000;

function sanitizeString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // GET starter-kit emails + any saved Arena triage results
  app.get('/api/emails', async (_req: Request, res: Response) => {
    try {
      const arena = await loadArenaStatus();
      res.json({
        emails: STARTER_KIT_EMAILS,
        arena,
      });
    } catch (err) {
      res.status(500).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  // POST run 5-stage pipeline on a single email (by starter-kit ID or custom synthetic email)
  app.post('/api/triage/single', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        emailId?: unknown;
        customEmail?: {
          creatorName?: unknown;
          senderName?: unknown;
          senderRole?: unknown;
          senderEmail?: unknown;
          replyToEmail?: unknown;
          subject?: unknown;
          body?: unknown;
        };
      };

      let email: SyntheticEmail | undefined;

      if (typeof body.emailId === 'string' && body.emailId.trim()) {
        email = STARTER_KIT_EMAILS.find((e) => e.id === body.emailId);
        if (!email) {
          res.status(404).json({ error: `Starter-kit email "${body.emailId}" not found.` });
          return;
        }
      } else if (body.customEmail && typeof body.customEmail === 'object') {
        const senderEmail = sanitizeString(body.customEmail.senderEmail, 240);
        const subject = sanitizeString(body.customEmail.subject, 300);
        const textBody = sanitizeString(body.customEmail.body, MAX_TEXT_FIELD);

        if (!senderEmail || !senderEmail.includes('@')) {
          res.status(400).json({ error: 'Please provide a valid sender email address.' });
          return;
        }
        if (!subject || !textBody) {
          res.status(400).json({ error: 'Both subject and email body are required.' });
          return;
        }

        email = {
          id: `custom-${Date.now()}`,
          creatorName: sanitizeString(body.customEmail.creatorName, 120) || 'Maya Chen',
          senderName: sanitizeString(body.customEmail.senderName, 120) || 'Unknown Sender',
          senderRole: sanitizeString(body.customEmail.senderRole, 120),
          senderEmail,
          replyToEmail: sanitizeString(body.customEmail.replyToEmail, 240) || undefined,
          subject,
          receivedAt: new Date().toISOString(),
          body: textBody,
        };
      } else {
        res.status(400).json({ error: 'Provide either emailId or customEmail payload.' });
        return;
      }

      const result = await runSingleEmailPipeline(email);
      res.json({ email, result });
    } catch (err) {
      res.status(502).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  // POST run batch pipeline across starter kit & persist validated arena/answers.json
  app.post('/api/triage/batch', async (_req: Request, res: Response) => {
    try {
      const status = await runBatchEvaluation(STARTER_KIT_EMAILS, 3);
      res.json(status);
    } catch (err) {
      res.status(502).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  // GET Arena evaluation status & persisted answers.json
  app.get('/api/arena/status', async (_req: Request, res: Response) => {
    try {
      const status = await loadArenaStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  // GET download arena/answers.json as file attachment
  app.get('/api/arena/download', async (_req: Request, res: Response) => {
    try {
      const targetPath = getArenaAnswersFilePath();
      const contents = await fs.readFile(targetPath, 'utf8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="answers.json"');
      res.send(contents);
    } catch {
      res.status(404).json({
        error: 'arena/answers.json has not been generated yet. Run a batch evaluation first.',
      });
    }
  });

  // POST validate arbitrary JSON payload against Arena schema
  app.post('/api/arena/validate', (req: Request, res: Response) => {
    try {
      const { rawJson } = req.body as { rawJson?: unknown };
      if (typeof rawJson !== 'string' || !rawJson.trim()) {
        res.status(400).json({ error: 'Provide JSON text to validate.' });
        return;
      }
      if (rawJson.length > 500_000) {
        res.status(400).json({ error: 'Payload exceeds validation size limit.' });
        return;
      }
      const parsed: unknown = JSON.parse(rawJson);
      const report = validateArenaAnswersPayload(parsed);
      res.json(report);
    } catch (err) {
      res.json({
        valid: false,
        checks: [
          {
            check: 'Valid JSON syntax',
            passed: false,
            detail: err instanceof Error ? err.message : 'Unable to parse JSON.',
          },
        ],
        errors: [err instanceof Error ? err.message : 'Malformed JSON syntax.'],
      });
    }
  });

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
