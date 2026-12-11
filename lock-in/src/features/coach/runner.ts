/**
 * Runs one program generation at a time, outside any screen, so leaving the page doesn't
 * lose the program. The finished program is saved to the store; screens watch `useCoachRun`.
 */
import { create } from 'zustand';
import { DEFAULT_COACH_URL, generatePlan, type CoachMode, type CoachProgress } from '@/coach/ai';
import { hostAvailable } from '@/coach/host';
import { buildProgram } from '@/coach/expand';
import { newProgramId } from '@/coach/library';
import type { CoachAnswers, CoachFile } from '@/coach/types';
import { nextMonday, toISO } from '@/domain/dates';
import { useStore, type CoachSettings } from '@/store/store';

export function coachMode(c: CoachSettings): CoachMode {
  if (c.offline) return { kind: 'engine' };
  const key = c.apiKey?.trim();
  if (key) return { kind: 'key', apiKey: key };
  if (hostAvailable()) return { kind: 'host' };
  const url = c.serverUrl?.trim() || DEFAULT_COACH_URL;
  if (url) return { kind: 'server', url };
  return { kind: 'engine' };
}

export const MODE_LABEL: Record<CoachMode['kind'], string> = {
  server: 'CLAUDE · LOCK IN COACH',
  key: 'CLAUDE · YOUR API KEY',
  host: 'CLAUDE · ON CLAUDE.AI',
  engine: 'ON-DEVICE COACH',
};

interface RunState {
  status: 'idle' | 'running' | 'done' | 'error';
  mode?: CoachMode['kind'];
  progress?: CoachProgress;
  startedAt?: number;
  resultId?: string;
  error?: string;
  /** Reading an uploaded program rather than writing a new one. */
  upload?: boolean;
}

export const useCoachRun = create<RunState>(() => ({ status: 'idle' }));

let controller: AbortController | null = null;

export async function startRun(answers: CoachAnswers, files: CoachFile[] = []) {
  if (useCoachRun.getState().status === 'running') return;
  const store = useStore.getState();
  const mode = coachMode(store.coach);
  controller = new AbortController();
  useCoachRun.setState({ status: 'running', mode: mode.kind, startedAt: Date.now(), progress: undefined, resultId: undefined, error: undefined, upload: answers.from === 'upload' });
  try {
    const { plan, fallbackReason } = await generatePlan(answers, mode, {
      signal: controller.signal,
      files,
      onProgress: (progress) => useCoachRun.setState({ progress }),
    });
    const id = newProgramId();
    const built = buildProgram(plan, answers.days, answers.weeks, id);
    const today = store.settings.devDate ?? toISO(new Date());
    useStore.getState().saveCustomProgram({
      id,
      plan: built.plan,
      answers,
      source: plan.source,
      createdAt: new Date().toISOString(),
      startDate: nextMonday(today),
      fallbackReason,
      files: files.map((f) => ({ name: f.name, kind: f.kind, note: f.note })),
    });
    useCoachRun.setState({ status: 'done', resultId: id });
  } catch (err) {
    if (controller?.signal.aborted) useCoachRun.setState({ status: 'idle' });
    else useCoachRun.setState({ status: 'error', error: err instanceof Error ? err.message : 'Something went wrong.' });
  } finally {
    controller = null;
  }
}

export function cancelRun() {
  controller?.abort();
}

export function resetRun() {
  if (useCoachRun.getState().status !== 'running') useCoachRun.setState({ status: 'idle', progress: undefined, resultId: undefined, error: undefined });
}
