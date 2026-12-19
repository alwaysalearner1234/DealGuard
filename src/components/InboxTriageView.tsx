import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react';
import {
  EmailClassification,
  SyntheticEmail,
  TriageResult,
} from '../shared/types';
import {
  classificationTextClass,
  formatCompTypeLabel,
  formatLatency,
  formatShortTime,
  formatSubTypeLabel,
  formatUsageBucketLabel,
  questionStatusMeta,
  severityTextClass,
} from '../lib/displayHelpers';

type FilterMode = 'all' | 'real_deal' | 'spam' | 'scam' | 'pending';

interface InboxTriageViewProps {
  emails: SyntheticEmail[];
  resultsById: Record<string, TriageResult>;
  selectedEmailId: string;
  onSelectEmail: (id: string) => void;
  onTriageSingle: (emailId: string) => void;
  onRunBatch: () => void;
  runningEmailId: string | null;
  isBatchRunning: boolean;
  editedDrafts: Record<string, string>;
  onUpdateDraft: (emailId: string, text: string) => void;
  onResetDraft: (emailId: string) => void;
  errorMessage: string | null;
  onDismissError: () => void;
}

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'DG';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function verdictBannerStyle(cls: EmailClassification): {
  wrapper: string;
  heading: string;
  label: string;
} {
  switch (cls) {
    case EmailClassification.REAL_DEAL:
      return {
        wrapper: 'bg-[#F0FDF4] border-[#BBF7D0]',
        heading: 'text-[#166534]',
        label: 'Real Deal',
      };
    case EmailClassification.SCAM:
      return {
        wrapper: 'bg-[#FEF2F2] border-[#FECACA]',
        heading: 'text-[#991B1B]',
        label: 'Scam Blocked',
      };
    default:
      return {
        wrapper: 'bg-[#F8FAFC] border-[#E2E8F0]',
        heading: 'text-[#334155]',
        label: 'Spam Filtered',
      };
  }
}

export function InboxTriageView({
  emails,
  resultsById,
  selectedEmailId,
  onSelectEmail,
  onTriageSingle,
  onRunBatch,
  runningEmailId,
  isBatchRunning,
  editedDrafts,
  onUpdateDraft,
  onResetDraft,
  errorMessage,
  onDismissError,
}: InboxTriageViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [traceOpen, setTraceOpen] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);

  useEffect(() => {
    setCopiedReply(false);
  }, [selectedEmailId]);

  const stats = useMemo(() => {
    let triaged = 0;
    let realDeals = 0;
    let blocked = 0;
    let nonCash = 0;
    let usageRisks = 0;

    for (const email of emails) {
      const res = resultsById[email.id];
      if (!res) continue;
      triaged++;
      const cls = res.stage4Guardrail.finalClassification;
      if (cls === EmailClassification.REAL_DEAL) {
        realDeals++;
        if (!res.stage2And3AI.extraction.cashOffered) nonCash++;
        const usageCheck = res.stage4Guardrail.alexQuestions.find(
          (q) => q.key === 'usage_duration'
        );
        if (usageCheck?.status === 'risk') usageRisks++;
      } else {
        blocked++;
      }
    }

    const pct = emails.length > 0 ? Math.round((triaged / emails.length) * 100) : 0;
    return { total: emails.length, triaged, pct, realDeals, blocked, nonCash, usageRisks };
  }, [emails, resultsById]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return emails.filter((email) => {
      const res = resultsById[email.id];
      const cls = res?.stage4Guardrail.finalClassification;

      if (filterMode === 'pending' && res) return false;
      if (filterMode === 'real_deal' && cls !== EmailClassification.REAL_DEAL) return false;
      if (filterMode === 'spam' && cls !== EmailClassification.SPAM) return false;
      if (filterMode === 'scam' && cls !== EmailClassification.SCAM) return false;

      if (!q) return true;
      return (
        email.subject.toLowerCase().includes(q) ||
        email.senderName.toLowerCase().includes(q) ||
        email.senderEmail.toLowerCase().includes(q) ||
        (res?.stage2And3AI.extraction.brandName ?? '').toLowerCase().includes(q)
      );
    });
  }, [emails, resultsById, filterMode, searchQuery]);

  const selectedEmail =
    emails.find((e) => e.id === selectedEmailId) ?? emails[0] ?? null;
  const selectedResult = selectedEmail ? resultsById[selectedEmail.id] ?? null : null;
  const isSelectedRunning = selectedEmail ? runningEmailId === selectedEmail.id : false;

  const hasCustomEdit = Boolean(
    selectedEmail &&
      selectedResult &&
      editedDrafts[selectedEmail.id] !== undefined &&
      editedDrafts[selectedEmail.id] !== selectedResult.stage5Reply.body
  );

  const activeDraftBody = selectedEmail
    ? editedDrafts[selectedEmail.id] ?? selectedResult?.stage5Reply.body ?? ''
    : '';

  const draftWordCount = activeDraftBody.trim()
    ? activeDraftBody.trim().split(/\s+/).length
    : 0;

  const handleCopyReply = async () => {
    if (!activeDraftBody.trim()) return;
    try {
      await navigator.clipboard.writeText(activeDraftBody);
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 1800);
    } catch {
      setCopiedReply(false);
    }
  };

  const filterButtons: Array<{ id: FilterMode; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'real_deal', label: 'Real Deal' },
    { id: 'spam', label: 'Spam' },
    { id: 'scam', label: 'Scam' },
    { id: 'pending', label: 'Untriaged' },
  ];

  const traceStages = selectedResult
    ? [
        {
          id: '01',
          label: 'Pre-Check & Hygiene',
          layer: 'Deterministic',
          isAI: false,
          detail: `${selectedResult.stage1PreCheck.flags.length} flag(s) · ${selectedResult.stage1PreCheck.normalized.extractedUrls.length} URL(s) · Injection ${
            selectedResult.stage1PreCheck.promptInjectionDetected ? 'detected' : 'none'
          }`,
          ms: selectedResult.stage1PreCheck.durationMs,
        },
        {
          id: '02–03',
          label: 'Classification & Extraction',
          layer: 'Gemini AI',
          isAI: true,
          detail: `${selectedResult.stage2And3AI.classification} (${formatSubTypeLabel(
            selectedResult.stage2And3AI.subType
          )}) · Grounded JSON normalized`,
          ms: selectedResult.stage2And3AI.durationMs,
        },
        {
          id: '04',
          label: 'Qualification Guardrails',
          layer: 'Deterministic',
          isAI: false,
          detail: `${selectedResult.stage4Guardrail.mandatoryConstraints.length} constraint(s) injected · Safety gate ${
            selectedResult.stage4Guardrail.safetyGateBlocked ? 'blocked' : 'open'
          }`,
          ms: selectedResult.stage4Guardrail.durationMs,
        },
        {
          id: '05',
          label: 'Reply Drafting',
          layer: selectedResult.stage5Reply.suppressed ? 'Safety Gate' : 'Gemini AI',
          isAI: !selectedResult.stage5Reply.suppressed,
          detail: selectedResult.stage5Reply.suppressed
            ? 'AI drafting skipped — external reply blocked'
            : selectedResult.stage5Reply.toneStrategy,
          ms: selectedResult.stage5Reply.durationMs,
        },
      ]
    : [];

  const maxStageMs = Math.max(
    1,
    ...traceStages.map((s) => s.ms)
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Editorial KPI band */}
      <section
        aria-label="Inbox summary metrics"
        className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-4 gap-x-6 items-center">
          <div className="lg:col-span-2 pr-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B]">Inbox triage progress</span>
              <span className="font-mono text-xs text-[#0B1120] tabular-nums">
                {stats.triaged} / {stats.total} ({stats.pct}%)
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0B1120] transition-all duration-300"
                style={{ width: `${stats.pct}%` }}
              />
            </div>
          </div>

          <div className="lg:border-l lg:border-[#E5E7EB] lg:pl-6">
            <span className="text-xs font-medium text-[#64748B]">Real deals</span>
            <div className="font-mono text-xl font-semibold text-[#15803D] tabular-nums mt-0.5">
              {stats.realDeals}
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-[#64748B]">Spam &amp; scams blocked</span>
            <div className="font-mono text-xl font-semibold text-[#B91C1C] tabular-nums mt-0.5">
              {stats.blocked}
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-[#64748B]">Non-cash pitches</span>
            <div className="font-mono text-xl font-semibold text-[#B45309] tabular-nums mt-0.5">
              {stats.nonCash}
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-[#64748B]">High-risk usage flags</span>
            <div className="font-mono text-xl font-semibold text-[#0B1120] tabular-nums mt-0.5">
              {stats.usageRisks}
            </div>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-sm text-[#991B1B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0 hover:text-[#7F1D1D]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main split workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left rail: refined pitch inbox queue */}
        <aside className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] flex flex-col lg:max-h-[calc(100vh-195px)] overflow-hidden">
          <div className="p-3.5 border-b border-[#E5E7EB] space-y-3">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search brand, sender, or subject"
                aria-label="Search emails"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F4F5F7] border border-transparent rounded-lg text-[#0B1120] placeholder:text-[#64748B] focus:bg-white focus:border-[#CBD5E1] focus:outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-0.5 p-1 bg-[#F4F5F7] rounded-lg overflow-x-auto">
              {filterButtons.map((btn) => {
                const active = filterMode === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setFilterMode(btn.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 ${
                      active
                        ? 'bg-white text-[#0B1120] shadow-[0_1px_2px_rgba(11,17,32,0.08)]'
                        : 'text-[#475569] hover:text-[#0B1120]'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9] overflow-y-auto desk-scroll flex-1">
            {filteredEmails.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[#0B1120]">No matching pitches</p>
                <p className="text-xs text-[#64748B]">
                  Try clearing your search or switching filter tabs.
                </p>
              </div>
            ) : (
              filteredEmails.map((email) => {
                const res = resultsById[email.id];
                const isSelected = selectedEmail?.id === email.id;
                const cls = res?.stage4Guardrail.finalClassification;
                const subType = res?.stage2And3AI.subType;
                const cash = res?.stage2And3AI.extraction.statedCashAmount;
                const usageRisk = res?.stage4Guardrail.alexQuestions.some(
                  (q) => q.key === 'usage_duration' && q.status === 'risk'
                );
                const brandLabel = res?.stage2And3AI.extraction.brandName || email.senderName;

                return (
                  <button
                    key={email.id}
                    type="button"
                    onClick={() => onSelectEmail(email.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors duration-150 flex items-start gap-3 ${
                      isSelected ? 'bg-[#F1F5F9]' : 'bg-white hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`w-8 h-8 rounded-lg flex items-center justify-center font-display text-[11px] font-bold shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-[#0B1120] text-white'
                          : 'bg-[#F1F5F9] text-[#334155]'
                      }`}
                    >
                      {getInitials(brandLabel)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs truncate ${
                            isSelected
                              ? 'font-bold text-[#0B1120]'
                              : 'font-semibold text-[#1E293B]'
                          }`}
                        >
                          {brandLabel}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B] tabular-nums shrink-0">
                          {formatShortTime(email.receivedAt)}
                        </span>
                      </div>

                      <div className="mt-0.5 text-[13px] font-medium text-[#0B1120] line-clamp-1">
                        {email.subject}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#64748B] truncate">
                          {res ? (
                            <>
                              <span className={`font-semibold ${classificationTextClass(cls!)}`}>
                                {cls}
                              </span>
                              {cls === EmailClassification.REAL_DEAL && subType && (
                                <>
                                  <span className="mx-1.5 text-[#CBD5E1]">·</span>
                                  <span>{formatSubTypeLabel(subType)}</span>
                                </>
                              )}
                              {usageRisk && (
                                <>
                                  <span className="mx-1.5 text-[#CBD5E1]">·</span>
                                  <span className="text-[#B91C1C] font-medium">Usage risk</span>
                                </>
                              )}
                            </>
                          ) : (
                            <span>Pending · {email.senderEmail.split('@')[1]}</span>
                          )}
                        </span>

                        {cash && (
                          <span className="font-mono text-[11px] font-semibold text-[#0B1120] tabular-nums shrink-0">
                            {cash}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Main inspector pane */}
        <section className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden">
          {!selectedEmail ? (
            <div className="p-16 text-center space-y-2">
              <Mail className="w-6 h-6 text-[#94A3B8] mx-auto" />
              <p className="text-base font-semibold text-[#0B1120]">Select a pitch to inspect</p>
              <p className="text-sm text-[#64748B]">
                Choose a synthetic brand pitch from the inbox queue to view DealGuard’s qualification brief.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {/* Inspector Header */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                    <span className="font-mono text-[#475569]">{selectedEmail.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>To {selectedEmail.creatorName}</span>
                    {selectedResult && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatLatency(selectedResult.totalDurationMs)} total
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl font-bold tracking-[-0.015em] text-[#0B1120] leading-snug text-balance">
                    {selectedEmail.subject}
                  </h2>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    From{' '}
                    <span className="font-semibold text-[#0B1120]">
                      {selectedEmail.senderName}
                    </span>
                    {selectedEmail.senderRole ? `, ${selectedEmail.senderRole}` : ''} &lt;
                    <span className="font-mono">{selectedEmail.senderEmail}</span>&gt;
                    {selectedEmail.replyToEmail &&
                      selectedEmail.replyToEmail !== selectedEmail.senderEmail && (
                        <>
                          {' '}
                          · Reply-To{' '}
                          <span className="font-mono font-medium text-[#B91C1C]">
                            {selectedEmail.replyToEmail}
                          </span>
                        </>
                      )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onTriageSingle(selectedEmail.id)}
                  disabled={isSelectedRunning || isBatchRunning}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F9FAFB] disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  {isSelectedRunning ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing</span>
                    </>
                  ) : selectedResult ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Re-run triage</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Run triage</span>
                    </>
                  )}
                </button>
              </div>

              {/* Loading state */}
              {isSelectedRunning && (
                <div className="p-6 bg-[#F9FAFB] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1120]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Running 5-stage DealGuard pipeline...</span>
                  </div>
                  <div className="h-3.5 bg-[#E5E7EB] rounded w-4/5 animate-pulse" />
                  <div className="h-3.5 bg-[#E5E7EB] rounded w-2/3 animate-pulse" />
                  <div className="h-20 bg-[#E5E7EB] rounded w-full animate-pulse" />
                </div>
              )}

              {/* Original Email Body (safely rendered as plain text) */}
              <div className="px-6 py-5 bg-[#F9FAFB] space-y-2.5">
                <div className="text-xs font-semibold text-[#64748B]">Original message</div>
                <div className="text-[14px] text-[#1E293B] whitespace-pre-wrap leading-[1.68] max-w-[70ch]">
                  {selectedEmail.body}
                </div>
              </div>

              {/* Untriaged empty state */}
              {!selectedResult && !isSelectedRunning && (
                <div className="px-6 py-12 text-center space-y-4">
                  <ShieldCheck className="w-7 h-7 text-[#64748B] mx-auto" />
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-[#0B1120]">
                      Ready for DealGuard qualification
                    </h3>
                    <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
                      Run all 5 stages to catch hidden scams or usage traps, verify Alex
                      Gunnarsson’s 3 written questions, and draft a reply in seconds.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onTriageSingle(selectedEmail.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B1120] rounded-lg hover:bg-[#1E293B] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Triage this pitch</span>
                    </button>
                    <button
                      type="button"
                      onClick={onRunBatch}
                      disabled={isBatchRunning}
                      className="px-5 py-2.5 text-sm font-medium text-[#0B1120] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F9FAFB] transition-colors"
                    >
                      Triage all {emails.length}
                    </button>
                  </div>
                </div>
              )}

              {/* Triaged Qualification Results */}
              {selectedResult && !isSelectedRunning && (
                <>
                  {/* Tinted Verdict Callout */}
                  <div className="p-6 space-y-4">
                    {(() => {
                      const style = verdictBannerStyle(
                        selectedResult.stage4Guardrail.finalClassification
                      );
                      return (
                        <div className={`border rounded-lg p-4 space-y-2 ${style.wrapper}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`text-sm font-bold ${style.heading}`}>
                              {style.label}
                              {selectedResult.stage4Guardrail.finalClassification ===
                                EmailClassification.REAL_DEAL && (
                                <span className="font-normal text-[#334155] ml-2">
                                  · {formatSubTypeLabel(selectedResult.stage2And3AI.subType)}
                                </span>
                              )}
                            </span>
                            {selectedResult.stage2And3AI.extraction.statedCashAmount && (
                              <span className="font-mono text-sm font-semibold text-[#0B1120] tabular-nums">
                                {selectedResult.stage2And3AI.extraction.statedCashAmount}
                                {selectedResult.stage2And3AI.extraction.currency
                                  ? ` ${selectedResult.stage2And3AI.extraction.currency}`
                                  : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[#1E293B] leading-relaxed">
                            {selectedResult.stage2And3AI.rationale}
                          </p>
                          {selectedResult.stage4Guardrail.overriddenByDeterministicRule &&
                            selectedResult.stage4Guardrail.overrideReason && (
                              <p className="pt-2 border-t border-[#FECACA] text-xs font-medium text-[#991B1B]">
                                {selectedResult.stage4Guardrail.overrideReason}
                              </p>
                            )}
                        </div>
                      );
                    })()}

                    {/* Flagged Risks */}
                    {selectedResult.stage4Guardrail.riskFlags.length > 0 && (
                      <div className="pt-1 space-y-2">
                        <div className="text-xs font-semibold text-[#475569]">
                          Flagged risks ({selectedResult.stage4Guardrail.riskFlags.length})
                        </div>
                        <ul className="divide-y divide-[#F1F5F9]">
                          {selectedResult.stage4Guardrail.riskFlags.map((flag, i) => (
                            <li key={`${flag.code}-${i}`} className="py-2.5 first:pt-1 last:pb-0">
                              <div className="flex flex-wrap items-baseline gap-x-2.5">
                                <span
                                  className={`text-xs font-semibold ${severityTextClass(
                                    flag.severity
                                  )}`}
                                >
                                  {flag.severity === 'critical'
                                    ? 'High risk'
                                    : flag.severity === 'warning'
                                    ? 'Caution'
                                    : 'Note'}
                                </span>
                                <span className="text-sm font-medium text-[#0B1120]">
                                  {flag.title}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#475569] font-mono break-words">
                                {flag.detail}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Deal Brief + Alex's 3 Written Questions */}
                  {selectedResult.stage4Guardrail.finalClassification ===
                    EmailClassification.REAL_DEAL && (
                    <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[#E5E7EB]">
                      <div className="p-6 space-y-3">
                        <div className="text-xs font-semibold text-[#475569]">
                          Extracted deal terms
                        </div>
                        <dl className="divide-y divide-[#F1F5F9] text-sm">
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B]">Brand</dt>
                            <dd className="text-right font-semibold text-[#0B1120]">
                              {selectedResult.stage2And3AI.extraction.brandName || 'Unspecified'}
                            </dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B]">Compensation</dt>
                            <dd className="text-right font-medium text-[#0B1120]">
                              {formatCompTypeLabel(
                                selectedResult.stage2And3AI.extraction.compensationType
                              )}
                              {selectedResult.stage2And3AI.extraction.statedCashAmount && (
                                <span className="font-mono ml-1.5 tabular-nums font-semibold">
                                  ({selectedResult.stage2And3AI.extraction.statedCashAmount})
                                </span>
                              )}
                            </dd>
                          </div>
                          {(selectedResult.stage2And3AI.extraction.commissionRate ||
                            selectedResult.stage2And3AI.extraction.productValue) && (
                            <div className="py-2.5 flex justify-between gap-4">
                              <dt className="text-[#64748B]">Non-cash terms</dt>
                              <dd className="text-right text-[#0B1120]">
                                {[
                                  selectedResult.stage2And3AI.extraction.commissionRate
                                    ? `${selectedResult.stage2And3AI.extraction.commissionRate} commission`
                                    : null,
                                  selectedResult.stage2And3AI.extraction.productValue
                                    ? `Gift ${selectedResult.stage2And3AI.extraction.productValue}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </dd>
                            </div>
                          )}
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B]">Platforms</dt>
                            <dd className="text-right font-medium text-[#0B1120]">
                              {selectedResult.stage2And3AI.extraction.platforms.length > 0
                                ? selectedResult.stage2And3AI.extraction.platforms.join(', ')
                                : 'Unspecified'}
                            </dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B] shrink-0">Deliverables</dt>
                            <dd className="text-right text-[#0B1120]">
                              {selectedResult.stage2And3AI.extraction.deliverables || 'Unspecified'}
                            </dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B] shrink-0">Timeline</dt>
                            <dd className="text-right text-[#0B1120]">
                              {selectedResult.stage2And3AI.extraction.campaignTimeline ||
                                'Unspecified'}
                            </dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-[#64748B] shrink-0">Usage rights</dt>
                            <dd className="text-right font-medium text-[#0B1120] tabular-nums">
                              {formatUsageBucketLabel(
                                selectedResult.stage2And3AI.extraction.usageDurationBucket,
                                selectedResult.stage2And3AI.extraction.usageDurationDays
                              )}
                            </dd>
                          </div>
                          {selectedResult.stage2And3AI.extraction.paidAdPermissions.length > 0 && (
                            <div className="py-2.5 flex justify-between gap-4">
                              <dt className="text-[#64748B] shrink-0">Paid-ad rights</dt>
                              <dd className="text-right text-[#0B1120]">
                                {selectedResult.stage2And3AI.extraction.paidAdPermissions.join(', ')}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      <div className="p-6 space-y-3">
                        <div className="text-xs font-semibold text-[#475569]">
                          Alex’s 3 written questions
                        </div>
                        <ul className="divide-y divide-[#F1F5F9]">
                          {selectedResult.stage4Guardrail.alexQuestions.map((q) => {
                            const meta = questionStatusMeta(q.status);
                            return (
                              <li key={q.key} className="py-3 first:pt-1 last:pb-0 space-y-1">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-sm font-semibold text-[#0B1120]">
                                    {q.label}
                                  </span>
                                  <span className={`text-xs font-semibold ${meta.textClass}`}>
                                    {meta.label}
                                  </span>
                                </div>
                                <p className="text-xs text-[#334155] leading-relaxed">
                                  {q.finding}
                                </p>
                                <p className="text-xs text-[#64748B] leading-relaxed">
                                  Action: {q.requiredAction}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}

                  {/* Stage 5: Realistic Reply Composer OR Safety Gate Block */}
                  <div className="p-6 space-y-3">
                    {selectedResult.stage5Reply.suppressed ? (
                      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-5 flex items-start gap-3.5">
                        <ShieldBan className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="text-sm font-bold text-[#991B1B]">
                            External reply suppressed by Safety Gate
                          </div>
                          <p className="text-xs text-[#7F1D1D] leading-relaxed">
                            {selectedResult.stage5Reply.suppressionReason}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="border border-[#D1D5DB] rounded-lg overflow-hidden bg-white">
                        <div className="px-4 py-2.5 bg-[#F9FAFB] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                          <div className="truncate">
                            <span className="font-semibold text-[#0B1120]">To:</span>{' '}
                            <span className="font-mono">{selectedEmail.senderEmail}</span>
                            <span className="mx-2 text-[#CBD5E1]">·</span>
                            <span className="font-semibold text-[#0B1120]">Subject:</span>{' '}
                            <span>{selectedResult.stage5Reply.subject}</span>
                          </div>
                          <span className="text-[#64748B] shrink-0">
                            {selectedResult.stage5Reply.toneStrategy}
                          </span>
                        </div>

                        <textarea
                          value={activeDraftBody}
                          onChange={(e) => onUpdateDraft(selectedEmail.id, e.target.value)}
                          rows={8}
                          aria-label="Editable drafted reply"
                          className="w-full p-4 text-[14px] text-[#0B1120] bg-white leading-[1.65] focus:outline-none resize-y"
                        />

                        <div className="px-4 py-2.5 bg-[#F9FAFB] border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-[#64748B] tabular-nums">
                            {draftWordCount} words ·{' '}
                            {hasCustomEdit ? 'Edited locally' : 'Generated by DealGuard'}
                          </div>

                          <div className="flex items-center gap-2">
                            {hasCustomEdit && (
                              <button
                                type="button"
                                onClick={() => onResetDraft(selectedEmail.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0B1120] rounded-md hover:bg-[#E5E7EB]/60 transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset draft</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleCopyReply}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B1120] rounded-md hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                            >
                              {copiedReply ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy reply</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Expandable 5-Stage Pipeline Audit Trace with latency bars */}
                  <div className="px-6 py-4 bg-[#F9FAFB]">
                    <button
                      type="button"
                      onClick={() => setTraceOpen((prev) => !prev)}
                      className="w-full flex items-center justify-between text-xs font-semibold text-[#334155] hover:text-[#0B1120] transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {traceOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                        Inspect 5-stage pipeline trace (Deterministic vs. Gemini AI)
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums inline-flex items-center gap-1">
                        {selectedResult.modelUsed} · {formatLatency(selectedResult.totalDurationMs)}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </button>

                    {traceOpen && (
                      <div className="mt-4 divide-y divide-[#E5E7EB] border-t border-[#E5E7EB] text-xs">
                        {traceStages.map((stage) => {
                          const widthPct = Math.max(4, Math.round((stage.ms / maxStageMs) * 100));
                          return (
                            <div
                              key={stage.id}
                              className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                            >
                              <div className="sm:col-span-4 flex items-baseline gap-2">
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  {stage.id}
                                </span>
                                <div>
                                  <div className="font-semibold text-[#0B1120]">{stage.label}</div>
                                  <div
                                    className={`text-[11px] font-medium ${
                                      stage.isAI ? 'text-[#1E40AF]' : 'text-[#475569]'
                                    }`}
                                  >
                                    {stage.layer}
                                  </div>
                                </div>
                              </div>

                              <div className="sm:col-span-5 text-[#475569] leading-relaxed">
                                {stage.detail}
                              </div>

                              <div className="sm:col-span-3 space-y-1">
                                <div className="sm:text-right font-mono text-[11px] text-[#0B1120] tabular-nums">
                                  {formatLatency(stage.ms)}
                                </div>
                                <div className="h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      stage.isAI ? 'bg-[#1E40AF]' : 'bg-[#0B1120]'
                                    }`}
                                    style={{ width: `${widthPct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
