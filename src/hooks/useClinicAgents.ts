import { useCallback, useEffect, useRef, useState } from 'react';
import {
  connectOrchestratorEvents,
  getSession,
  listAgents,
  listHealthyAgents,
  listSessions,
  login,
  type ClinicSession,
  type ClinicSseEvent,
} from '../api/clinic';
import {
  activeAgentForClinicState,
  createWorkerFromAgentId,
  extractAgentIdsFromText,
  mapPipelineActivity,
  resolveAgentFromLog,
  truncateBubble,
} from '../agentProfile';
import type { MiniatureWorker } from '../types';
import type { AgentBoardTask, ClinicBoardMeta } from '../types/board';

const POLL_MS = 5000;
const SSE_RETRY_MS = 8000;
const BUBBLE_MS = 6000;
const WORKING_BUBBLE = '干活中，不要打扰我';
const MEETING_OVERFLOW_BUBBLE = '哼！抛弃我，那我去会议室';
const WORKSTATION_CAPACITY = 4;

/** Pipeline HTTP / DONE payload status — sole source of truth for LCD auto-open. */
function normalizePipelineStatus(status: unknown): string {
  return String(status ?? '').trim().toLowerCase();
}

function isPipelineCompleted(status: unknown): boolean {
  return normalizePipelineStatus(status) === 'completed';
}

function isPipelineFailed(status: unknown): boolean {
  const st = normalizePipelineStatus(status);
  return st === 'failed' || st === 'error' || st === 'timeout';
}

function artifactsFromSession(snap: ClinicSession | ClinicSseEvent | null | undefined): Record<string, string> | undefined {
  const raw = snap && typeof snap === 'object' ? (snap as { artifacts?: unknown }).artifacts : undefined;
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v != null && String(v).trim()) out[k] = String(v);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Prefer status; if memory snapshot stuck on running, fall back to state/finalState. */
function resolveEffectivePipelineStatus(snap: ClinicSession): string {
  const st = normalizePipelineStatus(snap.status);
  if (isPipelineCompleted(st) || isPipelineFailed(st)) return st;
  const state = String(snap.state ?? snap.finalState ?? '').trim().toUpperCase();
  if (state === 'COMPLETED') return 'completed';
  if (state === 'FAILED') return 'failed';
  return st;
}

export type ClinicAgentsStatus = {
  registryOnline: boolean;
  sseOnline: boolean;
  agentCount: number;
  lastError: string | null;
};

function applyActivity(
  worker: MiniatureWorker,
  activity: ReturnType<typeof mapPipelineActivity>,
  lock: boolean
): MiniatureWorker {
  const next: MiniatureWorker = {
    ...worker,
    currentZone: activity.zoneId,
    action: activity.action,
    pipelineLocked: lock,
    pipelineRevision: (worker.pipelineRevision ?? 0) + 1,
  };
  if (activity.speechBubble) {
    next.speechBubble = activity.speechBubble;
    next.speechTimer = BUBBLE_MS;
    next.lastDetail = activity.speechBubble;
  }
  return next;
}

function applyBubble(worker: MiniatureWorker, text: string | null): MiniatureWorker {
  const bubble = truncateBubble(text);
  if (!bubble) return worker;
  return {
    ...worker,
    speechBubble: bubble,
    speechTimer: BUBBLE_MS,
    lastDetail: bubble,
    pipelineRevision: (worker.pipelineRevision ?? 0) + 1,
  };
}

function stepDetail(event: ClinicSseEvent, agentId: string, step: string): string {
  const raw = String(event.detail ?? event.msg ?? event.error ?? '');
  if (raw) return raw;
  return `${agentId} · ${step}`;
}

function progressForAction(action: string): number {
  if (action === 'completed') return 100;
  if (action === 'failed' || action === 'timeout') return 100;
  if (action === 'started') return 35;
  return 10;
}

function statusForAction(action: string): AgentBoardTask['status'] {
  if (action === 'completed') return 'completed';
  if (action === 'failed' || action === 'timeout') return 'failed';
  return 'active';
}

function actionFallback(action: string): string {
  if (action === 'started') return '开始处理';
  if (action === 'completed') return '已完成';
  if (action === 'failed') return '执行失败';
  if (action === 'timeout') return '超时';
  if (action === 'skipped' || action.includes('skipped')) return '已跳过';
  return action;
}

/** Drop session-wide prompt/result so each agent card keeps its own artifact / step detail. */
function ownAgentCopy(
  preferred: Array<unknown>,
  shared: { prompt?: string | null; result?: string | null; error?: string | null },
  action: string
): string {
  const banned = [shared.prompt, shared.result, shared.error]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.replace(/\s+/g, ' ').trim());
  for (const item of preferred) {
    if (item == null) continue;
    const text = String(item).trim();
    if (!text) continue;
    const normalized = text.replace(/\s+/g, ' ').replace(/…$/, '').trim();
    const isShared = banned.some((b) => {
      if (normalized === b) return true;
      if (text.endsWith('…') && b.startsWith(normalized) && normalized.length >= 24) return true;
      return false;
    });
    if (isShared) continue;
    return text;
  }
  return actionFallback(action);
}

function liveTaskId(sessionId: string, agentId: string): string {
  return `${sessionId}:${agentId}:live`;
}

function upsertTask(list: AgentBoardTask[], task: AgentBoardTask): AgentBoardTask[] {
  const idx = list.findIndex((t) => t.id === task.id);
  if (idx < 0) return [task, ...list].slice(0, 40);
  const next = [...list];
  next[idx] = { ...next[idx], ...task };
  return next;
}

function parsePipelineAgents(pipeline: unknown): string[] {
  if (Array.isArray(pipeline)) {
    return pipeline.map(String).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof pipeline === 'string' && pipeline.trim()) {
    return pipeline.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function tasksFromSession(session: ClinicSession): AgentBoardTask[] {
  const sessionId = String(session.sessionId ?? '');
  if (!sessionId) return [];
  const ts = Number(session.startedAt ?? session.elapsedMs ?? Date.now()) || Date.now();
  const sessionStatus = String(session.status ?? session.state ?? '');
  const artifacts = session.artifacts && typeof session.artifacts === 'object' ? session.artifacts : {};
  const shared = {
    prompt: session.prompt != null ? String(session.prompt) : undefined,
    result: session.result != null ? String(session.result) : undefined,
    error: session.error != null ? String(session.error) : undefined,
  };
  const out: AgentBoardTask[] = [];

  if (Array.isArray(session.tasks)) {
    for (const raw of session.tasks) {
      const agentId = String(raw.agent ?? '');
      if (!agentId) continue;
      const action = String(raw.action ?? raw.status ?? 'completed');
      const detail = ownAgentCopy(
        [artifacts[agentId], raw.detail],
        shared,
        action
      );
      out.push({
        id: String(raw.id ?? `${sessionId}:${agentId}:${action}:${raw.ts ?? ts}`),
        sessionId,
        agentId,
        action,
        text: truncateBubble(detail, 500) || `${agentId} · ${actionFallback(action)}`,
        description: detail,
        status: statusForAction(action),
        progress: progressForAction(action),
        ts: Number(raw.ts ?? ts),
      });
    }
    return out;
  }

  const agentsInPipe = parsePipelineAgents(session.pipeline);
  const uniqueAgents = [...new Set(agentsInPipe.map((a) => a.replace(/\(skipped\)$/, '')))];

  for (const agentId of uniqueAgents) {
    const skipped = agentsInPipe.some((a) => a === `${agentId}(skipped)`);
    const action = skipped
      ? 'skipped'
      : sessionStatus === 'failed' || sessionStatus === 'FAILED'
        ? 'failed'
        : sessionStatus === 'running'
          ? 'started'
          : 'completed';
    const detail = ownAgentCopy(
      [artifacts[agentId], skipped ? `${agentId}(skipped)` : undefined],
      shared,
      action
    );

    out.push({
      id: `${sessionId}:${agentId}:hist`,
      sessionId,
      agentId,
      action,
      text: truncateBubble(String(detail), 500) || `${agentId} · ${actionFallback(action)}`,
      description: String(detail),
      status: statusForAction(action),
      progress: progressForAction(action),
      ts,
    });
  }

  return out;
}

function mergeTaskMaps(
  base: Record<string, AgentBoardTask[]>,
  incoming: AgentBoardTask[]
): Record<string, AgentBoardTask[]> {
  const next: Record<string, AgentBoardTask[]> = { ...base };
  for (const task of incoming) {
    const agentTasks = next[task.agentId] ? [...next[task.agentId]] : [];
    // Prefer live SSE task over historical hydrate for same live id
    const existingLive = agentTasks.find((t) => t.id === liveTaskId(task.sessionId, task.agentId));
    if (existingLive && task.id.endsWith(':hist')) {
      continue;
    }
    next[task.agentId] = upsertTask(agentTasks, task);
  }
  return next;
}

export function useClinicAgents() {
  const [agents, setAgents] = useState<MiniatureWorker[]>([]);
  const [tasksByAgent, setTasksByAgent] = useState<Record<string, AgentBoardTask[]>>({});
  const [boardMeta, setBoardMeta] = useState<ClinicBoardMeta>({
    activeSessionId: null,
    prompt: null,
    clinicState: null,
    sessionStatus: null,
  });
  const [lastSessionData, setLastSessionData] = useState<{
    sessionId: string;
    prompt?: string;
    result?: string;
    error?: string;
    artifacts?: Record<string, string>;
    startedAt?: number;
    elapsedMs?: number;
  } | null>(null);
  /** Bumps when a session completes — App opens LCD from this signal (avoids boardMeta race). */
  const [lcdOpenSignal, setLcdOpenSignal] = useState<{ sessionId: string; seq: number } | null>(null);
  const lcdSeqRef = useRef(0);
  const [status, setStatus] = useState<ClinicAgentsStatus>({
    registryOnline: false,
    sseOnline: false,
    agentCount: 0,
    lastError: null,
  });
  const [authToken, setAuthToken] = useState<string | null>(null);

  const requestLcdOpen = useCallback((sessionId: string) => {
    const sid = String(sessionId ?? '').trim();
    if (!sid) return;
    lcdSeqRef.current += 1;
    setLcdOpenSignal({ sessionId: sid, seq: lcdSeqRef.current });
  }, []);

  const agentsRef = useRef<MiniatureWorker[]>([]);
  const tokenRef = useRef<string | null>(null);
  const sseStopRef = useRef<(() => void) | null>(null);
  const lastActiveRef = useRef<string | null>(null);
  /** Agents seen in pipeline/SSE/sessions but maybe not in Registry */
  const pipelineSeenRef = useRef<Set<string>>(new Set());
  const tasksByAgentRef = useRef<Record<string, AgentBoardTask[]>>({});
  const boardMetaRef = useRef(boardMeta);
  useEffect(() => {
    boardMetaRef.current = boardMeta;
  }, [boardMeta]);
  useEffect(() => {
    tasksByAgentRef.current = tasksByAgent;
  }, [tasksByAgent]);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  // Mirror real task state onto each worker. Active workers must stay at desks;
  // only idle workers are allowed to roam.
  useEffect(() => {
    setAgents((prev) => {
      let changed = false;
      const activeWorkerIds = prev
        .filter((w) => tasksByAgent[w.id]?.some((t) => t.status === 'active'))
        .map((w) => w.id);
      const next = prev.map((w) => {
        const tasks = tasksByAgent[w.id];
        const active = tasks?.find((t) => t.status === 'active') || null;
        const latest = active || tasks?.[0];
        const detail = latest?.description || latest?.text || null;
        const shouldLockAtDesk = Boolean(active);
        const activeIndex = shouldLockAtDesk ? activeWorkerIds.indexOf(w.id) : -1;
        const overflowToMeeting = activeIndex >= WORKSTATION_CAPACITY;
        const nextAction = shouldLockAtDesk ? 'TYPING' : w.action;
        const nextZone = shouldLockAtDesk
          ? overflowToMeeting ? 'meeting' : 'workstations'
          : w.currentZone;
        const nextBubble = shouldLockAtDesk
          ? overflowToMeeting ? MEETING_OVERFLOW_BUBBLE : WORKING_BUBBLE
          : w.speechBubble;
        const needsDetailUpdate = Boolean(detail && detail !== w.lastDetail);
        const needsWorkStateUpdate =
          w.pipelineLocked !== shouldLockAtDesk ||
          w.currentZone !== nextZone ||
          w.action !== nextAction ||
          (shouldLockAtDesk && w.speechBubble !== nextBubble);
        if (!needsDetailUpdate && !needsWorkStateUpdate) return w;
        changed = true;
        return {
          ...w,
          lastDetail: detail || w.lastDetail,
          currentZone: nextZone,
          action: nextAction,
          speechBubble: nextBubble,
          speechTimer: shouldLockAtDesk ? BUBBLE_MS : w.speechTimer,
          pipelineLocked: shouldLockAtDesk,
          pipelineRevision: shouldLockAtDesk
            ? (w.pipelineRevision ?? 0) + 1
            : w.pipelineRevision,
        };
      });
      return changed ? next : prev;
    });
  }, [tasksByAgent]);

  const rememberPipelineAgents = useCallback((ids: string[]) => {
    for (const id of ids) {
      const clean = id.replace(/\(skipped\)$/, '').trim();
      if (clean) pipelineSeenRef.current.add(clean);
    }
  }, []);

  /** Spawn Q-character + board slot for any pipeline participant */
  const ensureAgentsOnRoster = useCallback((ids: string[]) => {
    const cleanIds = [...new Set(ids.map((id) => id.replace(/\(skipped\)$/, '').trim()).filter(Boolean))];
    if (!cleanIds.length) return;
    rememberPipelineAgents(cleanIds);
    setAgents((prev) => {
      let next = prev;
      let changed = false;
      for (const id of cleanIds) {
        if (next.some((w) => w.id === id)) continue;
        if (!changed) {
          next = [...next];
          changed = true;
        }
        next.push(createWorkerFromAgentId(id, next.length, true));
      }
      return changed ? next : prev;
    });
  }, [rememberPipelineAgents]);

  // Always show clinic pipeline roles as Q characters so they can roam & chat even before Registry
  useEffect(() => {
    ensureAgentsOnRoster(['orchestrator']);
  }, [ensureAgentsOnRoster]);

  const ensureToken = useCallback(async () => {
    if (!tokenRef.current) {
      const auth = await login();
      tokenRef.current = auth.token;
      setAuthToken(auth.token);
    }
    return tokenRef.current;
  }, []);

  const syncRoster = useCallback(async () => {
    try {
      const [names, healthyList] = await Promise.all([
        listAgents(),
        listHealthyAgents().catch(() => [] as { name: string; card: string }[]),
      ]);
      const healthySet = new Set(healthyList.map((h) => h.name));
      const useHealth = healthySet.size > 0;
      rememberPipelineAgents(names);

      setAgents((prev) => {
        const prevMap = new Map<string, MiniatureWorker>(prev.map((w) => [w.id, w]));
        const unionIds = [
          ...new Set([
            ...names,
            ...pipelineSeenRef.current,
            ...Object.keys(tasksByAgentRef.current),
            ...prev.map((w) => w.id),
          ]),
        ].sort();

        return unionIds.map((name, idx) => {
          const existing = prevMap.get(name);
          const inRegistry = names.includes(name);
          const healthy = inRegistry
            ? useHealth
              ? healthySet.has(name)
              : true
            : existing?.healthy !== false;
          if (existing) {
            return {
              ...existing,
              healthy,
              dataVolume: healthy ? existing.dataVolume ?? 500 : 80,
              name: existing.name || name,
            };
          }
          return createWorkerFromAgentId(name, idx, healthy);
        });
      });

      setStatus((s) => ({
        ...s,
        registryOnline: true,
        agentCount: Math.max(names.length, pipelineSeenRef.current.size),
        lastError: null,
      }));
    } catch (err) {
      setStatus((s) => ({
        ...s,
        registryOnline: false,
        lastError: err instanceof Error ? err.message : 'Registry 不可达',
      }));
    }
  }, [rememberPipelineAgents]);

  const syncSessions = useCallback(async () => {
    try {
      const token = await ensureToken();
      const sessions = await listSessions(token);

      // Task hydration + completion from latest session
      // status field matches POST /api/v1/orchestrator/pipeline response.status
      const hydrated: AgentBoardTask[] = [];
      const top = sessions.slice(0, 1);
      let latestSnap: ClinicSession | null = null;
      for (const s of top) {
        const sid = String(s.sessionId ?? '');
        let full = s;
        if (sid) {
          try {
            full = await getSession(token, sid);
          } catch {
            full = s;
          }
        }
        latestSnap = full;
        const sessionTasks = tasksFromSession(full);
        hydrated.push(...sessionTasks);
        rememberPipelineAgents([
          ...sessionTasks.map((t) => t.agentId),
          ...parsePipelineAgents(full.pipeline),
          ...Object.keys(full.artifacts && typeof full.artifacts === 'object' ? full.artifacts : {}),
        ]);
      }

      if (hydrated.length) {
        ensureAgentsOnRoster(hydrated.map((t) => t.agentId));
        setTasksByAgent((prev) => mergeTaskMaps(prev, hydrated));
      }

      if (latestSnap) {
        const snap = latestSnap;
        const st = resolveEffectivePipelineStatus(snap);
        const sessionId = String(snap.sessionId ?? '');
        if (sessionId && (isPipelineCompleted(st) || isPipelineFailed(st))) {
          setBoardMeta((m) => ({
            ...m,
            activeSessionId: sessionId,
            prompt: snap.prompt != null ? String(snap.prompt) : m.prompt,
            clinicState: isPipelineCompleted(st) ? 'COMPLETED' : 'FAILED',
            sessionStatus: st,
          }));
          setLastSessionData({
            sessionId,
            prompt: snap.prompt != null ? String(snap.prompt) : undefined,
            result: snap.result != null ? String(snap.result) : undefined,
            artifacts: artifactsFromSession(snap),
            error: isPipelineFailed(st)
              ? String(snap.error ?? st)
              : undefined,
            startedAt: typeof snap.startedAt === 'number' ? snap.startedAt : undefined,
            elapsedMs: typeof snap.elapsedMs === 'number' ? snap.elapsedMs : undefined,
          });
          if (isPipelineCompleted(st)) {
            requestLcdOpen(sessionId);
          }
        } else if (sessionId && st) {
          setBoardMeta((m) => {
            // Stale in-memory snapshot often stays "running" after DONE.
            // Never downgrade a terminal completed/failed session via poll.
            const sameSession = m.activeSessionId === sessionId;
            const terminal =
              (m.clinicState === 'COMPLETED' && m.sessionStatus === 'completed')
              || (m.clinicState === 'FAILED' && isPipelineFailed(m.sessionStatus));
            if (st === 'running' && sameSession && terminal) {
              return m;
            }
            return {
              ...m,
              activeSessionId: sessionId,
              prompt: snap.prompt != null ? String(snap.prompt) : m.prompt,
              sessionStatus: st,
              // Clear terminal flag only when a genuinely new run starts
              clinicState: st === 'running' ? null : m.clinicState,
            };
          });
        }
      }
    } catch {
      // sessions require JWT; ignore if SSE-only
    }
  }, [ensureToken, ensureAgentsOnRoster, rememberPipelineAgents, requestLcdOpen]);

  const applyStepToBoard = useCallback((event: ClinicSseEvent, agentId: string, step: string, detail: string) => {
    const meta = boardMetaRef.current;
    const sessionId = String(event.sessionId ?? meta.activeSessionId ?? 'unknown');
    const id = liveTaskId(sessionId, agentId);
    const own = ownAgentCopy([detail], { prompt: meta.prompt }, step);
    const task: AgentBoardTask = {
      id,
      sessionId,
      agentId,
      action: step,
      text: truncateBubble(own, 500) || `${agentId} · ${actionFallback(step)}`,
      description: own,
      status: statusForAction(step),
      progress: progressForAction(step),
      ts: Number(event.ts ?? Date.now()),
    };
    setTasksByAgent((prev) => {
      const list = prev[agentId] ? [...prev[agentId]] : [];
      return { ...prev, [agentId]: upsertTask(list, task) };
    });
    setBoardMeta((m) => ({
      ...m,
      activeSessionId: sessionId !== 'unknown' ? sessionId : m.activeSessionId,
    }));
  }, []);

  const handleSse = useCallback((event: ClinicSseEvent) => {
    const type = event.type;
    if (type === 'PING') return;

    setStatus((s) => ({ ...s, sseOnline: true }));

    if (event.sessionId) {
      setBoardMeta((m) => ({
        ...m,
        activeSessionId: String(event.sessionId),
      }));
    }

    if (type === 'LOG') {
      const msg = truncateBubble(String(event.msg ?? ''), 200);
      if (!msg) return;
      const mentioned = extractAgentIdsFromText(msg);
      if (mentioned.length) ensureAgentsOnRoster(mentioned);

      setAgents((prev) => {
        const ids = prev.map((w) => w.id);
        const targetId = resolveAgentFromLog(msg, ids, lastActiveRef.current);
        if (!targetId) return prev;
        ensureAgentsOnRoster([targetId]);
        const roster = prev.some((w) => w.id === targetId)
          ? prev
          : [...prev, createWorkerFromAgentId(targetId, prev.length, true)];
        return roster.map((w) => (w.id === targetId ? applyBubble(w, msg) : w));
      });
      setTasksByAgent((prev) => {
        const allAgentIds = [
          ...agentsRef.current.map((a) => a.id),
          ...Object.keys(prev),
          ...mentioned,
        ];
        const targetId = resolveAgentFromLog(msg, allAgentIds, lastActiveRef.current);
        if (!targetId) return prev;
        const list = prev[targetId] ? [...prev[targetId]] : [];
        if (!list.length) {
          const sessionId = String(event.sessionId ?? boardMetaRef.current.activeSessionId ?? 'unknown');
          const task: AgentBoardTask = {
            id: liveTaskId(sessionId, targetId),
            sessionId,
            agentId: targetId,
            action: 'log',
            text: truncateBubble(msg, 500) || msg,
            description: msg,
            status: 'active',
            progress: 35,
            ts: Number(event.ts ?? Date.now()),
          };
          return { ...prev, [targetId]: [task] };
        }
        const active = list.find((t) => t.status === 'active') || list[0];
        if (!active) return prev;
        const updated = {
          ...active,
          description: msg,
          text: truncateBubble(msg, 500) || active.text,
          ts: Number(event.ts ?? Date.now()),
        };
        return { ...prev, [targetId]: upsertTask(list, updated) };
      });
      return;
    }

    if (type === 'STEP') {
      const agentId = String(event.agent ?? '');
      const step = String(event.action ?? event.status ?? '');
      if (!agentId || !step) return;
      lastActiveRef.current = agentId;
      const detail = stepDetail(event, agentId, step);
      ensureAgentsOnRoster([agentId]);
      applyStepToBoard(event, agentId, step, detail);

      setAgents((prev) => {
        const roster = prev.some((w) => w.id === agentId)
          ? prev
          : [...prev, createWorkerFromAgentId(agentId, prev.length, true)];
        return roster.map((w) => {
          if (w.id !== agentId) return w;
          if (step === 'started') {
            return applyActivity(w, mapPipelineActivity(agentId, 'started', detail), true);
          }
          if (step === 'completed') {
            return applyActivity(w, mapPipelineActivity(agentId, 'completed', detail), false);
          }
          if (step === 'failed' || step === 'timeout') {
            return applyActivity(w, mapPipelineActivity(agentId, 'failed', detail), false);
          }
          return applyBubble(w, detail);
        });
      });
      return;
    }

    if (type === 'STATE') {
      const clinicState = String(event.state ?? '');
      if (!clinicState) return;
      const activeId = activeAgentForClinicState(clinicState);
      if (activeId) {
        lastActiveRef.current = activeId;
        ensureAgentsOnRoster([activeId]);
      }

      // State-machine COMPLETED/FAILED ≠ pipeline response status.
      // LCD only opens when DONE / session snapshot has status === "completed".
      const terminalSm = clinicState === 'COMPLETED' || clinicState === 'FAILED';
      if (!terminalSm) {
        setBoardMeta((m) => ({ ...m, clinicState, sessionStatus: 'running' }));
      }

      setAgents((prev) => {
        let roster = prev;
        if (activeId && !roster.some((w) => w.id === activeId)) {
          roster = [...roster, createWorkerFromAgentId(activeId, roster.length, true)];
        }
        return roster.map((w) => {
          if (terminalSm) {
            const speak =
              w.id === activeId ||
              w.id === 'orchestrator' ||
              (activeId == null && w.id === roster[0]?.id);
            if (speak) {
              return applyActivity(
                w,
                mapPipelineActivity(w.id, clinicState === 'FAILED' ? 'error' : 'idle', clinicState),
                false
              );
            }
            return { ...w, pipelineLocked: false };
          }
          if (activeId && w.id === activeId) {
            return applyActivity(w, mapPipelineActivity(w.id, 'state', clinicState), true);
          }
          if (activeId && w.id !== activeId && w.pipelineLocked) {
            return { ...w, pipelineLocked: false };
          }
          return w;
        });
      });
      return;
    }

    if (type === 'DONE') {
      const statusVal = normalizePipelineStatus(event.status);
      const resultRaw = event.result != null ? String(event.result) : '';
      const result = truncateBubble(resultRaw, 200);
      const detail = result || statusVal || null;
      const ok = isPipelineCompleted(statusVal);
      const failed = isPipelineFailed(statusVal);
      const sessionId = String(event.sessionId ?? '');
      const pipelineAgents = parsePipelineAgents(event.pipeline);
      if (pipelineAgents.length) ensureAgentsOnRoster(pipelineAgents);

      // Same contract as POST /api/v1/orchestrator/pipeline response.status
      if (sessionId && (ok || failed)) {
        setBoardMeta((m) => ({
          ...m,
          activeSessionId: sessionId,
          sessionStatus: statusVal,
          clinicState: ok ? 'COMPLETED' : 'FAILED',
        }));
        setLastSessionData({
          sessionId,
          prompt: boardMetaRef.current.prompt ?? undefined,
          result: resultRaw || undefined,
          artifacts: artifactsFromSession(event),
          error: failed ? String(event.error ?? (resultRaw || statusVal)) : undefined,
          elapsedMs: typeof event.elapsedMs === 'number' ? event.elapsedMs : undefined,
        });
        if (ok) {
          requestLcdOpen(sessionId);
        }
      } else if (ok && !sessionId) {
        // DONE without sessionId — still mark completed so UI can recover via poll
        setBoardMeta((m) => ({
          ...m,
          sessionStatus: statusVal,
          clinicState: 'COMPLETED',
        }));
      } else if (statusVal) {
        setBoardMeta((m) => ({
          ...m,
          sessionStatus: statusVal,
        }));
      }

      if (sessionId) {
        const arts = artifactsFromSession(event) || {};
        setTasksByAgent((prev) => {
          const next: Record<string, AgentBoardTask[]> = {};
          for (const [agentId, list] of Object.entries(prev as Record<string, AgentBoardTask[]>)) {
            next[agentId] = list.map((t) => {
              if (t.sessionId !== sessionId || t.status !== 'active') return t;
              const own = ownAgentCopy(
                [arts[agentId], t.description],
                {
                  prompt: boardMetaRef.current.prompt,
                  result: resultRaw,
                  error: failed ? String(event.error ?? resultRaw) : undefined,
                },
                ok ? 'completed' : 'failed'
              );
              return {
                ...t,
                status: ok ? 'completed' : 'failed',
                progress: 100,
                action: ok ? 'completed' : 'failed',
                description: own,
                text: truncateBubble(own, 500) || t.text,
                ts: Number(event.ts ?? Date.now()),
              };
            });
          }
          return next;
        });
      }

      setAgents((prev) =>
        prev.map((w) => {
          const speak =
            w.id === lastActiveRef.current ||
            w.id === 'orchestrator' ||
            pipelineAgents.includes(w.id) ||
            w.id === prev[0]?.id;
          if (!speak) return { ...w, pipelineLocked: false };
          return applyActivity(w, mapPipelineActivity(w.id, ok ? 'idle' : 'error', detail), false);
        })
      );
      return;
    }

    if (type === 'ERROR') {
      const err = truncateBubble(String(event.error ?? ''), 200);
      setBoardMeta((m) => ({ ...m, sessionStatus: 'failed', clinicState: 'FAILED' }));
      setAgents((prev) =>
        prev.map((w) => {
          const speak =
            w.id === 'orchestrator' ||
            w.id === lastActiveRef.current ||
            prev.length === 1;
          if (!speak) return { ...w, pipelineLocked: false };
          return applyActivity(w, mapPipelineActivity(w.id, 'error', err), false);
        })
      );
    }
  }, [applyStepToBoard, ensureAgentsOnRoster, requestLcdOpen]);

  const startSse = useCallback(async () => {
    try {
      await ensureToken();
      sseStopRef.current?.();
      sseStopRef.current = connectOrchestratorEvents(
        tokenRef.current!,
        handleSse,
        () => {
          setStatus((s) => ({ ...s, sseOnline: false }));
          window.setTimeout(() => {
            void startSse();
          }, SSE_RETRY_MS);
        }
      );
      setStatus((s) => ({ ...s, sseOnline: true, lastError: null }));
    } catch (err) {
      setStatus((s) => ({
        ...s,
        sseOnline: false,
        lastError: err instanceof Error ? err.message : 'SSE 连接失败',
      }));
      window.setTimeout(() => {
        void startSse();
      }, SSE_RETRY_MS);
    }
  }, [ensureToken, handleSse]);

  useEffect(() => {
    void syncRoster();
    void syncSessions();
    const poll = window.setInterval(() => {
      void syncRoster();
      void syncSessions();
    }, POLL_MS);
    void startSse();

    return () => {
      window.clearInterval(poll);
      sseStopRef.current?.();
      sseStopRef.current = null;
    };
  }, [syncRoster, syncSessions, startSse]);

  return {
    agents,
    status,
    token: authToken,
    tasksByAgent,
    boardMeta,
    lastSessionData,
    lcdOpenSignal,
    refresh: async () => {
      await syncRoster();
      await syncSessions();
    },
  };
}
