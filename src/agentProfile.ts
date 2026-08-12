import type { MiniatureWorker, WorkerAction } from './types';

export type AgentSkin = NonNullable<MiniatureWorker['skin']>;

const COLORS = ['#a78bfa', '#60a5fa', '#fbbf24', '#f472b6', '#fb923c', '#34d399', '#38bdf8', '#c084fc'];
const SKINS: AgentSkin[] = ['default', 'cyberpunk', 'mecha', 'catEar', 'academic', 'sorcerer', 'steampunk'];
const ZONES = ['workstations', 'meeting', 'lounge', 'zen', 'boss'];

const ROLE_LABELS: Record<string, string> = {
  consultation: '专业顾问',
  learning: '教学助手',
  customer_service: '客服专员',
  news: '资讯助手',
  orchestrator: '编排调度',
};

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function inferDisplayName(agentId: string): string {
  if (agentId === 'orchestrator') return '编排引擎';
  return agentId.replace('agent-', '').replace(/-/g, ' ');
}

function inferRole(agentId: string): string {
  for (const [key, label] of Object.entries(ROLE_LABELS)) {
    if (agentId.includes(key)) return label;
  }
  return '智能体';
}

export function displayNameFor(agentId: string): string {
  return inferDisplayName(agentId);
}

export function homeZoneFor(agentId: string): string {
  return ZONES[hashString(agentId) % ZONES.length];
}

export function truncateBubble(text: string | null | undefined, max = 72): string | null {
  if (text == null) return null;
  const one = String(text).replace(/\s+/g, ' ').trim();
  if (!one) return null;
  return one.length > max ? `${one.slice(0, max)}…` : one;
}

export function resolveAgentFromLog(
  msg: string,
  registeredIds: string[],
  fallbackId?: string | null
): string | null {
  const mentioned = extractAgentIdsFromText(msg);
  if (mentioned.length) {
    for (const id of mentioned) {
      if (registeredIds.includes(id)) return id;
    }
    return mentioned[0];
  }
  const sorted = [...registeredIds].sort((a, b) => b.length - a.length);
  for (const id of sorted) {
    if (msg.includes(id)) return id;
  }
  if (fallbackId && registeredIds.includes(fallbackId)) return fallbackId;
  if (registeredIds.includes('orchestrator')) return 'orchestrator';
  return registeredIds[0] ?? null;
}

export function extractAgentIdsFromText(text: string): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const re = /agent-[\w.-]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    found.add(m[0].replace(/\(skipped\)$/, ''));
  }
  return [...found];
}

export function mapPipelineActivity(
  agentId: string,
  kind: 'started' | 'completed' | 'failed' | 'idle' | 'error' | 'state',
  detail?: string | null
): { zoneId: string; action: WorkerAction; speechBubble: string | null } {
  const speechBubble = truncateBubble(detail);
  if (kind === 'failed' || kind === 'error') {
    return { zoneId: 'zen', action: 'STANDING', speechBubble };
  }
  if (kind === 'completed' || kind === 'idle') {
    return { zoneId: homeZoneFor(agentId), action: 'NODDING', speechBubble };
  }
  if (agentId === 'orchestrator') {
    return { zoneId: 'meeting', action: 'MEETING', speechBubble };
  }
  return { zoneId: 'workstations', action: 'TYPING', speechBubble };
}

export function activeAgentForClinicState(clinicState: string): string | null {
  if (!clinicState) return null;
  if (clinicState === 'TASK_CREATED' || clinicState === 'ANALYZING' || clinicState === 'APPROVAL_WAITING') {
    return 'orchestrator';
  }
  return null;
}

export function createWorkerFromAgentId(
  agentId: string,
  index: number,
  healthy = true
): MiniatureWorker {
  const h = hashString(agentId);
  const color = COLORS[h % COLORS.length];
  const skin = SKINS[h % SKINS.length];
  const zone = ZONES[h % ZONES.length];

  return {
    id: agentId,
    name: inferDisplayName(agentId),
    role: inferRole(agentId),
    color,
    skin,
    action: healthy ? 'IDLE' : 'STANDING',
    currentZone: zone,
    x: 0, y: 0, z: 0,
    targetX: 0, targetZ: 0,
    speed: 0.05 + (h % 30) / 1000,
    limbAngle: 0,
    bobOffset: 0,
    nodeIndex: index,
    speechBubble: null,
    speechTimer: 0,
    dataVolume: healthy ? 420 + (h % 400) : 80,
    healthy,
    lastDetail: null,
    pipelineLocked: false,
    pipelineRevision: 0,
  };
}
