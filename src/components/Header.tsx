import { Loader2, Play } from 'lucide-react';

export type WorkspaceView = 'inbox' | 'new_pitch' | 'arena' | 'architecture';

interface HeaderProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onRunBatch: () => void;
  isBatchRunning: boolean;
  batchProgress?: { completed: number; total: number } | null;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'inbox', label: 'Inbox Triage' },
  { id: 'new_pitch', label: 'New Pitch' },
  { id: 'arena', label: 'Arena Eval' },
  { id: 'architecture', label: 'Architecture' },
];

export function Header({
  activeView,
  onSelectView,
  onRunBatch,
  isBatchRunning,
  batchProgress,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
      <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('inbox')}
          className="inline-flex items-center gap-2.5 font-display text-[17px] font-bold tracking-[-0.02em] text-[#0B1120] whitespace-nowrap shrink-0"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M12 2.5L4.5 5.6V11.4C4.5 16.3 7.7 20.6 12 21.8C16.3 20.6 19.5 16.3 19.5 11.4V5.6L12 2.5Z"
              fill="#0B1120"
            />
            <path
              d="M8.8 12.1L10.9 14.2L15.4 9.7"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>DealGuard</span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-5 sm:gap-8 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative h-16 flex items-center text-sm whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'font-semibold text-[#0B1120]'
                    : 'font-medium text-[#475569] hover:text-[#0B1120]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0B1120]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRunBatch}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0B1120] rounded-lg hover:bg-[#1E293B] disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(11,17,32,0.12)]"
          >
            {isBatchRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="tabular-nums">
                  {batchProgress
                    ? `Running ${batchProgress.completed}/${batchProgress.total}`
                    : 'Running'}
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run Batch</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
