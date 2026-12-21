import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  ArenaAnswersFile,
  ArenaStatusPayload,
  SyntheticEmail,
  TriageResult,
} from '../shared/types.ts';
import { STARTER_KIT_EMAILS } from '../shared/starterKit.ts';
import { runIngestAndPreCheck } from './ingestAndPrecheck.ts';
import {
  TRIAGE_MODEL,
  createDeadline,
  runAIClassificationAndExtraction,
  runAIReplyDrafting,
} from './aiReasoning.ts';
import { runGuardrailEngine } from './guardrailEngine.ts';
import {
  buildArenaAnswersFile,
  evaluateAgainstGroundTruth,
  validateArenaAnswersPayload,
} from './schemasAndValidation.ts';

function resolveArenaDir(): string {
  // Serverless environments (e.g. Vercel) mount the project root read-only.
  if (process.env.VERCEL === '1') {
    return path.resolve(os.tmpdir(), 'dealguard-arena');
  }
  return path.resolve(process.cwd(), 'arena');
}

const ARENA_DIR = resolveArenaDir();
const ARENA_ANSWERS_PATH = path.resolve(ARENA_DIR, 'answers.json');
const ARENA_TRACE_PATH = path.resolve(ARENA_DIR, 'traces.json');

function assertInsideArenaDir(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(ARENA_DIR + path.sep)) {
    throw new Error('Invalid arena output path.');
  }
}

export async function runSingleEmailPipeline(
  email: SyntheticEmail
): Promise<TriageResult> {
  const totalStart = performance.now();
  // One shared time budget for both AI calls, kept under the serverless limit.
  const deadlineAt = createDeadline();

  // Stage 1: Deterministic ingest & security hygiene
  const stage1PreCheck = runIngestAndPreCheck(email);

  // Stages 2 & 3: AI classification & structured extraction
  const stage2And3AI = await runAIClassificationAndExtraction(stage1PreCheck, deadlineAt);

  // Stage 4: Deterministic commercial, usage-rights & safety guardrails ("Alex's 3 Questions")
  const stage4Guardrail = runGuardrailEngine(stage1PreCheck, stage2And3AI);

  // Stage 5: AI reply drafting (skipped if Stage 4 safety gate blocks Spam/Scam)
  const stage5Reply = await runAIReplyDrafting(
    stage1PreCheck,
    stage2And3AI,
    stage4Guardrail,
    deadlineAt
  );

  return {
    emailId: email.id,
    processedAt: new Date().toISOString(),
    modelUsed: TRIAGE_MODEL,
    totalDurationMs: Math.round(performance.now() - totalStart),
    stage1PreCheck,
    stage2And3AI,
    stage4Guardrail,
    stage5Reply,
  };
}

export async function persistArenaResults(
  results: TriageResult[],
  emails: SyntheticEmail[] = STARTER_KIT_EMAILS
): Promise<ArenaStatusPayload> {
  const file = buildArenaAnswersFile(results, TRIAGE_MODEL);
  const validation = validateArenaAnswersPayload(file);
  const metrics = evaluateAgainstGroundTruth(results, emails);

  try {
    await fs.mkdir(ARENA_DIR, { recursive: true });
    assertInsideArenaDir(ARENA_ANSWERS_PATH);
    assertInsideArenaDir(ARENA_TRACE_PATH);

    await fs.writeFile(ARENA_ANSWERS_PATH, JSON.stringify(file, null, 2) + '\n', 'utf8');
    await fs.writeFile(ARENA_TRACE_PATH, JSON.stringify(results, null, 2) + '\n', 'utf8');
  } catch (err) {
    // Do not fail on ephemeral/read-only serverless disks;
    // the full validated file is returned directly in the API response.
    console.warn('Unable to persist arena output to disk:', err instanceof Error ? err.message : err);
  }

  return {
    exists: true,
    file,
    validation,
    metrics,
    results,
  };
}

/**
 * Runs the pipeline across a batch of emails with bounded concurrency
 * and writes validated arena/answers.json + arena/traces.json to disk.
 * Falls back gracefully if the runtime filesystem is read-only.
 */
export async function runBatchEvaluation(
  emails: SyntheticEmail[] = STARTER_KIT_EMAILS,
  concurrency = 3
): Promise<ArenaStatusPayload> {
  const results: TriageResult[] = new Array(emails.length);
  let cursor = 0;

  const workers = Array.from(
    { length: Math.min(concurrency, emails.length) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= emails.length) break;
        results[index] = await runSingleEmailPipeline(emails[index]);
      }
    }
  );

  await Promise.all(workers);

  return persistArenaResults(results, emails);
}

export async function loadArenaStatus(): Promise<ArenaStatusPayload> {
  try {
    assertInsideArenaDir(ARENA_ANSWERS_PATH);
    assertInsideArenaDir(ARENA_TRACE_PATH);

    const rawAnswers = await fs.readFile(ARENA_ANSWERS_PATH, 'utf8');
    const file = JSON.parse(rawAnswers) as ArenaAnswersFile;
    const validation = validateArenaAnswersPayload(file);

    let results: TriageResult[] = [];
    try {
      const rawTraces = await fs.readFile(ARENA_TRACE_PATH, 'utf8');
      results = JSON.parse(rawTraces) as TriageResult[];
    } catch {
      results = [];
    }

    const metrics =
      results.length > 0
        ? evaluateAgainstGroundTruth(results, STARTER_KIT_EMAILS)
        : null;

    return {
      exists: true,
      file,
      validation,
      metrics,
      results,
    };
  } catch {
    return {
      exists: false,
      file: null,
      validation: null,
      metrics: null,
      results: [],
    };
  }
}

export function getArenaAnswersFilePath(): string {
  assertInsideArenaDir(ARENA_ANSWERS_PATH);
  return ARENA_ANSWERS_PATH;
}
