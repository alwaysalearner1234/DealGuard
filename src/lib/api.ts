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

export async function fetchEmailsBootstrap(): Promise<EmailsBootstrapPayload> {
  const res = await fetch('/api/emails');
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load starter-kit emails.');
  }
  return data as EmailsBootstrapPayload;
}

export async function triageSingleEmailById(
  emailId: string
): Promise<{ email: SyntheticEmail; result: TriageResult }> {
  const res = await fetch('/api/triage/single', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to triage email.');
  }
  return data as { email: SyntheticEmail; result: TriageResult };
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
  const res = await fetch('/api/triage/single', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customEmail: payload }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to triage custom pitch.');
  }
  return data as { email: SyntheticEmail; result: TriageResult };
}

export async function runBatchTriage(): Promise<ArenaStatusPayload> {
  const res = await fetch('/api/triage/batch', {
    method: 'POST',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Batch evaluation failed.');
  }
  return data as ArenaStatusPayload;
}

export async function validateArenaJsonText(
  rawJson: string
): Promise<ArenaValidationReport> {
  const res = await fetch('/api/arena/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawJson }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Validation request failed.');
  }
  return data as ArenaValidationReport;
}
