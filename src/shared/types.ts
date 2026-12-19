export enum EmailClassification {
  REAL_DEAL = 'Real Deal',
  SPAM = 'Spam',
  SCAM = 'Scam',
}

export enum DealSubType {
  PAID_OFFER = 'paid_offer',
  RATE_INQUIRY = 'rate_inquiry',
  GIFTING_AFFILIATE = 'gifting_affiliate',
  NONE = 'none',
}

export enum CompensationType {
  CASH = 'cash',
  RATE_INQUIRY = 'rate_inquiry',
  AFFILIATE = 'affiliate',
  GIFTING = 'gifting',
  MIXED = 'mixed',
  NONE = 'none',
}

export enum PlatformName {
  TIKTOK = 'TikTok',
  INSTAGRAM = 'Instagram',
  YOUTUBE = 'YouTube',
  OTHER = 'Other',
}

export enum UsageDurationBucket {
  LE_30 = '<=30',
  BETWEEN_31_90 = '31-90',
  GT_90 = '>90',
  UNSPECIFIED = 'unspecified',
  NOT_MENTIONED = 'not_mentioned',
}

export enum FlagSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

export interface SyntheticEmail {
  id: string;
  creatorName: string;
  senderName: string;
  senderRole: string;
  senderEmail: string;
  replyToEmail?: string;
  subject: string;
  receivedAt: string;
  body: string;
  threadHistory?: string[];
  groundTruth?: {
    classification: EmailClassification;
    subType: DealSubType;
    cashOffered: boolean;
    usageRightsMentioned: boolean;
    usageDurationUnspecified: boolean;
    platforms: PlatformName[];
  };
}

export interface NormalizedEmail {
  id: string;
  creatorName: string;
  senderName: string;
  senderRole: string;
  senderEmail: string;
  senderDomain: string;
  replyToEmail: string;
  replyToDomain: string;
  subject: string;
  receivedAt: string;
  cleanBody: string;
  threadContext: string;
  extractedUrls: string[];
}

export interface PreCheckFlag {
  code: string;
  severity: FlagSeverity;
  title: string;
  evidence: string;
  hardScamTrigger: boolean;
}

export interface PreCheckResult {
  normalized: NormalizedEmail;
  flags: PreCheckFlag[];
  hasHardScamTrigger: boolean;
  promptInjectionDetected: boolean;
  durationMs: number;
}

export interface DealExtraction {
  brandName: string | null;
  senderName: string | null;
  senderRole: string | null;
  productFocus: string | null;
  compensationType: CompensationType;
  cashOffered: boolean;
  statedCashAmount: string | null;
  currency: string | null;
  commissionRate: string | null;
  productValue: string | null;
  platforms: PlatformName[];
  deliverables: string | null;
  campaignTimeline: string | null;
  usageRightsMentioned: boolean;
  usageDurationDays: number | null;
  usageDurationBucket: UsageDurationBucket;
  usageDurationUnspecified: boolean;
  paidAdPermissions: string[];
  exclusivityMentioned: boolean;
}

export interface AIClassificationAndExtraction {
  classification: EmailClassification;
  subType: DealSubType;
  rationale: string;
  extraction: DealExtraction;
  durationMs: number;
}

export type QuestionStatus = 'satisfied' | 'missing' | 'risk' | 'not_applicable';

export interface AlexQuestionCheck {
  key: 'cash_payment' | 'usage_duration' | 'platforms';
  label: string;
  status: QuestionStatus;
  finding: string;
  requiredAction: string;
}

export interface GuardrailFlag {
  code: string;
  severity: FlagSeverity;
  title: string;
  detail: string;
}

export interface GuardrailResult {
  finalClassification: EmailClassification;
  overriddenByDeterministicRule: boolean;
  overrideReason: string | null;
  safetyGateBlocked: boolean;
  safetyGateReason: string | null;
  alexQuestions: AlexQuestionCheck[];
  riskFlags: GuardrailFlag[];
  brandSafetyRisk: boolean;
  ftcReminderRequired: boolean;
  mandatoryConstraints: string[];
  durationMs: number;
}

export interface ReplyDraftResult {
  suppressed: boolean;
  subject: string;
  body: string;
  toneStrategy: string;
  suppressionReason: string | null;
  durationMs: number;
}

export interface TriageResult {
  emailId: string;
  processedAt: string;
  modelUsed: string;
  totalDurationMs: number;
  stage1PreCheck: PreCheckResult;
  stage2And3AI: AIClassificationAndExtraction;
  stage4Guardrail: GuardrailResult;
  stage5Reply: ReplyDraftResult;
}

export interface ArenaAnswerRecord {
  email_id: string;
  classification: EmailClassification;
  deal_sub_type: DealSubType;
  brand_name: string | null;
  compensation_type: CompensationType;
  cash_offered: boolean;
  stated_cash_amount: string | null;
  platforms: PlatformName[];
  deliverables: string | null;
  timeline: string | null;
  usage_rights_mentioned: boolean;
  usage_duration_bucket: UsageDurationBucket;
  usage_duration_unspecified: boolean;
  paid_ad_permissions: string[];
  alex_questions_missing: string[];
  risk_flags: string[];
  reply_suppressed: boolean;
  drafted_reply: string;
  deterministic_override: boolean;
  rationale: string;
}

export interface ArenaAnswersFile {
  schema_version: '1.0';
  track: 'track-1-reply-in-5-minutes';
  generated_at: string;
  model: string;
  total_emails: number;
  answers: ArenaAnswerRecord[];
}

export interface SchemaValidationCheck {
  check: string;
  passed: boolean;
  detail: string;
}

export interface ArenaValidationReport {
  valid: boolean;
  checks: SchemaValidationCheck[];
  errors: string[];
}

export interface EvaluationMetrics {
  evaluatedCount: number;
  classificationAccuracy: number;
  subTypeAccuracy: number;
  cashDetectionAccuracy: number;
  usageFlagAccuracy: number;
  platformAccuracy: number;
  averageLatencyMs: number;
  confusionRows: Array<{
    expected: EmailClassification;
    predictedRealDeal: number;
    predictedSpam: number;
    predictedScam: number;
  }>;
  mismatches: Array<{
    emailId: string;
    subject: string;
    expected: EmailClassification;
    predicted: EmailClassification;
    fieldNotes: string[];
  }>;
}

export interface ArenaStatusPayload {
  exists: boolean;
  file: ArenaAnswersFile | null;
  validation: ArenaValidationReport | null;
  metrics: EvaluationMetrics | null;
  results: TriageResult[];
}
