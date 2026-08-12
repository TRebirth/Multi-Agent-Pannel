import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Sparkles, CheckCircle2, Code2, BarChart3, FileText, 
  Copy, Cpu, Layers, Terminal,
  Tv, Signal, Activity, Power
} from 'lucide-react';
import { MiniatureWorker } from '../types';

export interface TaskResultData {
  id: string;
  title: string;
  category: string;
  completedAt: string;
  duration: string;
  tokensUsed: number;
  efficiencyScore: number;
  contributors: MiniatureWorker[];
  summaryReport: {
    overview: string;
    highlights: string[];
    recommendations: string[];
  };
  generatedCode: string;
  metrics: {
    label: string;
    value: string;
    change: string;
    isPositive: boolean;
  }[];
}

interface ResultBigScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  resultData: TaskResultData | null;
  onRerun?: () => void;
}

export const ResultBigScreenModal: React.FC<ResultBigScreenModalProps> = ({
  isOpen,
  onClose,
  resultData,
  onRerun
}) => {
  const [activeTab, setActiveTab] = useState<'report' | 'code' | 'metrics'>('code');
  const [copied, setCopied] = useState(false);

  if (!isOpen || !resultData) return null;

  const handleCopyCode = () => {
    if (resultData.generatedCode) {
      navigator.clipboard.writeText(resultData.generatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 md:p-6 pointer-events-none overflow-y-auto">
        
        {/* Subtle click-outside backdrop so 3D office is 100% visible */}
        <div 
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/15 pointer-events-auto cursor-pointer"
          title="点击办公室空白区域关闭大屏"
        />

        {/* Top Motorized Mechanical Mount Hanging Rods */}
        <div className="fixed top-0 left-1/2 -translate-x-1/2 z-50 flex justify-between w-full max-w-xl px-12 pointer-events-none">
          <div className="w-1.5 h-10 bg-gradient-to-b from-slate-900 via-slate-600 to-cyan-400 shadow-xl border-x border-slate-900" />
          <div className="w-1.5 h-10 bg-gradient-to-b from-slate-900 via-slate-600 to-cyan-400 shadow-xl border-x border-slate-900" />
        </div>

        {/* Realistic Suspended Compact LCD Screen Frame */}
        <motion.div
          initial={{ y: '-120%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '-120%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 220 }}
          className="relative z-10 w-full max-w-3xl lg:max-w-4xl mt-3 sm:mt-4 my-auto rounded-xl bg-[#0d121d] p-2.5 sm:p-3 border-2 border-slate-700/90 shadow-[0_20px_70px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 flex flex-col pointer-events-auto"
          style={{
            boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 20px 50px rgba(0,0,0,0.85), 0 0 35px rgba(6, 182, 212, 0.2)'
          }}
        >
          {/* LCD Bezel Top Status Bar & Hardware Indicators */}
          <div className="flex items-center justify-between px-3 py-1.5 mb-2 rounded-xl bg-slate-900/90 border border-slate-800 text-[10px] font-mono text-slate-400 select-none">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]" />
                <span className="text-emerald-400 font-bold tracking-wider">LCD PANEL 4K • ONLINE</span>
              </div>
              <span className="hidden sm:inline text-slate-600">|</span>
              <div className="hidden sm:flex items-center gap-1 text-slate-400">
                <Signal className="w-3 h-3 text-cyan-400" />
                <span>REFRESH: 120Hz</span>
              </div>
            </div>

            {/* Hardware Branding Emblem & Power LED */}
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-300 tracking-widest text-[9px] uppercase bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700/50">
                SYNAPSE-3D REAL-TIME DISPLAY
              </span>
              <div className="flex items-center gap-1">
                <Power className="w-3 h-3 text-cyan-400" />
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
              </div>
            </div>
          </div>

          {/* INNER LCD GLASS DISPLAY SURFACE */}
          <div className="relative rounded-xl bg-[#090d16] border border-cyan-500/30 overflow-hidden shadow-inner flex flex-col">
            
            {/* Screen Glass Glare & Subpixel Micro Grid Texture */}
            <div 
              className="absolute inset-0 pointer-events-none opacity-25 z-20"
              style={{
                backgroundImage: 'radial-gradient(rgba(34, 211, 238, 0.15) 1px, transparent 1px)',
                backgroundSize: '4px 4px'
              }}
            />
            <div 
              className="absolute inset-0 pointer-events-none z-20"
              style={{
                background: 'linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 35%, transparent 60%)'
              }}
            />

            {/* Compact Sleek Screen Header Bar */}
            <div className="p-4 sm:p-5 border-b border-slate-800/90 bg-slate-900/80 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 relative z-10">
              
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0 shadow-[inset_0_0_10px_rgba(6,182,212,0.2)]">
                  <Tv className="w-5 h-5 text-cyan-400 animate-pulse" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 font-mono text-[9px] font-bold border border-cyan-800 uppercase tracking-wider">
                      液晶真彩大屏
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> 渲染完成 (200 OK)
                    </span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-white tracking-tight truncate mt-0.5 font-sans">
                    {resultData.title}
                  </h2>
                </div>
              </div>

              {/* Compact Meta Telemetry Pills & Close Button */}
              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end shrink-0">
                <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-950/80 border border-slate-800 rounded-lg text-xs font-mono">
                  <span className="text-[10px] text-slate-500">耗时</span>
                  <span className="text-slate-200 font-bold">{resultData.duration}</span>
                  <span className="text-slate-700">|</span>
                  <span className="text-[10px] text-slate-500">Tokens</span>
                  <span className="text-cyan-400 font-bold">{resultData.tokensUsed.toLocaleString()}</span>
                  <span className="text-slate-700">|</span>
                  <span className="text-[10px] text-slate-500">效率</span>
                  <span className="text-emerald-400 font-bold">{resultData.efficiencyScore}%</span>
                </div>

                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Contributor Agents LED Ribbon */}
            <div className="px-4 py-2 bg-slate-950/80 border-b border-slate-800/80 flex items-center justify-between text-xs overflow-x-auto gap-3 relative z-10">
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-400 shrink-0">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>协同智能体 ({resultData.contributors.length})：</span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none">
                {resultData.contributors.map((agent) => (
                  <div 
                    key={agent.id}
                    className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-200 text-xs shrink-0"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: agent.color }} />
                    <span className="font-semibold text-[11px]">{agent.name}</span>
                    <span className="text-[9px] text-slate-500 font-mono">({agent.role})</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Screen Tab Navigation */}
            <div className="px-4 border-b border-slate-800/90 bg-slate-900/60 flex items-center justify-between relative z-10">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setActiveTab('code')}
                  className={`flex items-center gap-1.5 px-3 py-2.5 font-semibold text-xs border-b-2 transition-all ${
                    activeTab === 'code'
                      ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>智能体产物</span>
                </button>

                <button
                  onClick={() => setActiveTab('report')}
                  className={`flex items-center gap-1.5 px-3 py-2.5 font-semibold text-xs border-b-2 transition-all ${
                    activeTab === 'report'
                      ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>决策与结论报告</span>
                </button>

                <button
                  onClick={() => setActiveTab('metrics')}
                  className={`flex items-center gap-1.5 px-3 py-2.5 font-semibold text-xs border-b-2 transition-all ${
                    activeTab === 'metrics'
                      ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>系统遥测与负载</span>
                </button>
              </div>

              {activeTab === 'code' && (
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-mono border border-cyan-500/30 transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copied ? '已复制' : '复制'}</span>
                </button>
              )}
            </div>

            {/* MAIN LCD DISPLAY BODY AREA */}
            <div className="p-3 sm:p-4 max-h-[55vh] overflow-y-auto scrollbar-thin bg-slate-950/60 relative z-10">
              
              {/* TAB 1: Generated Code */}
              {activeTab === 'code' && (
                <div className="relative rounded-lg bg-slate-950 border border-slate-800 overflow-hidden font-mono text-xs">
                  <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-slate-400">
                    <span className="text-[10px] text-cyan-400 font-semibold">{resultData.title.replace(/\s+/g, '_')}.ts</span>
                    <button
                      onClick={handleCopyCode}
                      className="text-[10px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copied ? '已复制' : '复制代码'}</span>
                    </button>
                  </div>
                  <pre className="p-3 overflow-x-auto text-cyan-300/90 leading-relaxed text-[11px]">
                    <code>{resultData.generatedCode}</code>
                  </pre>
                </div>
              )}

              {/* TAB 2: Report */}
              {activeTab === 'report' && (
                <div className="space-y-4">
                  {/* Executive Summary Card */}
                  <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800">
                    <div className="flex items-center gap-1.5 text-cyan-400 font-mono text-[11px] font-bold mb-1.5">
                      <Terminal className="w-3.5 h-3.5" />
                      <span>执行概述 (SUMMARY)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300 font-sans">
                      {resultData.summaryReport.overview}
                    </p>
                  </div>

                </div>
              )}

              {/* TAB 3: Telemetry Metrics */}
              {activeTab === 'metrics' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {resultData.metrics.map((m, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
                        <span className="text-[9px] font-mono text-slate-400 uppercase tracking-wider">{m.label}</span>
                        <div className="my-1">
                          <span className="text-xl font-bold font-mono text-white">{m.value}</span>
                        </div>
                        <span className={`text-[10px] font-mono font-semibold ${m.isPositive ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {m.change}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Contributors Load Chart — only agents with real dataVolume */}
                  {resultData.contributors.some(a => a.dataVolume != null) && (
                  <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                    <h4 className="text-xs font-mono font-bold text-slate-300 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" />
                      <span>智能体数据量负载</span>
                    </h4>
                    <div className="space-y-2 pt-1">
                      {resultData.contributors.filter(a => a.dataVolume != null).map((agent) => {
                        const maxVol = Math.max(...resultData.contributors.map(a => a.dataVolume ?? 0));
                        const pct = maxVol > 0 ? ((agent.dataVolume ?? 0) / maxVol) * 100 : 0;
                        return (
                          <div key={agent.id} className="space-y-1">
                            <div className="flex justify-between text-[10px] font-mono">
                              <span className="font-semibold text-slate-300" style={{ color: agent.color }}>
                                {agent.name} ({agent.role})
                              </span>
                              <span className="text-slate-400">{agent.dataVolume?.toLocaleString()} 条数据</span>
                            </div>
                            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                              <div 
                                className="h-full rounded-full transition-all duration-500"
                                style={{ width: `${pct}%`, backgroundColor: agent.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  )}
                </div>
              )}

            </div>

          </div>

          {/* Bottom Physical Frame Trim & Logo Accent */}
          <div className="mt-2 text-center text-[9px] font-mono text-slate-500 tracking-widest uppercase select-none">
            ❖ SYNAPSE-3D REAL LIQUID CRYSTAL DISPLAY PANELS ❖
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
};

