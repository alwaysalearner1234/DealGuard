import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  ArenaStatusPayload,
  SyntheticEmail,
  TriageResult,
} from './shared/types';
import { STARTER_KIT_EMAILS } from './shared/starterKit';
import {
  buildArenaAnswersFile,
  evaluateAgainstGroundTruth,
  validateArenaAnswersPayload,
} from './pipeline/schemasAndValidation';
import {
  fetchEmailsBootstrap,
  saveArenaResults,
  triageSingleEmailById,
} from './lib/api';
import { Header, WorkspaceView } from './components/Header';
import { InboxTriageView } from './components/InboxTriageView';
import { NewPitchView } from './components/NewPitchView';
import { ArenaEvalView } from './components/ArenaEvalView';
import { ArchitectureView } from './components/ArchitectureView';

const DRAFTS_STORAGE_KEY = 'reply_in_5_edited_drafts_v1';
const BATCH_CONCURRENCY = 3;

const EMPTY_ARENA: ArenaStatusPayload = {
  exists: false,
  file: null,
  validation: null,
  metrics: null,
  results: [],
};

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('inbox');
  const [emails, setEmails] = useState<SyntheticEmail[]>(STARTER_KIT_EMAILS);
  const [resultsById, setResultsById] = useState<Record<string, TriageResult>>({});
  const [arenaStatus, setArenaStatus] = useState<ArenaStatusPayload>(EMPTY_ARENA);
  const [selectedEmailId, setSelectedEmailId] = useState<string>(
    STARTER_KIT_EMAILS[0]?.id ?? ''
  );
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [runningEmailId, setRunningEmailId] = useState<string | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editedDrafts, setEditedDrafts] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(DRAFTS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let active = true;
    fetchEmailsBootstrap()
      .then((data) => {
        if (!active) return;
        if (data.emails.length > 0) {
          setEmails(data.emails);
          setSelectedEmailId((prev) => prev || data.emails[0].id);
        }
        setArenaStatus(data.arena);
        if (data.arena.results.length > 0) {
          const map: Record<string, TriageResult> = {};
          for (const r of data.arena.results) {
            map[r.emailId] = r;
          }
          setResultsById(map);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to sync saved triage results from server.'
        );
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateDraft = useCallback((emailId: string, text: string) => {
    setEditedDrafts((prev) => {
      const next = { ...prev, [emailId]: text };
      try {
        localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleResetDraft = useCallback((emailId: string) => {
    setEditedDrafts((prev) => {
      const next = { ...prev };
      delete next[emailId];
      try {
        localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleTriageSingle = useCallback(async (emailId: string) => {
    setErrorMessage(null);
    setRunningEmailId(emailId);
    try {
      const { result } = await triageSingleEmailById(emailId);
      setResultsById((prev) => ({ ...prev, [emailId]: result }));
      setEditedDrafts((prev) => {
        const next = { ...prev };
        delete next[emailId];
        return next;
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Triage failed.');
    } finally {
      setRunningEmailId(null);
    }
  }, []);

  /**
   * Executes batch evaluation progressively across individual /api/triage/single
   * requests (bounded concurrency) so serverless hosts like Vercel never hit
   * single-invocation HTTP 504 timeouts, and the UI updates live as each email finishes.
   */
  const handleRunBatch = useCallback(async () => {
    setErrorMessage(null);
    setIsBatchRunning(true);

    const starterEmails = STARTER_KIT_EMAILS;
    const total = starterEmails.length;
    setBatchProgress({ completed: 0, total });

    const collected: TriageResult[] = [];
    const failedIds: string[] = [];
    let firstError: string | null = null;
    let cursor = 0;
    let completed = 0;

    try {
      const workers = Array.from(
        { length: Math.min(BATCH_CONCURRENCY, total) },
        async () => {
          while (true) {
            const idx = cursor++;
            if (idx >= total) break;
            const target = starterEmails[idx];
            try {
              const { result } = await triageSingleEmailById(target.id);
              collected.push(result);
              setResultsById((prev) => ({ ...prev, [target.id]: result }));
            } catch (err) {
              failedIds.push(target.id);
              if (!firstError) {
                firstError = err instanceof Error ? err.message : 'Triage request failed.';
              }
            } finally {
              completed++;
              setBatchProgress({ completed, total });
            }
          }
        }
      );

      await Promise.all(workers);

      if (collected.length > 0) {
        // Keep starter-kit order for clean arena/answers.json output
        const order = new Map(starterEmails.map((e, i) => [e.id, i]));
        collected.sort((a, b) => (order.get(a.emailId) ?? 999) - (order.get(b.emailId) ?? 999));

        const modelUsed = collected[0].modelUsed;
        const file = buildArenaAnswersFile(collected, modelUsed);
        const validation = validateArenaAnswersPayload(file);
        const metrics = evaluateAgainstGroundTruth(collected, starterEmails);

        setArenaStatus({
          exists: true,
          file,
          validation,
          metrics,
          results: collected,
        });

        // Best-effort save to server disk (local Express writes arena/answers.json)
        saveArenaResults(collected).catch(() => {
          // Non-fatal on ephemeral serverless hosts; client keeps full validated JSON
        });
      }

      if (failedIds.length > 0) {
        setErrorMessage(
          `${failedIds.length} of ${total} email(s) failed (${failedIds.join(', ')}): ${
            firstError ?? 'Please retry failed items individually.'
          }`
        );
      }
    } finally {
      setIsBatchRunning(false);
      setBatchProgress(null);
    }
  }, []);

  const handleCustomEmailTriaged = useCallback(
    (email: SyntheticEmail, result: TriageResult) => {
      setEmails((prev) => [email, ...prev]);
      setResultsById((prev) => ({ ...prev, [email.id]: result }));
      setSelectedEmailId(email.id);
      setActiveView('inbox');
      setErrorMessage(null);
    },
    []
  );

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#0B1120] flex flex-col">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onRunBatch={handleRunBatch}
        isBatchRunning={isBatchRunning}
        batchProgress={batchProgress}
      />

      <main className="flex-1">
        {loadingInitial ? (
          <div className="min-h-[60vh] flex items-center justify-center gap-2.5 text-sm text-[#475569]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading DealGuard inbox...</span>
          </div>
        ) : activeView === 'inbox' ? (
          <InboxTriageView
            emails={emails}
            resultsById={resultsById}
            selectedEmailId={selectedEmailId}
            onSelectEmail={setSelectedEmailId}
            onTriageSingle={handleTriageSingle}
            onRunBatch={handleRunBatch}
            runningEmailId={runningEmailId}
            isBatchRunning={isBatchRunning}
            editedDrafts={editedDrafts}
            onUpdateDraft={handleUpdateDraft}
            onResetDraft={handleResetDraft}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
          />
        ) : activeView === 'new_pitch' ? (
          <NewPitchView onEmailTriaged={handleCustomEmailTriaged} />
        ) : activeView === 'arena' ? (
          <ArenaEvalView
            arenaStatus={arenaStatus}
            isBatchRunning={isBatchRunning}
            batchProgress={batchProgress}
            onRunBatch={handleRunBatch}
            errorMessage={errorMessage}
          />
        ) : (
          <ArchitectureView />
        )}
      </main>
    </div>
  );
}
