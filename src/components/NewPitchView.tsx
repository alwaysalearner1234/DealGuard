import { FormEvent, useState } from 'react';
import { AlertTriangle, ArrowRight, Loader2, Play } from 'lucide-react';
import { CUSTOM_PITCH_PRESETS } from '../shared/starterKit';
import { SyntheticEmail, TriageResult } from '../shared/types';
import { triageCustomEmail } from '../lib/api';

interface NewPitchViewProps {
  onEmailTriaged: (email: SyntheticEmail, result: TriageResult) => void;
}

export function NewPitchView({ onEmailTriaged }: NewPitchViewProps) {
  const [creatorName, setCreatorName] = useState('Maya Chen');
  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [replyToEmail, setReplyToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [activePreset, setActivePreset] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPreset = (presetIndex: number) => {
    const preset = CUSTOM_PITCH_PRESETS[presetIndex];
    if (!preset) return;
    setActivePreset(presetIndex);
    setCreatorName(preset.email.creatorName);
    setSenderName(preset.email.senderName);
    setSenderRole(preset.email.senderRole);
    setSenderEmail(preset.email.senderEmail);
    setReplyToEmail(preset.email.replyToEmail ?? '');
    setSubject(preset.email.subject);
    setBody(preset.email.body);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { email, result } = await triageCustomEmail({
        creatorName,
        senderName,
        senderRole,
        senderEmail,
        replyToEmail: replyToEmail.trim() || undefined,
        subject,
        body,
      });
      onEmailTriaged(email, result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to triage custom pitch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-4 space-y-6">
        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-[#0B1120] leading-tight text-balance">
            Test any synthetic pitch live
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Paste a made-up brand email to watch DealGuard run Stage 1 security hygiene,
            structured term extraction, Alex Gunnarsson’s 3 questions, and reply drafting.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5E7EB] pt-5">
          <div className="text-xs font-semibold text-[#475569]">One-click demo scenarios</div>
          <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-xl bg-white shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden">
            {CUSTOM_PITCH_PRESETS.map((preset, idx) => {
              const selected = activePreset === idx;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => loadPreset(idx)}
                  className={`w-full text-left p-4 transition-colors flex items-start justify-between gap-3 ${
                    selected ? 'bg-[#F1F5F9]' : 'bg-white hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-[#0B1120]">{preset.label}</div>
                    <div className="text-xs text-[#64748B] leading-relaxed">
                      {preset.description}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-[#64748B] leading-relaxed">
          Synthetic data only — avoid entering real personal emails, phone numbers, or private
          contracts.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_1px_2px_rgba(11,17,32,0.04)] overflow-hidden"
      >
        <div className="px-6 py-4 bg-[#F9FAFB] border-b border-[#E5E7EB]">
          <h2 className="text-sm font-semibold text-[#0B1120]">Incoming pitch composer</h2>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 text-sm text-[#991B1B]"
            >
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-[#334155]">Creator name</span>
              <input
                type="text"
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-[#334155]">Sender name</span>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Tessa Morgan"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-[#334155]">Sender email</span>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="partnerships@brand.example"
                required
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-[#334155]">
                Reply-To email (optional)
              </span>
              <input
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                placeholder="Same as sender if blank"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#334155]">Subject line</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brand Launch — Paid Short-Form Campaign"
              required
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-semibold text-[#334155]">Email body</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              placeholder="Paste synthetic pitch body text here..."
              required
              className="w-full p-3.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg leading-relaxed focus:bg-white focus:border-[#0B1120] focus:outline-none transition-colors"
            />
          </label>
        </div>

        <div className="px-6 py-4 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setActivePreset(null);
              setSenderName('');
              setSenderRole('');
              setSenderEmail('');
              setReplyToEmail('');
              setSubject('');
              setBody('');
              setError(null);
            }}
            className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#D1D5DB] rounded-lg hover:bg-[#F3F4F6] transition-colors"
          >
            Clear
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0B1120] rounded-lg hover:bg-[#1E293B] disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Running pipeline</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run 5-stage triage</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
