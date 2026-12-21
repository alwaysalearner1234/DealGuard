import {
  ArenaStatusPayload,
  ArenaValidationReport,
  SyntheticEmail,
  TriageResult,
} from '../shared/types';

export interface EmailsBootstrapPayload {
  emails: SyntheticEmail[];
  arena: ArenaStatusPayload;
}

async function readJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const text = await res.text();
  let parsed: unknown = null;

  if (text.trim()) {
    try {
      parsed = JSON.parse(text);
    } catch {
      const snippet = text.trim().slice(0, 120);
      if (res.status === 404) {
        throw new Error(
          'Backend API endpoint not found (404). Make sure the server routes (/api/*) are deployed and running.'
        );
      }
      throw new Error(
        res.ok
          ? `Server returned an unexpected non-JSON response: ${snippet}`
          : `${fallbackError} (HTTP ${res.status}): ${snippet}`
      );
    }
  }

  if (!res.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${fallbackError} (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }

  if (parsed === null) {
    throw new Error(`${fallbackError} (empty server response).`);
  }

  return parsed as T;
}

/**
 * POSTs JSON and retries once on gateway/host timeouts (502/503/504) or a
 * dropped connection, which are usually transient on serverless hosts.
 */
async function postJsonWithRetry(url: string, payload: unknown): Promise<Response> {
  const send = () =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  try {
    const res = await send();
    if (res.status !== 502 && res.status !== 503 && res.status !== 504) return res;
  } catch {
    // Network error: fall through to a single retry.
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return send();
}

export async function fetchEmailsBootstrap(): Promise<EmailsBootstrapPayload> {
  const res = await fetch('/api/emails');
  return readJsonResponse<EmailsBootstrapPayload>(
    res,
    'Failed to load starter-kit emails'
  );
}

export async function triageSingleEmailById(
  emailId: string
): Promise<{ email: SyntheticEmail; result: TriageResult }> {
  const res = await postJsonWithRetry('/api/triage/single', { emailId });
  return readJsonResponse<{ email: SyntheticEmail; result: TriageResult }>(
    res,
    'Failed to triage email'
  );
}

export async function triageCustomEmail(payload: {
  creatorName: string;
  senderName: string;
  senderRole: string;
  senderEmail: string;
  replyToEmail?: string;
  subject: string;
  body: string;
}): Promise<{ email: SyntheticEmail; result: TriageResult }> {
  const res = await postJsonWithRetry('/api/triage/single', { customEmail: payload });
  return readJsonResponse<{ email: SyntheticEmail; result: TriageResult }>(
    res,
    'Failed to triage custom pitch'
  );
}

export async function runBatchTriage(): Promise<ArenaStatusPayload> {
  const res = await fetch('/api/triage/batch', {
    method: 'POST',
  });
  return readJsonResponse<ArenaStatusPayload>(res, 'Batch evaluation failed');
}

export async function validateArenaJsonText(
  rawJson: string
): Promise<ArenaValidationReport> {
  const res = await fetch('/api/arena/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawJson }),
  });
  return readJsonResponse<ArenaValidationReport>(res, 'Validation request failed');
}

export async function saveArenaResults(
  results: TriageResult[]
): Promise<ArenaStatusPayload> {
  const res = await fetch('/api/arena/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ results }),
  });
  return readJsonResponse<ArenaStatusPayload>(res, 'Failed to save evaluation results');
}
