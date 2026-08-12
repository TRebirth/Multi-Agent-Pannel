import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, UserPlus, Trash2, Edit3, Sparkles, Sliders, Check, Users, Cpu, ShieldAlert
} from 'lucide-react';
import { MiniatureWorker } from '../types';

interface AgentManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  agents: MiniatureWorker[];
  onAddAgent: (newAgent: Omit<MiniatureWorker, 'x' | 'y' | 'z' | 'targetX' | 'targetZ' | 'limbAngle' | 'bobOffset' | 'nodeIndex' | 'speechBubble' | 'speechTimer'>) => void;
  onDeleteAgent: (id: string) => void;
  onUpdateAgent: (agent: MiniatureWorker) => void;
  onResetAgents: () => void;
}

const PRESET_COLORS = [
  '#a78bfa', '#60a5fa', '#fbbf24', '#f472b6', '#fb923c', 
  '#34d399', '#22d3ee', '#f43f5e', '#e879f9', '#a3e635'
];

const SKIN_OPTIONS: { id: MiniatureWorker['skin']; name: string; desc: string; icon: string }[] = [
  { id: 'default', name: '默认连帽衫', desc: '经典极客休闲装', icon: '🧥' },
  { id: 'cyberpunk', name: '赛博朋克', desc: '霓虹夜光发夹与风衣', icon: '⚡' },
  { id: 'mecha', name: '机甲钢骨', desc: '钛合金铠甲与胸口反应堆', icon: '🤖' },
  { id: 'catEar', name: '猫耳黑客', desc: '萌系二次元猫耳与黑框眼镜', icon: '🐱' },
  { id: 'academic', name: '西装学霸', desc: '精致英伦三件套与领带', icon: '👔' },
  { id: 'sorcerer', name: '大魔法师', desc: '深蓝巫师帽与悬浮魔导星', icon: '🧙‍♂️' },
  { id: 'steampunk', name: '蒸汽朋克', desc: '复古黄铜护目镜与皮革带', icon: '⚙️' },
];

const ZONE_OPTIONS = [
  { id: 'workstations', name: '全息工作站 (Workstations)' },
  { id: 'meeting', name: 'Synergy 会议套件 (Meeting Suite)' },
  { id: 'lounge', name: '休闲绿洲与台球吧 (Lounge)' },
  { id: 'zen', name: '生态冥想吧 (Zen Sanctuary)' }
];

export const AgentManagerModal: React.FC<AgentManagerModalProps> = ({
  isOpen,
  onClose,
  agents,
  onAddAgent,
  onDeleteAgent,
  onUpdateAgent,
  onResetAgents
}) => {
  const [isAddingMode, setIsAddingMode] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);

  // Form State for Adding/Editing
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [color, setColor] = useState('#a78bfa');
  const [skin, setSkin] = useState<MiniatureWorker['skin']>('default');
  const [dataVolume, setDataVolume] = useState<number>(200);
  const [currentZone, setCurrentZone] = useState('workstations');

  if (!isOpen) return null;

  const handleOpenAddForm = () => {
    setName(`Agent-${Math.floor(Math.random() * 899 + 100)}`);
    setRole('自主计算节点');
    setColor(PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)]);
    setSkin('cyberpunk');
    setDataVolume(350);
    setCurrentZone('workstations');
    setIsAddingMode(true);
    setEditingAgentId(null);
  };

  const handleOpenEditForm = (agent: MiniatureWorker) => {
    setEditingAgentId(agent.id);
    setName(agent.name);
    setRole(agent.role);
    setColor(agent.color);
    setSkin(agent.skin || 'default');
    setDataVolume(agent.dataVolume || 200);
    setCurrentZone(agent.currentZone || 'workstations');
    setIsAddingMode(false);
  };

  const handleSaveAdd = () => {
    if (!name.trim()) return;
    onAddAgent({
      id: `agent-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: name.trim(),
      role: role.trim() || '智能助手',
      color: color,
      action: 'TYPING',
      currentZone: currentZone,
      speed: 0.05 + Math.random() * 0.03,
      dataVolume: Number(dataVolume),
      skin: skin
    });
    setIsAddingMode(false);
  };

  const handleSaveEdit = () => {
    if (!editingAgentId) return;
    const existing = agents.find(a => a.id === editingAgentId);
    if (existing) {
      onUpdateAgent({
        ...existing,
        name,
        role,
        color,
        skin,
        dataVolume: Number(dataVolume),
        currentZone
      });
    }
    setEditingAgentId(null);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/20 pointer-events-none overflow-y-auto">
        <div onClick={onClose} className="fixed inset-0 pointer-events-auto cursor-pointer" />
        
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative z-10 w-full max-w-3xl bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80 flex flex-col my-auto max-h-[90vh] pointer-events-auto"
        >
          {/* Header */}
          <div className="p-5 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-600">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-slate-800">
                  办公室 Q 版智能体管理中心
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  动态增减 Q 版人物角色、配置数据算力及专属 3D 造型皮肤
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 font-mono text-xs font-bold rounded-full border border-indigo-100">
                当前数量: {agents.length} 人
              </span>
              <button
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1 scrollbar-thin">
            
            {/* Top Toolbar Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/60">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenAddForm}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>添加新 Q 版智能体</span>
                </button>

                <button
                  onClick={onResetAgents}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-600 font-medium text-xs rounded-xl border border-slate-200 transition-colors"
                >
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  <span>重置为默认 5 人</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-400 font-mono">
                算力调控 &gt; 300 会自动触发 3D 旋光地盘与 LV 勋章
              </div>
            </div>

            {/* Form for Adding / Editing Agent */}
            {(isAddingMode || editingAgentId) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-5 bg-indigo-50/40 border-2 border-indigo-200 rounded-2xl space-y-4"
              >
                <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                  <h3 className="font-bold text-sm text-indigo-950 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>{isAddingMode ? '创建新的 Q 版智能体' : '编辑 Q 版智能体信息'}</span>
                  </h3>
                  <button 
                    onClick={() => { setIsAddingMode(false); setEditingAgentId(null); }}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    取消
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">智能体名称</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="如: Nova, Sora"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">角色/职责</label>
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="如: 前端架构师, AI 编译引擎"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">初始办公区域</label>
                    <select
                      value={currentZone}
                      onChange={(e) => setCurrentZone(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800"
                    >
                      {ZONE_OPTIONS.map(z => (
                        <option key={z.id} value={z.id}>{z.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      数据量/算力 (Data Volume: {dataVolume})
                    </label>
                    <input
                      type="range"
                      min={50}
                      max={1000}
                      step={25}
                      value={dataVolume}
                      onChange={(e) => setDataVolume(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                      <span>50 (LV.1 小巧)</span>
                      <span>500 (LV.6 旋光强力)</span>
                      <span>1000 (LV.10 超能大屏)</span>
                    </div>
                  </div>
                </div>

                {/* Color Preset Selector */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5 text-xs">主题调色盘</label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setColor(c)}
                        className={`w-7 h-7 rounded-full transition-transform flex items-center justify-center ${
                          color === c ? 'scale-110 ring-2 ring-indigo-500 ring-offset-2' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                      >
                        {color === c && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Skins Selector */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5 text-xs">
                    3D 造型皮肤风格 (3D Character Skin)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SKIN_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSkin(s.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col ${
                          skin === s.id
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <span className="text-base mb-1">{s.icon}</span>
                        <span className="font-bold text-xs">{s.name}</span>
                        <span className={`text-[9px] mt-0.5 ${skin === s.id ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {s.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-indigo-100">
                  <button
                    onClick={() => { setIsAddingMode(false); setEditingAgentId(null); }}
                    className="px-4 py-2 bg-white text-slate-600 text-xs font-semibold rounded-xl border border-slate-200 hover:bg-slate-50"
                  >
                    取消
                  </button>
                  <button
                    onClick={isAddingMode ? handleSaveAdd : handleSaveEdit}
                    className="px-5 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl shadow-sm hover:bg-indigo-700"
                  >
                    {isAddingMode ? '确认生成智能体' : '保存编辑'}
                  </button>
                </div>
              </motion.div>
            )}

            {/* Agents List Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {agents.map((agent) => {
                const skinObj = SKIN_OPTIONS.find(s => s.id === (agent.skin || 'default')) || SKIN_OPTIONS[0];
                const level = Math.floor((agent.dataVolume || 150) / 100) + 1;

                return (
                  <div 
                    key={agent.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md transition-all flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div 
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0 relative"
                        style={{ backgroundColor: agent.color }}
                      >
                        {agent.name[0]}
                        <span className="absolute -bottom-1 -right-1 px-1 py-0.2 bg-slate-900 text-white font-mono text-[8px] rounded font-bold border border-white">
                          LV.{level}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-xs text-slate-800 truncate">{agent.name}</h4>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[9px]">
                            {skinObj.icon} {skinObj.name}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate mt-0.5">{agent.role}</p>
                        <div className="text-[9px] font-mono text-slate-500 mt-1 flex items-center gap-2">
                          <span>算力: {agent.dataVolume || 150} MB</span>
                          <span>•</span>
                          <span>区域: {agent.currentZone || 'workstations'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEditForm(agent)}
                        className="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                        title="编辑智能体"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => onDeleteAgent(agent.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="删除智能体"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-xs text-slate-500 shrink-0">
            <span>点击智能体名称可预览 3D 办公室实时动作及物理空间路径</span>
            <button
              onClick={onClose}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors"
            >
              完成并返回办公室
            </button>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
};
