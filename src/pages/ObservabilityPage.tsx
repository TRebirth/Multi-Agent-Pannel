import { type ReactNode, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  GitBranch,
  Gauge,
  RefreshCw,
  RotateCw,
  Wrench,
  Cpu,
  XCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  type AgentMonitorRow,
  type AgentQuality,
  type ClinicSession,
  type ClinicSessionTask,
  type ExecutionSpanView,
  type AgentRetry,
  type StuckAgent,
  type ToolMonitorRow,
} from '../api/clinic';
import { useObservability } from '../hooks/useObservability';

const KIND_TONE: Record<string, string> = {
  AGENT: 'bg-indigo-500',
  MCP: 'bg-amber-500',
  HUB: 'bg-violet-500',
  HITL: 'bg-rose-500',
  CRITIQUE: 'bg-teal-500',
  ROUTING: 'bg-slate-400',
  DAG_BATCH: 'bg-sky-500',
};

const KIND_LABEL: Record<string, string> = {
  AGENT: '智能体',
  MCP: 'MCP 工具',
  HUB: '模型 Hub',
  HITL: '人工审批',
  CRITIQUE: '质检',
  ROUTING: '路由',
  DAG_BATCH: '并行批次',
};

const STATUS_TEXT: Record<string, string> = {
  OK: 'text-emerald-700',
  STARTED: 'text-indigo-600',
  FAILED: 'text-rose-600',
  TIMEOUT: 'text-amber-700',
  STUCK: 'text-rose-700',
  SKIPPED: 'text-slate-400',
  completed: 'text-emerald-700',
  degraded: 'text-amber-700',
  failed: 'text-rose-600',
  timeout: 'text-amber-700',
  started: 'text-indigo-600',
  retrying: 'text-indigo-600',
};

const STATUS_LABEL: Record<string, string> = {
  OK: '成功',
  STARTED: '进行中',
  FAILED: '失败',
  TIMEOUT: '超时',
  STUCK: '卡住',
  SKIPPED: '跳过',
  completed: '完成',
  degraded: '降级',
  failed: '失败',
  timeout: '超时',
  started: '开始',
  retrying: '重试中',
};

const REASON_LABEL: Record<string, string> = {
  waiting_agent_response: '等待智能体响应',
  hitl_waiting: '等待人工审批',
  critique_loop: '质检回路中',
  mq_unacked: '消息未确认',
};

const SCORE_LABEL: Record<string, string> = {
  overall: '综合',
  correctness: '正确性',
  completeness: '完整性',
  grounding: '依据',
  format: '格式',
};

function qualityTone(score?: number): string {
  const n = Number(score ?? 0);
  if (n >= 80) return 'bg-emerald-500';
  if (n >= 60) return 'bg-amber-400';
  return 'bg-rose-500';
}

function qualityText(score?: number): string {
  const n = Number(score ?? 0);
  if (n >= 80) return 'text-emerald-700';
  if (n >= 60) return 'text-amber-700';
  return 'text-rose-700';
}

function statusChip(status?: string): string {
  const raw = String(status ?? '').toLowerCase();
  if (raw === 'running' || raw === 'started' || raw === 'recovering' || raw === 'retrying') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-100';
  }
  if (raw === 'failed' || raw === 'error' || raw === 'stuck') {
    return 'bg-rose-50 text-rose-700 border-rose-100';
  }
  if (raw === 'timeout' || raw === 'degraded') return 'bg-amber-50 text-amber-800 border-amber-100';
  if (raw === 'ok' || raw === 'completed') return 'bg-emerald-50 text-emerald-700 border-emerald-100';
  return 'bg-slate-50 text-slate-600 border-slate-100';
}

function avgSpanQuality(spans: ExecutionSpanView[]): number | null {
  const scores: number[] = [];
  const walk = (list: ExecutionSpanView[]) => {
    for (const span of list) {
      const q = span.quality?.overall;
      if (typeof q === 'number') scores.push(q);
      if (span.children?.length) walk(span.children);
    }
  };
  walk(spans);
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

function agentShortName(name?: string): string {
  return String(name || '').replace(/^agent\./, '');
}

function formatMs(ms?: number): string {
  if (ms == null || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return String(ts);
  }
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value];
  return [];
}

function parseAgentList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => parseAgentList(item));
  }
  if (typeof value !== 'string' || !value.trim()) return [];
  const raw = value.trim();
  if (raw.startsWith('[')) {
    try {
      return parseAgentList(JSON.parse(raw));
    } catch {
      /* stored as comma-separated */
    }
  }
  return raw.split(',').map((part) => part.trim()).filter(Boolean);
}

function pipelineBatches(session: ClinicSession): string[][] {
  const rawBatches = session.dagBatches;
  if (Array.isArray(rawBatches) && rawBatches.length > 0) {
    const batches = rawBatches
      .map((batch) => parseAgentList(batch))
      .filter((batch) => batch.length > 0);
    if (batches.length > 0) return batches;
  }
  const planned = parseAgentList(session.dags);
  if (planned.length > 0) return planned.map((name) => [name]);
  const executed = parseAgentList(session.pipeline);
  return executed.map((name) => [name]);
}

function pipelinePreview(session: ClinicSession): string {
  return pipelineBatches(session)
    .map((batch) => batch.map((name) => agentShortName(name)).join(' / '))
    .join(' → ');
}

function matchAgentSpan(spans: ExecutionSpanView[], agentName: string): ExecutionSpanView | undefined {
  const short = agentShortName(agentName).replace(/\(skipped\)$/i, '');
  for (let i = spans.length - 1; i >= 0; i -= 1) {
    if (agentShortName(spans[i].name) === short) {
      return spans[i];
    }
  }
  return undefined;
}

function asRetries(session: ClinicSession): AgentRetry[] {
  const raw = session.agentRetries;
  if (Array.isArray(raw)) {
    return raw.filter((row) => row && typeof row === 'object') as AgentRetry[];
  }
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, AgentRetry>);
  }
  return [];
}

function retryOf(retries: AgentRetry[], agentName: string): AgentRetry | undefined {
  const short = agentShortName(agentName);
  return retries.find((row) => agentShortName(String(row.agent)) === short);
}

function spanRetryMeta(span: ExecutionSpanView): { attempt: number; maxRetries: number; retry: boolean } {
  const attrs = span.attrs && typeof span.attrs === 'object' ? span.attrs : {};
  const attempt = Number(attrs.attempt ?? 0);
  const maxRetries = Number(attrs.maxRetries ?? 0);
  return {
    attempt,
    maxRetries,
    retry: attrs.retry === true || attempt > 1,
  };
}

function RetryBadge({
  attempt,
  maxRetries,
  status,
}: {
  attempt?: number;
  maxRetries?: number;
  status?: string;
}) {
  const current = Number(attempt ?? 0);
  const cap = Number(maxRetries ?? 0);
  const kind = String(status || '');
  if (current <= 1 && kind !== 'retrying' && kind !== 'exhausted' && kind !== 'recovered') {
    return null;
  }
  const label =
    kind === 'retrying'
      ? `重试中 ${Math.max(1, current - 1)}/${cap}`
      : kind === 'exhausted'
        ? `重试耗尽 ${cap}/${cap}`
        : kind === 'recovered'
          ? `重试成功 ${Math.max(1, current - 1)}/${cap}`
          : current > 1
            ? `第 ${current} 次`
            : null;
  if (!label) return null;
  const tone =
    kind === 'exhausted'
      ? 'bg-rose-50 text-rose-700 border-rose-100'
      : kind === 'recovered'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
        : 'bg-indigo-50 text-indigo-700 border-indigo-100';
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-medium border rounded-full px-1.5 py-0.5 ${tone}`}>
      <RotateCw className={`w-3 h-3 ${kind === 'retrying' ? 'animate-spin' : ''}`} />
      {label}
    </span>
  );
}

function pipelineStepStatus(
  name: string,
  spans: ExecutionSpanView[],
  inFlight: string[],
  executed: string[],
  stuck: StuckAgent[],
  sessionStatus: string
): string {
  const short = agentShortName(name).replace(/\(skipped\)$/i, '');
  if (stuck.some((item) => agentShortName(String(item.agent)) === short)) return 'STUCK';
  if (inFlight.some((item) => agentShortName(item) === short)) return 'STARTED';
  const span = matchAgentSpan(spans, name);
  if (span?.status) return String(span.status);
  if (executed.some((item) => agentShortName(item) === short)) return 'OK';
  const st = sessionStatus.toLowerCase();
  if (st === 'completed') return 'SKIPPED';
  if (st === 'failed' || st === 'error') return 'SKIPPED';
  return '';
}

function toolEntries(value: unknown): { agent: string; tools: string[] }[] {
  if (Array.isArray(value)) {
    return [{ agent: 'session', tools: value.map(String) }];
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).map(([agent, tools]) => ({
      agent,
      tools: Array.isArray(tools) ? tools.map(String) : tools != null ? [String(tools)] : [],
    }));
  }
  return [];
}

function statusLabel(status?: string): string {
  const raw = String(status ?? '');
  if (STATUS_LABEL[raw]) return STATUS_LABEL[raw];
  const lower = raw.toLowerCase();
  if (lower === 'running' || lower === 'recovering' || lower === 'retrying') return '运行中';
  if (lower === 'completed') return '完成';
  if (lower === 'degraded') return '降级';
  if (lower === 'failed' || lower === 'error') return '失败';
  return status || '未知';
}

function asSpans(session: ClinicSession): ExecutionSpanView[] {
  const trace = session.trace;
  if (Array.isArray(trace) && trace.length > 0) {
    return trace.map((item) => {
      const raw = item as ExecutionSpanView & {
        agent?: string;
        spans?: ExecutionSpanView[];
      };
      if (raw.name) {
        return { ...raw, children: Array.isArray(raw.children) ? raw.children : [] };
      }
      if (raw.agent) {
        return {
          name: `agent.${raw.agent}`,
          kind: 'AGENT',
          status: String(raw.status || ''),
          durationMs: Number(raw.durationMs ?? 0),
          startedAt: raw.startedAt,
          endedAt: raw.endedAt,
          error: raw.error,
          children: Array.isArray(raw.spans) ? raw.spans : [],
          quality: raw.quality,
        };
      }
      return raw;
    });
  }
  const tasks = Array.isArray(session.tasks) ? session.tasks : [];
  return tasks.map((task: ClinicSessionTask) => ({
    name: task.agent ? `agent.${task.agent}` : 'task',
    kind: 'AGENT',
    status: String(task.status || task.action || ''),
    durationMs: Number(task.durationMs ?? 0),
    error: task.action === 'failed' || task.action === 'timeout' ? task.detail : undefined,
    children: [],
  }));
}

function maxDuration(spans: ExecutionSpanView[]): number {
  let max = 1;
  const walk = (list: ExecutionSpanView[]) => {
    for (const span of list) {
      const d = Number(span.durationMs ?? 0);
      if (d > max) max = d;
      if (span.children?.length) walk(span.children);
    }
  };
  walk(spans);
  return max;
}

function countSpans(spans: ExecutionSpanView[]): { total: number; failed: number; mcp: number; hub: number } {
  let total = 0;
  let failed = 0;
  let mcp = 0;
  let hub = 0;
  const walk = (list: ExecutionSpanView[]) => {
    for (const span of list) {
      total += 1;
      const status = String(span.status || '').toUpperCase();
      if (status === 'FAILED' || status === 'TIMEOUT' || status === 'STUCK') failed += 1;
      const kind = String(span.kind || '').toUpperCase();
      if (kind === 'MCP') mcp += 1;
      if (kind === 'HUB') hub += 1;
      if (span.children?.length) walk(span.children);
    }
  };
  walk(spans);
  return { total, failed, mcp, hub };
}

export function ObservabilityPage({ token }: { token: string | null }) {
  const {
    agents,
    tools,
    sessions,
    stuckOnly,
    setStuckOnly,
    selectedId,
    detail,
    error,
    loading,
    selectSession,
    refresh,
  } = useObservability(token);

  const stuckCount = sessions.filter((s) => {
    const st = String(s.status).toLowerCase();
    return Array.isArray(s.stuck) && s.stuck.length > 0 && st === 'running';
  }).length;
  const runningCount = sessions.filter((s) => String(s.status).toLowerCase() === 'running').length;
  const failedCount = sessions.filter((s) => {
    const st = String(s.status).toLowerCase();
    return st === 'failed' || st === 'error' || st === 'degraded';
  }).length;
  const healthyCount = agents.filter((row) => row.healthy).length;
  const slowestP95 = agents.reduce((max, row) => Math.max(max, Number(row.p95Ms ?? 0)), 0);
  const qualityRows = agents.filter((row) => row.avgQuality != null);
  const avgQuality =
    qualityRows.length === 0
      ? null
      : Math.round(qualityRows.reduce((sum, row) => sum + Number(row.avgQuality), 0) / qualityRows.length);

  return (
    <div className="h-full w-full bg-slate-50 flex flex-col overflow-hidden">
      <header className="shrink-0 px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-800 tracking-tight">智能体监控</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            调用链 · 卡住原因 · 每步耗时 / 质量分 · MCP 工具 · 产物
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50"
          aria-label="刷新监控数据"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          刷新
        </button>
      </header>

      <div className="grid grid-cols-6 gap-2 px-5 py-3 shrink-0">
        <Kpi icon={<Activity className="w-4 h-4 text-indigo-600" />} label="运行中" value={String(runningCount)} />
        <Kpi
          icon={<AlertTriangle className="w-4 h-4 text-rose-600" />}
          label="卡住"
          value={String(stuckCount)}
          warn={stuckCount > 0}
        />
        <Kpi icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} label="失败会话" value={String(failedCount)} />
        <Kpi
          icon={<Cpu className="w-4 h-4 text-slate-600" />}
          label="在线智能体"
          value={`${healthyCount}/${agents.length}`}
        />
        <Kpi icon={<Clock3 className="w-4 h-4 text-amber-600" />} label="最慢 P95" value={formatMs(slowestP95)} />
        <Kpi
          icon={<Gauge className="w-4 h-4 text-emerald-600" />}
          label="平均质量"
          value={avgQuality == null ? '—' : String(avgQuality)}
        />
      </div>

      {error && (
        <div className="mx-5 mb-2 text-xs font-mono text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden px-5 pb-4 gap-3">
        <aside className="w-[26%] min-w-[240px] bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-display font-bold text-slate-800">会话 {sessions.length}</span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={stuckOnly}
                onChange={(e) => setStuckOnly(e.target.checked)}
                className="accent-indigo-600"
              />
              只看卡住
            </label>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {sessions.length === 0 && (
              <div className="text-xs text-slate-400 font-mono px-2 py-8 text-center">暂无会话</div>
            )}
            {sessions.map((session) => {
              const id = String(session.sessionId ?? '');
              const active = id === selectedId;
              const stuck = Array.isArray(session.stuck) ? (session.stuck as StuckAgent[]) : [];
              const inFlight = asStringList(session.inFlightAgents);
              const pipelineText = pipelinePreview(session);
              const sessionStatus = String(session.status).toLowerCase();
              const sessionError = session.error != null ? String(session.error) : '';
              const retries = asRetries(session).filter(
                (row) => Number(row.attempt) > 1 || row.status === 'retrying' || row.status === 'exhausted' || row.status === 'recovered'
              );
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void selectSession(id)}
                  className={`w-full text-left cursor-pointer rounded-xl px-3 py-2.5 mb-1.5 border transition-colors ${
                    active
                      ? 'bg-indigo-50 border-indigo-100'
                      : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold ${
                        sessionStatus === 'running'
                          ? 'text-indigo-600'
                          : sessionStatus === 'failed' || sessionStatus === 'error'
                            ? 'text-rose-600'
                            : sessionStatus === 'degraded'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                      }`}
                    >
                      {statusLabel(String(session.status))}
                    </span>
                    {session.startedAt ? (
                      <span className="text-[10px] font-mono text-slate-400">{formatTime(Number(session.startedAt))}</span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                    {String(session.prompt || '（无输入）')}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-mono text-slate-400">
                    {session.state ? <span>{String(session.state)}</span> : null}
                    <span>{formatMs(Number(session.elapsedMs ?? session.criticalPathMs))}</span>
                  </div>
                  {pipelineText && (
                    <div className="mt-1 text-[10px] text-slate-500 truncate">
                      {pipelineText}
                    </div>
                  )}
                  {inFlight.length > 0 && sessionStatus === 'running' && (
                    <div className="mt-1 text-[10px] text-indigo-600">进行中 {inFlight.join(', ')}</div>
                  )}
                  {sessionError && (
                    <div className="mt-1 text-[10px] text-amber-800 font-medium line-clamp-2">{sessionError}</div>
                  )}
                  {stuck.length > 0 && sessionStatus === 'running' && (
                    <div className="mt-1 text-[10px] text-rose-700 font-medium">
                      卡住 {stuck.map((s) => `${s.agent}（${REASON_LABEL[String(s.reason)] || s.reason}）`).join('、')}
                    </div>
                  )}
                  {retries.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {retries.map((row) => (
                        <span key={String(row.agent)}>
                          <RetryBadge
                            attempt={row.attempt}
                            maxRetries={row.maxRetries}
                            status={row.status}
                          />
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        <section className="flex-1 min-w-0 flex flex-col gap-3 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 shrink-0">
            <AgentRankCard agents={agents} />
            <ToolRankCard tools={tools} />
          </div>
          <div className="flex-1 bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col">
            {!detail && (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                <GitBranch className="w-8 h-8 mb-2 text-slate-300" />
                <span className="text-sm">选择左侧会话查看调用链、产物与路由</span>
              </div>
            )}
            {detail && <SessionDetail session={detail} loading={loading} />}
          </div>
        </section>
      </div>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  warn,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className={`bg-white border rounded-2xl px-3 py-2.5 shadow-sm ${warn ? 'border-rose-200' : 'border-slate-200/80'}`}>
      <div className="flex items-center gap-2 text-slate-500 text-[11px]">
        {icon}
        {label}
      </div>
      <div className={`mt-0.5 font-display font-bold text-xl ${warn ? 'text-rose-700' : 'text-slate-800'}`}>{value}</div>
    </div>
  );
}

function AgentRankCard({ agents }: { agents: AgentMonitorRow[] }) {
  const [listOpen, setListOpen] = useState(false);
  const [expandedName, setExpandedName] = useState<string | null>(null);
  const ranked = [...agents].sort((a, b) => Number(b.p95Ms ?? 0) - Number(a.p95Ms ?? 0));
  const peak = Math.max(1, ...ranked.map((row) => Number(row.p95Ms ?? 0)));
  const healthyCount = ranked.filter((row) => row.healthy).length;
  const calls = ranked.reduce((sum, row) => sum + Number(row.calls ?? 0), 0);
  const qualityRows = ranked.filter((row) => row.avgQuality != null);
  const avgQuality =
    qualityRows.length === 0
      ? null
      : Math.round(qualityRows.reduce((sum, row) => sum + Number(row.avgQuality), 0) / qualityRows.length);
  const slowest = ranked[0];

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => setListOpen((open) => !open)}
        className="px-4 pt-3 pb-2 text-left cursor-pointer hover:bg-slate-50/80 transition-colors"
        aria-expanded={listOpen}
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display font-bold text-sm text-slate-800 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-indigo-500" />
            智能体能力
          </h2>
          <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
            {ranked.length} 个
            <ChevronDown className={`w-4 h-4 transition-transform ${listOpen ? 'rotate-180' : ''}`} />
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <GlanceCard label="在线" value={`${healthyCount}/${ranked.length}`} hint="Registry 心跳" />
          <GlanceCard label="调用" value={String(calls)} hint="累计次数" />
          <GlanceCard
            label="最慢 P95"
            value={slowest ? formatMs(Number(slowest.p95Ms)) : '—'}
            hint={slowest ? agentShortName(String(slowest.name)) : '尚无数据'}
          />
          <GlanceCard
            label="质量"
            value={avgQuality == null ? '—' : String(avgQuality)}
            hint={avgQuality == null ? '尚未打分' : avgQuality >= 80 ? '良好' : avgQuality >= 60 ? '一般' : '偏低'}
            valueClass={avgQuality == null ? undefined : qualityText(avgQuality)}
          />
        </div>
      </button>
      <AnimatePresence initial={false}>
        {listOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            {ranked.length === 0 ? (
              <div className="px-4 py-6 text-xs text-slate-400 text-center">
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6">尚无智能体数据</div>
              </div>
            ) : (
              <div className="px-4 py-3 flex flex-col gap-2.5">
                {ranked.map((row) => {
                  const p95 = Number(row.p95Ms ?? 0);
                  const p50 = Number(row.p50Ms ?? 0);
                  const quality = row.avgQuality;
                  const failed = Number(row.failures ?? 0) > 0;
                  const tools = Array.isArray(row.mcpTools) ? row.mcpTools.slice(0, 4) : [];
                  const name = String(row.name || 'agent');
                  return (
                    <div key={name}>
                      <CapabilityCard
                        kind="AGENT"
                        name={agentShortName(name)}
                        statusText={row.healthy ? '在线' : '离线'}
                        statusClass={row.healthy ? statusChip('OK') : statusChip('SKIPPED')}
                        durationMs={p95}
                        peak={peak}
                        failed={failed}
                        expanded={expandedName === name}
                        onToggle={() => setExpandedName((cur) => (cur === name ? null : name))}
                        subtitle={`${row.category || '能力'} · P50 ${formatMs(p50)} → P95 ${formatMs(p95)}`}
                        error={row.topError}
                        quality={quality}
                        chips={[
                          {
                            label: '调用',
                            name: `${row.calls ?? 0} 次`,
                            status: '累计',
                            duration: formatMs(p95),
                            bar: Math.max(6, (p95 / peak) * 100),
                          },
                          {
                            label: '失败',
                            name: row.failRate != null ? `${row.failures ?? 0} · ${row.failRate}%` : `${row.failures ?? 0} 次`,
                            status: failed ? '有失败' : '正常',
                            duration: formatMs(p50),
                            bar: Math.min(100, Number(row.failRate ?? 0)),
                            failed,
                          },
                          ...tools.map((tool) => ({
                            label: 'MCP',
                            name: tool,
                            status: '已授权',
                            bar: 70,
                          })),
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ToolRankCard({ tools }: { tools: ToolMonitorRow[] }) {
  const [listOpen, setListOpen] = useState(false);
  const [expandedName, setExpandedName] = useState<string | null>(null);
  const ranked = [...tools].sort((a, b) => Number(b.p95Ms ?? 0) - Number(a.p95Ms ?? 0));
  const peak = Math.max(1, ...ranked.map((row) => Number(row.p95Ms ?? 0)));
  const calls = ranked.reduce((sum, row) => sum + Number(row.calls ?? 0), 0);
  const failures = ranked.reduce((sum, row) => sum + Number(row.failures ?? 0), 0);
  const slowest = ranked[0];

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => setListOpen((open) => !open)}
        className="px-4 pt-3 pb-2 text-left cursor-pointer hover:bg-slate-50/80 transition-colors"
        aria-expanded={listOpen}
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display font-bold text-sm text-slate-800 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-amber-500" />
            MCP 工具
          </h2>
          <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
            {ranked.length} 个
            <ChevronDown className={`w-4 h-4 transition-transform ${listOpen ? 'rotate-180' : ''}`} />
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <GlanceCard label="工具" value={String(ranked.length)} hint="已出现调用" />
          <GlanceCard label="调用" value={String(calls)} hint="累计次数" />
          <GlanceCard
            label="失败"
            value={String(failures)}
            hint={failures > 0 ? '需要关注' : '运行正常'}
            tone={failures > 0 ? 'border-rose-100 bg-rose-50' : undefined}
            valueClass={failures > 0 ? 'text-rose-700' : undefined}
          />
          <GlanceCard
            label="最慢 P95"
            value={slowest ? formatMs(Number(slowest.p95Ms)) : '—'}
            hint={slowest ? String(slowest.name) : '跑完流水线后可见'}
          />
        </div>
      </button>
      <AnimatePresence initial={false}>
        {listOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            {ranked.length === 0 ? (
              <div className="px-4 py-6 text-xs text-slate-400 text-center">
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6">
                  尚无工具调用，跑完流水线后可见耗时排行
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 flex flex-col gap-2.5">
                {ranked.map((row) => {
                  const p95 = Number(row.p95Ms ?? 0);
                  const p50 = Number(row.p50Ms ?? 0);
                  const failed = Number(row.failures ?? 0) > 0;
                  const toolCalls = Number(row.calls ?? 0);
                  const failRate = toolCalls === 0 ? 0 : Math.round((Number(row.failures ?? 0) * 1000) / toolCalls) / 10;
                  const name = String(row.name || 'tool');
                  return (
                    <div key={name}>
                      <CapabilityCard
                        kind="MCP"
                        name={name}
                        statusText={failed ? '有失败' : '正常'}
                        statusClass={failed ? statusChip('FAILED') : statusChip('OK')}
                        durationMs={p95}
                        peak={peak}
                        failed={failed}
                        expanded={expandedName === name}
                        onToggle={() => setExpandedName((cur) => (cur === name ? null : name))}
                        subtitle={`P50 ${formatMs(p50)} → P95 ${formatMs(p95)}`}
                        chips={[
                          {
                            label: '调用',
                            name: `${row.calls ?? 0} 次`,
                            status: '累计',
                            duration: formatMs(p95),
                            bar: Math.max(6, (p95 / peak) * 100),
                          },
                          {
                            label: '失败',
                            name: failed ? `${row.failures} · ${failRate}%` : `${row.failures ?? 0} 次`,
                            status: failed ? '有失败' : '正常',
                            duration: formatMs(p50),
                            bar: Math.min(100, failRate),
                            failed,
                          },
                          {
                            label: 'P50',
                            name: formatMs(p50),
                            status: '中位耗时',
                            bar: Math.max(6, (p50 / peak) * 100),
                          },
                          {
                            label: 'P95',
                            name: formatMs(p95),
                            status: '尾部耗时',
                            bar: Math.max(6, (p95 / peak) * 100),
                          },
                        ]}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CapabilityCard({
  kind,
  name,
  statusText,
  statusClass,
  durationMs,
  peak,
  failed,
  expanded,
  onToggle,
  subtitle,
  error,
  quality,
  chips,
}: {
  kind: 'AGENT' | 'MCP';
  name: string;
  statusText: string;
  statusClass: string;
  durationMs: number;
  peak: number;
  failed: boolean;
  expanded: boolean;
  onToggle: () => void;
  subtitle?: string;
  error?: string;
  quality?: number | null;
  chips: {
    label: string;
    name: string;
    status: string;
    duration?: string;
    bar?: number;
    failed?: boolean;
  }[];
}) {
  const tone = KIND_TONE[kind] || 'bg-slate-400';
  const width = Math.max(6, (durationMs / Math.max(peak, 1)) * 100);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border bg-white shadow-sm overflow-hidden ${
        failed ? 'border-rose-200' : 'border-slate-200'
      }`}
    >
      <div className="flex">
        <div className={`w-1.5 shrink-0 ${tone}`} />
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={onToggle}
            className="w-full text-left cursor-pointer p-3 hover:bg-slate-50/70 transition-colors"
            aria-expanded={expanded}
          >
            <div className="flex items-center gap-2">
              {failed ? (
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span className="text-[10px] font-medium text-slate-400 shrink-0">{KIND_LABEL[kind] || kind}</span>
              <span className="text-sm font-semibold text-slate-800 truncate">{name}</span>
              <span className={`ml-auto text-[10px] font-medium border rounded-full px-1.5 py-0.5 ${statusClass}`}>
                {statusText}
              </span>
              <span className="text-[11px] font-mono text-slate-500 shrink-0">{formatMs(durationMs)}</span>
              <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
            </div>
          </button>
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="px-3 pb-3">
                  {subtitle ? <div className="text-[10px] font-mono text-slate-400">{subtitle}</div> : null}
                  {error ? (
                    <div className="mt-2 rounded-xl bg-rose-50 border border-rose-100 px-2 py-1.5 text-[11px] text-rose-700 leading-relaxed">
                      {error}
                    </div>
                  ) : null}
                  {quality != null && (
                    <div className="mt-3">
                      <ScoreBar name="overall" score={quality} />
                    </div>
                  )}
                  {chips.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {chips.map((chip) => (
                        <div key={`${chip.label}-${chip.name}`}>
                          <GlanceChip
                            tone={chip.label === 'MCP' ? KIND_TONE.MCP : tone}
                            label={chip.label}
                            name={chip.name}
                            status={chip.status}
                            duration={chip.duration}
                            bar={chip.bar}
                            failed={chip.failed}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function GlanceChip({
  tone,
  label,
  name,
  status,
  duration,
  bar,
  failed,
}: {
  tone: string;
  label: string;
  name: string;
  status: string;
  duration?: string;
  bar?: number;
  failed?: boolean;
}) {
  return (
    <div className={`rounded-xl border px-2.5 py-2 ${failed ? 'border-rose-100 bg-rose-50' : 'border-slate-100 bg-slate-50'}`}>
      <div className="flex items-center gap-1.5">
        <span className={`w-1.5 h-1.5 rounded-full ${tone}`} />
        <span className="text-[10px] text-slate-400">{label}</span>
        <span className="text-[11px] font-medium text-slate-700 truncate">{name}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <span className={`text-[10px] ${failed ? 'text-rose-600' : 'text-slate-400'}`}>{status}</span>
        {duration ? <span className="text-[10px] font-mono text-slate-500">{duration}</span> : null}
      </div>
      {bar != null && (
        <div className="mt-1 h-1 rounded-full bg-white overflow-hidden">
          <div className={`h-full ${failed ? 'bg-rose-500' : tone}`} style={{ width: `${Math.max(6, Math.min(100, bar))}%` }} />
        </div>
      )}
    </div>
  );
}

function SessionDetail({ session, loading }: { session: ClinicSession; loading: boolean }) {
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [expandedSpan, setExpandedSpan] = useState<string | null>(null);
  const spans = asSpans(session);
  const scale = maxDuration(spans);
  const stuck = Array.isArray(session.stuck) ? (session.stuck as StuckAgent[]) : [];
  const inFlight = asStringList(session.inFlightAgents);
  const counts = countSpans(spans);
  const batches = pipelineBatches(session);
  const executed = parseAgentList(session.pipeline);
  const pipelineCount = batches.reduce((sum, batch) => sum + batch.length, 0);
  const retries = asRetries(session);
  const quality = avgSpanQuality(spans);
  const artifacts = session.artifacts && typeof session.artifacts === 'object' ? session.artifacts : {};
  const artifactEntries = Object.entries(artifacts);
  const usedTools = toolEntries(session.tools);
  const history = asStringList(session.stateHistory);
  const status = String(session.status || '');
  const toggleSection = (id: string) => setOpenSection((cur) => (cur === id ? null : id));

  return (
    <div className="flex flex-col">
      <div className="px-4 pt-3 pb-2 shrink-0 border-b border-slate-100">
        <div className="text-sm font-semibold text-slate-800 line-clamp-2">
          {String(session.prompt || '（无输入）')}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          <GlanceCard
            label="状态"
            value={statusLabel(status)}
            hint={String(session.state || '')}
            tone={statusChip(status)}
          />
          <GlanceCard label="总耗时" value={formatMs(Number(session.elapsedMs))} hint={formatTime(Number(session.startedAt))} />
          <GlanceCard
            label="最慢环节"
            value={session.slowestAgent ? agentShortName(String(session.slowestAgent)) : '—'}
            hint={formatMs(Number(session.slowestAgentMs ?? session.criticalPathMs))}
          />
          <GlanceCard
            label="质量"
            value={quality == null ? '—' : String(quality)}
            hint={quality == null ? '尚未打分' : quality >= 80 ? '良好' : quality >= 60 ? '一般' : '偏低'}
            valueClass={quality == null ? undefined : qualityText(quality)}
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <MiniStat label="节点" value={String(counts.total)} />
          <MiniStat label="失败" value={String(counts.failed)} warn={counts.failed > 0} />
          <MiniStat label="MCP" value={String(counts.mcp)} />
          <MiniStat label="Hub" value={String(counts.hub)} />
          {session.traceDegraded ? <MiniStat label="调用链" value="降级" warn /> : null}
        </div>
      </div>

      {stuck.length > 0 && String(session.status).toLowerCase() === 'running' && (
        <div className="mx-4 mt-3 rounded-2xl border border-rose-100 bg-rose-50 px-3 py-2.5 shrink-0">
          {stuck.map((item) => (
            <div key={`${item.agent}-${item.reason}`} className="flex items-center gap-2 text-xs text-rose-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">{item.agent}</span>
              <span>卡住 {formatMs(Number(item.sinceMs))}</span>
              <span className="text-rose-600">{REASON_LABEL[String(item.reason)] || item.reason}</span>
            </div>
          ))}
        </div>
      )}
      {session.error != null && String(session.error).trim() !== '' && (
        <div className="mx-4 mt-3 rounded-2xl border border-amber-100 bg-amber-50 px-3 py-2.5 shrink-0 text-xs text-amber-900">
          {String(session.error)}
        </div>
      )}

      <div className="px-4 py-3 flex flex-col gap-2">
        {loading && <div className="text-xs text-slate-400 font-mono">同步中…</div>}

        {batches.length > 0 && (
          <FoldSection
            title="流水线"
            hint={`${pipelineCount} 个 · ${batches.length} 批`}
            open={openSection === 'pipeline'}
            onToggle={() => toggleSection('pipeline')}
          >
            <div className="flex flex-wrap items-stretch gap-1">
              {batches.map((batch, batchIndex) => (
                <div key={`batch-${batchIndex}`} className="flex items-center gap-1">
                  {batchIndex > 0 && <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
                  <div className="flex items-stretch gap-1">
                    {batch.map((name) => {
                      const st = pipelineStepStatus(name, spans, inFlight, executed, stuck, status);
                      const matched = matchAgentSpan(spans, name);
                      const retry = retryOf(retries, name);
                      const parallel = batch.length > 1;
                      return (
                        <div
                          key={`${batchIndex}-${name}`}
                          className="min-w-[112px] rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
                        >
                          <div className="text-[10px] text-slate-400">
                            {parallel ? `并行 ${batchIndex + 1}` : `步骤 ${batchIndex + 1}`}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 truncate">
                            {agentShortName(name)}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span className={`text-[10px] font-medium border rounded-full px-1.5 py-0.5 ${statusChip(st)}`}>
                              {st ? STATUS_LABEL[st] || statusLabel(st) : '等待'}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {formatMs(Number(matched?.durationMs))}
                            </span>
                          </div>
                          {retry && (
                            <div className="mt-1.5">
                              <RetryBadge attempt={retry.attempt} maxRetries={retry.maxRetries} status={retry.status} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </FoldSection>
        )}

        <FoldSection
          title="调用链"
          hint={`${spans.length} 个`}
          open={openSection === 'trace'}
          onToggle={() => toggleSection('trace')}
        >
          {spans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
              该会话还没有调用链
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {spans.map((span) => {
                const spanKey = String(span.spanId || span.name);
                return (
                  <div key={spanKey}>
                    <SpanCard
                      span={span}
                      scale={scale}
                      expanded={expandedSpan === spanKey}
                      onToggle={() => setExpandedSpan((cur) => (cur === spanKey ? null : spanKey))}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </FoldSection>

        <FoldSection
          title="产物"
          hint={`${artifactEntries.length + (session.result && artifactEntries.length === 0 ? 1 : 0)} 份`}
          open={openSection === 'artifacts'}
          onToggle={() => toggleSection('artifacts')}
        >
          {session.error && (
            <div className="mb-2 rounded-2xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-800 whitespace-pre-wrap">
              {String(session.error)}
            </div>
          )}
          {usedTools.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {usedTools.flatMap((row) =>
                row.tools.map((tool) => (
                  <span
                    key={`${row.agent}-${tool}`}
                    className="text-[10px] font-mono bg-amber-50 text-amber-800 border border-amber-100 rounded-lg px-1.5 py-0.5"
                  >
                    {row.agent} · {tool}
                  </span>
                ))
              )}
            </div>
          )}
          {artifactEntries.length === 0 && !session.result && !session.error && (
            <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-400">
              暂无产物
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {artifactEntries.map(([name, text]) => (
              <div key={name}>
                <ArtifactCard name={name} text={String(text)} />
              </div>
            ))}
            {session.result && artifactEntries.length === 0 && (
              <ArtifactCard name="最终结果" text={String(session.result)} />
            )}
          </div>
        </FoldSection>

        {(session.routingReason || history.length > 0 || session.routingMode) && (
          <FoldSection
            title="路由"
            hint={session.routingMode ? String(session.routingMode) : undefined}
            open={openSection === 'routing'}
            onToggle={() => toggleSection('routing')}
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm text-xs text-slate-600">
              <div className="flex flex-wrap gap-2 mb-2">
                {session.routingMode ? (
                  <span className="rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5">
                    模式 {String(session.routingMode)}
                  </span>
                ) : null}
                {session.routingConfidence != null ? (
                  <span className="rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5">
                    置信度 {String(session.routingConfidence)}
                  </span>
                ) : null}
              </div>
              {session.routingReason ? <p className="leading-relaxed">{String(session.routingReason)}</p> : null}
              {history.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {history.map((state, index) => (
                    <span key={`${state}-${index}`} className="flex items-center gap-1">
                      {index > 0 && <ArrowRight className="w-3 h-3 text-slate-300" />}
                      <span className="rounded-lg bg-slate-50 border border-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                        {state}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </FoldSection>
        )}
      </div>
    </div>
  );
}

function GlanceCard({
  label,
  value,
  hint,
  tone,
  valueClass,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  valueClass?: string;
}) {
  return (
    <div className={`rounded-2xl border px-3 py-2.5 shadow-sm ${tone || 'border-slate-200 bg-white'}`}>
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className={`mt-0.5 font-display font-bold text-lg leading-tight truncate ${valueClass || 'text-slate-800'}`}>
        {value}
      </div>
      {hint ? <div className="text-[10px] text-slate-400 mt-0.5 truncate">{hint}</div> : null}
    </div>
  );
}

function MiniStat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <span
      className={`text-[10px] font-medium rounded-full border px-2 py-0.5 ${
        warn ? 'bg-rose-50 text-rose-700 border-rose-100' : 'bg-slate-50 text-slate-600 border-slate-100'
      }`}
    >
      {label} {value}
    </span>
  );
}

function FoldSection({
  title,
  hint,
  open,
  onToggle,
  children,
}: {
  title: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-100 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2.5 text-left cursor-pointer hover:bg-slate-50/80"
        aria-expanded={open}
      >
        <span className="text-[11px] font-display font-bold text-slate-500 uppercase tracking-wide">{title}</span>
        <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
          {hint}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function ScoreBar({ name, score, reason }: { name?: string; score?: number; reason?: string }) {
  const n = Number(score ?? 0);
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 text-[10px] text-slate-500">{SCORE_LABEL[String(name)] || name}</span>
        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full ${qualityTone(n)}`} style={{ width: `${Math.max(4, Math.min(100, n))}%` }} />
        </div>
        <span className={`w-7 text-right text-[10px] font-mono ${qualityText(n)}`}>{score ?? '—'}</span>
      </div>
      {reason ? <div className="pl-14 text-[10px] text-slate-400 leading-relaxed line-clamp-2">{reason}</div> : null}
    </div>
  );
}

function ArtifactCard({ name, text }: { name: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((cur) => !cur)}
        className="w-full text-left cursor-pointer px-3 py-2.5 flex items-start gap-2 hover:bg-slate-50"
        aria-expanded={open}
      >
        <FileText className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 truncate">{name}</span>
            <span className="flex items-center gap-1 text-[10px] font-mono text-slate-400 shrink-0">
              {text.length} 字
              <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </span>
          </div>
          {!open && <p className="mt-1 text-[11px] text-slate-500 line-clamp-3 leading-relaxed">{text}</p>}
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <pre className="px-3 pb-3 text-[11px] leading-relaxed text-slate-600 whitespace-pre-wrap break-all font-sans">
              {text}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SpanCard({
  span,
  scale,
  expanded,
  onToggle,
}: {
  span: ExecutionSpanView;
  scale: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const duration = Number(span.durationMs ?? 0);
  const width = Math.max(6, (duration / scale) * 100);
  const kind = String(span.kind || 'AGENT').toUpperCase();
  const status = String(span.status || '');
  const quality = span.quality as AgentQuality | undefined;
  const failed = ['FAILED', 'TIMEOUT', 'STUCK', 'failed', 'timeout'].includes(status);
  const children = span.children || [];
  const retryMeta = spanRetryMeta(span);
  const retryStatus =
    status === 'STARTED' && retryMeta.retry
      ? 'retrying'
      : status === 'OK' && retryMeta.retry
        ? 'recovered'
        : (status === 'TIMEOUT' || status === 'FAILED') && retryMeta.retry
          ? retryMeta.attempt > retryMeta.maxRetries
            ? 'exhausted'
            : 'retrying'
          : retryMeta.retry
            ? 'retrying'
            : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border bg-white shadow-sm overflow-hidden ${
        failed ? 'border-rose-200' : 'border-slate-200'
      }`}
    >
      <div className="flex">
        <div className={`w-1.5 shrink-0 ${KIND_TONE[kind] || 'bg-slate-400'}`} />
        <div className="flex-1 min-w-0">
          <button
            type="button"
            onClick={onToggle}
            className="w-full text-left cursor-pointer p-3 hover:bg-slate-50/70 transition-colors"
            aria-expanded={expanded}
          >
            <div className="flex items-center gap-2">
              {failed ? (
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span className="text-[10px] font-medium text-slate-400 shrink-0">{KIND_LABEL[kind] || kind}</span>
              <span className="text-sm font-semibold text-slate-800 truncate">{agentShortName(span.name) || 'span'}</span>
              <span className={`ml-auto text-[10px] font-medium border rounded-full px-1.5 py-0.5 ${statusChip(status)}`}>
                {STATUS_LABEL[status] || statusLabel(status)}
              </span>
              <RetryBadge attempt={retryMeta.attempt} maxRetries={retryMeta.maxRetries} status={retryStatus} />
              <span className="text-[11px] font-mono text-slate-500 shrink-0">{formatMs(duration)}</span>
              <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${KIND_TONE[kind] || 'bg-slate-400'}`} style={{ width: `${width}%` }} />
            </div>
          </button>
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="px-3 pb-3">
                  <div className="text-[10px] font-mono text-slate-400">
                    {span.startedAt ? formatTime(Number(span.startedAt)) : '—'}
                    {span.endedAt ? ` → ${formatTime(Number(span.endedAt))}` : ''}
                  </div>
                  {span.error && (
                    <div className="mt-2 rounded-xl bg-rose-50 border border-rose-100 px-2 py-1.5 text-[11px] text-rose-700 leading-relaxed">
                      {span.error}
                    </div>
                  )}
                  {quality?.overall != null && (
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                      <ScoreBar name="overall" score={quality.overall} reason={quality.degraded ? quality.reason : undefined} />
                      {(quality.scores || []).map((score) => (
                        <div key={score.name}>
                          <ScoreBar name={score.name} score={score.score} reason={score.reason} />
                        </div>
                      ))}
                    </div>
                  )}
                  {children.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {children.map((child) => (
                        <div key={child.spanId || child.name}>
                          <ChildChip span={child} scale={scale} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function ChildChip({ span, scale }: { span: ExecutionSpanView; scale: number }) {
  const kind = String(span.kind || '').toUpperCase();
  const status = String(span.status || '');
  const duration = Number(span.durationMs ?? 0);
  const failed = ['FAILED', 'TIMEOUT', 'STUCK', 'failed'].includes(status);
  return (
    <div className={`rounded-xl border px-2.5 py-2 ${failed ? 'border-rose-100 bg-rose-50' : 'border-slate-100 bg-slate-50'}`}>
      <div className="flex items-center gap-1.5">
        <span className={`w-1.5 h-1.5 rounded-full ${KIND_TONE[kind] || 'bg-slate-400'}`} />
        <span className="text-[10px] text-slate-400">{KIND_LABEL[kind] || kind}</span>
        <span className="text-[11px] font-medium text-slate-700 truncate">{agentShortName(span.name)}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <span className={`text-[10px] ${STATUS_TEXT[status] || 'text-slate-400'}`}>
          {STATUS_LABEL[status] || statusLabel(status)}
        </span>
        <span className="text-[10px] font-mono text-slate-500">{formatMs(duration)}</span>
      </div>
      <div className="mt-1 h-1 rounded-full bg-white overflow-hidden">
        <div
          className={`h-full ${KIND_TONE[kind] || 'bg-slate-400'}`}
          style={{ width: `${Math.max(6, (duration / scale) * 100)}%` }}
        />
      </div>
      {span.error ? <div className="mt-1 text-[10px] text-rose-600 line-clamp-2">{span.error}</div> : null}
    </div>
  );
}
