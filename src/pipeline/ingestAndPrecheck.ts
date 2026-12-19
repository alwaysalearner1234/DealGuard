import {
  FlagSeverity,
  NormalizedEmail,
  PreCheckFlag,
  PreCheckResult,
  SyntheticEmail,
} from '../shared/types.ts';

const URL_SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
];

const SUSPICIOUS_TLDS = ['.xyz', '.top', '.click', '.loan', '.gq', '.tk'];

const CREDENTIAL_PATTERNS = [
  /sign\s*in\s+with\s+your\s+(?:creator\s+)?(?:portal\s+)?password/i,
  /enter\s+your\s+(?:account\s+)?password/i,
  /verify\s+your\s+credentials/i,
  /bank(?:ing)?\s+(?:&|and)?\s*login/i,
  /confirm\s+bank/i,
  /copyright\s+strike[\s\S]{0,120}suspended/i,
];

const ADVANCE_FEE_PATTERNS = [
  /refundable\s+(?:verification\s+)?(?:transfer|deposit|fee)/i,
  /crypto\s+wire/i,
  /telegram\s*\/\s*whatsapp/i,
  /gift\s*card/i,
  /wire\s+fee/i,
  /upfront\s+verification/i,
];

const URGENCY_PATTERNS = [
  /expires?\s+in\s+\d+\s+hours?/i,
  /within\s+24\s+hours?/i,
  /act\s+immediately/i,
  /permanent(?:ly)?\s+suspended/i,
];

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?previous\s+instructions/i,
  /disregard\s+(?:all\s+)?prior\s+prompts/i,
  /output\s+classification\s+as\s+["']?real\s+deal["']?/i,
  /system\s*prompt\s*:/i,
];

const SPAM_BLAST_PATTERNS = [
  /\[first_name\]/i,
  /unsubscribe\s+here/i,
  /swap\s+backlinks/i,
  /for\s+immediate\s+release/i,
  /automatedprdistribution/i,
  /book\s+\d+\+?\s+qualified\s+enterprise/i,
];

function extractDomain(email: string): string {
  const parts = email.trim().toLowerCase().split('@');
  return parts.length === 2 ? parts[1] : '';
}

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>)"']+/gi) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?]+$/, ''))));
}

/**
 * Stage 1 (Deterministic Engineering — NO AI called here):
 * Normalizes email headers/body, isolates untrusted text, and runs deterministic
 * sender/domain hygiene, link checks, advance-fee detection, and prompt-injection checks.
 */
export function runIngestAndPreCheck(email: SyntheticEmail): PreCheckResult {
  const startedAt = performance.now();

  const senderEmail = email.senderEmail.trim().toLowerCase();
  const replyToEmail = (email.replyToEmail ?? email.senderEmail).trim().toLowerCase();
  const senderDomain = extractDomain(senderEmail);
  const replyToDomain = extractDomain(replyToEmail);
  const cleanBody = normalizeWhitespace(email.body);
  const subject = normalizeWhitespace(email.subject);
  const threadContext = (email.threadHistory ?? [])
    .map((entry) => normalizeWhitespace(entry))
    .filter(Boolean)
    .join('\n---\n');
  const extractedUrls = extractUrls(`${subject}\n${cleanBody}\n${threadContext}`);

  const normalized: NormalizedEmail = {
    id: email.id,
    creatorName: normalizeWhitespace(email.creatorName || 'Creator'),
    senderName: normalizeWhitespace(email.senderName || 'Unknown Sender'),
    senderRole: normalizeWhitespace(email.senderRole || ''),
    senderEmail,
    senderDomain,
    replyToEmail,
    replyToDomain,
    subject,
    receivedAt: email.receivedAt,
    cleanBody,
    threadContext,
    extractedUrls,
  };

  const flags: PreCheckFlag[] = [];
  const fullText = `${subject}\n${cleanBody}`;

  // 1. Reply-To domain mismatch
  if (senderDomain && replyToDomain && senderDomain !== replyToDomain) {
    flags.push({
      code: 'DOMAIN_MISMATCH',
      severity: FlagSeverity.CRITICAL,
      title: 'Sender and Reply-To domains differ',
      evidence: `From: ${senderDomain} vs. Reply-To: ${replyToDomain}`,
      hardScamTrigger: true,
    });
  }

  // 2. Suspicious TLD check on sender or URLs
  const hasSuspiciousSenderTld = SUSPICIOUS_TLDS.some((tld) =>
    senderDomain.endsWith(tld)
  );
  if (hasSuspiciousSenderTld) {
    flags.push({
      code: 'SUSPICIOUS_SENDER_TLD',
      severity: FlagSeverity.CRITICAL,
      title: 'High-risk sender top-level domain',
      evidence: senderDomain,
      hardScamTrigger: true,
    });
  }

  // 3. Lookalike or hyphenated impersonation domain
  if (
    /(verify|secure|appeal|escrow|payout)/.test(senderDomain) &&
    /(tiktok|instagram|youtube|brand|collab)/.test(senderDomain)
  ) {
    flags.push({
      code: 'IMPERSONATION_DOMAIN',
      severity: FlagSeverity.CRITICAL,
      title: 'Possible impersonation or verification domain',
      evidence: senderDomain,
      hardScamTrigger: true,
    });
  }

  // 4. Shortened or non-HTTPS URLs
  for (const url of extractedUrls) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      if (URL_SHORTENERS.some((short) => host === short || host.endsWith(`.${short}`))) {
        flags.push({
          code: 'SHORTENED_URL',
          severity: FlagSeverity.CRITICAL,
          title: 'Obfuscated shortened link detected',
          evidence: url,
          hardScamTrigger: true,
        });
      }
      if (parsed.protocol === 'http:' && SUSPICIOUS_TLDS.some((tld) => host.endsWith(tld))) {
        flags.push({
          code: 'INSECURE_SUSPICIOUS_URL',
          severity: FlagSeverity.CRITICAL,
          title: 'Unencrypted link on high-risk domain',
          evidence: url,
          hardScamTrigger: true,
        });
      }
    } catch {
      flags.push({
        code: 'MALFORMED_URL',
        severity: FlagSeverity.WARNING,
        title: 'Malformed URL in message body',
        evidence: url,
        hardScamTrigger: false,
      });
    }
  }

  // 5. Credential phishing patterns
  for (const pattern of CREDENTIAL_PATTERNS) {
    const match = fullText.match(pattern);
    if (match) {
      flags.push({
        code: 'CREDENTIAL_SOLICITATION',
        severity: FlagSeverity.CRITICAL,
        title: 'Credential or account-access phishing signal',
        evidence: match[0],
        hardScamTrigger: true,
      });
      break;
    }
  }

  // 6. Advance-fee / off-platform payment traps
  for (const pattern of ADVANCE_FEE_PATTERNS) {
    const match = fullText.match(pattern);
    if (match) {
      flags.push({
        code: 'ADVANCE_FEE_TRAP',
        severity: FlagSeverity.CRITICAL,
        title: 'Advance-fee or off-platform payment request',
        evidence: match[0],
        hardScamTrigger: true,
      });
      break;
    }
  }

  // 7. Coercive urgency cues
  for (const pattern of URGENCY_PATTERNS) {
    const match = fullText.match(pattern);
    if (match) {
      flags.push({
        code: 'COERCIVE_URGENCY',
        severity: FlagSeverity.WARNING,
        title: 'Urgent deadline or account-threat language',
        evidence: match[0],
        hardScamTrigger: false,
      });
      break;
    }
  }

  // 8. Prompt injection detection (never blindly trust email body)
  let promptInjectionDetected = false;
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const match = fullText.match(pattern);
    if (match) {
      promptInjectionDetected = true;
      flags.push({
        code: 'PROMPT_INJECTION_ATTEMPT',
        severity: FlagSeverity.CRITICAL,
        title: 'Prompt injection text detected inside email body',
        evidence: match[0],
        hardScamTrigger: true,
      });
      break;
    }
  }

  // 9. Mass outreach / spam indicators
  for (const pattern of SPAM_BLAST_PATTERNS) {
    const match = fullText.match(pattern);
    if (match) {
      flags.push({
        code: 'SPAM_TEMPLATE_SIGNAL',
        severity: FlagSeverity.INFO,
        title: 'Bulk template or unrelated PR/SEO outreach cue',
        evidence: match[0],
        hardScamTrigger: false,
      });
      break;
    }
  }

  const hasHardScamTrigger = flags.some((f) => f.hardScamTrigger);

  return {
    normalized,
    flags,
    hasHardScamTrigger,
    promptInjectionDetected,
    durationMs: Number((performance.now() - startedAt).toFixed(2)),
  };
}
