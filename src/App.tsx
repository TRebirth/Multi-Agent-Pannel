/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Users,
  Activity,
  CheckCircle2,
  Circle,
  ListTodo,
  ChevronDown,
  Clock,
  XCircle,
  Sparkles,
  Sliders,
  Building2,
  Radio
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { VirtualOffice, OFFICE_ZONES } from './components/VirtualOffice';
import { useClinicAgents } from './hooks/useClinicAgents';
import { AgentManagerModal } from './components/AgentManagerModal';
import { ResultBigScreenModal, TaskResultData } from './components/ResultBigScreenModal';
import { ObservabilityPage } from './pages/ObservabilityPage';
import { MiniatureWorker } from './types';

function formatTs(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString();
  } catch {
    return String(ts);
  }
}

const ACTION_LABEL: Record<string, string> = {
  started: '处理中',
  completed: '完成',
  failed: '失败',
  timeout: '超时',
  skipped: '跳过',
  log: '日志',
  idle: '空闲',
};

export default function App() {
  const isDark = false;
  const {
    agents,
    status,
    token,
    tasksByAgent,
    boardMeta,
    lastSessionData,
    lcdOpenSignal,
  } = useClinicAgents();

  const [moduleId, setModuleId] = useState<'office' | 'monitor'>('office');

  const [currentSprint, setCurrentSprint] = useState<'none' | 'focus' | 'meeting' | 'coffee'>('none');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [hoveredWorkerName, setHoveredWorkerName] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Modals state
  const [isAgentManagerOpen, setIsAgentManagerOpen] = useState(false);
  const [isResultBigScreenOpen, setIsResultBigScreenOpen] = useState(false);
  const [currentTaskResult, setCurrentTaskResult] = useState<TaskResultData | null>(null);

  const activeZone = selectedZoneId
    ? OFFICE_ZONES.find((z) => z.id === selectedZoneId)
    : null;

  // Auto-open LCD from dedicated completion signal (DONE / poll), not fragile boardMeta races
  const autoOpenedRef = useRef<string | null>(null);

  useEffect(() => {
    if (moduleId !== 'office') {
      setIsResultBigScreenOpen(false);
    }
  }, [moduleId]);

  useEffect(() => {
    if (moduleId !== 'office') return;
    const sessionId = lcdOpenSignal?.sessionId;
    if (!sessionId || !lastSessionData) return;
    if (lastSessionData.sessionId !== sessionId) return;
    if (autoOpenedRef.current === sessionId) return;
    const t = window.setTimeout(() => {
      if (autoOpenedRef.current === sessionId) return;
      autoOpenedRef.current = sessionId;
      handleTriggerResultBigScreen();
    }, 50);
    return () => window.clearTimeout(t);
  }, [moduleId, lcdOpenSignal?.seq, lcdOpenSignal?.sessionId, lastSessionData?.sessionId]);

  // Trigger Liquid Crystal Result Screen — built from real pipeline data
  const handleTriggerResultBigScreen = (customTitle?: string) => {
    const sd = lastSessionData;
    const title = customTitle || (sd?.prompt
      ? `AI 小诊所 · ${sd.prompt.slice(0, 50)}${sd.prompt.length > 50 ? '…' : ''}`
      : 'AI 小诊所 · 智能体协同任务输出');

    const artifactEntries = sd?.artifacts ? Object.entries(sd.artifacts) : [];
    const highlights: string[] = artifactEntries.length
      ? artifactEntries.map(([category, text]) => {
          const value = String(text);
          const preview = value.length > 280 ? `${value.slice(0, 280)}…` : value;
          return `${category}: ${preview}`;
        })
      : workersInfo
          .filter((w) => w.tasks.length > 0)
          .map((w) => `${w.name} (${w.role}): ${w.tasks[0].text}`);
    if (highlights.length === 0 && sd?.result) {
      highlights.push(sd.result.length > 280 ? `${sd.result.slice(0, 280)}…` : sd.result);
    }

    // Prefer full artifacts for LCD body; fall back to session result
    const artifactText = artifactEntries.length
      ? artifactEntries.map(([category, text]) => `## ${category}\n${String(text).trim()}`).join('\n\n')
      : '';
    const resultText = artifactText || sd?.result || '';
    const errorText = sd?.error || '';
    const workersWithTasks = workersInfo.filter((w) => w.tasks.length > 0);

    const resultData: TaskResultData = {
      id: sd?.sessionId || `result-${Date.now()}`,
      title,
      category: boardMeta.clinicState || 'PIPELINE',
      completedAt: new Date().toLocaleTimeString(),
      duration: sd?.elapsedMs ? `${(sd.elapsedMs / 1000).toFixed(1)}s` : 'N/A',
      tokensUsed: 0,
      efficiencyScore: boardMeta.clinicState === 'COMPLETED' ? 100 : 0,
      contributors: agents,
      summaryReport: {
        overview: resultText || (errorText
          ? `流水线执行发生错误: ${errorText}`
          : `${agents.length} 位智能体已完成协同任务`),
        highlights: highlights.length > 0 ? highlights : ['等待任务结果…'],
        recommendations: errorText
          ? [errorText]
          : ['流水线任务已全部完成，可查看下方各智能体的输出产物'],
      },
      generatedCode: resultText || errorText || '// 暂无代码产物',
      metrics: (artifactEntries.length
        ? artifactEntries.map(([category, text]) => ({
            label: category,
            value: `${String(text).length} 字`,
            change: 'completed',
            isPositive: true,
          }))
        : workersWithTasks.map((w) => ({
            label: w.name,
            value: `${w.tasks.length} 项`,
            change: w.tasks[0]?.status || '-',
            isPositive: w.tasks[0]?.status !== 'failed',
          }))),
    };

    setCurrentTaskResult(resultData);
    setIsResultBigScreenOpen(true);
  };

  const workersInfo = useMemo(
    () =>
      agents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        color: a.color,
        healthy: a.healthy !== false,
        bubble: a.speechBubble,
        tasks: (tasksByAgent[a.id] || []).slice().sort((x, y) => {
          const rank = (s: string) => (s === 'completed' ? 2 : s === 'failed' ? 1 : 0);
          const byStatus = rank(x.status) - rank(y.status);
          if (byStatus !== 0) return byStatus;
          return y.ts - x.ts;
        }).slice(0, 1),
      })),
    [agents, tasksByAgent]
  );

  const filteredWorkers = workersInfo
    .filter((worker) => worker.tasks.length > 0)
    .map((worker) => ({
      ...worker,
      todos: worker.tasks,
    }))
    .sort((a, b) => {
      const progressOf = (w: typeof a) =>
        w.todos.find((t) => t.status === 'active')?.progress ??
        w.todos[0]?.progress ??
        null;
      const pa = progressOf(a);
      const pb = progressOf(b);
      const aIdle = pa === null || a.todos.length === 0;
      const bIdle = pb === null || b.todos.length === 0;
      if (aIdle !== bIdle) return aIdle ? 1 : -1;
      const byProgress = (pa ?? 0) - (pb ?? 0);
      if (byProgress !== 0) return byProgress;
      return a.name.localeCompare(b.name, 'zh');
    });

  const meetingDisplayFeed = useMemo(() => {
    const lines: string[] = [];
    for (const w of workersInfo) {
      const active = w.tasks.find((t) => t.status === 'active');
      const latest = active || w.tasks[0];
      if (latest) {
        lines.push(`${w.name}: ${latest.text}`);
      } else if (w.bubble) {
        lines.push(`${w.name}: ${w.bubble}`);
      }
    }
    return {
      prompt: boardMeta.prompt,
      state: boardMeta.clinicState,
      sessionStatus: boardMeta.sessionStatus,
      sessionId: boardMeta.activeSessionId,
      lines: lines.slice(0, 6),
    };
  }, [workersInfo, boardMeta]);

  const boardSubtitle = [
    boardMeta.clinicState,
    boardMeta.sessionStatus,
    boardMeta.activeSessionId ? boardMeta.activeSessionId.slice(0, 8) : null,
  ]
    .filter(Boolean)
    .join(' · ') || `${agents.length} 名智能体`;

  return (
    <div className="min-h-screen font-sans bg-slate-50 text-slate-900 flex overflow-hidden h-screen select-none">
      <aside className="w-14 shrink-0 border-r border-slate-200 bg-white flex flex-col items-center py-3 gap-2 z-20">
        <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-[11px] font-display font-bold flex items-center justify-center mb-2">
          VO
        </div>
        <button
          type="button"
          onClick={() => setModuleId('office')}
          aria-label="虚拟办公室"
          aria-current={moduleId === 'office'}
          className={`cursor-pointer w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
            moduleId === 'office'
              ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
              : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
          }`}
        >
          <Building2 className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setModuleId('monitor')}
          aria-label="智能体监控"
          aria-current={moduleId === 'monitor'}
          className={`cursor-pointer w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
            moduleId === 'monitor'
              ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
              : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
          }`}
        >
          <Radio className="w-5 h-5" />
        </button>
      </aside>

      {moduleId === 'monitor' ? (
        <div className="flex-1 min-w-0">
          <ObservabilityPage token={token} />
        </div>
      ) : (
      <main className="flex-1 w-full h-full flex overflow-hidden z-10 bg-slate-100">
        
        {/* LEFT 70%: 3D Virtual Office Canvas */}
        <div className="w-[70%] h-full relative overflow-hidden border-r border-slate-200/50 flex flex-col">
          <div className="absolute inset-0 w-full h-full">
            <VirtualOffice
              isDark={isDark}
              currentSprint={currentSprint}
              selectedZoneId={selectedZoneId}
              onZoneSelect={(id) => setSelectedZoneId(id)}
              onWorkerHover={(name) => setHoveredWorkerName(name)}
              agents={agents}
              displayFeed={meetingDisplayFeed}
            />
          </div>

          {/* Top Control Overlay Actions over Office */}
          <div className="absolute top-4 left-4 right-4 z-40 flex items-center justify-between pointer-events-none">
            
            {/* Zone Info Card or Title Tag */}
            <div className="pointer-events-auto" />

            {/* Hovered Agent Tag */}
            <div className="pointer-events-none">
              <AnimatePresence>
                {hoveredWorkerName ? (
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    className="bg-slate-900/90 backdrop-blur-md border border-indigo-500/30 rounded-xl px-2.5 py-1.5 text-[10px] font-mono text-white shadow-md flex items-center gap-1.5"
                  >
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-500" />
                    </span>
                    <span>
                      智能体：<span className="text-indigo-300 font-bold">{hoveredWorkerName}</span>
                    </span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>

          {/* Active Zone Detail Card overlay */}
          <div className="absolute top-16 left-4 z-40 max-w-xs pointer-events-none">
            <AnimatePresence mode="wait">
              {activeZone ? (
                <motion.div
                  key={activeZone.id}
                  initial={{ opacity: 0, x: -20, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -20, scale: 0.95 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="bg-white/95 backdrop-blur-md border border-slate-200/80 p-4 rounded-2xl shadow-lg pointer-events-auto flex flex-col"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full animate-pulse"
                        style={{ backgroundColor: activeZone.color }}
                      />
                      <h3 className="font-display font-bold text-xs text-slate-900">{activeZone.name}</h3>
                    </div>
                    <button
                      onClick={() => setSelectedZoneId(null)}
                      className="text-[9px] font-sans text-slate-400 hover:text-slate-600 px-2 py-0.5 rounded-lg bg-slate-50 transition-colors border border-slate-100"
                    >
                      清除
                    </button>
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-500 mb-3 font-normal">
                    {activeZone.description}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {activeZone.metrics.map((metric, idx) => (
                      <div key={idx} className="p-1.5 bg-slate-50 border border-slate-100 rounded-xl">
                        <div className="text-[8px] font-mono text-slate-400 uppercase tracking-tight">
                          {metric.label}
                        </div>
                        <div className="text-[10px] font-display font-bold tracking-tight mt-0.5 text-slate-800">
                          {metric.value}
                          {metric.unit && (
                            <span className="text-[7px] font-mono text-slate-400 ml-0.5">{metric.unit}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {!status.registryOnline && (
            <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
              <div className="bg-amber-50/95 border border-amber-200 text-amber-800 text-[10px] font-mono px-3 py-1.5 rounded-full shadow-sm">
                {status.lastError || 'Registry 离线'} — 保留上次名单
              </div>
            </div>
          )}

        </div>

        {/* RIGHT 30%: Real-time Pipeline Kanban */}
        <div className="w-[30%] h-full bg-white border-l border-slate-200 flex flex-col shadow-lg overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 flex-shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-indigo-50 rounded-2xl shrink-0">
                <ListTodo className="w-6 h-6 text-indigo-600" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-xl text-slate-800 tracking-tight">流水线看板</h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 rounded-full px-2.5 py-1 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-mono text-emerald-700 font-bold">LIVE</span>
            </div>
          </div>

          {boardMeta.prompt && (
            <div className="px-4 py-3 border-b border-slate-100 bg-indigo-50/50 text-center text-base font-extrabold text-slate-800 font-sans leading-snug">
              {boardMeta.prompt}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3.5 scrollbar-thin bg-slate-50/20">
            {filteredWorkers.map((worker) => {
              const workerTodos = worker.todos;
              const activeTask =
                workerTodos.find((t) => t.status === 'active') || workerTodos[0] || null;

              return (
                <div
                  key={worker.id}
                  className={`bg-white border border-slate-200/60 rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow ${!worker.healthy ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-base font-bold text-white shadow-sm shrink-0"
                        style={{ backgroundColor: worker.color }}
                      >
                        {worker.name[0]}
                      </div>
                      <div className="min-w-0">
                        <div className="text-base font-bold text-slate-800 truncate">{worker.name}</div>
                        <div className="text-xs text-slate-400 font-mono truncate">{worker.role}</div>
                      </div>
                    </div>
                    <span className="text-sm font-mono font-bold shrink-0" style={{ color: worker.color }}>
                      {activeTask ? `${activeTask.progress}%` : '—'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5 pl-3 border-l-2 border-slate-100">
                    {workerTodos.length === 0 && (
                      <div className="text-sm text-slate-400 font-mono py-1">暂无流水线任务</div>
                    )}
                    {workerTodos.map((task, idx) => {
                      const isExpanded = expandedTaskId === task.id;
                      return (
                        <div key={task.id || idx} className="flex flex-col gap-1.5 py-0.5">
                          <div
                            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                            className="flex items-start gap-2 text-sm leading-snug cursor-pointer hover:bg-slate-50 rounded-xl p-2 -m-2 transition-colors select-none"
                          >
                            {task.status === 'completed' ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
                            ) : task.status === 'failed' ? (
                              <XCircle className="w-5 h-5 text-rose-500 mt-0.5 flex-shrink-0" />
                            ) : task.status === 'active' ? (
                              <span className="flex h-5 w-5 relative mt-0.5 flex-shrink-0 items-center justify-center">
                                <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-indigo-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
                              </span>
                            ) : (
                              <Circle className="w-5 h-5 text-slate-200 mt-0.5 flex-shrink-0" />
                            )}
                            <span
                              className={`flex-1 pr-1 break-all ${
                                task.status === 'completed'
                                  ? 'text-emerald-700'
                                  : task.status === 'failed'
                                    ? 'text-rose-600 font-semibold'
                                    : task.status === 'active'
                                      ? 'text-slate-800 font-semibold'
                                      : 'text-slate-500 font-normal'
                              }`}
                            >
                              {task.text}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                            />
                          </div>
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.18, ease: 'easeInOut' }}
                                className="overflow-hidden"
                              >
                                <div className="mt-1.5 pl-6 pr-2 py-2.5 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-500 leading-normal flex flex-col gap-2">
                                  <div className="font-mono text-slate-600 leading-relaxed whitespace-pre-wrap break-all text-sm">
                                    {task.description}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 mt-0.5 font-mono text-xs font-bold text-slate-400">
                                    <div className="flex items-center gap-1">
                                      <Clock className="w-3.5 h-3.5" />
                                      <span>{formatTs(task.ts)}</span>
                                    </div>
                                    {task.action && (
                                      <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200">
                                        {ACTION_LABEL[task.action] || task.action}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden relative">
                      <motion.div
                        className="h-full rounded-full"
                        animate={{ width: `${activeTask?.progress ?? 0}%` }}
                        transition={{ duration: 0.4, ease: 'easeOut' }}
                        style={{
                          backgroundColor: worker.color,
                          boxShadow: `0 0 4px ${worker.color}`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 font-medium">
                      {ACTION_LABEL[activeTask?.action ?? ''] || activeTask?.action || 'idle'}
                    </span>
                  </div>
                </div>
              );
            })}

            {filteredWorkers.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                <Users className="w-10 h-10 text-slate-300 mb-2" />
                <span className="text-xs font-medium text-slate-500">
                  {status.registryOnline ? '暂无流水线任务' : '等待 Registry…'}
                </span>
                <span className="text-[10px] text-slate-400 mt-1">有智能体开始处理后会出现在这里</span>
              </div>
            )}
          </div>
        </div>
      </main>
      )}

      {/* OVERLAY MODALS */}
      {/* 👥 Agent Manager Modal */}
      <AgentManagerModal
        isOpen={isAgentManagerOpen}
        onClose={() => setIsAgentManagerOpen(false)}
        agents={agents}
        onAddAgent={() => {}}
        onDeleteAgent={() => {}}
        onUpdateAgent={() => {}}
        onResetAgents={() => {}}
      />

      {moduleId === 'office' && (
        <ResultBigScreenModal
          isOpen={isResultBigScreenOpen}
          onClose={() => setIsResultBigScreenOpen(false)}
          resultData={currentTaskResult}
          onRerun={() => handleTriggerResultBigScreen('🔄 重新生成的协同任务分析成果')}
        />
      )}
    </div>
  );
}
