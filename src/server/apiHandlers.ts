import fs from 'node:fs/promises';
import { STARTER_KIT_EMAILS } from '../shared/starterKit.ts';
import { SyntheticEmail, TriageResult } from '../shared/types.ts';
import {
  getArenaAnswersFilePath,
  loadArenaStatus,
  persistArenaResults,
  runBatchEvaluation,
  runSingleEmailPipeline,
} from '../pipeline/arenaRunner.ts';
import { validateArenaAnswersPayload } from '../pipeline/schemasAndValidation.ts';
import { formatFriendlyGeminiError } from '../pipeline/aiReasoning.ts';

const MAX_TEXT_FIELD = 12000;

export interface HttpLikeRequest {
  method?: string;
  body?: unknown;
}

export interface HttpLikeResponse {
  status: (code: number) => HttpLikeResponse;
  json: (payload: unknown) => unknown;
  send: (payload: string) => unknown;
  setHeader: (name: string, value: string) => unknown;
}

function sanitizeString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parseJsonBody(rawBody: unknown): Record<string, unknown> {
  if (!rawBody) return {};
  if (typeof rawBody === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof rawBody === 'object' && rawBody !== null ? (rawBody as Record<string, unknown>) : {};
}

export async function handleGetEmails(_req: HttpLikeRequest, res: HttpLikeResponse): Promise<void> {
  try {
    const arena = await loadArenaStatus();
    res.status(200).json({
      emails: STARTER_KIT_EMAILS,
      arena,
    });
  } catch (err) {
    res.status(500).json({ error: formatFriendlyGeminiError(err) });
  }
}

export async function handleTriageSingle(
  req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  try {
    const body = parseJsonBody(req.body) as {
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
    res.status(200).json({ email, result });
  } catch (err) {
    res.status(502).json({ error: formatFriendlyGeminiError(err) });
  }
}

export async function handleTriageBatch(
  _req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  try {
    const status = await runBatchEvaluation(STARTER_KIT_EMAILS, 5);
    res.status(200).json(status);
  } catch (err) {
    res.status(502).json({ error: formatFriendlyGeminiError(err) });
  }
}

export async function handleArenaSave(
  req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  try {
    const body = parseJsonBody(req.body) as { results?: unknown };
    if (!Array.isArray(body.results) || body.results.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty results array to save.' });
      return;
    }
    const status = await persistArenaResults(body.results as TriageResult[], STARTER_KIT_EMAILS);
    res.status(200).json(status);
  } catch (err) {
    res.status(500).json({ error: formatFriendlyGeminiError(err) });
  }
}

export async function handleArenaStatus(
  _req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  try {
    const status = await loadArenaStatus();
    res.status(200).json(status);
  } catch (err) {
    res.status(500).json({ error: formatFriendlyGeminiError(err) });
  }
}

export async function handleArenaDownload(
  _req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  try {
    const targetPath = getArenaAnswersFilePath();
    const contents = await fs.readFile(targetPath, 'utf8');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="answers.json"');
    res.status(200).send(contents);
  } catch {
    res.status(404).json({
      error: 'arena/answers.json has not been generated yet. Run a batch evaluation first.',
    });
  }
}

export function handleArenaValidate(
  req: HttpLikeRequest,
  res: HttpLikeResponse
): void {
  try {
    const { rawJson } = parseJsonBody(req.body) as { rawJson?: unknown };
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
    res.status(200).json(report);
  } catch (err) {
    res.status(200).json({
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
}
