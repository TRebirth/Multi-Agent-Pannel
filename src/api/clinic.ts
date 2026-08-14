/**
 * ai-clinic Gateway client (proxied via /api in Vite).
 */

const API_BASE = ((import.meta as any).env?.VITE_API_BASE as string | undefined) || '/api';

export type HealthyAgent = {
  name?: string;
  card?: string;
  category?: string;
  description?: string;
  mcpTools?: string[];
  skills?: string[];
  healthy?: boolean;
};

export type ClinicSseEvent = {
  type: string;
  sessionId?: string;
  ts?: number;
  agent?: string;
  action?: string;
  status?: string;
  state?: string;
  detail?: string;
  msg?: string;
  error?: string;
  result?: string;
  [key: string]: unknown;
};

export async function login(
  allianceId = 'default',
  role = 'user'
): Promise<{ token: string; allianceId: string; role: string }> {
  const res = await fetch(`${API_BASE}/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ allianceId, role }),
  });
  if (!res.ok) {
    throw new Error(`login failed: ${res.status}`);
  }
  return res.json();
}

/** Registry agent names — source of truth for character count. */
export async function listAgents(): Promise<string[]> {
  const res = await fetch(`${API_BASE}/v1/registry/agents`);
  if (!res.ok) {
    throw new Error(`listAgents failed: ${res.status}`);
  }
  const data = await res.json();
  if (Array.isArray(data)) {
    return data.map(String).sort();
  }
  if (data && typeof data === 'object') {
    return Object.keys(data).sort();
  }
  return [];
}

export async function listHealthyAgents(): Promise<HealthyAgent[]> {
  const res = await fetch(`${API_BASE}/v1/registry/agents/healthy`);
  if (!res.ok) {
    throw new Error(`listHealthy failed: ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export type ClinicSession = Record<string, unknown> & {
  sessionId?: string;
  status?: string;
  state?: string;
  prompt?: string;
  pipeline?: string | string[];
  result?: string;
  error?: string;
  allianceId?: string;
  allianceCode?: string;
  startedAt?: number;
  elapsedMs?: number;
  artifacts?: Record<string, string>;
  tasks?: ClinicSessionTask[];
  trace?: ExecutionSpanView[];
  stuck?: StuckAgent[];
  inFlightAgents?: string[];
  criticalPathMs?: number;
  slowestAgent?: string;
  slowestAgentMs?: number;
  traceDegraded?: boolean;
  dags?: string[];
  routingMode?: string;
  routingReason?: string;
  routingConfidence?: number;
  routingCandidates?: string[];
  stateHistory?: string[];
  dagBatches?: unknown;
  agentRetries?: Record<string, AgentRetry> | AgentRetry[];
  recoveryReason?: string;
  tools?: unknown;
  tokenStats?: Record<string, number>;
  totalTokensIn?: number;
};

export type ClinicSessionTask = {
  id?: string;
  agent?: string;
  action?: string;
  detail?: string;
  status?: string;
  ts?: number;
  durationMs?: number;
};

export type ExecutionSpanView = {
  spanId?: string;
  parentSpanId?: string;
  sessionId?: string;
  name?: string;
  kind?: string;
  status?: string;
  startedAt?: number;
  endedAt?: number;
  durationMs?: number;
  error?: string;
  children?: ExecutionSpanView[];
  quality?: AgentQuality;
  attrs?: Record<string, unknown>;
};

export type AgentRetry = {
  agent?: string;
  attempt?: number;
  maxRetries?: number;
  status?: string;
};

export type StuckAgent = {
  agent?: string;
  sinceMs?: number;
  reason?: string;
};

export type AgentQuality = {
  overall?: number;
  degraded?: boolean;
  reason?: string;
  scores?: { name?: string; score?: number; reason?: string }[];
};

export type AgentMonitorRow = {
  name?: string;
  healthy?: boolean;
  enabled?: boolean;
  category?: string;
  description?: string;
  mcpTools?: string[];
  skills?: string[];
  calls?: number;
  failures?: number;
  timeouts?: number;
  failRate?: number;
  p50Ms?: number;
  p95Ms?: number;
  avgQuality?: number;
  topError?: string;
};

export type ToolMonitorRow = {
  name?: string;
  calls?: number;
  failures?: number;
  p50Ms?: number;
  p95Ms?: number;
};

async function authHeaders(token: string): Promise<HeadersInit> {
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function listSessions(
  token: string,
  options?: { stuck?: boolean; aggregate?: 'agent' | 'tool' }
): Promise<ClinicSession[]> {
  const query = new URLSearchParams();
  if (options?.stuck) query.set('stuck', 'true');
  if (options?.aggregate) query.set('aggregate', options.aggregate);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const res = await fetch(`${API_BASE}/v1/orchestrator/sessions${suffix}`, {
    headers: await authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`listSessions failed: ${res.status}`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function listAgentStats(token: string): Promise<AgentMonitorRow[]> {
  const rows = await listSessions(token, { aggregate: 'agent' });
  return rows as unknown as AgentMonitorRow[];
}

/** Registry 健康列表 + Orchestrator 耗时/质量聚合。不走 config 管理端，避免 Gateway 找不到 ai-clinic-config。 */
export async function listMonitorAgents(token: string): Promise<AgentMonitorRow[]> {
  const [stats, healthy] = await Promise.all([
    listAgentStats(token).catch(() => [] as AgentMonitorRow[]),
    listHealthyAgents().catch(() => [] as HealthyAgent[]),
  ]);
  const byName = new Map<string, AgentMonitorRow>();
  for (const item of healthy) {
    const name = item?.name;
    if (!name) continue;
    byName.set(name, {
      name,
      healthy: true,
      category: item.category,
      description: item.description,
      mcpTools: item.mcpTools,
      skills: item.skills,
    });
  }
  for (const row of stats) {
    const name = row.name;
    if (!name) continue;
    const prev = byName.get(name) ?? { name, healthy: false };
    byName.set(name, { ...prev, ...row, healthy: prev.healthy === true });
  }
  return [...byName.values()];
}

export async function listToolStats(token: string): Promise<ToolMonitorRow[]> {
  const rows = await listSessions(token, { aggregate: 'tool' });
  return rows as unknown as ToolMonitorRow[];
}

export async function getSession(token: string, sessionId: string): Promise<ClinicSession> {
  const res = await fetch(`${API_BASE}/v1/orchestrator/sessions/${encodeURIComponent(sessionId)}`, {
    headers: await authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`getSession failed: ${res.status}`);
  }
  return res.json();
}

/** @deprecated Prefer getSession — POST /pipeline has no GET; use session.status instead. */
export async function getPipeline(token: string): Promise<ClinicSession> {
  const res = await fetch(`${API_BASE}/v1/orchestrator/pipeline`, {
    headers: await authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`getPipeline failed: ${res.status}`);
  }
  return res.json();
}

/**
 * Subscribe to global orchestrator SSE with Authorization header
 * (native EventSource cannot set Bearer tokens).
 */
export function connectOrchestratorEvents(
  token: string,
  onEvent: (event: ClinicSseEvent) => void,
  onError?: (err: unknown) => void
): () => void {
  const controller = new AbortController();
  let closed = false;

  const run = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/orchestrator/events`, {
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`SSE connect failed: ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventName = 'message';

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n');
        buffer = chunks.pop() ?? '';

        for (const rawLine of chunks) {
          const line = rawLine.replace(/\r$/, '');
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
            continue;
          }
          if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            if (!payload) continue;
            try {
              const parsed = JSON.parse(payload) as ClinicSseEvent;
              if (!parsed.type) parsed.type = eventName;
              onEvent(parsed);
            } catch {
              // ignore malformed frames
            }
            eventName = 'message';
          }
          if (line === '') {
            eventName = 'message';
          }
        }
      }
    } catch (err) {
      if (!closed && !controller.signal.aborted) {
        onError?.(err);
      }
    }
  };

  void run();

  return () => {
    closed = true;
    controller.abort();
  };
}
