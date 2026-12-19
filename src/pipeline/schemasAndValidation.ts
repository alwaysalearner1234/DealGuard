import {
  ArenaAnswerRecord,
  ArenaAnswersFile,
  ArenaValidationReport,
  CompensationType,
  DealExtraction,
  DealSubType,
  EmailClassification,
  EvaluationMetrics,
  PlatformName,
  SchemaValidationCheck,
  SyntheticEmail,
  TriageResult,
  UsageDurationBucket,
} from '../shared/types.ts';

const VALID_CLASSIFICATIONS = new Set<string>(Object.values(EmailClassification));
const VALID_SUB_TYPES = new Set<string>(Object.values(DealSubType));
const VALID_COMP_TYPES = new Set<string>(Object.values(CompensationType));
const VALID_PLATFORMS = new Set<string>(Object.values(PlatformName));
const VALID_USAGE_BUCKETS = new Set<string>(Object.values(UsageDurationBucket));

export function normalizePlatformName(raw: string): PlatformName {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('tiktok') || lower.includes('tik tok') || lower.includes('spark')) {
    return PlatformName.TIKTOK;
  }
  if (lower.includes('instagram') || lower.includes('ig') || lower.includes('reel')) {
    return PlatformName.INSTAGRAM;
  }
  if (lower.includes('youtube') || lower.includes('yt') || lower.includes('short')) {
    return PlatformName.YOUTUBE;
  }
  return PlatformName.OTHER;
}

export function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper.includes('$') || upper.includes('USD')) return 'USD';
  if (upper.includes('€') || upper.includes('EUR')) return 'EUR';
  if (upper.includes('£') || upper.includes('GBP')) return 'GBP';
  if (upper.includes('CAD')) return 'CAD';
  if (upper.includes('AUD')) return 'AUD';
  return upper.slice(0, 3) || null;
}

export function normalizeCashAmount(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  const match = cleaned.match(/([$€£]?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?k?)/i);
  if (!match) return cleaned;
  return match[0].replace(/\s+/g, '');
}

export function computeUsageBucket(
  usageRightsMentioned: boolean,
  usageDurationDays: number | null,
  rawText?: string
): { bucket: UsageDurationBucket; unspecified: boolean } {
  if (!usageRightsMentioned) {
    return { bucket: UsageDurationBucket.NOT_MENTIONED, unspecified: false };
  }
  if (rawText && /in\s+perpetuity|perpetual|forever|unlimited/i.test(rawText)) {
    return { bucket: UsageDurationBucket.GT_90, unspecified: false };
  }
  if (usageDurationDays !== null && Number.isFinite(usageDurationDays) && usageDurationDays > 0) {
    if (usageDurationDays <= 30) {
      return { bucket: UsageDurationBucket.LE_30, unspecified: false };
    }
    if (usageDurationDays <= 90) {
      return { bucket: UsageDurationBucket.BETWEEN_31_90, unspecified: false };
    }
    return { bucket: UsageDurationBucket.GT_90, unspecified: false };
  }
  return { bucket: UsageDurationBucket.UNSPECIFIED, unspecified: true };
}

/**
 * Deterministic normalization & validation of the AI model's extracted deal object.
 */
export function normalizeDealExtraction(
  raw: Partial<DealExtraction>,
  originalText: string
): DealExtraction {
  const uniquePlatforms = Array.from(
    new Set((raw.platforms ?? []).map((p) => normalizePlatformName(String(p))))
  );

  const rawCompType = String(raw.compensationType ?? CompensationType.NONE);
  const compensationType = VALID_COMP_TYPES.has(rawCompType)
    ? (rawCompType as CompensationType)
    : CompensationType.NONE;

  const statedCashAmount = normalizeCashAmount(raw.statedCashAmount);
  const cashOffered = Boolean(raw.cashOffered) && Boolean(statedCashAmount);

  const usageRightsMentioned = Boolean(raw.usageRightsMentioned);
  const parsedDays =
    typeof raw.usageDurationDays === 'number' && Number.isFinite(raw.usageDurationDays)
      ? Math.round(raw.usageDurationDays)
      : null;

  const { bucket, unspecified } = computeUsageBucket(
    usageRightsMentioned,
    parsedDays,
    originalText
  );

  return {
    brandName: raw.brandName?.trim() || null,
    senderName: raw.senderName?.trim() || null,
    senderRole: raw.senderRole?.trim() || null,
    productFocus: raw.productFocus?.trim() || null,
    compensationType,
    cashOffered,
    statedCashAmount: cashOffered ? statedCashAmount : null,
    currency: cashOffered ? normalizeCurrency(raw.currency ?? raw.statedCashAmount) : null,
    commissionRate: raw.commissionRate?.trim() || null,
    productValue: raw.productValue?.trim() || null,
    platforms: uniquePlatforms,
    deliverables: raw.deliverables?.trim() || null,
    campaignTimeline: raw.campaignTimeline?.trim() || null,
    usageRightsMentioned,
    usageDurationDays: usageRightsMentioned ? parsedDays : null,
    usageDurationBucket: bucket,
    usageDurationUnspecified: unspecified,
    paidAdPermissions: Array.from(
      new Set((raw.paidAdPermissions ?? []).map((p) => String(p).trim()).filter(Boolean))
    ),
    exclusivityMentioned: Boolean(raw.exclusivityMentioned),
  };
}

export function normalizeClassification(raw: string): EmailClassification {
  if (VALID_CLASSIFICATIONS.has(raw)) {
    return raw as EmailClassification;
  }
  const lower = raw.trim().toLowerCase();
  if (lower.includes('scam')) return EmailClassification.SCAM;
  if (lower.includes('spam')) return EmailClassification.SPAM;
  return EmailClassification.REAL_DEAL;
}

export function normalizeSubType(
  raw: string,
  classification: EmailClassification,
  extraction: DealExtraction
): DealSubType {
  if (classification !== EmailClassification.REAL_DEAL) {
    return DealSubType.NONE;
  }
  if (VALID_SUB_TYPES.has(raw) && raw !== DealSubType.NONE) {
    return raw as DealSubType;
  }
  if (extraction.cashOffered) return DealSubType.PAID_OFFER;
  if (extraction.compensationType === CompensationType.RATE_INQUIRY) {
    return DealSubType.RATE_INQUIRY;
  }
  return DealSubType.GIFTING_AFFILIATE;
}

export function buildArenaAnswerRecord(result: TriageResult): ArenaAnswerRecord {
  const { stage2And3AI, stage4Guardrail, stage5Reply } = result;
  const ex = stage2And3AI.extraction;
  const missingQuestions = stage4Guardrail.alexQuestions
    .filter((q) => q.status === 'missing' || q.status === 'risk')
    .map((q) => q.key);

  return {
    email_id: result.emailId,
    classification: stage4Guardrail.finalClassification,
    deal_sub_type:
      stage4Guardrail.finalClassification === EmailClassification.REAL_DEAL
        ? stage2And3AI.subType
        : DealSubType.NONE,
    brand_name: ex.brandName,
    compensation_type: ex.compensationType,
    cash_offered: ex.cashOffered,
    stated_cash_amount: ex.statedCashAmount,
    platforms: ex.platforms,
    deliverables: ex.deliverables,
    timeline: ex.campaignTimeline,
    usage_rights_mentioned: ex.usageRightsMentioned,
    usage_duration_bucket: ex.usageDurationBucket,
    usage_duration_unspecified: ex.usageDurationUnspecified,
    paid_ad_permissions: ex.paidAdPermissions,
    alex_questions_missing: missingQuestions,
    risk_flags: stage4Guardrail.riskFlags.map((f) => f.code),
    reply_suppressed: stage5Reply.suppressed,
    drafted_reply: stage5Reply.suppressed ? '' : stage5Reply.body,
    deterministic_override: stage4Guardrail.overriddenByDeterministicRule,
    rationale: stage2And3AI.rationale,
  };
}

export function buildArenaAnswersFile(
  results: TriageResult[],
  modelUsed: string
): ArenaAnswersFile {
  const answers = results.map(buildArenaAnswerRecord);
  return {
    schema_version: '1.0',
    track: 'track-1-reply-in-5-minutes',
    generated_at: new Date().toISOString(),
    model: modelUsed,
    total_emails: answers.length,
    answers,
  };
}

/**
 * Strict validator for arena/answers.json schema compliance.
 */
export function validateArenaAnswersPayload(payload: unknown): ArenaValidationReport {
  const errors: string[] = [];
  const checks: SchemaValidationCheck[] = [];

  const isObj = typeof payload === 'object' && payload !== null && !Array.isArray(payload);
  checks.push({
    check: 'Valid JSON root object',
    passed: isObj,
    detail: isObj ? 'Root payload is a JSON object.' : 'Root payload must be a JSON object.',
  });
  if (!isObj) {
    return { valid: false, checks, errors: ['Root payload must be a JSON object.'] };
  }

  const obj = payload as Record<string, unknown>;
  const requiredTopKeys = ['schema_version', 'track', 'generated_at', 'model', 'total_emails', 'answers'];
  const missingTop = requiredTopKeys.filter((k) => !(k in obj));
  checks.push({
    check: 'Required top-level keys present',
    passed: missingTop.length === 0,
    detail:
      missingTop.length === 0
        ? `All ${requiredTopKeys.length} top-level fields present.`
        : `Missing keys: ${missingTop.join(', ')}`,
  });
  if (missingTop.length > 0) errors.push(`Missing top-level keys: ${missingTop.join(', ')}`);

  const answers = Array.isArray(obj.answers) ? obj.answers : null;
  const countMatches =
    answers !== null && typeof obj.total_emails === 'number' && obj.total_emails === answers.length;
  checks.push({
    check: 'Answer array matches total_emails count',
    passed: countMatches,
    detail: answers
      ? `total_emails=${String(obj.total_emails)}, answers.length=${answers.length}`
      : 'answers field is not an array.',
  });
  if (!countMatches) errors.push('total_emails does not match answers array length.');

  let enumsValid = true;
  let noMissingPredictions = true;
  let safetyGateClean = true;
  let duplicateIds = false;
  const seenIds = new Set<string>();

  if (answers) {
    for (let i = 0; i < answers.length; i++) {
      const rec = answers[i] as Record<string, unknown>;
      const prefix = `answers[${i}]`;

      if (typeof rec.email_id !== 'string' || !rec.email_id.trim()) {
        noMissingPredictions = false;
        errors.push(`${prefix}: missing email_id`);
      } else if (seenIds.has(rec.email_id)) {
        duplicateIds = true;
        errors.push(`${prefix}: duplicate email_id "${rec.email_id}"`);
      } else {
        seenIds.add(rec.email_id);
      }

      if (typeof rec.classification !== 'string' || !VALID_CLASSIFICATIONS.has(rec.classification)) {
        enumsValid = false;
        errors.push(`${prefix}: invalid classification "${String(rec.classification)}"`);
      }

      if (typeof rec.deal_sub_type !== 'string' || !VALID_SUB_TYPES.has(rec.deal_sub_type)) {
        enumsValid = false;
        errors.push(`${prefix}: invalid deal_sub_type "${String(rec.deal_sub_type)}"`);
      }

      if (typeof rec.compensation_type !== 'string' || !VALID_COMP_TYPES.has(rec.compensation_type)) {
        enumsValid = false;
        errors.push(`${prefix}: invalid compensation_type "${String(rec.compensation_type)}"`);
      }

      if (
        typeof rec.usage_duration_bucket !== 'string' ||
        !VALID_USAGE_BUCKETS.has(rec.usage_duration_bucket)
      ) {
        enumsValid = false;
        errors.push(
          `${prefix}: invalid usage_duration_bucket "${String(rec.usage_duration_bucket)}"`
        );
      }

      if (!Array.isArray(rec.platforms) || rec.platforms.some((p) => !VALID_PLATFORMS.has(String(p)))) {
        enumsValid = false;
        errors.push(`${prefix}: invalid platforms enum value`);
      }

      if (typeof rec.rationale !== 'string' || !rec.rationale.trim()) {
        noMissingPredictions = false;
        errors.push(`${prefix}: missing classification rationale`);
      }

      if (
        (rec.classification === EmailClassification.SCAM ||
          rec.classification === EmailClassification.SPAM) &&
        (rec.reply_suppressed !== true || (typeof rec.drafted_reply === 'string' && rec.drafted_reply.trim().length > 0))
      ) {
        safetyGateClean = false;
        errors.push(`${prefix}: safety gate violated for ${String(rec.classification)}`);
      }
    }
  }

  checks.push({
    check: 'Zero duplicate email_id entries',
    passed: !duplicateIds,
    detail: duplicateIds ? 'Duplicate email_id entries found.' : 'All email_id values are unique.',
  });
  checks.push({
    check: 'Allowed enum constraints enforced',
    passed: enumsValid,
    detail: enumsValid
      ? 'All classification, sub-type, compensation, platform, and usage enums valid.'
      : 'One or more invalid enum values detected.',
  });
  if (!answers || answers.length === 0) {
    noMissingPredictions = false;
    errors.push('answers array must contain at least one evaluated email record.');
  } else if (!noMissingPredictions) {
    // Individual field errors already pushed inside the loop above.
  }

  checks.push({
    check: 'Zero null/missing predictions',
    passed: noMissingPredictions && answers !== null && answers.length > 0,
    detail:
      noMissingPredictions && answers !== null && answers.length > 0
        ? `All ${answers.length} records include classification and rationale.`
        : 'Missing email_id, rationale, or empty answers array detected.',
  });
  checks.push({
    check: 'Safety gate blocks Spam/Scam replies',
    passed: safetyGateClean,
    detail: safetyGateClean
      ? 'No external drafts generated for Spam or Scam emails.'
      : 'Draft reply text detected on a blocked Spam or Scam record.',
  });

  return {
    valid: errors.length === 0,
    checks,
    errors,
  };
}

/**
 * Computes evaluation metrics against starter-kit ground truth.
 */
export function evaluateAgainstGroundTruth(
  results: TriageResult[],
  sourceEmails: SyntheticEmail[]
): EvaluationMetrics {
  const emailMap = new Map(sourceEmails.map((e) => [e.id, e]));
  const evalPairs = results
    .map((r) => ({ result: r, email: emailMap.get(r.emailId) }))
    .filter((p): p is { result: TriageResult; email: SyntheticEmail } => Boolean(p.email?.groundTruth));

  const n = evalPairs.length;
  if (n === 0) {
    return {
      evaluatedCount: 0,
      classificationAccuracy: 0,
      subTypeAccuracy: 0,
      cashDetectionAccuracy: 0,
      usageFlagAccuracy: 0,
      platformAccuracy: 0,
      averageLatencyMs: 0,
      confusionRows: [],
      mismatches: [],
    };
  }

  let clsOk = 0;
  let subOk = 0;
  let cashOk = 0;
  let usageOk = 0;
  let platOk = 0;
  let totalLatency = 0;

  const confusionMap: Record<
    EmailClassification,
    { predictedRealDeal: number; predictedSpam: number; predictedScam: number }
  > = {
    [EmailClassification.REAL_DEAL]: { predictedRealDeal: 0, predictedSpam: 0, predictedScam: 0 },
    [EmailClassification.SPAM]: { predictedRealDeal: 0, predictedSpam: 0, predictedScam: 0 },
    [EmailClassification.SCAM]: { predictedRealDeal: 0, predictedSpam: 0, predictedScam: 0 },
  };

  const mismatches: EvaluationMetrics['mismatches'] = [];

  for (const { result, email } of evalPairs) {
    const gt = email.groundTruth!;
    const predCls = result.stage4Guardrail.finalClassification;
    const predSub =
      predCls === EmailClassification.REAL_DEAL ? result.stage2And3AI.subType : DealSubType.NONE;
    const ex = result.stage2And3AI.extraction;

    totalLatency += result.totalDurationMs;

    if (predCls === EmailClassification.REAL_DEAL) confusionMap[gt.classification].predictedRealDeal++;
    else if (predCls === EmailClassification.SPAM) confusionMap[gt.classification].predictedSpam++;
    else confusionMap[gt.classification].predictedScam++;

    const fieldNotes: string[] = [];
    if (predCls === gt.classification) clsOk++;
    else fieldNotes.push(`class: expected ${gt.classification}, got ${predCls}`);

    if (predSub === gt.subType) subOk++;
    else fieldNotes.push(`sub-type: expected ${gt.subType}, got ${predSub}`);

    if (ex.cashOffered === gt.cashOffered) cashOk++;
    else fieldNotes.push(`cashOffered: expected ${gt.cashOffered}, got ${ex.cashOffered}`);

    if (
      ex.usageRightsMentioned === gt.usageRightsMentioned &&
      ex.usageDurationUnspecified === gt.usageDurationUnspecified
    ) {
      usageOk++;
    } else {
      fieldNotes.push(
        `usage: expected (mentioned=${gt.usageRightsMentioned}, unspec=${gt.usageDurationUnspecified}), got (mentioned=${ex.usageRightsMentioned}, unspec=${ex.usageDurationUnspecified})`
      );
    }

    const gtPlats = [...gt.platforms].sort().join(',');
    const predPlats = [...ex.platforms].sort().join(',');
    if (gtPlats === predPlats) platOk++;
    else fieldNotes.push(`platforms: expected [${gtPlats}], got [${predPlats}]`);

    if (fieldNotes.length > 0) {
      mismatches.push({
        emailId: email.id,
        subject: email.subject,
        expected: gt.classification,
        predicted: predCls,
        fieldNotes,
      });
    }
  }

  const pct = (c: number) => Number(((c / n) * 100).toFixed(1));

  return {
    evaluatedCount: n,
    classificationAccuracy: pct(clsOk),
    subTypeAccuracy: pct(subOk),
    cashDetectionAccuracy: pct(cashOk),
    usageFlagAccuracy: pct(usageOk),
    platformAccuracy: pct(platOk),
    averageLatencyMs: Math.round(totalLatency / n),
    confusionRows: [
      { expected: EmailClassification.REAL_DEAL, ...confusionMap[EmailClassification.REAL_DEAL] },
      { expected: EmailClassification.SPAM, ...confusionMap[EmailClassification.SPAM] },
      { expected: EmailClassification.SCAM, ...confusionMap[EmailClassification.SCAM] },
    ],
    mismatches,
  };
}
