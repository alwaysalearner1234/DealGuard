import {
  CompensationType,
  DealSubType,
  EmailClassification,
  FlagSeverity,
  QuestionStatus,
  UsageDurationBucket,
} from '../shared/types';

export function formatSubTypeLabel(subType: DealSubType): string {
  switch (subType) {
    case DealSubType.PAID_OFFER:
      return 'Paid offer';
    case DealSubType.RATE_INQUIRY:
      return 'Rate inquiry';
    case DealSubType.GIFTING_AFFILIATE:
      return 'Gifting / affiliate';
    default:
      return 'None';
  }
}

export function formatCompTypeLabel(comp: CompensationType): string {
  switch (comp) {
    case CompensationType.CASH:
      return 'Cash fee';
    case CompensationType.MIXED:
      return 'Cash + product';
    case CompensationType.RATE_INQUIRY:
      return 'Rate inquiry';
    case CompensationType.AFFILIATE:
      return 'Affiliate only';
    case CompensationType.GIFTING:
      return 'Gifting only';
    default:
      return 'None stated';
  }
}

export function formatUsageBucketLabel(
  bucket: UsageDurationBucket,
  days: number | null
): string {
  if (bucket === UsageDurationBucket.NOT_MENTIONED) return 'Not mentioned';
  if (bucket === UsageDurationBucket.UNSPECIFIED) return 'Unspecified (open-ended)';
  if (bucket === UsageDurationBucket.GT_90) {
    return days ? `${days} days (>90 day tier)` : 'Extended / perpetual (>90 days)';
  }
  if (bucket === UsageDurationBucket.BETWEEN_31_90) {
    return days ? `${days} days (31-90 day tier)` : '31-90 days';
  }
  return days ? `${days} days (<=30 day tier)` : '<=30 days';
}

export function classificationTextClass(cls: EmailClassification): string {
  switch (cls) {
    case EmailClassification.REAL_DEAL:
      return 'text-[#15803D]';
    case EmailClassification.SCAM:
      return 'text-[#B91C1C]';
    default:
      return 'text-[#475569]';
  }
}

export function questionStatusMeta(status: QuestionStatus): {
  label: string;
  textClass: string;
} {
  switch (status) {
    case 'satisfied':
      return { label: 'Answered', textClass: 'text-[#15803D]' };
    case 'missing':
      return { label: 'Missing', textClass: 'text-[#B45309]' };
    case 'risk':
      return { label: 'Action required', textClass: 'text-[#B91C1C]' };
    default:
      return { label: 'Not applicable', textClass: 'text-[#64748B]' };
  }
}

export function severityTextClass(severity: FlagSeverity): string {
  switch (severity) {
    case FlagSeverity.CRITICAL:
      return 'text-[#B91C1C]';
    case FlagSeverity.WARNING:
      return 'text-[#B45309]';
    default:
      return 'text-[#475569]';
  }
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLatency(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}
