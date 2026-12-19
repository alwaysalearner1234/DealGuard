import {
  AIClassificationAndExtraction,
  AlexQuestionCheck,
  DealSubType,
  EmailClassification,
  FlagSeverity,
  GuardrailFlag,
  GuardrailResult,
  PreCheckResult,
  UsageDurationBucket,
} from '../shared/types.ts';

const BRAND_SAFETY_PATTERNS = [
  { pattern: /crypto\s+casino|offshore\s+(?:crypto\s+)?casino|gambl(?:e|ing)/i, label: 'Unregulated gambling / crypto casino' },
  { pattern: /payday\s+loan|predatory\s+loan/i, label: 'High-interest predatory lending' },
  { pattern: /no\s+need\s+to\s+include\s+sponsored\s+tags|skip\s+disclosure|hide\s+that\s+it['’]?s\s+paid/i, label: 'Request to hide paid sponsorship (FTC violation risk)' },
];

/**
 * Stage 4 (Deterministic Guardrail & Qualification Engine):
 * Encodes OVO Talent's 2026 Creator Brand Deal Report rules and
 * Alex Gunnarsson's 3 written questions BEFORE any reply is drafted:
 *   1. Cash payment check (cash vs. gifting/affiliate pivot + FTC reminder)
 *   2. Usage-rights duration check (flag unspecified / open-ended / >90-day / perpetual rights)
 *   3. Platform check (require exact platforms in writing)
 *   4. Brand-safety check & Spam/Scam reply suppression safety gate
 */
export function runGuardrailEngine(
  preCheck: PreCheckResult,
  aiStage: AIClassificationAndExtraction
): GuardrailResult {
  const startedAt = performance.now();
  const fullText = `${preCheck.normalized.subject}\n${preCheck.normalized.cleanBody}`;
  const riskFlags: GuardrailFlag[] = [];
  const mandatoryConstraints: string[] = [];

  // Hard deterministic override: if Stage 1 caught a hard scam indicator, lock to Scam.
  let finalClassification = aiStage.classification;
  let overriddenByDeterministicRule = false;
  let overrideReason: string | null = null;

  if (preCheck.hasHardScamTrigger && aiStage.classification !== EmailClassification.SCAM) {
    finalClassification = EmailClassification.SCAM;
    overriddenByDeterministicRule = true;
    const triggerTitles = preCheck.flags
      .filter((f) => f.hardScamTrigger)
      .map((f) => f.title)
      .join('; ');
    overrideReason = `Deterministic Stage 1 security rule overrode AI classification (${aiStage.classification} -> Scam): ${triggerTitles}.`;
  }

  // Propagate critical deterministic pre-check flags into the guardrail audit list
  for (const pf of preCheck.flags) {
    if (pf.severity === FlagSeverity.CRITICAL || pf.severity === FlagSeverity.WARNING) {
      riskFlags.push({
        code: pf.code,
        severity: pf.severity,
        title: pf.title,
        detail: pf.evidence,
      });
    }
  }

  // Safety Gate for Spam and Scam — suppress external reply drafting completely
  if (
    finalClassification === EmailClassification.SCAM ||
    finalClassification === EmailClassification.SPAM
  ) {
    const safetyGateReason =
      finalClassification === EmailClassification.SCAM
        ? 'External reply suppressed by Safety Gate: scam/phishing risk detected. Do not click links, share credentials, or wire funds.'
        : 'External reply suppressed by Safety Gate: bulk or irrelevant spam outreach. Archive without engaging.';

    return {
      finalClassification,
      overriddenByDeterministicRule,
      overrideReason,
      safetyGateBlocked: true,
      safetyGateReason,
      alexQuestions: [
        {
          key: 'cash_payment',
          label: '1. Cash Payment',
          status: 'not_applicable',
          finding: `Blocked (${finalClassification}).`,
          requiredAction: 'No reply required.',
        },
        {
          key: 'usage_duration',
          label: '2. Usage-Rights Duration',
          status: 'not_applicable',
          finding: `Blocked (${finalClassification}).`,
          requiredAction: 'No reply required.',
        },
        {
          key: 'platforms',
          label: '3. Covered Platforms',
          status: 'not_applicable',
          finding: `Blocked (${finalClassification}).`,
          requiredAction: 'No reply required.',
        },
      ],
      riskFlags,
      brandSafetyRisk: false,
      ftcReminderRequired: false,
      mandatoryConstraints: ['SUPPRESS_EXTERNAL_REPLY'],
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
    };
  }

  // Brand-safety & FTC evasion screening on Real Deal emails
  let brandSafetyRisk = false;
  for (const rule of BRAND_SAFETY_PATTERNS) {
    if (rule.pattern.test(fullText)) {
      brandSafetyRisk = true;
      riskFlags.push({
        code: 'BRAND_SAFETY_RISK',
        severity: FlagSeverity.CRITICAL,
        title: 'Brand safety or legal compliance risk',
        detail: rule.label,
      });
    }
  }

  if (brandSafetyRisk) {
    mandatoryConstraints.push(
      'Flag brand-safety / FTC-disclosure concerns clearly. Do NOT accept this campaign as pitched; politely decline or request explicit legal compliance and mandatory #ad FTC disclosure.'
    );
  }

  const ex = aiStage.extraction;
  const alexQuestions: AlexQuestionCheck[] = [];

  // Question 1: Cash payment
  let ftcReminderRequired = false;
  if (ex.cashOffered) {
    alexQuestions.push({
      key: 'cash_payment',
      label: '1. Cash Payment',
      status: 'satisfied',
      finding: `Cash budget stated upfront (${ex.statedCashAmount ?? 'amount noted'}${ex.currency ? ` ${ex.currency}` : ''}).`,
      requiredAction: 'Acknowledge the stated fee without locking in before confirming usage & platforms.',
    });
  } else if (aiStage.subType === DealSubType.RATE_INQUIRY) {
    alexQuestions.push({
      key: 'cash_payment',
      label: '1. Cash Payment',
      status: 'missing',
      finding: 'Rate inquiry — brand asked for creator rates without naming a cash budget.',
      requiredAction: 'Ask in writing whether they have a target cash budget/range for this campaign.',
    });
    mandatoryConstraints.push(
      'Confirm in writing whether there is an allocated cash budget or target fee range before sending final deliverables or committing.'
    );
  } else {
    ftcReminderRequired = true;
    riskFlags.push({
      code: 'NON_CASH_OFFER',
      severity: FlagSeverity.WARNING,
      title: 'No cash fee offered (Gifting / Affiliate only)',
      detail: '57% of pitches in OVO Talent’s 2026 report offer no cash upfront. Do not accept blindly.',
    });
    alexQuestions.push({
      key: 'cash_payment',
      label: '1. Cash Payment',
      status: 'risk',
      finding: 'Gifting or affiliate commission only — no cash payment named.',
      requiredAction: 'Politely pivot to ask if a paid/cash budget is available (and note FTC disclosure applies to gifted/affiliate posts).',
    });
    mandatoryConstraints.push(
      'Do NOT accept the gifting or affiliate offer blindly. Thank them concisely and politely ask whether there is budget available for a paid cash integration.'
    );
    mandatoryConstraints.push(
      'Include a brief, natural note that any gifted product or affiliate link partnership would require proper FTC disclosure (#ad / paid partnership).'
    );
  }

  // Question 2: Usage-rights duration & paid-ad permissions
  const hasPaidAds = ex.paidAdPermissions.length > 0;
  const perpetualMentioned = /in\s+perpetuity|perpetual|forever|unlimited\s+usage/i.test(fullText);

  if (perpetualMentioned || ex.usageDurationBucket === UsageDurationBucket.GT_90) {
    riskFlags.push({
      code: 'EXTENDED_OR_PERPETUAL_USAGE',
      severity: FlagSeverity.CRITICAL,
      title: perpetualMentioned
        ? 'High Risk: Perpetual / unlimited usage rights requested'
        : `High Risk: Extended usage rights (${ex.usageDurationDays ?? '>90'} days)`,
      detail:
        'Only 8% of pitches with stated durations exceed 90 days. Extended/perpetual rights should carry separate buyout pricing.',
    });
    alexQuestions.push({
      key: 'usage_duration',
      label: '2. Usage-Rights Duration',
      status: 'risk',
      finding: perpetualMentioned
        ? 'Perpetual / unlimited usage requested.'
        : `Extended usage term (${ex.usageDurationDays ?? '>90'} days).`,
      requiredAction: 'Request capping or separately pricing usage duration in writing (e.g., 30-day or 90-day licensing window).',
    });
    mandatoryConstraints.push(
      'Ask in writing to confirm or cap the exact usage-rights duration (flagging that extended or perpetual usage requires a separate licensing fee).'
    );
  } else if (
    ex.usageDurationUnspecified ||
    (hasPaidAds && !ex.usageDurationDays)
  ) {
    riskFlags.push({
      code: 'OPEN_ENDED_USAGE_RIGHTS',
      severity: FlagSeverity.CRITICAL,
      title: 'High Risk: Open-ended usage rights (duration missing)',
      detail: hasPaidAds
        ? `Paid-ad permissions mentioned (${ex.paidAdPermissions.join(', ')}) without a stated day limit.`
        : 'Usage or repost rights mentioned without specifying duration in days.',
    });
    alexQuestions.push({
      key: 'usage_duration',
      label: '2. Usage-Rights Duration',
      status: 'risk',
      finding: hasPaidAds
        ? `Paid-ad rights (${ex.paidAdPermissions.join(', ')}) requested with no duration specified.`
        : 'Usage rights mentioned with no end date or day count.',
      requiredAction: 'Require the exact usage-rights duration (e.g., 30, 60, or 90 days) in writing before agreeing.',
    });
    mandatoryConstraints.push(
      'Explicitly ask in writing how many days the brand may reuse the content or run paid ads (e.g., 30, 60, or 90 days), including whether Spark Ads / whitelisting is scoped separately.'
    );
  } else if (ex.usageRightsMentioned) {
    alexQuestions.push({
      key: 'usage_duration',
      label: '2. Usage-Rights Duration',
      status: 'satisfied',
      finding: `Usage duration stated: ${ex.usageDurationDays} days (${ex.usageDurationBucket} bucket).`,
      requiredAction: 'Confirm the stated usage window matches the final contract.',
    });
  } else {
    alexQuestions.push({
      key: 'usage_duration',
      label: '2. Usage-Rights Duration',
      status: 'missing',
      finding: 'Usage rights not addressed in pitch.',
      requiredAction: 'Ask in writing whether organic reposting or paid usage rights are needed and for how long.',
    });
    mandatoryConstraints.push(
      'Ask in writing whether the brand expects any content usage rights or paid ad amplification (and, if so, for what duration).'
    );
  }

  // Question 3: Covered platforms
  if (ex.platforms.length > 0) {
    alexQuestions.push({
      key: 'platforms',
      label: '3. Covered Platforms',
      status: 'satisfied',
      finding: `Platforms specified: ${ex.platforms.join(', ')}.`,
      requiredAction: 'Confirm deliverables and usage apply strictly to the listed platforms.',
    });
  } else {
    riskFlags.push({
      code: 'PLATFORMS_UNSPECIFIED',
      severity: FlagSeverity.WARNING,
      title: 'Covered platforms unspecified',
      detail: 'Pitch does not explicitly name TikTok, Instagram, or YouTube for deliverables or usage.',
    });
    alexQuestions.push({
      key: 'platforms',
      label: '3. Covered Platforms',
      status: 'missing',
      finding: 'No specific platform (TikTok, Instagram, YouTube) named.',
      requiredAction: 'Require exact platforms for posting and any ad usage in writing.',
    });
    mandatoryConstraints.push(
      'Ask in writing which exact platforms are covered for both deliverables and any usage rights (e.g., TikTok, Instagram, YouTube).'
    );
  }

  return {
    finalClassification,
    overriddenByDeterministicRule,
    overrideReason,
    safetyGateBlocked: false,
    safetyGateReason: null,
    alexQuestions,
    riskFlags,
    brandSafetyRisk,
    ftcReminderRequired,
    mandatoryConstraints,
    durationMs: Number((performance.now() - startedAt).toFixed(2)),
  };
}
