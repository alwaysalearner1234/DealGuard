import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ArenaStatusPayload, ArenaValidationReport } from '../shared/types';
import { validateArenaJsonText } from '../lib/api';
import { formatLatency } from '../lib/displayHelpers';

interface ArenaEvalViewProps {
  arenaStatus: ArenaStatusPayload;
  isBatchRunning: boolean;
  batchProgress?: { completed: number; total: number } | null;
  onRunBatch: () => void;
  errorMessage: string | null;
}

export function ArenaEvalView({
  arenaStatus,
  isBatchRunning,
  batchProgress,
  onRunBatch,
  errorMessage,
}: ArenaEvalViewProps) {
  const [jsonEditorText, setJsonEditorText] = useState('');
  const [customValidation, setCustomValidation] =
    useState<ArenaValidationReport | null>(null);
  const [validating, setValidating] = useState(false);

  useEffect(() => {
    if (arenaStatus.file) {
      setJsonEditorText(JSON.stringify(arenaStatus.file, null, 2));
      setCustomValidation(null);
    }
  }, [arenaStatus.file]);

  const activeValidation = customValidation ?? arenaStatus.validation;
  const metrics = arenaStatus.metrics;

  const handleValidate = async () => {
    if (!jsonEditorText.trim()) return;
    setValidating(true);
    try {
      const report = await validateArenaJsonText(jsonEditorText);
      setCustomValidation(report);
    } finally {
      setValidating(false);
    }
  };

  const handleDownloadAnswers = () => {
    if (arenaStatus.file) {
      const blob = new Blob([JSON.stringify(arenaStatus.file, null, 2) + '\n'], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'answers.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return;
    }
    const link = document.createElement('a');
    link.href = '/api/arena/download';
    link.download = 'answers.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const accuracyBars = metrics
    ? [
        { label: 'Class accuracy', value: metrics.classificationAccuracy },
        { label: 'Sub-type accuracy', value: metrics.subTypeAccuracy },
        { label: 'Cash detection', value: metrics.cashDetectionAccuracy },
        { label: 'Usage flag accuracy', value: metrics.usageFlagAccuracy },
        { label: 'Platform match', value: metrics.platformAccuracy },
      ]
    : [];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1120]">
            Arena evaluation &amp; answers export
          </h1>
          <p className="text-sm text-[#475569] max-w-[65ch] leading-relaxed">
            Runs DealGuard across all 15 synthetic starter-kit emails, validates strict schema
            compliance, measures accuracy against ground truth, and exports{' '}
            <code className="font-mono text-xs bg-[#E5E7EB]/70 px-1.5 py-0.5 rounded">
              arena/answers.json
            </code>
            .
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {arenaStatus.exists && (
            <button
              type="button"
              onClick={handleDownloadAnswers}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0B1120] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download answers.json</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRunBatch}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-[#1E293B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {isBatchRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="tabular-nums">
                  {batchProgress
                    ? `Evaluating ${batchProgress.completed}/${batchProgress.total}`
                    : 'Evaluating batch'}
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run full evaluation</span>
              </>
            )}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-sm text-[#991B1B]"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {!arenaStatus.exists && !isBatchRunning && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] p-12 text-center space-y-3">
          <ShieldCheck className="w-7 h-7 text-[#64748B] mx-auto" />
          <h2 className="text-lg font-semibold text-[#0B1120]">
            No evaluation run saved yet
          </h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
            Click <strong>Run full evaluation</strong> to process all 15 synthetic starter-kit
            emails live, verify schema checks, and generate{' '}
            <code className="font-mono text-xs">arena/answers.json</code>.
          </p>
        </div>
      )}

      {metrics && (
        <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
            {accuracyBars.map((item) => (
              <div key={item.label} className="space-y-2">
                <div className="text-xs font-medium text-[#64748B]">{item.label}</div>
                <div className="font-mono text-2xl font-semibold text-[#0B1120] tabular-nums">
                  {item.value}%
                </div>
                <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      item.value >= 90 ? 'bg-[#15803D]' : item.value >= 75 ? 'bg-[#0B1120]' : 'bg-[#B45309]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, item.value))}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#64748B]">Avg latency / email</div>
              <div className="font-mono text-2xl font-semibold text-[#0B1120] tabular-nums">
                {formatLatency(metrics.averageLatencyMs)}
              </div>
              <div className="text-[11px] text-[#64748B]">Target: under 5 min</div>
            </div>
          </div>
        </section>
      )}

      {(activeValidation || metrics) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0B1120]" />
                <h2 className="text-base font-semibold text-[#0B1120]">
                  Schema validation checks
                </h2>
              </div>
              {activeValidation && (
                <span
                  className={`text-xs font-semibold ${
                    activeValidation.valid ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {activeValidation.valid
                    ? 'Schema valid'
                    : `${activeValidation.errors.length} issue(s)`}
                </span>
              )}
            </div>

            {activeValidation && (
              <ul className="divide-y divide-[#F1F5F9]">
                {activeValidation.checks.map((c) => (
                  <li key={c.check} className="py-3 first:pt-1 last:pb-0 flex items-start gap-2.5">
                    {c.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0B1120]">{c.check}</div>
                      <div className="text-xs text-[#64748B] font-mono break-words mt-0.5">
                        {c.detail}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {metrics && (
            <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] p-6 space-y-5">
              <h2 className="text-base font-semibold text-[#0B1120]">
                Classification matrix ({metrics.evaluatedCount} emails)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-xs text-[#64748B]">
                      <th className="py-2.5 pr-2 text-left font-semibold">
                        Expected \ Predicted
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold">Real Deal</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Spam</th>
                      <th className="py-2.5 pl-3 text-right font-semibold">Scam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                    {metrics.confusionRows.map((row) => (
                      <tr key={row.expected}>
                        <td className="py-2.5 pr-2 font-sans font-semibold text-[#0B1120]">
                          {row.expected}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right ${
                            row.expected === 'Real Deal' && row.predictedRealDeal > 0
                              ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
                              : 'text-[#475569]'
                          }`}
                        >
                          {row.predictedRealDeal}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right ${
                            row.expected === 'Spam' && row.predictedSpam > 0
                              ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
                              : 'text-[#475569]'
                          }`}
                        >
                          {row.predictedSpam}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right ${
                            row.expected === 'Scam' && row.predictedScam > 0
                              ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
                              : 'text-[#475569]'
                          }`}
                        >
                          {row.predictedScam}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[#E5E7EB] pt-4 space-y-2">
                <h3 className="text-xs font-semibold text-[#475569]">
                  Field mismatch log ({metrics.mismatches.length})
                </h3>
                {metrics.mismatches.length === 0 ? (
                  <p className="text-xs font-medium text-[#15803D]">
                    Exact match on classification, sub-type, cash detection, usage flag, and platforms.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9] max-h-48 overflow-y-auto desk-scroll">
                    {metrics.mismatches.map((m) => (
                      <li key={m.emailId} className="py-2 space-y-0.5 text-xs">
                        <div className="font-medium text-[#0B1120]">
                          <span className="font-mono text-[#64748B] mr-1.5">{m.emailId}</span>
                          {m.subject}
                        </div>
                        <div className="font-mono text-[#B45309]">{m.fieldNotes.join(' · ')}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      <section className="bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden">
        <div className="px-6 py-4 bg-[#F9FAFB] border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0B1120]">
              arena/answers.json inspector &amp; validator
            </h2>
            <p className="text-xs text-[#64748B]">
              Paste or edit JSON below and re-validate against required keys, enums, and Safety Gate rules.
            </p>
          </div>
          <button
            type="button"
            onClick={handleValidate}
            disabled={validating || !jsonEditorText.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B1120] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F3F4F6] disabled:opacity-60 transition-colors"
          >
            {validating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Validate JSON</span>
          </button>
        </div>

        <div className="p-6 space-y-3">
          <textarea
            value={jsonEditorText}
            onChange={(e) => setJsonEditorText(e.target.value)}
            rows={14}
            spellCheck={false}
            placeholder="Run a batch evaluation or paste an arena/answers.json payload to validate..."
            aria-label="arena/answers.json content"
            className="w-full p-4 font-mono text-xs text-[#0B1120] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg leading-relaxed focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
          />

          {customValidation && customValidation.errors.length > 0 && (
            <ul className="text-xs text-[#B91C1C] font-mono space-y-1 bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5">
              {customValidation.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
