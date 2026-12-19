import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

const PIPELINE_ROWS = [
  {
    stage: '01. Pre-Processing & Hygiene',
    deterministic:
      'Normalizes headers, whitespace, and Reply-To domains; extracts URLs; detects shortened links, risky TLDs, credential phishing, advance-fee traps, and prompt-injection text inside email bodies before any LLM call.',
    ai: 'Not invoked. Keeps token cost low and prevents formatting noise or injection strings from steering classification.',
  },
  {
    stage: '02. Triage Classification',
    deterministic:
      'Enforces allowed enum labels (Real Deal, Spam, Scam) and locks classification to Scam whenever a hard Stage 1 security rule triggers, recording the exact override reason.',
    ai: 'Classifies nuanced brand outreach into Real Deal, Spam, or Scam and assigns commercial tier (paid offer, rate inquiry, gifting/affiliate) with grounded rationale.',
  },
  {
    stage: '03. Deal Extraction',
    deterministic:
      'Validates strict JSON schema output; normalizes currency codes, cash figures, platform names (TikTok, Instagram, YouTube), and numeric usage-day buckets (<=30, 31-90, >90, unspecified).',
    ai: 'Extracts unstructured terms from messy prose: brand name, compensation type, deliverables, timeline, usage rights, and paid-ad permissions (Spark Ads, partnership ads, whitelisting).',
  },
  {
    stage: '04. Commercial & Risk Guardrail',
    deterministic:
      'Evaluates Alex Gunnarsson’s 3 written questions (cash payment, usage-rights duration, platforms), flags open-ended or >90-day/perpetual usage, flags brand-safety/FTC evasion risks, and produces mandatory reply constraints.',
    ai: 'Not invoked for rule evaluation. Deterministic constraints are injected directly into Stage 5 as non-negotiable drafting requirements.',
  },
  {
    stage: '05. Reply Drafting & Arena Export',
    deterministic:
      'Enforces Safety Gate (suppresses external drafts for Spam and Scam), writes validated arena/answers.json strictly inside /arena/, and runs automated schema and ground-truth evaluation checks.',
    ai: 'Drafts a concise, manager-ready reply under 150 words tailored to the deal’s commercial tier and weaving in every missing question required by Stage 4.',
  },
];

const REPORT_BENCHMARKS = [
  { metric: '57%', label: 'Pitches with no cash', detail: '1,875 of 3,286 threads offered only product or affiliate pay' },
  { metric: '25%', label: 'Mention usage rights', detail: '832 threads raised reuse/ad rights; 8% asked for >90 days' },
  { metric: '22%', label: 'Ask for creator rates', detail: '723 convertible leads asking for pricing without naming a budget' },
  { metric: '44% / 43% / 12%', label: 'Platform split', detail: 'TikTok, Instagram, and YouTube appearances across pitches' },
];

const DEMO_SCRIPT = `0:00-0:30 — The Real Problem
In OVO Talent's 2026 Creator Brand Deal Report (3,286 pitches), 57% offered no cash upfront and 25% raised usage rights—yet standard LLM wrappers blindly accept ambiguous offers or miss open-ended ad rights.

0:30-2:00 — Live End-to-End Walkthrough (DealGuard)
1. Scam Blocked (msg-005): Deterministic Stage 1 hygiene catches the Reply-To mismatch, shortened link, crypto advance fee, and embedded prompt injection. Safety Gate locks classification to Scam and suppresses the reply.
2. Gifting/Affiliate Pivot (msg-003): Classified as Real Deal (gifting_affiliate). Alex's Question #1 flags zero cash and drafts a polite pivot asking for paid budget plus an FTC disclosure note.
3. Open-Ended Spark Ads Trap (msg-002): Cash is offered ($3,200), but Spark Ads / whitelisting omits duration and platform names. Deterministic Stage 4 flags High Risk and forces the drafted reply to confirm usage duration and covered platforms in writing.

2:00-2:45 — Architecture & Arena Output
Show the clean boundary between deterministic guardrails and Gemini AI reasoning, open Arena Eval to verify arena/answers.json schema checks and accuracy metrics, and highlight next steps (brief generation, CRM deal-tracking sync, and roster matching).`;

export function ArchitectureView() {
  const [copied, setCopied] = useState(false);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_SCRIPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-10">
      <section className="space-y-3">
        <p className="text-xs font-semibold text-[#1E40AF]">
          OVO Hack 48 · Track 1 — DealGuard
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0B1120] text-balance max-w-3xl leading-[1.15]">
          Two-layer deal qualification: deterministic guardrails paired with AI reasoning
        </h1>
        <p className="text-sm sm:text-base text-[#475569] max-w-[70ch] leading-relaxed">
          Instead of forwarding raw email text directly to a single prompt, DealGuard runs every
          pitch through five separated stages. Deterministic code owns security hygiene, schema
          validation, and OVO Talent’s commercial qualification rules; Gemini reasoning handles
          nuanced interpretation, unstructured extraction, and natural manager-ready writing.
        </p>
      </section>

      <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-[#E5E7EB]">
        {REPORT_BENCHMARKS.map((item, idx) => (
          <div key={item.label} className={`space-y-1.5 ${idx > 0 ? 'lg:pl-6' : ''}`}>
            <div className="font-mono text-2xl font-semibold text-[#0B1120] tabular-nums">
              {item.metric}
            </div>
            <div className="text-sm font-semibold text-[#0B1120]">{item.label}</div>
            <p className="text-xs text-[#475569] leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.015em] text-[#0B1120]">
            Responsibility split across the 5-stage pipeline
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            Explicit disclosure of what deterministic TypeScript code handles vs. what the Gemini model handles.
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                  <th className="py-3.5 px-5 text-xs font-semibold text-[#475569] w-[24%]">
                    Pipeline stage
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold text-[#475569] w-[39%]">
                    Deterministic code (You)
                  </th>
                  <th className="py-3.5 px-5 text-xs font-semibold text-[#475569] w-[37%]">
                    AI model reasoning (Gemini)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {PIPELINE_ROWS.map((row) => (
                  <tr key={row.stage} className="align-top hover:bg-[#F9FAFB]/60 transition-colors">
                    <td className="py-4 px-5 text-sm font-semibold text-[#0B1120]">
                      {row.stage}
                    </td>
                    <td className="py-4 px-5 text-sm text-[#334155] leading-relaxed">
                      {row.deterministic}
                    </td>
                    <td className="py-4 px-5 text-sm text-[#334155] leading-relaxed">
                      {row.ai}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-xl font-bold tracking-[-0.015em] text-[#0B1120]">
            Alex Gunnarsson’s 3 written questions
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Every pitch classified as a Real Deal is audited against these three rules before
            Stage 5 drafts a reply.
          </p>
          <ol className="space-y-3 pt-2 text-sm text-[#334155]">
            <li className="border-t border-[#E5E7EB] pt-3">
              <strong className="text-[#0B1120]">01. Cash payment</strong> — Verify whether a real cash fee is named. Gifting or affiliate-only pitches trigger a polite pivot to paid budget plus an FTC disclosure reminder.
            </li>
            <li className="border-t border-[#E5E7EB] pt-3">
              <strong className="text-[#0B1120]">02. Usage-rights duration</strong> — Catch paid-ad terms (TikTok Spark Ads, Instagram partnership ads, whitelisting) that omit duration or exceed 90 days / run in perpetuity.
            </li>
            <li className="border-t border-[#E5E7EB] pt-3">
              <strong className="text-[#0B1120]">03. Covered platforms</strong> — Require explicit confirmation of TikTok, Instagram, or YouTube for both organic deliverables and paid reuse.
            </li>
          </ol>
        </div>

        <div className="lg:col-span-3 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden">
          <div className="px-5 py-4 bg-[#F9FAFB] border-b border-[#E5E7EB] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0B1120]">
                2–3 minute judge demo walkthrough script
              </h2>
              <p className="text-xs text-[#64748B]">
                Structured directly around the Track 1 Devpost rubric (synthetic data only).
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F3F4F6] whitespace-nowrap shrink-0 transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy script'}</span>
            </button>
          </div>
          <pre className="font-mono text-xs text-[#334155] whitespace-pre-wrap leading-relaxed p-5">
            {DEMO_SCRIPT}
          </pre>
        </div>
      </section>
    </div>
  );
}
