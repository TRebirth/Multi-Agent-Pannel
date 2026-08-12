/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from 'react';
import { MiniatureWorker, WorkerAction, OfficeZone } from '../types';
import { truncateBubble } from '../agentProfile';

interface VirtualOfficeProps {
  isDark: boolean;
  currentSprint: 'none' | 'focus' | 'meeting' | 'coffee';
  selectedZoneId: string | null;
  onZoneSelect: (zoneId: string) => void;
  onWorkerHover: (workerName: string | null) => void;
  agents: MiniatureWorker[];
  /** Live clinic content for the meeting-room wall display */
  displayFeed?: {
    prompt?: string | null;
    state?: string | null;
    sessionStatus?: string | null;
    sessionId?: string | null;
    lines?: string[];
  };
}

// Initial office zones with bounding regions and coordinate targets for workers
export const OFFICE_ZONES: OfficeZone[] = [
  {
    id: 'workstations',
    name: '技术工作站',
    description: '高密度专注办公舱，配有双宽屏显示器、机械键盘和智能升降桌。',
    color: '#3b82f6',
    accentColor: 'from-blue-500 to-indigo-600',
    bounds: { x: -7.0, z: -7.0, width: 12, depth: 12 },
    status: 'active',
    metrics: [
      { label: '活跃办公桌', value: '4 / 4', trend: 'neutral' },
      { label: '系统带宽', value: '940', unit: 'Mbps', trend: 'up' },
      { label: 'CPU 使用率', value: '62', unit: '%', trend: 'down' }
    ]
  },
  {
    id: 'meeting',
    name: '协同会议套件',
    description: '玻璃封闭式协作空间，配备高保真 3D 全息投影沙盘和交互式脑暴工具。',
    color: '#8b5cf6',
    accentColor: 'from-purple-500 to-pink-600',
    bounds: { x: 7.0, z: -7.0, width: 12, depth: 12 },
    status: 'standby',
    metrics: [
      { label: '全息投影器', value: '运行中', trend: 'neutral' },
      { label: '脑暴节点', value: '18个活跃', trend: 'up' },
      { label: '隔音阻尼', value: '100', unit: '%', trend: 'neutral' }
    ]
  },
  {
    id: 'lounge',
    name: '星际休闲厅',
    description: '元气恢复与社交中心。配备全景太空沙发、专业咖啡吧台、智能极客街机、极光台球桌以及高科技洗手间。',
    color: '#ec4899',
    accentColor: 'from-pink-500 to-rose-500',
    bounds: { x: -7.0, z: 7.0, width: 12, depth: 12 },
    status: 'break',
    metrics: [
      { label: '娱乐设施', value: '极光台球 / 街机', trend: 'up' },
      { label: '高洁净度洗手间', value: '自洁中', trend: 'neutral' },
      { label: '氛围指数', value: '9.9', unit: '/10', trend: 'up' }
    ]
  },
  {
    id: 'zen',
    name: '植物生态庇护所',
    description: '室内生物友好绿洲，设有垂直水培植物、潺潺流水瀑布和深度冥想垫。',
    color: '#10b981',
    accentColor: 'from-emerald-400 to-teal-500',
    bounds: { x: 7.0, z: 7.0, width: 12, depth: 12 },
    status: 'synergy',
    metrics: [
      { label: '水培健康度', value: '99', unit: '%', trend: 'up' },
      { label: '制氧增幅', value: '+14', unit: '%', trend: 'up' },
      { label: '湿度水平', value: '45', unit: '%', trend: 'neutral' }
    ]
  },
  {
    id: 'boss',
    name: '老板办公室',
    description: '高管决策舱：实木大班台、真皮座椅、书柜与落地氛围灯，适合汇报与拍板。',
    color: '#b45309',
    accentColor: 'from-amber-600 to-yellow-700',
    bounds: { x: 19.0, z: -7.0, width: 12, depth: 12 },
    status: 'standby',
    metrics: [
      { label: '决策席位', value: '1 / 1', trend: 'neutral' },
      { label: '会客位', value: '2', trend: 'up' },
      { label: '保密等级', value: 'A', trend: 'neutral' }
    ]
  },
  {
    id: 'bedroom',
    name: '私人卧室',
    description: '静谧休息舱：软床、衣柜、床头灯，供智能体短暂离线回血。',
    color: '#6366f1',
    accentColor: 'from-indigo-400 to-violet-600',
    bounds: { x: 19.0, z: 7.0, width: 12, depth: 12 },
    status: 'standby',
    metrics: [
      { label: '睡眠舱', value: '就绪', trend: 'neutral' },
      { label: '环境光', value: '暖夜', trend: 'down' },
      { label: '隔音', value: '98', unit: '%', trend: 'up' }
    ]
  }
];

// Target spots inside zones for workers
const ZONE_SLOTS: Record<string, { x: number; z: number; type: 'sit' | 'stand'; lookDir: number }[]> = {
  workstations: [
    { x: -9.5, z: -9.0, type: 'sit', lookDir: 0 },
    { x: -4.5, z: -9.0, type: 'sit', lookDir: 0 },
    { x: -9.5, z: -5.5, type: 'sit', lookDir: Math.PI },
    { x: -4.5, z: -5.5, type: 'sit', lookDir: Math.PI }
  ],
  meeting: [
    { x: 5.2, z: -7.0, type: 'sit', lookDir: 0 },
    { x: 8.8, z: -7.0, type: 'sit', lookDir: Math.PI },
    { x: 7.0, z: -8.8, type: 'sit', lookDir: Math.PI / 2 },
    { x: 7.0, z: -5.2, type: 'sit', lookDir: -Math.PI / 2 },
    { x: 5.7, z: -5.7, type: 'sit', lookDir: -Math.PI / 4 },
    { x: 9.5, z: -4.5, type: 'stand', lookDir: -Math.PI / 2 }
  ],
  lounge: [
    { x: -8.5, z: 6.2, type: 'sit', lookDir: Math.PI / 4 },
    { x: -4.5, z: 6.2, type: 'sit', lookDir: -Math.PI / 4 },
    { x: -3.6, z: 3.3, type: 'sit', lookDir: Math.PI }, // Coffee bar high stool 1
    { x: -2.6, z: 3.3, type: 'sit', lookDir: Math.PI }, // Coffee bar high stool 2
    { x: -3.9, z: 10.9, type: 'stand', lookDir: -Math.PI / 4 }, // Billiard table playing
    { x: -10.5, z: 12.0, type: 'stand', lookDir: -Math.PI / 2 }, // Playing arcade machine
    { x: -11.2, z: -1.0, type: 'stand', lookDir: Math.PI } // Using high-tech restroom pod
  ],
  zen: [
    { x: 5.5, z: 5.5, type: 'sit', lookDir: -Math.PI / 4 },
    { x: 5.0, z: 9.0, type: 'stand', lookDir: Math.PI / 4 },
    { x: 9.0, z: 5.0, type: 'stand', lookDir: 0 }
  ],
  boss: [
    { x: 19.0, z: -7.2, type: 'sit', lookDir: Math.PI },
    { x: 17.4, z: -5.8, type: 'sit', lookDir: 0 },
    { x: 20.6, z: -5.8, type: 'sit', lookDir: 0 },
    { x: 16.2, z: -10.0, type: 'stand', lookDir: Math.PI / 2 }
  ],
  bedroom: [
    { x: 19.0, z: 8.4, type: 'sit', lookDir: Math.PI },
    { x: 16.4, z: 5.2, type: 'sit', lookDir: Math.PI / 4 },
    { x: 21.8, z: 5.8, type: 'stand', lookDir: -Math.PI / 2 }
  ]
};

const isRestroomSlot = (slot: { x: number; z: number }) =>
  Math.abs(slot.x - -11.2) < 0.01 && Math.abs(slot.z - -1.0) < 0.01;

const isInRestroomArea = (x: number, z: number) =>
  Math.abs(x - -11.2) < 0.7 && Math.abs(z - -1.0) < 0.7;

const getPointZone = (x: number, z: number): string => {
  if (x >= 13) return z <= 0 ? 'boss' : 'bedroom';
  if (x <= 0 && z <= 0) return 'workstations';
  if (x > 0 && z <= 0) return 'meeting';
  if (x <= 0 && z > 0) return 'lounge';
  return 'zen';
};

/** Adjacency for inter-zone pathing (right wing: boss above, bedroom below) */
const ZONE_NEIGHBORS: Record<string, string[]> = {
  workstations: ['meeting', 'lounge'],
  meeting: ['workstations', 'zen', 'boss'],
  lounge: ['workstations', 'zen'],
  zen: ['meeting', 'lounge', 'bedroom'],
  boss: ['meeting', 'bedroom'],
  bedroom: ['zen', 'boss']
};

const ZONE_PORTALS: Record<string, { x: number; z: number }[]> = {
  'workstations|meeting': [
    { x: -1.0, z: -0.9 },
    { x: 0.0, z: -0.9 },
    { x: 1.0, z: -0.9 }
  ],
  'meeting|workstations': [
    { x: 1.0, z: -0.9 },
    { x: 0.0, z: -0.9 },
    { x: -1.0, z: -0.9 }
  ],
  'lounge|zen': [
    { x: -1.0, z: 0.9 },
    { x: 0.0, z: 0.9 },
    { x: 1.0, z: 0.9 }
  ],
  'zen|lounge': [
    { x: 1.0, z: 0.9 },
    { x: 0.0, z: 0.9 },
    { x: -1.0, z: 0.9 }
  ],
  'workstations|lounge': [
    { x: -0.9, z: -1.0 },
    { x: -0.9, z: 0.0 },
    { x: -0.9, z: 1.0 }
  ],
  'lounge|workstations': [
    { x: -0.9, z: 1.0 },
    { x: -0.9, z: 0.0 },
    { x: -0.9, z: -1.0 }
  ],
  'meeting|zen': [
    { x: 0.9, z: -1.0 },
    { x: 0.9, z: 0.0 },
    { x: 0.9, z: 1.0 }
  ],
  'zen|meeting': [
    { x: 0.9, z: 1.0 },
    { x: 0.9, z: 0.0 },
    { x: 0.9, z: -1.0 }
  ],
  'meeting|boss': [
    { x: 12.0, z: -0.9 },
    { x: 13.0, z: -0.9 },
    { x: 14.0, z: -0.9 }
  ],
  'boss|meeting': [
    { x: 14.0, z: -0.9 },
    { x: 13.0, z: -0.9 },
    { x: 12.0, z: -0.9 }
  ],
  'zen|bedroom': [
    { x: 12.0, z: 0.9 },
    { x: 13.0, z: 0.9 },
    { x: 14.0, z: 0.9 }
  ],
  'bedroom|zen': [
    { x: 14.0, z: 0.9 },
    { x: 13.0, z: 0.9 },
    { x: 12.0, z: 0.9 }
  ],
  'boss|bedroom': [
    { x: 19.0, z: -1.0 },
    { x: 19.0, z: 0.0 },
    { x: 19.0, z: 1.0 }
  ],
  'bedroom|boss': [
    { x: 19.0, z: 1.0 },
    { x: 19.0, z: 0.0 },
    { x: 19.0, z: -1.0 }
  ]
};

const findZoneRoute = (from: string, to: string): string[] => {
  if (from === to) return [from];
  const queue = [from];
  const parent = new Map<string, string | null>([[from, null]]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const n of ZONE_NEIGHBORS[cur] || []) {
      if (!parent.has(n)) {
        parent.set(n, cur);
        queue.push(n);
      }
    }
  }
  if (!parent.has(to)) return [from, to];
  const route: string[] = [];
  let c: string | null = to;
  while (c) {
    route.push(c);
    c = parent.get(c) ?? null;
  }
  route.reverse();
  return route;
};

const OBSTACLES = [
  // Server rack (Top-Left workstations corner)
  { xMin: -12.5, zMin: -12.5, xMax: -11.3, zMax: -11.5 },
  // Workstation desks
  { xMin: -10.5, zMin: -10.0, xMax: -8.5, zMax: -8.8 },
  { xMin: -5.5, zMin: -10.0, xMax: -3.5, zMax: -8.8 },
  { xMin: -10.5, zMin: -5.5, xMax: -8.5, zMax: -4.3 },
  { xMin: -5.5, zMin: -5.5, xMax: -3.5, zMax: -4.3 },
  
  // Synergy Suite Table (Meeting table) (cylinder at 7.0, -7.0 with radius 2.0)
  { xMin: 5.0, zMin: -9.0, xMax: 9.0, zMax: -5.0 },

  // Restroom Pod (x: -13.0 to -10.0, z: -2.5 to 0.5)
  { xMin: -13.0, zMin: -2.5, xMax: -10.0, zMax: 0.5 },

  // Espresso bar (x: -11.0 to -9.4, z: 3.0 to 4.4)
  { xMin: -11.0, zMin: 3.0, xMax: -9.4, zMax: 4.4 },

  // Cozy Lounge sofas & coffee table
  // Sofa 1
  { xMin: -9.5, zMin: 5.5, xMax: -8.0, zMax: 7.0 },
  // Sofa 2
  { xMin: -5.5, zMin: 5.5, xMax: -4.0, zMax: 7.0 },
  // Sofa 3
  { xMin: -9.5, zMin: 9.5, xMax: -8.0, zMax: 11.0 },
  // Coffee table
  { xMin: -7.9, zMin: 7.1, xMax: -7.1, zMax: 7.9 },

  // Coffee drinking bar counter (x: -4.0 to -2.2, z: 2.5 to 3.0)
  { xMin: -4.0, zMin: 2.5, xMax: -2.2, zMax: 3.0 },

  // Billiard Table (x: -5.0 to -2.8, z: 10.0 to 11.8)
  { xMin: -5.0, zMin: 10.0, xMax: -2.8, zMax: 11.8 },

  // Arcade machine (x: -11.5 to -10.7, z: 11.5 to 12.3)
  { xMin: -11.5, zMin: 11.5, xMax: -10.7, zMax: 12.3 },

  // Zen Planters & Fountains
  // Planter 1
  { xMin: 2.0, zMin: 11.0, xMax: 6.0, zMax: 12.2 },
  // Planter 2
  { xMin: 11.0, zMin: 2.0, xMax: 12.2, zMax: 6.0 },
  // Fountain 1 (cylinder at 10.0, 10.0 with radius 1.2)
  { xMin: 8.8, zMin: 8.8, xMax: 11.2, zMax: 11.2 },
  // Fountain 2 (cylinder at 5.5, 5.5 with radius 0.9)
  { xMin: 4.6, zMin: 4.6, xMax: 6.4, zMax: 6.4 },

  // Boss office — executive desk & bookshelf
  { xMin: 17.4, zMin: -9.4, xMax: 20.6, zMax: -7.6 },
  { xMin: 14.2, zMin: -12.4, xMax: 16.8, zMax: -11.2 },
  { xMin: 21.2, zMin: -12.2, xMax: 23.6, zMax: -11.0 },

  // Bedroom — bed & wardrobe
  { xMin: 17.2, zMin: 7.2, xMax: 20.8, zMax: 10.2 },
  { xMin: 22.2, zMin: 3.2, xMax: 24.2, zMax: 6.8 },
  { xMin: 14.4, zMin: 3.4, xMax: 15.8, zMax: 5.0 }
];

const isPointBlocked = (x: number, z: number): boolean => {
  // Out of bounds (core 26×26 plus east wing to x≈25)
  if (x < -13.5 || x > 25.5 || Math.abs(z) > 13.5) return true;

  // Center Pillar
  if (Math.abs(x) < 0.4 && Math.abs(z) < 0.4) return true;

  // Glass Partition Walls (with thickness/clearance)
  const wallClearance = 0.25;
  // Wall 1: x = 0, z between -13.5 and -1.4
  if (Math.abs(x) < wallClearance && z >= -13.5 && z <= -1.4) return true;
  // Wall 2: x = 0, z between 1.4 and 13.5
  if (Math.abs(x) < wallClearance && z >= 1.4 && z <= 13.5) return true;
  // Wall 3: z = 0, x between -13.5 and -1.4
  if (Math.abs(z) < wallClearance && x >= -13.5 && x <= -1.4) return true;
  // Wall 4: z = 0, x between 1.4 and 13.5
  if (Math.abs(z) < wallClearance && x >= 1.4 && x <= 13.5) return true;

  // East wing divider (meeting/zen | boss/bedroom) at x = 13
  if (Math.abs(x - 13) < wallClearance && Math.abs(z) <= 13.5) {
    const bossDoor = z > -1.35 && z < -0.45;
    const bedDoor = z > 0.45 && z < 1.35;
    if (!bossDoor && !bedDoor) return true;
  }
  // Boss | bedroom divider at z = 0 for east wing
  if (Math.abs(z) < wallClearance && x >= 13.5 && x <= 25.5) {
    const wingDoor = x > 18.4 && x < 19.6;
    if (!wingDoor) return true;
  }

  // Solid Furniture Obstacles
  for (const obs of OBSTACLES) {
    const margin = 0.15; // small padding to make sure center of worker doesn't touch the box edge
    if (x >= obs.xMin - margin && x <= obs.xMax + margin &&
        z >= obs.zMin - margin && z <= obs.zMax + margin) {
      return true;
    }
  }

  return false;
};

const findGridPath = (xStart: number, zStart: number, xEnd: number, zEnd: number): { x: number; z: number }[] => {
  const startGridX = Math.round(xStart * 2) / 2;
  const startGridZ = Math.round(zStart * 2) / 2;
  const endGridX = Math.round(xEnd * 2) / 2;
  const endGridZ = Math.round(zEnd * 2) / 2;

  if (startGridX === endGridX && startGridZ === endGridZ) {
    return [{ x: xEnd, z: zEnd }];
  }

  const queue: [number, number][] = [[startGridX, startGridZ]];
  const visited = new Set<string>();
  visited.add(`${startGridX.toFixed(1)},${startGridZ.toFixed(1)}`);

  const parentMap = new Map<string, string>();

  let found = false;
  const maxIterations = 900;
  let iterations = 0;

  const dirs = [
    [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5],
    [0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, -0.5]
  ];

  while (queue.length > 0 && iterations < maxIterations) {
    iterations++;
    const curr = queue.shift()!;
    const [cx, cz] = curr;

    if (Math.abs(cx - endGridX) < 0.21 && Math.abs(cz - endGridZ) < 0.21) {
      found = true;
      break;
    }

    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      const key = `${nx.toFixed(1)},${nz.toFixed(1)}`;

      if (visited.has(key)) continue;

      if (isPointBlocked(nx, nz)) continue;

      // Diagonals check: don't squeeze corners
      if (dx !== 0 && dz !== 0) {
        if (isPointBlocked(cx + dx, cz) || isPointBlocked(cx, cz + dz)) {
          continue;
        }
      }

      visited.add(key);
      parentMap.set(key, `${cx.toFixed(1)},${cz.toFixed(1)}`);
      queue.push([nx, nz]);
    }
  }

  if (!found) {
    return [{ x: xEnd, z: zEnd }];
  }

  const path: { x: number; z: number }[] = [];
  let currKey = `${endGridX.toFixed(1)},${endGridZ.toFixed(1)}`;
  const startKey = `${startGridX.toFixed(1)},${startGridZ.toFixed(1)}`;

  let actualEndKey = currKey;
  if (!parentMap.has(currKey)) {
    let bestDist = 999;
    for (const key of parentMap.keys()) {
      const [kx, kz] = key.split(',').map(Number);
      const d = Math.hypot(kx - endGridX, kz - endGridZ);
      if (d < bestDist) {
        bestDist = d;
        actualEndKey = key;
      }
    }
  }
  currKey = actualEndKey;

  while (currKey !== startKey && parentMap.has(currKey)) {
    const [kx, kz] = currKey.split(',').map(Number);
    path.push({ x: kx, z: kz });
    currKey = parentMap.get(currKey)!;
  }

  path.reverse();
  path.push({ x: xEnd, z: zEnd });

  // Simple smoothing
  const smoothed: { x: number; z: number }[] = [];
  if (path.length > 0) {
    smoothed.push(path[0]);
    for (let i = 1; i < path.length - 1; i++) {
      const prev = path[i - 1];
      const curr = path[i];
      const next = path[i + 1];

      const dx1 = curr.x - prev.x;
      const dz1 = curr.z - prev.z;
      const dx2 = next.x - curr.x;
      const dz2 = next.z - curr.z;

      const len1 = Math.hypot(dx1, dz1);
      const len2 = Math.hypot(dx2, dz2);
      if (len1 > 0 && len2 > 0) {
        const dot = (dx1 * dx2 + dz1 * dz2) / (len1 * len2);
        if (dot > 0.98) {
          continue;
        }
      }
      smoothed.push(curr);
    }
    if (path.length > 1) {
      smoothed.push(path[path.length - 1]);
    }
  }

  return smoothed;
};

const calculatePath = (x1: number, z1: number, x2: number, z2: number): { x: number; z: number }[] => {
  const zone1 = getPointZone(x1, z1);
  const zone2 = getPointZone(x2, z2);

  if (zone1 === zone2) {
    return findGridPath(x1, z1, x2, z2);
  }

  const checkpoints: { x: number; z: number }[] = [];
  const route = findZoneRoute(zone1, zone2);
  for (let i = 0; i < route.length - 1; i++) {
    const key = `${route[i]}|${route[i + 1]}`;
    const portals = ZONE_PORTALS[key];
    if (portals) checkpoints.push(...portals);
  }

  // Combine checkpoints and run local grid pathfinding for each leg to guarantee smooth obstacle avoidance!
  const fullPath: { x: number; z: number }[] = [];
  let currentX = x1;
  let currentZ = z1;

  for (const checkpoint of checkpoints) {
    const leg = findGridPath(currentX, currentZ, checkpoint.x, checkpoint.z);
    fullPath.push(...leg);
    currentX = checkpoint.x;
    currentZ = checkpoint.z;
  }

  // Final leg to target
  const finalLeg = findGridPath(currentX, currentZ, x2, z2);
  fullPath.push(...finalLeg);

  // Filter duplicate sequential points to optimize movement
  const uniquePath: { x: number; z: number }[] = [];
  for (const p of fullPath) {
    if (uniquePath.length === 0) {
      uniquePath.push(p);
    } else {
      const prev = uniquePath[uniquePath.length - 1];
      if (Math.hypot(p.x - prev.x, p.z - prev.z) > 0.05) {
        uniquePath.push(p);
      }
    }
  }

  return uniquePath;
};

export const VirtualOffice: React.FC<VirtualOfficeProps> = ({
  isDark,
  currentSprint,
  selectedZoneId,
  onZoneSelect,
  onWorkerHover,
  agents,
  displayFeed
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const displayFeedRef = useRef(displayFeed);
  useEffect(() => {
    displayFeedRef.current = displayFeed;
  }, [displayFeed]);

  // Projection Overlay States
  const [workersOverlay, setWorkersOverlay] = useState<(MiniatureWorker & { screenX: number; screenY: number; visibleOnScreen: boolean })[]>([]);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [zonePositions, setZonePositions] = useState<Record<string, { left: number; top: number }>>({
    workstations: { left: 0, top: 0 },
    meeting: { left: 0, top: 0 },
    lounge: { left: 0, top: 0 },
    zen: { left: 0, top: 0 },
    boss: { left: 0, top: 0 },
    bedroom: { left: 0, top: 0 }
  });

  // View state refs (interpolated smoothly) — majestically zoomed in & centered on the 6 zones
  const zoomRef = useRef<number>(0.95);
  const panXRef = useRef<number>(-182);
  const panYRef = useRef<number>(-30);

  const targetZoomRef = useRef<number>(0.95);
  const targetPanXRef = useRef<number>(-182);
  const targetPanYRef = useRef<number>(-30);

  // Dragging states
  const isDraggingRef = useRef<boolean>(false);
  const dragMovedRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({ x: 0, y: 0, panX: 0, panY: 0 });

  // Simulated worker objects synced dynamically from agents prop
  const workersRef = useRef<MiniatureWorker[]>([]);

  // Synchronize workersRef with dynamic agents prop (Registry roster + SSE directives)
  useEffect(() => {
    if (!agents) return;
    const currentList = [...workersRef.current];

    // 1. Filter out workers that are no longer in the agents prop
    let nextList = currentList.filter(cw => agents.some(a => a.id === cw.id));

    // 2. Add or update agents
    agents.forEach((a, idx) => {
      const existing = nextList.find(cw => cw.id === a.id);
      if (existing) {
        // Update live metadata, dataVolume, and skins
        existing.name = a.name;
        existing.role = a.role;
        existing.color = a.color;
        existing.skin = a.skin;
        existing.dataVolume = a.dataVolume;
        existing.healthy = a.healthy;
        existing.pipelineLocked = a.pipelineLocked;
        if (a.lastDetail) existing.lastDetail = a.lastDetail;

        // Apply pipeline directive when revision bumps
        if (
          a.pipelineRevision != null &&
          a.pipelineRevision !== existing.pipelineRevision
        ) {
          existing.pipelineRevision = a.pipelineRevision;
          existing.action = a.action;
          if (a.speechBubble) {
            existing.speechBubble = truncateBubble(a.speechBubble, 72);
            existing.speechTimer = a.speechTimer || 4000;
          }
          const zoneId = a.currentZone || existing.currentZone;
          const slots = ZONE_SLOTS[zoneId] || ZONE_SLOTS.workstations;
          if (slots && slots.length > 0) {
            const freeSlots = slots.filter(
              (s) =>
                !nextList.some(
                  (otherW) =>
                    otherW.id !== existing.id &&
                    otherW.currentZone === zoneId &&
                    Math.hypot(otherW.targetX - s.x, otherW.targetZ - s.z) < 0.1
                )
            );
            const slot = freeSlots.length > 0 ? freeSlots[0] : slots[idx % slots.length];
            existing.currentZone = zoneId;
            existing.targetX = slot.x;
            existing.targetZ = slot.z;
            existing.pathWaypoints = calculatePath(existing.x, existing.z, slot.x, slot.z);
            if (existing.pathWaypoints.length > 0) {
              existing.action = 'WALKING';
            }
            existing.nextActivityTimer = a.pipelineLocked ? 25 : 12 + Math.random() * 8;
          }
        }
      } else {
        // Spawn coordinates inside their specified zone
        const spawnZone = a.currentZone || 'workstations';
        const slots = ZONE_SLOTS[spawnZone] || ZONE_SLOTS.workstations;
        let sx = -7.0, sz = -7.0;
        if (slots && slots.length > 0) {
          const slot = slots[idx % slots.length];
          sx = slot.x;
          sz = slot.z;
        }
        nextList.push({
          ...a,
          x: sx,
          y: 0,
          z: sz,
          targetX: sx,
          targetZ: sz,
          speed: a.speed || (0.05 + Math.random() * 0.03),
          limbAngle: 0,
          bobOffset: 0,
          nodeIndex: nextList.length,
          speechBubble: truncateBubble(a.speechBubble, 72),
          speechTimer: a.speechTimer || 0,
          pathWaypoints: [],
          healthy: a.healthy !== false,
          pipelineLocked: a.pipelineLocked ?? false,
          pipelineRevision: a.pipelineRevision ?? 0,
        });
      }
    });

    workersRef.current = nextList;
  }, [agents]);

  // Coordinate Projection Helpers
  const getScreenCoords = (x: number, y: number, z: number, zoomVal: number, panXVal: number, panYVal: number, w: number, h: number) => {
    const baseScale = 32;
    const scale = baseScale * zoomVal;
    const cx = w / 2;
    const cy = h / 2;

    const screenX = cx + panXVal + x * scale;
    const screenY = cy + panYVal + z * scale * 0.55 - y * scale;
    return { x: screenX, y: screenY };
  };

  const getIsometricCoords = (screenX: number, screenY: number, zoomVal: number, panXVal: number, panYVal: number, w: number, h: number) => {
    const baseScale = 32;
    const scale = baseScale * zoomVal;
    const cx = w / 2;
    const cy = h / 2;

    const x = (screenX - cx - panXVal) / scale;
    const z = (screenY - cy - panYVal) / (scale * 0.55);
    return { x, z };
  };

  // Floor Polygon drawing helper
  const drawIsoPolygon = (ctx: CanvasRenderingContext2D, pts: { x: number; y: number; z: number }[], fillStyle: string, strokeStyle?: string, lineWidth?: number, w?: number, h?: number, zoomVal?: number, panXVal?: number, panYVal?: number) => {
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const scr = getScreenCoords(pt.x, pt.y, pt.z, zoomVal || zoomRef.current, panXVal || panXRef.current, panYVal || panYRef.current, w || 1000, h || 600);
      if (idx === 0) ctx.moveTo(scr.x, scr.y);
      else ctx.lineTo(scr.x, scr.y);
    });
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  };

  // Cylinder/Cone drawer
  const drawIsoCylinder = (ctx: CanvasRenderingContext2D, cx: number, cy: number, cz: number, radius: number, height: number, topStyle: string, sideStyle: string, strokeStyle?: string, w?: number, h?: number, zoomVal?: number, panXVal?: number, panYVal?: number) => {
    const scale = 32 * (zoomVal || zoomRef.current);
    const rx = radius * scale;
    const ry = radius * 0.55 * scale;
    const botScr = getScreenCoords(cx, cy, cz, zoomVal || zoomRef.current, panXVal || panXRef.current, panYVal || panYRef.current, w || 1000, h || 600);
    const topScr = getScreenCoords(cx, cy + height, cz, zoomVal || zoomRef.current, panXVal || panXRef.current, panYVal || panYRef.current, w || 1000, h || 600);

    // 1. Side body
    ctx.beginPath();
    ctx.ellipse(botScr.x, botScr.y, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(topScr.x + rx, topScr.y);
    ctx.ellipse(topScr.x, topScr.y, rx, ry, 0, 0, Math.PI, true);
    ctx.lineTo(botScr.x - rx, botScr.y);
    ctx.closePath();
    ctx.fillStyle = sideStyle;
    ctx.fill();
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    // 2. Top lid
    ctx.beginPath();
    ctx.ellipse(topScr.x, topScr.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = topStyle;
    ctx.fill();
    if (strokeStyle) ctx.stroke();
  };

  // 3D Isometric box with realistic face shading
  const drawIsoBox = (ctx: CanvasRenderingContext2D, x: number, y: number, z: number, bw: number, bh: number, bd: number, topStyle: string, leftStyle: string, rightStyle: string, strokeStyle?: string, w?: number, h?: number, zoomVal?: number, panXVal?: number, panYVal?: number) => {
    const p1 = { x: x + bw, y: y, z: z };
    const p2 = { x: x + bw, y: y, z: z + bd };
    const p3 = { x: x, y: y, z: z + bd };
    const p4 = { x: x, y: y + bh, z: z };
    const p5 = { x: x + bw, y: y + bh, z: z };
    const p6 = { x: x + bw, y: y + bh, z: z + bd };
    const p7 = { x: x, y: y + bh, z: z + bd };

    drawIsoPolygon(ctx, [p3, p7, p6, p2], leftStyle, strokeStyle, 0.5, w, h, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [p1, p5, p6, p2], rightStyle, strokeStyle, 0.5, w, h, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [p4, p5, p6, p7], topStyle, strokeStyle, 0.5, w, h, zoomVal, panXVal, panYVal);
  };

  // Draw futuristic sliding glass doors with smart proximity sensor
  const drawFuturisticDoor = (
    ctx: CanvasRenderingContext2D,
    xStart: number, zStart: number,
    xEnd: number, zEnd: number,
    isOpen: boolean,
    isXAxis: boolean, // true if the door panel is along z axis (x is constant)
    wVal: number, hVal: number,
    zoomVal: number, pxVal: number, pyVal: number
  ) => {
    const height = 1.35;
    const p1Base = { x: xStart, y: 0, z: zStart };
    const p1Top = { x: xStart, y: height, z: zStart };
    const p2Base = { x: xEnd, y: 0, z: zEnd };
    const p2Top = { x: xEnd, y: height, z: zEnd };

    const s1B = getScreenCoords(p1Base.x, p1Base.y, p1Base.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const s1T = getScreenCoords(p1Top.x, p1Top.y, p1Top.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const s2B = getScreenCoords(p2Base.x, p2Base.y, p2Base.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const s2T = getScreenCoords(p2Top.x, p2Top.y, p2Top.z, zoomVal, pxVal, pyVal, wVal, hVal);

    // Draw metallic posts
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(s1B.x, s1B.y);
    ctx.lineTo(s1T.x, s1T.y);
    ctx.moveTo(s2B.x, s2B.y);
    ctx.lineTo(s2T.x, s2T.y);
    ctx.stroke();

    // Lintel (top beam)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(s1T.x, s1T.y);
    ctx.lineTo(s2T.x, s2T.y);
    ctx.stroke();

    // Glowing laser light strip inside lintel
    ctx.strokeStyle = isOpen ? '#10b981' : '#3b82f6';
    ctx.lineWidth = 1 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(s1T.x, s1T.y);
    ctx.lineTo(s2T.x, s2T.y);
    ctx.stroke();

    // Draw the glass panel inside the door frame
    let glassStart = { x: xStart, z: zStart };
    let glassEnd = { x: xEnd, z: zEnd };

    if (isOpen) {
      // Slides mostly open (only occupies 25% of the frame)
      const slideFactor = 0.25;
      if (isXAxis) {
        glassEnd = { x: xStart, z: zStart + (zEnd - zStart) * slideFactor };
      } else {
        glassEnd = { x: xStart + (xEnd - xStart) * slideFactor, z: zStart };
      }
    }

    const gp1 = { x: glassStart.x, y: 0.05, z: glassStart.z };
    const gp2 = { x: glassEnd.x, y: 0.05, z: glassEnd.z };
    const gp3 = { x: glassEnd.x, y: height - 0.05, z: glassEnd.z };
    const gp4 = { x: glassStart.x, y: height - 0.05, z: glassStart.z };

    const sp1 = getScreenCoords(gp1.x, gp1.y, gp1.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const sp2 = getScreenCoords(gp2.x, gp2.y, gp2.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const sp3 = getScreenCoords(gp3.x, gp3.y, gp3.z, zoomVal, pxVal, pyVal, wVal, hVal);
    const sp4 = getScreenCoords(gp4.x, gp4.y, gp4.z, zoomVal, pxVal, pyVal, wVal, hVal);

    ctx.beginPath();
    ctx.moveTo(sp1.x, sp1.y);
    ctx.lineTo(sp2.x, sp2.y);
    ctx.lineTo(sp3.x, sp3.y);
    ctx.lineTo(sp4.x, sp4.y);
    ctx.closePath();

    ctx.fillStyle = isOpen ? 'rgba(16, 185, 129, 0.05)' : 'rgba(59, 130, 246, 0.15)';
    ctx.fill();

    ctx.strokeStyle = isOpen ? 'rgba(16, 185, 129, 0.35)' : 'rgba(59, 130, 246, 0.6)';
    ctx.lineWidth = 1.5 * zoomVal;
    ctx.stroke();

    // Draw glowing center pattern or handle if closed
    if (!isOpen) {
      const midX = (glassStart.x + glassEnd.x) / 2;
      const midZ = (glassStart.z + glassEnd.z) / 2;
      const h1 = getScreenCoords(midX, 0.4, midZ, zoomVal, pxVal, pyVal, wVal, hVal);
      const h2 = getScreenCoords(midX, 0.9, midZ, zoomVal, pxVal, pyVal, wVal, hVal);

      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(h1.x, h1.y);
      ctx.lineTo(h2.x, h2.y);
      ctx.stroke();
    }
  };

  // Beautiful Vector Canvas Speech Bubble Drawing Function
  const drawCanvasSpeechBubble = (
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    name: string,
    text: string,
    color: string,
    pScale: number
  ) => {
    ctx.save();

    const nameFontSize = Math.max(10, Math.round(10 * pScale));
    const textFontSize = Math.max(11, Math.round(12 * pScale));
    const maxBubbleWidth = Math.min(220 * pScale, 280);
    const paddingX = 10 * pScale;
    const paddingY = 8 * pScale;
    const lineGap = 4 * pScale;
    const maxLines = 4;
    const contentWidth = maxBubbleWidth - paddingX * 2;

    // Normalize: collapse whitespace/newlines so wrap stays predictable
    const cleanText = String(text || '')
      .replace(/\r\n|\r|\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const bodyFont = `500 ${textFontSize}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
    const nameFont = `700 ${nameFontSize}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.font = bodyFont;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    // Character-aware wrap (works for CJK + Latin)
    const lines: string[] = [];
    let currentLine = '';
    for (let i = 0; i < cleanText.length; i++) {
      const char = cleanText[i];
      const testLine = currentLine + char;
      if (ctx.measureText(testLine).width > contentWidth && currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = char;
        if (lines.length >= maxLines) break;
      } else {
        currentLine = testLine;
      }
    }
    if (lines.length < maxLines && currentLine) {
      lines.push(currentLine);
    }
    // Ellipsis if truncated
    if (lines.length >= maxLines) {
      const restStarts = lines.join('').length;
      if (restStarts < cleanText.length) {
        let last = lines[maxLines - 1];
        while (last.length > 1 && ctx.measureText(`${last}…`).width > contentWidth) {
          last = last.slice(0, -1);
        }
        lines[maxLines - 1] = `${last}…`;
      }
    }

    let maxLineWidth = 0;
    lines.forEach((line) => {
      maxLineWidth = Math.max(maxLineWidth, ctx.measureText(line).width);
    });
    ctx.font = nameFont;
    const nameWidth = ctx.measureText(name).width;
    const bubbleWidth = Math.min(
      maxBubbleWidth,
      Math.max(maxLineWidth, nameWidth) + paddingX * 2
    );

    const lineHeight = textFontSize + lineGap;
    const bubbleHeight =
      paddingY * 2 + nameFontSize + lineGap + Math.max(1, lines.length) * lineHeight;

    const bx = hx - bubbleWidth / 2;
    const by = hy - 8 * pScale - bubbleHeight;
    const radius = 8 * pScale;

    // Background card
    ctx.beginPath();
    ctx.roundRect(bx, by, bubbleWidth, bubbleHeight, radius);
    ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
    ctx.shadowBlur = 10 * pScale;
    ctx.shadowOffsetY = 3 * pScale;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(1, 1 * pScale);
    ctx.stroke();

    // Beak
    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.beginPath();
    ctx.moveTo(hx - 6 * pScale, by + bubbleHeight - 0.5);
    ctx.lineTo(hx, by + bubbleHeight + 6 * pScale);
    ctx.lineTo(hx + 6 * pScale, by + bubbleHeight - 0.5);
    ctx.closePath();
    ctx.fill();

    // Clip all text strictly inside the bubble
    ctx.beginPath();
    ctx.roundRect(bx + 1, by + 1, bubbleWidth - 2, bubbleHeight - 2, Math.max(2, radius - 1));
    ctx.clip();

    ctx.fillStyle = color;
    ctx.font = nameFont;
    ctx.textBaseline = 'top';
    ctx.fillText(name, bx + paddingX, by + paddingY, contentWidth);

    ctx.fillStyle = '#f8fafc';
    ctx.font = bodyFont;
    let currentY = by + paddingY + nameFontSize + lineGap;
    lines.forEach((line) => {
      ctx.fillText(line, bx + paddingX, currentY, contentWidth);
      currentY += lineHeight;
    });

    ctx.restore();
  };

  // Beautiful Vector Q-Version Worker Drawing Function
  const drawCuteWorker = (ctx: CanvasRenderingContext2D, w: MiniatureWorker, width: number, height: number) => {
    const scale = 32 * zoomRef.current;
    
    // Scale up proportionally based on agent's real dataVolume (dataVolume ranges from 0 to 1000)
    const dataVol = w.dataVolume || 150;
    const dataScale = Math.min(1.4, Math.max(0.7, 0.7 + dataVol / 800));
    const pScale = (scale / 32) * 1.5 * dataScale; 

    const scr = getScreenCoords(w.x, w.bobOffset || 0, w.z, zoomRef.current, panXRef.current, panYRef.current, width, height);
    const shadowScr = getScreenCoords(w.x, 0, w.z, zoomRef.current, panXRef.current, panYRef.current, width, height);

    ctx.save();
    if (w.healthy === false) {
      ctx.globalAlpha = 0.45;
    }

    // ================= DATA-AURAS & LIGHT PLATFORMS FOR HIGH DATA AGENTS =================
    if (dataVol > 400) {
      // Rotating Matrix Circle underneath
      ctx.save();
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 1.5 * zoomRef.current;
      ctx.beginPath();
      ctx.ellipse(shadowScr.x, shadowScr.y, 14 * pScale, 7 * pScale, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Outer dotted gear ring
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1 * zoomRef.current;
      ctx.setLineDash([3 * zoomRef.current, 3 * zoomRef.current]);
      ctx.beginPath();
      ctx.ellipse(shadowScr.x, shadowScr.y, 18 * pScale, 9 * pScale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // 1. Standard Shadow underneath (no-occlusion friendly)
      ctx.beginPath();
      ctx.ellipse(shadowScr.x, shadowScr.y, 10 * pScale, 5 * pScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.15)';
      ctx.fill();
    }

    // ================= 2. Legs & Feet =================
    ctx.fillStyle = '#334155';
    const walkPhase = w.limbAngle || 0;
    const leftFootOffset = Math.sin(walkPhase) * 3 * pScale;
    const rightFootOffset = -Math.sin(walkPhase) * 3 * pScale;
    ctx.beginPath();
    ctx.arc(scr.x - 3 * pScale, scr.y - 1 * pScale + leftFootOffset, 3 * pScale, 0, Math.PI * 2);
    ctx.arc(scr.x + 3 * pScale, scr.y - 1 * pScale + rightFootOffset, 3 * pScale, 0, Math.PI * 2);
    ctx.fill();

    // ================= 3. Body/Coat (Vary styling based on skin!) =================
    const skinType = w.skin || 'default';

    if (skinType === 'mecha') {
      // Steel armored robotic body
      ctx.fillStyle = '#64748b'; // Metallic slate
      ctx.beginPath();
      ctx.roundRect(scr.x - 6.5 * pScale, scr.y - 18 * pScale, 13 * pScale, 14 * pScale, 3 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * pScale;
      ctx.stroke();

      // Armored chest plate details
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.roundRect(scr.x - 4 * pScale, scr.y - 17 * pScale, 8 * pScale, 5 * pScale, 1 * pScale);
      ctx.fill();

      // Glowing power reactor core
      ctx.fillStyle = '#22d3ee'; // Neon cyan reactor
      ctx.beginPath();
      ctx.arc(scr.x, scr.y - 11 * pScale, 2.5 * pScale, 0, Math.PI * 2);
      ctx.fill();
    } else if (skinType === 'academic') {
      // Smart tuxedo suit style with business tie
      ctx.fillStyle = '#1e293b'; // Charcoal suit blazer
      ctx.beginPath();
      ctx.roundRect(scr.x - 6 * pScale, scr.y - 18 * pScale, 12 * pScale, 14 * pScale, 4 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * pScale;
      ctx.stroke();

      // White shirt inner background
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(scr.x - 2 * pScale, scr.y - 18 * pScale);
      ctx.lineTo(scr.x + 2 * pScale, scr.y - 18 * pScale);
      ctx.lineTo(scr.x, scr.y - 13 * pScale);
      ctx.closePath();
      ctx.fill();

      // Crimson professional necktie
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(scr.x - 1 * pScale, scr.y - 14 * pScale);
      ctx.lineTo(scr.x + 1 * pScale, scr.y - 14 * pScale);
      ctx.lineTo(scr.x, scr.y - 9 * pScale);
      ctx.closePath();
      ctx.fill();
    } else if (skinType === 'sorcerer') {
      // Flowing wizard robes
      ctx.fillStyle = '#312e81'; // Indigo magical robes
      ctx.beginPath();
      ctx.roundRect(scr.x - 7 * pScale, scr.y - 18 * pScale, 14 * pScale, 14 * pScale, 5 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * pScale;
      ctx.stroke();

      // Star emblem printed on wizard robes
      ctx.fillStyle = '#fbbf24';
      ctx.font = `700 ${6 * pScale}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('✦', scr.x, scr.y - 10 * pScale);
    } else if (skinType === 'cyberpunk') {
      // Glowing neon cyberpunk jacket
      ctx.fillStyle = '#0f172a'; // Matte black
      ctx.beginPath();
      ctx.roundRect(scr.x - 6 * pScale, scr.y - 18 * pScale, 12 * pScale, 14 * pScale, 4 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#ec4899'; // Hot pink cyber seams
      ctx.lineWidth = 1.2 * pScale;
      ctx.stroke();

      // Cyber neon stripe trim
      ctx.strokeStyle = '#06b6d4'; // Cyan trim
      ctx.lineWidth = 1.2 * pScale;
      ctx.beginPath();
      ctx.moveTo(scr.x - 3 * pScale, scr.y - 18 * pScale);
      ctx.lineTo(scr.x - 3 * pScale, scr.y - 10 * pScale);
      ctx.moveTo(scr.x + 3 * pScale, scr.y - 18 * pScale);
      ctx.lineTo(scr.x + 3 * pScale, scr.y - 10 * pScale);
      ctx.stroke();
    } else if (skinType === 'steampunk') {
      // Steampunk adventurer leather vest
      ctx.fillStyle = '#78350f'; // Brass-colored brown leather
      ctx.beginPath();
      ctx.roundRect(scr.x - 6 * pScale, scr.y - 18 * pScale, 12 * pScale, 14 * pScale, 4 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#ca8a04'; // Copper buckles
      ctx.lineWidth = 1 * pScale;
      ctx.stroke();

      // Intersecting leather straps
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.5 * pScale;
      ctx.beginPath();
      ctx.moveTo(scr.x - 6 * pScale, scr.y - 16 * pScale);
      ctx.lineTo(scr.x + 6 * pScale, scr.y - 10 * pScale);
      ctx.moveTo(scr.x + 6 * pScale, scr.y - 16 * pScale);
      ctx.lineTo(scr.x - 6 * pScale, scr.y - 10 * pScale);
      ctx.stroke();
    } else {
      // Default/Standard Zip-Up Hoodie
      ctx.fillStyle = w.color;
      ctx.beginPath();
      ctx.roundRect(scr.x - 6 * pScale, scr.y - 18 * pScale, 12 * pScale, 14 * pScale, 4 * pScale);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * pScale;
      ctx.stroke();

      // Zipper
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2 * pScale;
      ctx.beginPath();
      ctx.moveTo(scr.x, scr.y - 18 * pScale);
      ctx.lineTo(scr.x, scr.y - 12 * pScale);
      ctx.stroke();
    }

    // ================= 4. Action Details =================
    if (w.action === 'TYPING') {
      if (w.currentZone === 'zen') {
        // Cross legged pants (Lotus sitting posture)
        ctx.fillStyle = w.color;
        ctx.beginPath();
        ctx.ellipse(scr.x, scr.y - 4 * pScale, 9 * pScale, 3 * pScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();
        // Glowing green halo on floor
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.5 * pScale;
        ctx.beginPath();
        ctx.ellipse(shadowScr.x, shadowScr.y, 16 * pScale, 8 * pScale, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Glow blue Laptop
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.roundRect(scr.x - 5 * pScale, scr.y - 11 * pScale, 10 * pScale, 2 * pScale, 1 * pScale);
        ctx.fill();
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.roundRect(scr.x - 4 * pScale, scr.y - 16 * pScale, 8 * pScale, 5 * pScale, 1 * pScale);
        ctx.fill();
        // Hands
        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(scr.x - 3 * pScale + Math.sin(Date.now() * 0.05) * 0.5 * pScale, scr.y - 10 * pScale, 2 * pScale, 0, Math.PI * 2);
        ctx.arc(scr.x + 3 * pScale + Math.cos(Date.now() * 0.05) * 0.5 * pScale, scr.y - 10 * pScale, 2 * pScale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (w.action === 'LOUNGING' || w.currentZone === 'lounge') {
      // Steaming coffee cup
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(scr.x + 2 * pScale, scr.y - 13 * pScale, 4 * pScale, 5 * pScale, 1 * pScale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 0.8 * pScale;
      ctx.beginPath();
      ctx.moveTo(scr.x + 4 * pScale, scr.y - 15 * pScale);
      ctx.quadraticCurveTo(scr.x + 5 * pScale, scr.y - 17 * pScale, scr.x + 4 * pScale, scr.y - 19 * pScale);
      ctx.stroke();
    }

    // ================= 5. Head =================
    const hx = scr.x;
    const hy = scr.y - 23 * pScale;
    ctx.fillStyle = '#ffdbac';
    ctx.beginPath();
    ctx.arc(hx, hy, 7 * pScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1 * pScale;
    ctx.stroke();

    // ================= 6. Custom Hair, Hats & Visors based on Skins =================
    if (skinType === 'cyberpunk') {
      // Cyber neon hair (Nova-style split cyberpunk color)
      ctx.fillStyle = '#d946ef'; // Magenta
      ctx.beginPath();
      ctx.arc(hx, hy - 2 * pScale, 7.5 * pScale, Math.PI, 0);
      ctx.lineTo(hx + 7.5 * pScale, hy + 2 * pScale);
      ctx.lineTo(hx, hy + 1 * pScale);
      ctx.lineTo(hx - 7.5 * pScale, hy + 2 * pScale);
      ctx.closePath();
      ctx.fill();

      // Neon visor goggles
      ctx.fillStyle = '#06b6d4'; // Cyan neon visor
      ctx.beginPath();
      ctx.roundRect(hx - 5.5 * pScale, hy - 0.5 * pScale, 11 * pScale, 2.5 * pScale, 0.5 * pScale);
      ctx.fill();
      ctx.fillStyle = '#ffffff'; // Visor light highlight
      ctx.beginPath();
      ctx.roundRect(hx - 3.5 * pScale, hy + 0.1 * pScale, 7 * pScale, 1 * pScale, 0.3 * pScale);
      ctx.fill();
    } else if (skinType === 'mecha') {
      // Steel plating hair with antenna ears
      ctx.fillStyle = '#475569'; // Slate robotic plate hair
      ctx.beginPath();
      ctx.arc(hx, hy - 2 * pScale, 7.5 * pScale, Math.PI * 1.1, Math.PI * 1.9);
      ctx.lineTo(hx + 7 * pScale, hy - 4 * pScale);
      ctx.lineTo(hx, hy - 5 * pScale);
      ctx.lineTo(hx - 7 * pScale, hy - 4 * pScale);
      ctx.closePath();
      ctx.fill();

      // Lateral communication antennas
      ctx.fillStyle = '#f43f5e'; // Glowing red sensor
      ctx.beginPath();
      ctx.roundRect(hx - 9.5 * pScale, hy - 2.5 * pScale, 2 * pScale, 5 * pScale, 0.5 * pScale);
      ctx.roundRect(hx + 7.5 * pScale, hy - 2.5 * pScale, 2 * pScale, 5 * pScale, 0.5 * pScale);
      ctx.fill();

      // Cybernetic red targeting eye lens
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(hx - 2 * pScale, hy, 1.2 * pScale, 0, Math.PI * 2);
      ctx.fill();
    } else if (skinType === 'catEar') {
      // Chibi kitty hacker ear and hair
      ctx.fillStyle = w.color; // Custom matched hair color
      ctx.beginPath();
      ctx.arc(hx, hy - 1.5 * pScale, 7.5 * pScale, Math.PI, 0);
      ctx.lineTo(hx + 7.5 * pScale, hy + 3 * pScale);
      ctx.lineTo(hx + 3 * pScale, hy);
      ctx.lineTo(hx - 3 * pScale, hy);
      ctx.lineTo(hx - 7.5 * pScale, hy + 3 * pScale);
      ctx.closePath();
      ctx.fill();

      // Left Cat Ear
      ctx.fillStyle = w.color;
      ctx.beginPath();
      ctx.moveTo(hx - 6.5 * pScale, hy - 5.5 * pScale);
      ctx.lineTo(hx - 3.5 * pScale, hy - 11.5 * pScale);
      ctx.lineTo(hx - 0.5 * pScale, hy - 5.5 * pScale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // Inner pink left ear
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(hx - 5.5 * pScale, hy - 5.5 * pScale);
      ctx.lineTo(hx - 3.5 * pScale, hy - 9.5 * pScale);
      ctx.lineTo(hx - 1.5 * pScale, hy - 5.5 * pScale);
      ctx.closePath();
      ctx.fill();

      // Right Cat Ear
      ctx.fillStyle = w.color;
      ctx.beginPath();
      ctx.moveTo(hx + 0.5 * pScale, hy - 5.5 * pScale);
      ctx.lineTo(hx + 3.5 * pScale, hy - 11.5 * pScale);
      ctx.lineTo(hx + 6.5 * pScale, hy - 5.5 * pScale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner pink right ear
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(hx + 1.5 * pScale, hy - 5.5 * pScale);
      ctx.lineTo(hx + 3.5 * pScale, hy - 9.5 * pScale);
      ctx.lineTo(hx + 5.5 * pScale, hy - 5.5 * pScale);
      ctx.closePath();
      ctx.fill();

      // Thick circular nerd/hacker glasses
      ctx.strokeStyle = '#f59e0b'; // Brass wire glasses
      ctx.lineWidth = 1 * pScale;
      ctx.beginPath();
      ctx.arc(hx - 2.5 * pScale, hy + 0.5 * pScale, 2 * pScale, 0, Math.PI * 2);
      ctx.arc(hx + 2.5 * pScale, hy + 0.5 * pScale, 2 * pScale, 0, Math.PI * 2);
      ctx.moveTo(hx - 0.5 * pScale, hy + 0.5 * pScale);
      ctx.lineTo(hx + 0.5 * pScale, hy + 0.5 * pScale);
      ctx.stroke();
    } else if (skinType === 'sorcerer') {
      // Magic Wizard pointed hat
      ctx.fillStyle = '#4f46e5'; // Purple-blue magical hair peeking out
      ctx.beginPath();
      ctx.arc(hx, hy + 1 * pScale, 7.5 * pScale, Math.PI * 1.1, Math.PI * 1.9);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.fillStyle = '#1e1b4b'; // Deep Indigo pointed witch/mage hat
      ctx.beginPath();
      ctx.ellipse(hx, hy - 5 * pScale, 9 * pScale, 2.5 * pScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // Cone top of mage hat
      ctx.beginPath();
      ctx.moveTo(hx - 5 * pScale, hy - 5 * pScale);
      ctx.quadraticCurveTo(hx - 1 * pScale, hy - 14 * pScale, hx + 1 * pScale, hy - 17 * pScale);
      ctx.quadraticCurveTo(hx + 3 * pScale, hy - 12 * pScale, hx + 5 * pScale, hy - 5 * pScale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hat gold buckle stripe band
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(hx, hy - 5.8 * pScale, 4.5 * pScale, 1.2 * pScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Float magic light star orb
      const orbTime = Date.now() * 0.003;
      const ox = hx + 11 * pScale;
      const oy = hy - 10 * pScale + Math.sin(orbTime) * 3 * pScale;
      ctx.fillStyle = 'rgba(167, 139, 250, 0.7)';
      ctx.beginPath();
      ctx.arc(ox, oy, 4 * pScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ox, oy, 1.5 * pScale, 0, Math.PI * 2);
      ctx.fill();
    } else if (skinType === 'steampunk') {
      // Brass goggles resting on top of hair
      ctx.fillStyle = '#78350f'; // Cool copper hair
      ctx.beginPath();
      ctx.arc(hx, hy - 1 * pScale, 7.5 * pScale, Math.PI, 0);
      ctx.lineTo(hx + 7.5 * pScale, hy + 4 * pScale);
      ctx.lineTo(hx, hy + 1 * pScale);
      ctx.lineTo(hx - 7.5 * pScale, hy + 4 * pScale);
      ctx.closePath();
      ctx.fill();

      // Goggles
      ctx.strokeStyle = '#ca8a04'; // Copper goggles
      ctx.lineWidth = 1.5 * pScale;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(hx - 2.8 * pScale, hy - 3 * pScale, 2.2 * pScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx + 2.8 * pScale, hy - 3 * pScale, 2.2 * pScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(hx - 1 * pScale, hy - 3 * pScale);
      ctx.lineTo(hx + 1 * pScale, hy - 3 * pScale);
      ctx.stroke();

      // Shiny lens reflex
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(hx - 2.8 * pScale, hy - 3 * pScale, 1 * pScale, 0, Math.PI * 2);
      ctx.arc(hx + 2.8 * pScale, hy - 3 * pScale, 1 * pScale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Default Hair Styled custom hair based on names
      if (w.name === 'Nova') {
        ctx.fillStyle = '#5b21b6'; // Dark purple hair
        ctx.beginPath();
        ctx.arc(hx, hy - 2 * pScale, 7.5 * pScale, Math.PI, 0);
        ctx.lineTo(hx + 7.5 * pScale, hy + 2 * pScale);
        ctx.lineTo(hx + 3 * pScale, hy - 1 * pScale);
        ctx.lineTo(hx, hy + 1 * pScale);
        ctx.lineTo(hx - 3 * pScale, hy - 1 * pScale);
        ctx.lineTo(hx - 7.5 * pScale, hy + 2 * pScale);
        ctx.closePath();
        ctx.fill();
        // Headphones
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2 * pScale;
        ctx.beginPath();
        ctx.arc(hx, hy, 8 * pScale, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.roundRect(hx - 9.5 * pScale, hy - 2 * pScale, 2.5 * pScale, 5 * pScale, 1 * pScale);
        ctx.roundRect(hx + 7.0 * pScale, hy - 2 * pScale, 2.5 * pScale, 5 * pScale, 1 * pScale);
        ctx.fill();
      } else if (w.name === 'Kaelen') {
        ctx.fillStyle = '#1e3a8a'; // Dark blue hair
        ctx.beginPath();
        ctx.arc(hx, hy - 1 * pScale, 7.5 * pScale, Math.PI * 1.1, Math.PI * 1.9);
        ctx.lineTo(hx + 6 * pScale, hy - 4 * pScale);
        ctx.lineTo(hx + 3 * pScale, hy - 7 * pScale);
        ctx.lineTo(hx, hy - 5 * pScale);
        ctx.lineTo(hx - 3 * pScale, hy - 7 * pScale);
        ctx.lineTo(hx - 6 * pScale, hy - 4 * pScale);
        ctx.closePath();
        ctx.fill();
        // Glasses
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1 * pScale;
        ctx.beginPath();
        ctx.roundRect(hx - 4.5 * pScale, hy - 0.5 * pScale, 3 * pScale, 2 * pScale, 0.5 * pScale);
        ctx.roundRect(hx + 1.5 * pScale, hy - 0.5 * pScale, 3 * pScale, 2 * pScale, 0.5 * pScale);
        ctx.moveTo(hx - 1.5 * pScale, hy + 0.5 * pScale);
        ctx.lineTo(hx + 1.5 * pScale, hy + 0.5 * pScale);
        ctx.stroke();
      } else if (w.name === 'Sora') {
        ctx.fillStyle = '#b45309'; // Glowing amber hair
        ctx.beginPath();
        ctx.arc(hx, hy - 1 * pScale, 7.5 * pScale, Math.PI, 0);
        ctx.lineTo(hx + 7.5 * pScale, hy + 4 * pScale);
        ctx.lineTo(hx + 3 * pScale, hy);
        ctx.lineTo(hx - 3 * pScale, hy);
        ctx.lineTo(hx - 7.5 * pScale, hy + 4 * pScale);
        ctx.closePath();
        ctx.fill();
      } else if (w.name === 'Aria') {
        ctx.fillStyle = '#be185d'; // Dark Pink ponytail hair
        ctx.beginPath();
        ctx.arc(hx, hy - 1 * pScale, 7.5 * pScale, Math.PI, 0);
        ctx.lineTo(hx + 7.5 * pScale, hy + 4 * pScale);
        ctx.lineTo(hx + 3 * pScale, hy);
        ctx.lineTo(hx - 3 * pScale, hy);
        ctx.lineTo(hx - 7.5 * pScale, hy + 4 * pScale);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(hx + 8 * pScale, hy + 2 * pScale, 3.5 * pScale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#9a3412'; // Spiky DevOps orange-red hair
        ctx.beginPath();
        ctx.arc(hx, hy - 1 * pScale, 7.5 * pScale, Math.PI * 1.1, Math.PI * 1.9);
        ctx.lineTo(hx + 7 * pScale, hy - 5 * pScale);
        ctx.lineTo(hx + 4 * pScale, hy - 9 * pScale);
        ctx.lineTo(hx, hy - 6 * pScale);
        ctx.lineTo(hx - 4 * pScale, hy - 9 * pScale);
        ctx.lineTo(hx - 7 * pScale, hy - 5 * pScale);
        ctx.closePath();
        ctx.fill();
      }
    }

    // ================= 7. Face Eyes & Smiles =================
    if (skinType !== 'cyberpunk' && skinType !== 'mecha') {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(hx - 2.5 * pScale, hy + 0.5 * pScale, 1.2 * pScale, 0, Math.PI * 2);
      ctx.arc(hx + 2.5 * pScale, hy + 0.5 * pScale, 1.2 * pScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.beginPath();
      ctx.arc(hx - 4 * pScale, hy + 2 * pScale, 1.2 * pScale, 0, Math.PI * 2);
      ctx.arc(hx + 4 * pScale, hy + 2 * pScale, 1.2 * pScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.8 * pScale;
      ctx.beginPath();
      ctx.arc(hx, hy + 1.8 * pScale, 1.5 * pScale, 0, Math.PI);
      ctx.stroke();
    }

    // ================= 8. Floating Level Tag Badge =================
    const levelVal = Math.floor(dataVol / 100) + 1;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(scr.x - 13 * zoomRef.current, scr.y - 35 * pScale, 26 * zoomRef.current, 6.5 * zoomRef.current, 1.5 * zoomRef.current);
    ctx.fill();
    ctx.fillStyle = w.color;
    ctx.font = `bold ${5 * zoomRef.current}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`LV.${levelVal}`, scr.x, scr.y - 30 * pScale);
    ctx.restore();

    // ================= 9. Floaty Binary Code Particles for Level 4+ =================
    if (dataVol > 300) {
      ctx.save();
      const codeCount = Math.min(3, Math.floor(dataVol / 180));
      ctx.fillStyle = w.color;
      ctx.font = `700 ${5.5 * zoomRef.current}px monospace`;
      ctx.textAlign = 'center';
      for (let i = 0; i < codeCount; i++) {
        const angleOffset = (Date.now() * 0.0018 + i * (Math.PI * 2 / codeCount)) % (Math.PI * 2);
        const floatX = scr.x + Math.sin(angleOffset) * 11 * pScale;
        const floatY = scr.y - 18 * pScale + Math.cos(angleOffset) * 5 * pScale - 11 * pScale;
        ctx.fillText(i % 2 === 0 ? "1" : "0", floatX, floatY);
      }
      ctx.restore();
    }
    ctx.restore(); // healthy / globalAlpha
  };

  /** Meeting suite wall display — brushed bezel, glass LCD, live clinic feed */
  const drawMeetingWallDisplay = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    zoomVal: number,
    panXVal: number,
    panYVal: number
  ) => {
    const x = 1.5;
    const y = 0.12;
    const z = -13.78;
    const bw = 11.0;
    const bh = 3.55;
    const bd = 0.16;
    const t = Date.now();

    // Mount plate behind screen
    drawIsoBox(
      ctx, x - 0.18, y - 0.18, z - 0.06, bw + 0.36, bh + 0.36, 0.06,
      '#0f172a', '#020617', '#1e293b', 'rgba(0,0,0,0.25)',
      width, height, zoomVal, panXVal, panYVal
    );
    // Brushed-metal outer bezel
    drawIsoBox(
      ctx, x - 0.1, y - 0.1, z - 0.02, bw + 0.2, bh + 0.2, bd + 0.05,
      '#334155', '#1e293b', '#64748b', 'rgba(226, 232, 240, 0.4)',
      width, height, zoomVal, panXVal, panYVal
    );
    // Matte black inner frame
    drawIsoBox(
      ctx, x - 0.02, y - 0.02, z, bw + 0.04, bh + 0.04, bd + 0.01,
      '#0a0a0b', '#050505', '#171717', 'rgba(0,0,0,0.5)',
      width, height, zoomVal, panXVal, panYVal
    );
    // LCD body
    drawIsoBox(
      ctx, x, y, z, bw, bh, bd,
      '#020617', '#020617', '#0f172a', 'rgba(56, 189, 248, 0.35)',
      width, height, zoomVal, panXVal, panYVal
    );

    const bl = getScreenCoords(x, y, z + bd, zoomVal, panXVal, panYVal, width, height);
    const br = getScreenCoords(x + bw, y, z + bd, zoomVal, panXVal, panYVal, width, height);
    const tr = getScreenCoords(x + bw, y + bh, z + bd, zoomVal, panXVal, panYVal, width, height);
    const tl = getScreenCoords(x, y + bh, z + bd, zoomVal, panXVal, panYVal, width, height);

    const minX = Math.min(bl.x, br.x, tr.x, tl.x);
    const maxX = Math.max(bl.x, br.x, tr.x, tl.x);
    const minY = Math.min(bl.y, br.y, tr.y, tl.y);
    const maxY = Math.max(bl.y, br.y, tr.y, tl.y);
    const sw = Math.max(8, maxX - minX);
    const sh = Math.max(8, maxY - minY);

    // Soft room glow cast from the lit panel
    ctx.save();
    ctx.globalAlpha = 0.22;
    const bloom = ctx.createRadialGradient(
      minX + sw * 0.5, minY + sh * 0.55, 4,
      minX + sw * 0.5, minY + sh * 0.55, sw * 0.85
    );
    bloom.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
    bloom.addColorStop(0.45, 'rgba(99, 102, 241, 0.2)');
    bloom.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.ellipse(minX + sw * 0.5, maxY + sh * 0.08, sw * 0.62, sh * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.clip();

    // LCD backlight wash
    const glow = ctx.createLinearGradient(minX, minY, minX, maxY);
    glow.addColorStop(0, '#0c1222');
    glow.addColorStop(0.28, '#121a33');
    glow.addColorStop(0.65, '#0a1020');
    glow.addColorStop(1, '#05070f');
    ctx.fillStyle = glow;
    ctx.fillRect(minX - 2, minY - 2, sw + 4, sh + 4);

    // Subtle pixel grid (panel texture)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    const gridStep = Math.max(4, Math.round(sw / 28));
    for (let gx = minX; gx < maxX; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, minY);
      ctx.lineTo(gx, maxY);
      ctx.stroke();
    }
    for (let gy = minY; gy < maxY; gy += gridStep) {
      ctx.beginPath();
      ctx.moveTo(minX, gy);
      ctx.lineTo(maxX, gy);
      ctx.stroke();
    }

    // Center ambient
    const edge = ctx.createRadialGradient(
      minX + sw * 0.5, minY + sh * 0.42, 2,
      minX + sw * 0.5, minY + sh * 0.42, sw * 0.58
    );
    edge.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    edge.addColorStop(0.55, 'rgba(99, 102, 241, 0.1)');
    edge.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = edge;
    ctx.fillRect(minX, minY, sw, sh);

    const feed = displayFeedRef.current;
    const pad = Math.max(4, sw * 0.038);
    const titleSize = Math.max(8, Math.round(sw * 0.042));
    const bodySize = Math.max(6, Math.round(sw * 0.03));
    const mono = `${bodySize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    const titleFont = `700 ${titleSize}px "Space Grotesk", ui-sans-serif, system-ui, sans-serif`;
    const status = feed?.state || feed?.sessionStatus || 'STANDBY';
    const isFail = status === 'FAILED' || status === 'failed';
    const isLive = Boolean(feed?.prompt || (feed?.lines && feed.lines.length > 0));

    // Top chrome bar
    const headerH = pad * 2.1 + titleSize;
    const headerGrad = ctx.createLinearGradient(minX, minY, minX, minY + headerH);
    headerGrad.addColorStop(0, 'rgba(30, 41, 59, 0.95)');
    headerGrad.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(minX, minY, sw, headerH);
    ctx.fillStyle = isFail ? 'rgba(244, 63, 94, 0.85)' : 'rgba(34, 211, 238, 0.85)';
    ctx.fillRect(minX, minY + headerH - 2, sw, 2);

    // Brand + live pulse
    ctx.fillStyle = '#f1f5f9';
    ctx.font = titleFont;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('AI CLINIC · WALL DISPLAY', minX + pad, minY + pad * 0.65);

    const pulse = 0.45 + 0.55 * Math.sin(t * 0.006);
    ctx.fillStyle = isFail ? `rgba(251, 113, 133, ${0.5 + pulse * 0.5})` : `rgba(52, 211, 153, ${0.45 + pulse * 0.55})`;
    ctx.beginPath();
    ctx.arc(maxX - pad - bodySize * 5.2, minY + pad * 0.9 + bodySize * 0.35, Math.max(2, bodySize * 0.28), 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = isFail ? '#fda4af' : '#a7f3d0';
    ctx.font = `600 ${bodySize}px monospace`;
    ctx.fillText(String(status).slice(0, 16), maxX - pad, minY + pad * 0.75);

    let ty = minY + headerH + pad * 0.55;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = `500 ${Math.max(5, bodySize - 1)}px monospace`;
    const sid = feed?.sessionId ? `SID ${feed.sessionId.slice(0, 8).toUpperCase()}` : 'SID ———';
    ctx.fillText(`${sid}  ·  ${isLive ? 'STREAMING' : 'IDLE PANEL'}`, minX + pad, ty);
    ty += bodySize * 1.3;

    // Prompt card
    const promptBoxH = bodySize * 3.35;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(minX + pad * 0.45, ty - 2, sw - pad * 0.9, promptBoxH + 6);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(minX + pad * 0.45, ty - 2, sw - pad * 0.9, promptBoxH + 6);
    ctx.fillStyle = '#38bdf8';
    ctx.font = `600 ${Math.max(5, bodySize - 1)}px monospace`;
    ctx.fillText('PROMPT', minX + pad, ty);
    ty += bodySize * 1.05;

    ctx.fillStyle = '#e2e8f0';
    ctx.font = mono;
    const prompt =
      (feed?.prompt && String(feed.prompt).trim()) ||
      '会议室大屏待机 · 等待 Clinic 编排任务推送…';
    const maxChars = Math.max(12, Math.floor((sw - pad * 2) / (bodySize * 0.55)));
    const wrap = (text: string, maxLines: number) => {
      const out: string[] = [];
      let rest = text.replace(/\s+/g, ' ').trim();
      while (rest && out.length < maxLines) {
        if (rest.length <= maxChars) {
          out.push(rest);
          break;
        }
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut < maxChars * 0.4) cut = maxChars;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut).trim();
      }
      if (rest && out.length === maxLines) {
        out[maxLines - 1] = `${out[maxLines - 1].slice(0, Math.max(0, maxChars - 1))}…`;
      }
      return out;
    };
    wrap(prompt, 2).forEach((line, i) => {
      ctx.fillText(line, minX + pad, ty + i * (bodySize * 1.15));
    });
    ty += bodySize * 2.35 + pad * 0.2;

    // Agent feed column
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${bodySize}px monospace`;
    ctx.fillText('AGENT ACTIVITY', minX + pad, ty);
    ty += bodySize * 1.2;

    const lines =
      feed?.lines && feed.lines.length > 0
        ? feed.lines.slice(0, 4)
        : [
            '诊断 · 待命',
            '批判 · 待命',
            '方案 · 待命',
            '执行 · 待命',
          ];

    lines.forEach((line, i) => {
      const rowY = ty + i * (bodySize * 1.35);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.45)' : 'rgba(30, 41, 59, 0.28)';
      ctx.fillRect(minX + pad * 0.45, rowY - 1, sw - pad * 0.9, bodySize * 1.2);
      const blink = 0.5 + 0.5 * Math.sin(t * 0.005 + i * 1.2);
      ctx.fillStyle = `rgba(34, 211, 238, ${0.35 + blink * 0.55})`;
      ctx.beginPath();
      ctx.arc(minX + pad + 3, rowY + bodySize * 0.4, Math.max(1.5, bodySize * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = mono;
      const clipped = line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line;
      ctx.fillText(clipped, minX + pad + bodySize, rowY + 1);
    });

    // Bottom ticker with scrolling feel
    const tickerH = bodySize * 1.55;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.fillRect(minX, maxY - tickerH, sw, tickerH);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.fillRect(minX, maxY - tickerH, sw, 1);
    ctx.fillStyle = '#67e8f9';
    ctx.font = `500 ${Math.max(5, bodySize - 1)}px monospace`;
    const tick = `◉ LIVE  ${status}  ·  ${new Date().toLocaleTimeString()}  ·  SYNAPSE WALL`;
    const tickOffset = ((t / 40) % (sw + 80)) - 40;
    ctx.fillText(tick, minX + pad - tickOffset * 0.15, maxY - tickerH * 0.62);

    // CRT / LCD scanlines
    ctx.fillStyle = 'rgba(2, 6, 23, 0.14)';
    for (let sy = minY; sy < maxY; sy += 2) {
      ctx.fillRect(minX, sy, sw, 1);
    }

    // Vignette
    const vig = ctx.createRadialGradient(
      minX + sw * 0.5, minY + sh * 0.5, sw * 0.2,
      minX + sw * 0.5, minY + sh * 0.5, sw * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = vig;
    ctx.fillRect(minX, minY, sw, sh);

    // Glass specular streak
    const glare = ctx.createLinearGradient(minX, minY, maxX, maxY);
    glare.addColorStop(0, 'rgba(255,255,255,0.22)');
    glare.addColorStop(0.22, 'rgba(255,255,255,0.06)');
    glare.addColorStop(0.45, 'rgba(255,255,255,0)');
    glare.addColorStop(0.78, 'rgba(255,255,255,0.03)');
    glare.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = glare;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();

    // Narrow diagonal reflection band
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.moveTo(tl.x + sw * 0.15, tl.y);
    ctx.lineTo(tl.x + sw * 0.28, tl.y);
    ctx.lineTo(bl.x + sw * 0.12, bl.y);
    ctx.lineTo(bl.x - sw * 0.02, bl.y);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Corner mounting screws on bezel
    const screwPts = [
      getScreenCoords(x - 0.02, y + bh + 0.02, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height),
      getScreenCoords(x + bw + 0.02, y + bh + 0.02, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height),
      getScreenCoords(x - 0.02, y - 0.02, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height),
      getScreenCoords(x + bw + 0.02, y - 0.02, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height),
    ];
    screwPts.forEach((p) => {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, 1.6 * zoomVal), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, 0.7 * zoomVal), 0, Math.PI * 2);
      ctx.fill();
    });

    // Status LED strip under chassis
    const ledL = getScreenCoords(x + 0.25, y - 0.04, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height);
    const ledR = getScreenCoords(x + bw - 0.25, y - 0.04, z + bd + 0.02, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = isFail ? '#f43f5e' : '#22d3ee';
    ctx.lineWidth = Math.max(1.5, 2.2 * zoomVal);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 8 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(ledL.x, ledL.y);
    ctx.lineTo(ledR.x, ledR.y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Tiny power LED
    const power = getScreenCoords(x + bw - 0.15, y - 0.06, z + bd + 0.03, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = isFail ? '#fb7185' : '#4ade80';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 5 * zoomVal;
    ctx.beginPath();
    ctx.arc(power.x, power.y, Math.max(1.5, 2 * zoomVal), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  };

  // Render Scene loop
  const renderScene = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.clearRect(0, 0, width, height);

    // Light-mode slate floor
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    const zoomVal = zoomRef.current;
    const panXVal = panXRef.current;
    const panYVal = panYRef.current;

    // Draw grid floor (expanded for east wing)
    const floorPts = [
      { x: -14, y: 0, z: -14 },
      { x: 26, y: 0, z: -14 },
      { x: 26, y: 0, z: 14 },
      { x: -14, y: 0, z: 14 }
    ];
    drawIsoPolygon(ctx, floorPts, '#f1f5f9', 'rgba(148, 163, 184, 0.15)', 1.5, width, height, zoomVal, panXVal, panYVal);

    // Draw thin grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 0.5;
    for (let xi = -14; xi <= 26; xi += 2) {
      const pStart = getScreenCoords(xi, 0, -14, zoomVal, panXVal, panYVal, width, height);
      const pEnd = getScreenCoords(xi, 0, 14, zoomVal, panXVal, panYVal, width, height);
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
    }
    for (let zi = -14; zi <= 14; zi += 2) {
      const pStart = getScreenCoords(-14, 0, zi, zoomVal, panXVal, panYVal, width, height);
      const pEnd = getScreenCoords(26, 0, zi, zoomVal, panXVal, panYVal, width, height);
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
    }

    // Draw office zones (4 core + east wing)
    const wsHover = hoveredZoneId === 'workstations' || selectedZoneId === 'workstations';
    drawIsoPolygon(ctx, [
      { x: -13, y: 0, z: -13 },
      { x: -1, y: 0, z: -13 },
      { x: -1, y: 0, z: -1 },
      { x: -13, y: 0, z: -1 }
    ], wsHover ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.03)', 'rgba(59, 130, 246, 0.25)', wsHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    const meetHover = hoveredZoneId === 'meeting' || selectedZoneId === 'meeting';
    drawIsoPolygon(ctx, [
      { x: 1, y: 0, z: -13 },
      { x: 13, y: 0, z: -13 },
      { x: 13, y: 0, z: -1 },
      { x: 1, y: 0, z: -1 }
    ], meetHover ? 'rgba(139, 92, 246, 0.08)' : 'rgba(139, 92, 246, 0.03)', 'rgba(139, 92, 246, 0.25)', meetHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    const loungeHover = hoveredZoneId === 'lounge' || selectedZoneId === 'lounge';
    drawIsoPolygon(ctx, [
      { x: -13, y: 0, z: 1 },
      { x: -1, y: 0, z: 1 },
      { x: -1, y: 0, z: 13 },
      { x: -13, y: 0, z: 13 }
    ], loungeHover ? 'rgba(236, 72, 153, 0.08)' : 'rgba(236, 72, 153, 0.03)', 'rgba(236, 72, 153, 0.25)', loungeHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    const zenHover = hoveredZoneId === 'zen' || selectedZoneId === 'zen';
    drawIsoPolygon(ctx, [
      { x: 1, y: 0, z: 1 },
      { x: 13, y: 0, z: 1 },
      { x: 13, y: 0, z: 13 },
      { x: 1, y: 0, z: 13 }
    ], zenHover ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.03)', 'rgba(16, 185, 129, 0.25)', zenHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    const bossHover = hoveredZoneId === 'boss' || selectedZoneId === 'boss';
    drawIsoPolygon(ctx, [
      { x: 13, y: 0, z: -13 },
      { x: 25, y: 0, z: -13 },
      { x: 25, y: 0, z: -1 },
      { x: 13, y: 0, z: -1 }
    ], bossHover ? 'rgba(180, 83, 9, 0.1)' : 'rgba(180, 83, 9, 0.04)', 'rgba(217, 119, 6, 0.3)', bossHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    const bedHover = hoveredZoneId === 'bedroom' || selectedZoneId === 'bedroom';
    drawIsoPolygon(ctx, [
      { x: 13, y: 0, z: 1 },
      { x: 25, y: 0, z: 1 },
      { x: 25, y: 0, z: 13 },
      { x: 13, y: 0, z: 13 }
    ], bedHover ? 'rgba(99, 102, 241, 0.1)' : 'rgba(99, 102, 241, 0.04)', 'rgba(129, 140, 248, 0.3)', bedHover ? 2 : 1, width, height, zoomVal, panXVal, panYVal);

    // ================= DEPARTMENT GROUND STENCILS (ENGRAVED ON FLOOR PLATES) =================
    const drawFloorStencil = (text: string, subText: string, cx: number, cz: number, themeColor: string, isHoveredOrSelected: boolean) => {
      const scr = getScreenCoords(cx, 0, cz, zoomVal, panXVal, panYVal, width, height);
      ctx.save();
      ctx.translate(scr.x, scr.y);
      ctx.scale(1, 0.55); // Flatten perfectly onto the ground floor perspective

      const fontSizeMain = Math.max(10, Math.round(11 * zoomVal));
      const fontSizeSub = Math.max(8, Math.round(8 * zoomVal));

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Draw elegant skewed background stencil plate
      ctx.fillStyle = isHoveredOrSelected ? 'rgba(15, 23, 42, 0.04)' : 'rgba(15, 23, 42, 0.015)';
      ctx.beginPath();
      ctx.roundRect(-65 * zoomVal, -16 * zoomVal, 130 * zoomVal, 32 * zoomVal, 4 * zoomVal);
      ctx.fill();

      // Main Text (Bold Chinese label)
      ctx.font = `900 ${fontSizeMain}px "Space Grotesk", "Inter", sans-serif`;
      ctx.fillStyle = isHoveredOrSelected ? themeColor : 'rgba(71, 85, 105, 0.45)';
      ctx.fillText(text, 0, -5 * zoomVal);

      // Sub Text (Modern monospace English sublabel)
      ctx.font = `700 ${fontSizeSub}px "JetBrains Mono", monospace`;
      ctx.fillStyle = isHoveredOrSelected ? 'rgba(15, 23, 42, 0.7)' : 'rgba(148, 163, 184, 0.45)';
      ctx.fillText(subText, 0, 7 * zoomVal);

      ctx.restore();
    };

    drawFloorStencil('技术工作站', 'WORKSTATIONS', -7.0, -3.0, '#2563eb', wsHover);
    drawFloorStencil('协同会议套件', 'BOARDROOM SUITE', 7.0, -3.0, '#7c3aed', meetHover);
    drawFloorStencil('星际休闲厅', 'COSMIC LOUNGE', -7.0, 3.0, '#db2777', loungeHover);
    drawFloorStencil('植物生态庇护所', 'ECO SANCTUARY', 7.0, 3.0, '#059669', zenHover);
    drawFloorStencil('老板办公室', 'EXECUTIVE SUITE', 19.0, -3.0, '#b45309', bossHover);
    drawFloorStencil('私人卧室', 'PRIVATE QUARTERS', 19.0, 3.0, '#4f46e5', bedHover);

    // Draw central translucent glass partitions
    drawIsoPolygon(ctx, [{ x: 0, y: 0, z: -13 }, { x: 0, y: 1.2, z: -13 }, { x: 0, y: 1.2, z: -1.5 }, { x: 0, y: 0, z: -1.5 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [{ x: 0, y: 0, z: 1.5 }, { x: 0, y: 1.2, z: 1.5 }, { x: 0, y: 1.2, z: 13 }, { x: 0, y: 0, z: 13 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [{ x: -13, y: 0, z: 0 }, { x: -13, y: 1.2, z: 0 }, { x: -1.5, y: 1.2, z: 0 }, { x: -1.5, y: 0, z: 0 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [{ x: 1.5, y: 0, z: 0 }, { x: 1.5, y: 1.2, z: 0 }, { x: 13, y: 1.2, z: 0 }, { x: 13, y: 0, z: 0 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);

    // East wing glass: meeting|boss & zen|bedroom at x=13 (door gaps)
    drawIsoPolygon(ctx, [{ x: 13, y: 0, z: -13 }, { x: 13, y: 1.2, z: -13 }, { x: 13, y: 1.2, z: -1.5 }, { x: 13, y: 0, z: -1.5 }], 'rgba(180, 83, 9, 0.06)', 'rgba(217, 119, 6, 0.25)', 1, width, height, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [{ x: 13, y: 0, z: 1.5 }, { x: 13, y: 1.2, z: 1.5 }, { x: 13, y: 1.2, z: 13 }, { x: 13, y: 0, z: 13 }], 'rgba(99, 102, 241, 0.06)', 'rgba(129, 140, 248, 0.25)', 1, width, height, zoomVal, panXVal, panYVal);
    // Boss | bedroom divider
    drawIsoPolygon(ctx, [{ x: 13.5, y: 0, z: 0 }, { x: 13.5, y: 1.2, z: 0 }, { x: 18.3, y: 1.2, z: 0 }, { x: 18.3, y: 0, z: 0 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);
    drawIsoPolygon(ctx, [{ x: 19.7, y: 0, z: 0 }, { x: 19.7, y: 1.2, z: 0 }, { x: 25, y: 1.2, z: 0 }, { x: 25, y: 0, z: 0 }], 'rgba(148, 163, 184, 0.05)', 'rgba(148, 163, 184, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);

    // Center divider metallic pillar
    drawIsoBox(ctx, -0.2, 0, -0.2, 0.4, 2.5, 0.4, '#64748b', '#334155', '#475569', 'rgba(148, 163, 184, 0.25)', width, height, zoomVal, panXVal, panYVal);

    // Futuristic doors with proximity detection
    const isNear1 = workersRef.current.some(w => Math.hypot(w.x - 0.0, w.z - (-0.9)) < 1.6);
    const isNear2 = workersRef.current.some(w => Math.hypot(w.x - 0.0, w.z - 0.9) < 1.6);
    const isNear3 = workersRef.current.some(w => Math.hypot(w.x - (-0.9), w.z - 0.0) < 1.6);
    const isNear4 = workersRef.current.some(w => Math.hypot(w.x - 0.9, w.z - 0.0) < 1.6);
    const isNear5 = workersRef.current.some(w => Math.hypot(w.x - 13.0, w.z - (-0.9)) < 1.6);
    const isNear6 = workersRef.current.some(w => Math.hypot(w.x - 13.0, w.z - 0.9) < 1.6);
    const isNear7 = workersRef.current.some(w => Math.hypot(w.x - 19.0, w.z - 0.0) < 1.6);

    // Door 1: NW <-> NE (Separates Workstations & Meeting)
    drawFuturisticDoor(ctx, 0.0, -1.5, 0.0, -0.3, isNear1, true, width, height, zoomVal, panXVal, panYVal);
    // Door 2: SW <-> SE (Separates Lounge & Zen)
    drawFuturisticDoor(ctx, 0.0, 0.3, 0.0, 1.5, isNear2, true, width, height, zoomVal, panXVal, panYVal);
    // Door 3: NW <-> SW (Separates Workstations & Lounge)
    drawFuturisticDoor(ctx, -1.5, 0.0, -0.3, 0.0, isNear3, false, width, height, zoomVal, panXVal, panYVal);
    // Door 4: NE <-> SE (Separates Meeting & Zen)
    drawFuturisticDoor(ctx, 0.3, 0.0, 1.5, 0.0, isNear4, false, width, height, zoomVal, panXVal, panYVal);
    // Door 5: Meeting <-> Boss
    drawFuturisticDoor(ctx, 13.0, -1.5, 13.0, -0.3, isNear5, true, width, height, zoomVal, panXVal, panYVal);
    // Door 6: Zen <-> Bedroom
    drawFuturisticDoor(ctx, 13.0, 0.3, 13.0, 1.5, isNear6, true, width, height, zoomVal, panXVal, panYVal);
    // Door 7: Boss <-> Bedroom
    drawFuturisticDoor(ctx, 18.3, 0.0, 19.7, 0.0, isNear7, false, width, height, zoomVal, panXVal, panYVal);

    // ================= CORNER SECURITY CAMERAS =================
    const drawSecurityCamera = (
      cx: number,
      cy: number,
      cz: number,
      face: 'se' | 'sw' | 'ne' | 'nw'
    ) => {
      // Mount plate on wall/ceiling corner
      drawIsoBox(
        ctx, cx - 0.08, cy - 0.04, cz - 0.08, 0.16, 0.06, 0.16,
        '#334155', '#1e293b', '#64748b', 'rgba(0,0,0,0.2)',
        width, height, zoomVal, panXVal, panYVal
      );
      // Articulated arm
      const armLen = 0.22;
      const dx = face.includes('e') ? armLen : -armLen;
      const dz = face.includes('s') ? armLen : -armLen;
      drawIsoBox(
        ctx, cx - 0.025, cy - 0.12, cz - 0.025, 0.05, 0.14, 0.05,
        '#475569', '#1e293b', '#64748b', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      drawIsoBox(
        ctx,
        Math.min(cx, cx + dx),
        cy - 0.14,
        Math.min(cz, cz + dz),
        Math.abs(dx) + 0.04,
        0.04,
        Math.abs(dz) + 0.04,
        '#64748b', '#334155', '#94a3b8', undefined,
        width, height, zoomVal, panXVal, panYVal
      );

      const hx = cx + dx * 0.85;
      const hz = cz + dz * 0.85;
      const hy = cy - 0.18;

      // Camera body (bullet)
      drawIsoCylinder(
        ctx, hx, hy - 0.06, hz, 0.07, 0.12,
        '#0f172a', '#020617', 'rgba(0,0,0,0.2)',
        width, height, zoomVal, panXVal, panYVal
      );
      // Lens barrel
      drawIsoCylinder(
        ctx, hx + dx * 0.15, hy - 0.04, hz + dz * 0.15, 0.055, 0.08,
        '#1e293b', '#0f172a', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      // Glass lens
      drawIsoCylinder(
        ctx, hx + dx * 0.28, hy - 0.02, hz + dz * 0.28, 0.04, 0.03,
        '#0ea5e9', '#0369a1', 'rgba(56,189,248,0.45)',
        width, height, zoomVal, panXVal, panYVal
      );

      // Recording LED
      const blink = Math.sin(Date.now() * 0.008 + cx + cz) > 0.35;
      const ledScr = getScreenCoords(hx - dx * 0.05, hy + 0.02, hz - dz * 0.05, zoomVal, panXVal, panYVal, width, height);
      ctx.save();
      ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
      ctx.shadowColor = blink ? '#ef4444' : 'transparent';
      ctx.shadowBlur = blink ? 5 * zoomVal : 0;
      ctx.beginPath();
      ctx.arc(ledScr.x, ledScr.y, Math.max(1.2, 1.8 * zoomVal), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // Soft IR / watch cone hint
      const lensScr = getScreenCoords(hx + dx * 0.35, hy - 0.01, hz + dz * 0.35, zoomVal, panXVal, panYVal, width, height);
      const cone = ctx.createRadialGradient(lensScr.x, lensScr.y, 1, lensScr.x, lensScr.y, 16 * zoomVal);
      cone.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
      cone.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.arc(lensScr.x, lensScr.y, 16 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    };

    // Outer corners of the 6 zones (high on walls, facing inward)
    drawSecurityCamera(-12.55, 2.15, -12.55, 'se'); // workstations NW
    drawSecurityCamera(12.55, 2.15, -12.55, 'sw');  // meeting NE (before east wing)
    drawSecurityCamera(-12.55, 2.15, 12.55, 'ne');  // lounge SW
    drawSecurityCamera(12.55, 2.15, 12.55, 'nw');   // zen SE
    drawSecurityCamera(24.55, 2.15, -12.55, 'sw');  // boss NE
    drawSecurityCamera(24.55, 2.15, 12.55, 'nw');   // bedroom SE
    // East-wing corridor corners
    drawSecurityCamera(13.2, 2.1, -0.55, 'se');     // meeting→boss doorway watch
    drawSecurityCamera(13.2, 2.1, 0.55, 'ne');      // zen→bedroom doorway watch

    // ================= FURNITURE ELEMENTS =================
    // 1. Workstations
    const desks = [{ x: -10.5, z: -10.0 }, { x: -5.5, z: -10.0 }, { x: -10.5, z: -5.5 }, { x: -5.5, z: -5.5 }];

    // Locally scoped helpers for high-fidelity rendering
    const drawDetailedScreen = (pLeftBot: {x:number, y:number, z:number}, pLeftTop: {x:number, y:number, z:number}, pRightTop: {x:number, y:number, z:number}, pRightBot: {x:number, y:number, z:number}, mainColor: string) => {
      const sb = getScreenCoords(pLeftBot.x, pLeftBot.y, pLeftBot.z, zoomVal, panXVal, panYVal, width, height);
      const st = getScreenCoords(pLeftTop.x, pLeftTop.y, pLeftTop.z, zoomVal, panXVal, panYVal, width, height);
      const srt = getScreenCoords(pRightTop.x, pRightTop.y, pRightTop.z, zoomVal, panXVal, panYVal, width, height);
      const srb = getScreenCoords(pRightBot.x, pRightBot.y, pRightBot.z, zoomVal, panXVal, panYVal, width, height);

      // Draw the glossy bezel first
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(srt.x, srt.y);
      ctx.lineTo(srb.x, srb.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.closePath();
      ctx.fillStyle = '#090d16';
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1 * zoomVal;
      ctx.stroke();

      // Screen active panel (inset slightly for border bezel)
      const inset = 1.5 * zoomVal;
      const t_st = { x: st.x + inset, y: st.y + inset };
      const t_srt = { x: srt.x - inset, y: srt.y + inset };
      const t_srb = { x: srb.x - inset, y: srb.y - inset };
      const t_sb = { x: sb.x + inset, y: sb.y - inset };

      ctx.beginPath();
      ctx.moveTo(t_st.x, t_st.y);
      ctx.lineTo(t_srt.x, t_srt.y);
      ctx.lineTo(t_srb.x, t_srb.y);
      ctx.lineTo(t_sb.x, t_sb.y);
      ctx.closePath();
      ctx.fillStyle = '#070b13'; // Deep dark code editor canvas
      ctx.fill();

      // Draw code lines syntax highlight
      const codeColors = [
        '#38bdf8', // Cyan
        '#34d399', // Green
        '#f472b6', // Pink
        '#fbbf24', // Amber
        '#a78bfa', // Purple
      ];

      // Draw 8 rows of code lines
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        const t = 0.12 + (r / rows) * 0.75;
        // Left point on row
        const lx = t_st.x + t * (t_sb.x - t_st.x);
        const ly = t_st.y + t * (t_sb.y - t_st.y);
        // Right point on row
        const rx = t_srt.x + t * (t_srb.x - t_srt.x);
        const ry = t_srt.y + t * (t_srb.y - t_srt.y);

        // Segment 1 (indentation spacer)
        const indent = 0.1 + (r % 3 === 0 ? 0.15 : (r % 2 === 0 ? 0.05 : 0.25));
        const codeLen = 0.2 + (r * 0.123 + 0.1) % 0.35;
        
        // Draw 1-2 code segments on this row
        const pt1_x = lx + indent * (rx - lx);
        const pt1_y = ly + indent * (ry - ly);
        const pt2_x = lx + (indent + codeLen) * (rx - lx);
        const pt2_y = ly + (indent + codeLen) * (ry - ly);

        ctx.strokeStyle = codeColors[r % codeColors.length];
        ctx.lineWidth = 1.6 * zoomVal;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt1_x, pt1_y);
        ctx.lineTo(pt2_x, pt2_y);
        ctx.stroke();

        if (r % 3 !== 0 && (indent + codeLen + 0.15) < 0.9) {
          const pt3_x = lx + (indent + codeLen + 0.08) * (rx - lx);
          const pt3_y = ly + (indent + codeLen + 0.08) * (ry - ly);
          const pt4_x = lx + (indent + codeLen + 0.25) * (rx - lx);
          const pt4_y = ly + (indent + codeLen + 0.25) * (ry - ly);
          ctx.strokeStyle = codeColors[(r + 2) % codeColors.length];
          ctx.beginPath();
          ctx.moveTo(pt3_x, pt3_y);
          ctx.lineTo(pt4_x, pt4_y);
          ctx.stroke();
        }
      }

      // Beautiful diagonal glossy glass reflection shine
      ctx.lineCap = 'butt';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.moveTo(t_st.x + 0.25 * (t_srt.x - t_st.x), t_st.y + 0.25 * (t_srt.y - t_st.y));
      ctx.lineTo(t_st.x + 0.45 * (t_srt.x - t_st.x), t_st.y + 0.45 * (t_srt.y - t_st.y));
      ctx.lineTo(t_sb.x + 0.25 * (t_srb.x - t_sb.x), t_sb.y + 0.25 * (t_srb.y - t_sb.y));
      ctx.lineTo(t_sb.x + 0.05 * (t_srb.x - t_sb.x), t_sb.y + 0.05 * (t_srb.y - t_sb.y));
      ctx.closePath();
      ctx.fill();

      // Subtle tech bezel power LED indicator glow
      const ledX = t_sb.x + 0.5 * (t_srb.x - t_sb.x);
      const ledY = t_sb.y + 0.5 * (t_srb.y - t_sb.y) + 1 * zoomVal;
      ctx.fillStyle = mainColor; // Screen power color (e.g. cyber blue or green)
      ctx.beginPath();
      ctx.arc(ledX, ledY, 1 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawErgonomicChair = (cx: number, cz: number, facingDir: 'north' | 'south') => {
      const isNorth = facingDir === 'north';
      const chairColor = '#0f172a'; // Carbon black frame
      const meshColor = '#334155';  // Premium mesh texture
      const steelColor = '#94a3b8'; // Hydraulic silver stick
      
      // 1. Wheel casters base (5 spokes on the floor)
      const baseCenter = getScreenCoords(cx, 0, cz, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2 * zoomVal;
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5;
        const dx = Math.cos(angle) * 0.35;
        const dz = Math.sin(angle) * 0.35;
        const spokeEnd = getScreenCoords(cx + dx, 0, cz + dz, zoomVal, panXVal, panYVal, width, height);
        ctx.beginPath();
        ctx.moveTo(baseCenter.x, baseCenter.y);
        ctx.lineTo(spokeEnd.x, spokeEnd.y);
        ctx.stroke();

        // Tiny caster wheel dots
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(spokeEnd.x, spokeEnd.y, 2 * zoomVal, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Hydraulic Lifter Cylinder
      drawIsoCylinder(ctx, cx, 0, cz, 0.04, 0.38, steelColor, '#475569', undefined, width, height, zoomVal, panXVal, panYVal);

      // 3. Thick seat cushion (at y = 0.38 to 0.44)
      drawIsoBox(ctx, cx - 0.25, 0.38, cz - 0.25, 0.50, 0.06, 0.50, meshColor, chairColor, '#1e293b', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);

      // 4. Mesh Backrest rising from rear of seat
      const backz = isNorth ? cz + 0.22 : cz - 0.22; // rear side of seat
      const backOffsetZ = isNorth ? 0.05 : -0.05;
      // Support bracket
      const brBot = getScreenCoords(cx, 0.38, backz, zoomVal, panXVal, panYVal, width, height);
      const brMid = getScreenCoords(cx, 0.48, backz + backOffsetZ, zoomVal, panXVal, panYVal, width, height);
      const brTop = getScreenCoords(cx, 0.65, backz + backOffsetZ, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 3.5 * zoomVal;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(brBot.x, brBot.y);
      ctx.lineTo(brMid.x, brMid.y);
      ctx.lineTo(brTop.x, brTop.y);
      ctx.stroke();

      // Mesh curved backrest panel
      const backPanelPts = [
        { x: cx - 0.22, y: 0.52, z: backz + backOffsetZ },
        { x: cx + 0.22, y: 0.52, z: backz + backOffsetZ },
        { x: cx + 0.22, y: 0.92, z: backz + backOffsetZ },
        { x: cx - 0.22, y: 0.92, z: backz + backOffsetZ }
      ];
      drawIsoPolygon(ctx, backPanelPts, 'rgba(51, 65, 85, 0.85)', '#0f172a', 1.5 * zoomVal, width, height, zoomVal, panXVal, panYVal);

      // Ergonomic Headrest on top (y = 0.92 to 1.02)
      drawIsoBox(ctx, cx - 0.12, 0.92, backz + backOffsetZ - 0.04, 0.24, 0.08, 0.08, '#0f172a', '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);

      // Armrests on both sides (Left and Right)
      const armrests = [cx - 0.28, cx + 0.28];
      armrests.forEach(armX => {
        const a1 = getScreenCoords(armX, 0.44, cz, zoomVal, panXVal, panYVal, width, height);
        const a2 = getScreenCoords(armX, 0.58, cz, zoomVal, panXVal, panYVal, width, height);
        const a3 = getScreenCoords(armX, 0.58, cz - (isNorth ? 0.2 : -0.2), zoomVal, panXVal, panYVal, width, height);

        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5 * zoomVal;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a1.x, a1.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.lineTo(a3.x, a3.y);
        ctx.stroke();
      });
      ctx.lineCap = 'butt'; // reset
    };

    const drawConferenceChair = (cx: number, cz: number, facingDir: 'north' | 'south') => {
      const isNorth = facingDir === 'north';
      const leatherColor = '#f8fafc'; // Luxurious cream-white leather
      const chromeColor = '#94a3b8';  // Polished chrome steel
      
      // 1. Sleek metallic base
      const baseCenter = getScreenCoords(cx, 0, cz, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = chromeColor;
      ctx.lineWidth = 1.5 * zoomVal;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI * 2) / 4 + Math.PI / 4;
        const dx = Math.cos(angle) * 0.28;
        const dz = Math.sin(angle) * 0.28;
        const legEnd = getScreenCoords(cx + dx, 0, cz + dz, zoomVal, panXVal, panYVal, width, height);
        ctx.beginPath();
        ctx.moveTo(baseCenter.x, baseCenter.y);
        ctx.lineTo(legEnd.x, legEnd.y);
        ctx.stroke();
      }

      // Cylinder riser
      drawIsoCylinder(ctx, cx, 0, cz, 0.035, 0.38, chromeColor, '#475569', undefined, width, height, zoomVal, panXVal, panYVal);

      // 2. Thick, elegant cream seat cushion with rounded shape
      drawIsoBox(ctx, cx - 0.24, 0.38, cz - 0.24, 0.48, 0.08, 0.48, leatherColor, '#e2e8f0', '#cbd5e1', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);

      // 3. Ergonomic curved backing support structure
      const backz = isNorth ? cz + 0.20 : cz - 0.20;
      const backOffsetZ = isNorth ? 0.04 : -0.04;

      // Chrome back support rib
      const ribBot = getScreenCoords(cx, 0.38, backz, zoomVal, panXVal, panYVal, width, height);
      const ribTop = getScreenCoords(cx, 0.85, backz + backOffsetZ, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = chromeColor;
      ctx.lineWidth = 3 * zoomVal;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ribBot.x, ribBot.y);
      ctx.lineTo(ribTop.x, ribTop.y);
      ctx.stroke();

      // Curved leather backrest
      const backPts = [
        { x: cx - 0.20, y: 0.48, z: backz + backOffsetZ },
        { x: cx + 0.20, y: 0.48, z: backz + backOffsetZ },
        { x: cx + 0.20, y: 0.88, z: backz + backOffsetZ },
        { x: cx - 0.20, y: 0.88, z: backz + backOffsetZ }
      ];
      drawIsoPolygon(ctx, backPts, leatherColor, '#e2e8f0', 1.5 * zoomVal, width, height, zoomVal, panXVal, panYVal);

      // Chrome armrests (left and right)
      const armrests = [cx - 0.26, cx + 0.26];
      armrests.forEach(armX => {
        const a1 = getScreenCoords(armX, 0.44, cz, zoomVal, panXVal, panYVal, width, height);
        const a2 = getScreenCoords(armX, 0.60, cz, zoomVal, panXVal, panYVal, width, height);
        const a3 = getScreenCoords(armX, 0.60, cz - (isNorth ? 0.15 : -0.15), zoomVal, panXVal, panYVal, width, height);

        ctx.strokeStyle = chromeColor;
        ctx.lineWidth = 2 * zoomVal;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a1.x, a1.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.lineTo(a3.x, a3.y);
        ctx.stroke();
      });
      ctx.lineCap = 'butt';
    };

    desks.forEach((d, idx) => {
      const isD3orD4 = idx >= 2;

      // A. Premium Metallic Desk Legs
      const legCoords = [
        { x: d.x + 0.08, z: d.z + 0.08 },
        { x: d.x + 1.92, z: d.z + 0.08 },
        { x: d.x + 0.08, z: d.z + 1.12 },
        { x: d.x + 1.92, z: d.z + 1.12 }
      ];
      legCoords.forEach(leg => {
        drawIsoCylinder(ctx, leg.x, 0, leg.z, 0.045, 0.70, '#94a3b8', '#334155', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
      });

      // B. Textured Carbon-Fiber / Walnut Wood Tabletop
      drawIsoBox(ctx, d.x, 0.70, d.z, 2.0, 0.06, 1.2, '#1e293b', '#0f172a', '#111827', 'rgba(15, 23, 42, 0.15)', width, height, zoomVal, panXVal, panYVal);

      // C. Leather Stitched Desk Mat
      drawIsoBox(ctx, d.x + 0.20, 0.76, d.z + 0.25, 1.6, 0.01, 0.70, '#111827', '#1e293b', '#1e293b', 'rgba(0,0,0,0.2)', width, height, zoomVal, panXVal, panYVal);
      const matPts = [
        { x: d.x + 0.20, y: 0.77, z: d.z + 0.25 },
        { x: d.x + 1.80, y: 0.77, z: d.z + 0.25 },
        { x: d.x + 1.80, y: 0.77, z: d.z + 0.95 },
        { x: d.x + 0.20, y: 0.77, z: d.z + 0.95 }
      ];
      drawIsoPolygon(ctx, matPts, 'transparent', '#4f46e5', 0.8 * zoomVal, width, height, zoomVal, panXVal, panYVal);

      // D. Desktop Gaming PC Host Tower (带有炫彩散热光环与侧透五金的主机)
      const hostX = isD3orD4 ? d.x + 0.05 : d.x + 1.67;
      const hostZ = d.z + 0.20;
      drawIsoBox(ctx, hostX, 0.76, hostZ, 0.28, 0.45, 0.55, '#111827', '#020617', '#1e293b', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
      
      const tgBot = getScreenCoords(hostX, 0.78, hostZ + 0.55, zoomVal, panXVal, panYVal, width, height);
      const tgTop = getScreenCoords(hostX, 1.18, hostZ + 0.55, zoomVal, panXVal, panYVal, width, height);
      const tgRightTop = getScreenCoords(hostX + 0.28, 1.18, hostZ + 0.55, zoomVal, panXVal, panYVal, width, height);
      const tgRightBot = getScreenCoords(hostX + 0.28, 0.78, hostZ + 0.55, zoomVal, panXVal, panYVal, width, height);
      
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.moveTo(tgBot.x, tgBot.y);
      ctx.lineTo(tgTop.x, tgTop.y);
      ctx.lineTo(tgRightTop.x, tgRightTop.y);
      ctx.lineTo(tgRightBot.x, tgRightBot.y);
      ctx.closePath();
      ctx.fill();

      const ramColor = idx % 2 === 0 ? '#ec4899' : '#06b6d4';
      ctx.strokeStyle = ramColor;
      ctx.lineWidth = 1.5 * zoomVal;
      ctx.beginPath();
      const ramX = tgBot.x + 0.4 * (tgRightBot.x - tgBot.x);
      const ramYStart = tgBot.y + 0.4 * (tgRightBot.y - tgBot.y) - 6 * zoomVal;
      ctx.moveTo(ramX, ramYStart);
      ctx.lineTo(ramX, ramYStart - 12 * zoomVal);
      ctx.moveTo(ramX + 4 * zoomVal, ramYStart + 2 * zoomVal);
      ctx.lineTo(ramX + 4 * zoomVal, ramYStart - 10 * zoomVal);
      ctx.stroke();

      const fanX = tgBot.x + 0.75 * (tgRightBot.x - tgBot.x);
      const fanY = tgBot.y + 0.75 * (tgRightBot.y - tgBot.y) - 16 * zoomVal;
      ctx.strokeStyle = ramColor;
      ctx.lineWidth = 1 * zoomVal;
      ctx.beginPath();
      ctx.arc(fanX, fanY, 5 * zoomVal, 0, Math.PI * 2);
      ctx.stroke();

      // E. Dual Curved Monitors with Stand & Mount Arm
      drawIsoCylinder(ctx, d.x + 1.0, 0.76, d.z + 0.25, 0.035, 0.28, '#475569', '#334155', undefined, width, height, zoomVal, panXVal, panYVal);
      const jCenter = getScreenCoords(d.x + 1.0, 0.95, d.z + 0.25, zoomVal, panXVal, panYVal, width, height);
      const jLeft = getScreenCoords(d.x + 0.50, 0.95, d.z + 0.22, zoomVal, panXVal, panYVal, width, height);
      const jRight = getScreenCoords(d.x + 1.50, 0.95, d.z + 0.22, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(jLeft.x, jLeft.y);
      ctx.lineTo(jCenter.x, jCenter.y);
      ctx.lineTo(jRight.x, jRight.y);
      ctx.stroke();

      const s1LeftBot = { x: d.x + 0.15, y: 0.85, z: d.z + 0.32 };
      const s1LeftTop = { x: d.x + 0.15, y: 1.20, z: d.z + 0.32 };
      const s1RightTop = { x: d.x + 0.90, y: 1.20, z: d.z + 0.20 };
      const s1RightBot = { x: d.x + 0.90, y: 0.85, z: d.z + 0.20 };
      drawDetailedScreen(s1LeftBot, s1LeftTop, s1RightTop, s1RightBot, '#3b82f6');

      const s2LeftBot = { x: d.x + 1.10, y: 0.85, z: d.z + 0.20 };
      const s2LeftTop = { x: d.x + 1.10, y: 1.20, z: d.z + 0.20 };
      const s2RightTop = { x: d.x + 1.85, y: 1.20, z: d.z + 0.32 };
      const s2RightBot = { x: d.x + 1.85, y: 0.85, z: d.z + 0.32 };
      drawDetailedScreen(s2LeftBot, s2LeftTop, s2RightTop, s2RightBot, '#3b82f6');

      // F. Mechanical Keyboard (RGB Keycaps matrix)
      const kbX = d.x + 0.60;
      const kbZ = d.z + 0.72;
      drawIsoBox(ctx, kbX, 0.76, kbZ, 0.80, 0.035, 0.24, '#334155', '#0f172a', '#111827', undefined, width, height, zoomVal, panXVal, panYVal);
      const kbScr = getScreenCoords(kbX, 0.795, kbZ, zoomVal, panXVal, panYVal, width, height);
      const kbScrRight = getScreenCoords(kbX + 0.80, 0.795, kbZ + 0.24, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(kbScr.x + 4 * zoomVal, kbScr.y + 2 * zoomVal, 1.5 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.2 * zoomVal;
      ctx.beginPath();
      const sbarX = kbScr.x + 0.35 * (kbScrRight.x - kbScr.x);
      const sbarY = kbScr.y + 0.55 * (kbScrRight.y - kbScr.y);
      ctx.moveTo(sbarX, sbarY);
      ctx.lineTo(sbarX + 10 * zoomVal, sbarY + 5 * zoomVal);
      ctx.stroke();

      // G. Sleek Ergonomic Mouse
      const mouseX = d.x + 1.50;
      const mouseZ = d.z + 0.76;
      drawIsoBox(ctx, mouseX, 0.76, mouseZ, 0.09, 0.03, 0.15, '#020617', '#111827', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
      const mScr = getScreenCoords(mouseX + 0.045, 0.79, mouseZ + 0.075, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(mScr.x, mScr.y, 1 * zoomVal, 0, Math.PI * 2);
      ctx.fill();

      // H. Deluxe Ergonomic Mesh Chairs
      if (isD3orD4) {
        drawErgonomicChair(d.x + 1.0, d.z - 0.28, 'south');
      } else {
        drawErgonomicChair(d.x + 1.0, d.z + 1.48, 'north');
      }
    });

    // ================= SERVER RACK — NW workstations (realistic 42U-style cabinet) =================
    {
      const sx = -12.5;
      const sz = -12.5;
      const sw = 1.2;
      const sd = 1.0;
      const sh = 2.35;
      const tNow = Date.now();

      // Raised anti-static plinth / castors
      drawIsoBox(
        ctx, sx - 0.06, 0, sz - 0.06, sw + 0.12, 0.08, sd + 0.12,
        '#1e293b', '#0f172a', '#334155', 'rgba(0,0,0,0.25)',
        width, height, zoomVal, panXVal, panYVal
      );
      // Corner feet
      [[0, 0], [sw - 0.12, 0], [0, sd - 0.12], [sw - 0.12, sd - 0.12]].forEach(([fx, fz]) => {
        drawIsoCylinder(
          ctx, sx + fx + 0.06, 0, sz + fz + 0.06, 0.05, 0.06,
          '#64748b', '#334155', undefined, width, height, zoomVal, panXVal, panYVal
        );
      });

      // Outer steel chassis
      drawIsoBox(
        ctx, sx, 0.08, sz, sw, sh, sd,
        '#111827', '#030712', '#1f2937', 'rgba(148,163,184,0.35)',
        width, height, zoomVal, panXVal, panYVal
      );
      // Side rail channels (19" mounting rails look)
      drawIsoBox(
        ctx, sx + 0.04, 0.18, sz + 0.04, 0.06, sh - 0.28, sd - 0.12,
        '#374151', '#111827', '#4b5563', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      drawIsoBox(
        ctx, sx + sw - 0.1, 0.18, sz + 0.04, 0.06, sh - 0.28, sd - 0.12,
        '#374151', '#111827', '#4b5563', undefined,
        width, height, zoomVal, panXVal, panYVal
      );

      // Top perforated vent + badge plate
      drawIsoBox(
        ctx, sx + 0.08, 0.08 + sh - 0.12, sz + 0.1, sw - 0.16, 0.08, sd - 0.22,
        '#0f172a', '#020617', '#1e293b', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      for (let vi = 0; vi < 5; vi++) {
        drawIsoBox(
          ctx, sx + 0.18 + vi * 0.18, 0.08 + sh - 0.06, sz + 0.22, 0.1, 0.02, 0.55,
          '#334155', '#1e293b', '#475569', undefined,
          width, height, zoomVal, panXVal, panYVal
        );
      }
      // Brand badge
      drawIsoBox(
        ctx, sx + 0.35, 0.08 + sh - 0.02, sz + 0.35, 0.5, 0.03, 0.28,
        '#1e3a8a', '#172554', '#3b82f6', 'rgba(59,130,246,0.4)',
        width, height, zoomVal, panXVal, panYVal
      );

      // Blade / 1U units stacked front
      const units = [
        { h: 0.14, kind: 'switch' },
        { h: 0.18, kind: 'blade' },
        { h: 0.18, kind: 'blade' },
        { h: 0.22, kind: 'storage' },
        { h: 0.18, kind: 'blade' },
        { h: 0.18, kind: 'blade' },
        { h: 0.14, kind: 'switch' },
        { h: 0.22, kind: 'storage' },
        { h: 0.18, kind: 'blade' },
        { h: 0.14, kind: 'blank' },
      ];
      let uy = 0.22;
      units.forEach((u, ui) => {
        const face =
          u.kind === 'storage' ? '#1e293b' :
          u.kind === 'switch' ? '#0f172a' :
          u.kind === 'blank' ? '#111827' : '#1f2937';
        const faceDark =
          u.kind === 'storage' ? '#0f172a' : '#030712';
        // Unit chassis
        drawIsoBox(
          ctx, sx + 0.12, uy, sz + 0.12, sw - 0.24, u.h - 0.02, sd - 0.28,
          face, faceDark, '#374151', 'rgba(0,0,0,0.2)',
          width, height, zoomVal, panXVal, panYVal
        );
        // Front bezel lip
        drawIsoBox(
          ctx, sx + 0.14, uy + 0.01, sz + sd - 0.18, sw - 0.28, u.h - 0.04, 0.04,
          '#0a0a0b', '#000000', '#27272a', undefined,
          width, height, zoomVal, panXVal, panYVal
        );
        // Handle ears
        drawIsoBox(
          ctx, sx + 0.14, uy + u.h * 0.25, sz + sd - 0.16, 0.08, u.h * 0.5, 0.03,
          '#94a3b8', '#64748b', '#cbd5e1', undefined,
          width, height, zoomVal, panXVal, panYVal
        );
        drawIsoBox(
          ctx, sx + sw - 0.22, uy + u.h * 0.25, sz + sd - 0.16, 0.08, u.h * 0.5, 0.03,
          '#94a3b8', '#64748b', '#cbd5e1', undefined,
          width, height, zoomVal, panXVal, panYVal
        );

        if (u.kind === 'storage') {
          // Drive bays
          for (let d = 0; d < 4; d++) {
            drawIsoBox(
              ctx, sx + 0.28 + d * 0.2, uy + 0.04, sz + sd - 0.2, 0.16, u.h - 0.08, 0.05,
              '#27272a', '#18181b', '#3f3f46', undefined,
              width, height, zoomVal, panXVal, panYVal
            );
            const driveLed = Math.sin(tNow * 0.01 + ui * 2 + d) > 0.2;
            drawIsoBox(
              ctx, sx + 0.32 + d * 0.2, uy + 0.06, sz + sd - 0.145, 0.04, 0.025, 0.02,
              driveLed ? '#22c55e' : '#14532d',
              driveLed ? '#16a34a' : '#052e16',
              driveLed ? '#4ade80' : '#166534',
              undefined,
              width, height, zoomVal, panXVal, panYVal
            );
          }
        } else if (u.kind === 'switch') {
          // Port row
          for (let p = 0; p < 8; p++) {
            drawIsoBox(
              ctx, sx + 0.26 + p * 0.1, uy + 0.04, sz + sd - 0.19, 0.07, 0.05, 0.04,
              '#27272a', '#18181b', '#52525b', undefined,
              width, height, zoomVal, panXVal, panYVal
            );
          }
          const linkOn = Math.sin(tNow * 0.006 + ui) > 0;
          drawIsoBox(
            ctx, sx + sw - 0.38, uy + 0.05, sz + sd - 0.15, 0.08, 0.035, 0.025,
            linkOn ? '#38bdf8' : '#0e7490',
            linkOn ? '#0ea5e9' : '#155e75',
            linkOn ? '#7dd3fc' : '#0891b2',
            undefined,
            width, height, zoomVal, panXVal, panYVal
          );
        } else if (u.kind === 'blade') {
          // Mesh vent pattern
          for (let v = 0; v < 6; v++) {
            drawIsoBox(
              ctx, sx + 0.3 + v * 0.12, uy + 0.05, sz + sd - 0.19, 0.06, u.h - 0.1, 0.02,
              '#334155', '#1e293b', '#475569', undefined,
              width, height, zoomVal, panXVal, panYVal
            );
          }
          // Power + activity LEDs
          const pwr = '#22c55e';
          const act = Math.sin(tNow * 0.012 + ui * 1.7) > 0 ? '#fbbf24' : '#854d0e';
          const net = Math.cos(tNow * 0.009 + ui) > 0 ? '#3b82f6' : '#1e3a8a';
          drawIsoBox(ctx, sx + 0.22, uy + 0.05, sz + sd - 0.145, 0.05, 0.03, 0.02, pwr, pwr, '#86efac', undefined, width, height, zoomVal, panXVal, panYVal);
          drawIsoBox(ctx, sx + 0.30, uy + 0.05, sz + sd - 0.145, 0.05, 0.03, 0.02, act, act, '#fde68a', undefined, width, height, zoomVal, panXVal, panYVal);
          drawIsoBox(ctx, sx + 0.38, uy + 0.05, sz + sd - 0.145, 0.05, 0.03, 0.02, net, net, '#93c5fd', undefined, width, height, zoomVal, panXVal, panYVal);
        }

        uy += u.h + 0.03;
      });

      // Bottom PDU / cable tray
      drawIsoBox(
        ctx, sx + 0.15, 0.1, sz + 0.15, sw - 0.3, 0.1, sd - 0.35,
        '#292524', '#1c1917', '#44403c', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      for (let c = 0; c < 3; c++) {
        drawIsoCylinder(
          ctx, sx + 0.35 + c * 0.25, 0.12, sz + sd - 0.22, 0.035, 0.08,
          c === 0 ? '#1d4ed8' : c === 1 ? '#b91c1c' : '#15803d',
          '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal
        );
      }

      // Glass door front with metal frame
      const doorZ = sz + sd + 0.02;
      const gBot = getScreenCoords(sx + 0.05, 0.14, doorZ, zoomVal, panXVal, panYVal, width, height);
      const gTop = getScreenCoords(sx + 0.05, 0.08 + sh - 0.08, doorZ, zoomVal, panXVal, panYVal, width, height);
      const gRTop = getScreenCoords(sx + sw - 0.05, 0.08 + sh - 0.08, doorZ, zoomVal, panXVal, panYVal, width, height);
      const gRBot = getScreenCoords(sx + sw - 0.05, 0.14, doorZ, zoomVal, panXVal, panYVal, width, height);

      // Door frame
      drawIsoBox(
        ctx, sx + 0.02, 0.12, doorZ - 0.02, sw - 0.04, sh - 0.12, 0.04,
        '#334155', '#1e293b', '#64748b', 'rgba(148,163,184,0.3)',
        width, height, zoomVal, panXVal, panYVal
      );

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(gBot.x, gBot.y);
      ctx.lineTo(gTop.x, gTop.y);
      ctx.lineTo(gRTop.x, gRTop.y);
      ctx.lineTo(gRBot.x, gRBot.y);
      ctx.closePath();
      // Tinted glass
      const glassGrad = ctx.createLinearGradient(gTop.x, gTop.y, gRBot.x, gRBot.y);
      glassGrad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
      glassGrad.addColorStop(0.45, 'rgba(15, 23, 42, 0.18)');
      glassGrad.addColorStop(1, 'rgba(59, 130, 246, 0.12)');
      ctx.fillStyle = glassGrad;
      ctx.fill();
      // Specular streak
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(gTop.x + (gRTop.x - gTop.x) * 0.15, gTop.y);
      ctx.lineTo(gTop.x + (gRTop.x - gTop.x) * 0.28, gTop.y);
      ctx.lineTo(gBot.x + (gRBot.x - gBot.x) * 0.12, gBot.y);
      ctx.lineTo(gBot.x + (gRBot.x - gBot.x) * 0.02, gBot.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = Math.max(1, 1.4 * zoomVal);
      ctx.stroke();
      ctx.restore();

      // Door handle
      drawIsoBox(
        ctx, sx + sw - 0.22, 1.05, doorZ + 0.02, 0.06, 0.35, 0.05,
        '#94a3b8', '#64748b', '#e2e8f0', undefined,
        width, height, zoomVal, panXVal, panYVal
      );

      // Status LED strip on door frame (blinks)
      const stripPulse = 0.55 + 0.45 * Math.sin(tNow * 0.005);
      ctx.save();
      const stripL = getScreenCoords(sx + 0.08, 0.2, doorZ + 0.03, zoomVal, panXVal, panYVal, width, height);
      const stripR = getScreenCoords(sx + 0.08, 0.08 + sh - 0.15, doorZ + 0.03, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = `rgba(34, 197, 94, ${0.35 + stripPulse * 0.5})`;
      ctx.lineWidth = Math.max(1.5, 2.2 * zoomVal);
      ctx.shadowColor = '#22c55e';
      ctx.shadowBlur = 6 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(stripL.x, stripL.y);
      ctx.lineTo(stripR.x, stripR.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();

      // Floor ambient glow from rack LEDs
      const glowScr = getScreenCoords(sx + sw * 0.5, 0.05, sz + sd + 0.15, zoomVal, panXVal, panYVal, width, height);
      const floorGlow = ctx.createRadialGradient(glowScr.x, glowScr.y, 2, glowScr.x, glowScr.y, 28 * zoomVal);
      floorGlow.addColorStop(0, 'rgba(34, 197, 94, 0.22)');
      floorGlow.addColorStop(0.5, 'rgba(59, 130, 246, 0.08)');
      floorGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = floorGlow;
      ctx.beginPath();
      ctx.ellipse(glowScr.x, glowScr.y + 4 * zoomVal, 22 * zoomVal, 10 * zoomVal, 0, 0, Math.PI * 2);
      ctx.fill();

      // Small wall label plaque
      drawIsoBox(
        ctx, sx + 0.25, 2.28, sz + sd + 0.04, 0.7, 0.12, 0.03,
        '#0f172a', '#020617', '#1e293b', undefined,
        width, height, zoomVal, panXVal, panYVal
      );
      const labelScr = getScreenCoords(sx + 0.6, 2.34, sz + sd + 0.06, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 ${Math.max(6, 7 * zoomVal)}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RACK-A01', labelScr.x, labelScr.y);
    }

    // 2. Synergy Suite Table & Hologram
    // Draw the 3 North-West conference chairs first (proper back-to-front depth layering)
    const nwChairs = [
      { x: 5.8, z: -8.4 },
      { x: 7.0, z: -8.4 },
      { x: 8.2, z: -8.4 }
    ];
    nwChairs.forEach(c => {
      drawConferenceChair(c.x, c.z, 'north');
    });

    // 2A. Polished Chrome Dual Pedestal Legs
    drawIsoCylinder(ctx, 5.8, 0, -7.0, 0.22, 0.70, '#94a3b8', '#475569', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 8.2, 0, -7.0, 0.22, 0.70, '#94a3b8', '#475569', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);

    // 2B. Luxury Oval Wood (Walnut) Tabletop (Capsule built from a central rectangular slab and two semi-cylindrical ends)
    drawIsoBox(ctx, 5.2, 0.70, -8.1, 3.6, 0.08, 2.2, '#7c2d12', '#451a03', '#310d02', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 5.2, 0.70, -7.0, 1.1, 0.08, '#7c2d12', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 8.8, 0.70, -7.0, 1.1, 0.08, '#7c2d12', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);

    // 2C. Embedded Tech Controller Glass Inlay (Central control hub)
    drawIsoBox(ctx, 5.8, 0.78, -7.5, 2.4, 0.012, 1.0, '#090d16', '#1e293b', '#111827', undefined, width, height, zoomVal, panXVal, panYVal);
    
    // Glowing touch-buttons and micro circuitry lines on touch glass
    const touch1 = getScreenCoords(6.1, 0.792, -7.1, zoomVal, panXVal, panYVal, width, height);
    const touch2 = getScreenCoords(7.9, 0.792, -6.9, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath(); ctx.arc(touch1.x, touch1.y, 2 * zoomVal, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(touch2.x, touch2.y, 2 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // 2D. Futuristic Hologram Projector core base (At the exact table center)
    drawIsoCylinder(ctx, 7.0, 0.78, -7.0, 0.35, 0.04, '#cbd5e1', '#475569', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 7.0, 0.82, -7.0, 0.22, 0.03, '#1e293b', '#020617', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 7.0, 0.85, -7.0, 0.12, 0.015, '#22d3ee', '#06b6d4', undefined, width, height, zoomVal, panXVal, panYVal);

    // 2E. Active Floating Hologram Globe and Telemetry UI (Pulsing dynamically based on the current sprint phase)
    const hScr = getScreenCoords(7.0, 0.865, -7.0, zoomVal, panXVal, panYVal, width, height);
    const pScale = 32 * zoomVal / 32;
    const sprintColor = currentSprint === 'focus' ? '#3b82f6' : (currentSprint === 'meeting' ? '#a78bfa' : (currentSprint === 'coffee' ? '#f472b6' : '#10b981'));
    const sprintGlow = currentSprint === 'focus' ? 'rgba(59, 130, 246, 0.25)' : (currentSprint === 'meeting' ? 'rgba(167, 139, 250, 0.25)' : (currentSprint === 'coffee' ? 'rgba(244, 114, 182, 0.25)' : 'rgba(16, 185, 129, 0.25)'));

    // Projector light cone
    const coneH = 48 * pScale;
    const coneGrad = ctx.createLinearGradient(hScr.x, hScr.y, hScr.x, hScr.y - coneH);
    coneGrad.addColorStop(0, sprintGlow);
    coneGrad.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(hScr.x - 26 * pScale, hScr.y - 8 * pScale);
    ctx.lineTo(hScr.x, hScr.y - coneH);
    ctx.lineTo(hScr.x + 26 * pScale, hScr.y - 8 * pScale);
    ctx.closePath();
    ctx.fill();

    // Floating data system core at y: 1.5
    const fScr = getScreenCoords(7.0, 1.5, -7.0, zoomVal, panXVal, panYVal, width, height);
    const glowTimer = Date.now() * 0.003;
    const glowPulse = Math.sin(glowTimer) * 3 * pScale;

    const radGrad = ctx.createRadialGradient(fScr.x, fScr.y, 1 * pScale, fScr.x, fScr.y, (14 * pScale) + glowPulse);
    radGrad.addColorStop(0, '#ffffff');
    radGrad.addColorStop(0.2, sprintColor);
    radGrad.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(fScr.x, fScr.y, (14 * pScale) + glowPulse, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting planetary track rings
    const ringAngle1 = Date.now() * 0.0008;
    ctx.strokeStyle = sprintColor;
    ctx.lineWidth = 1 * pScale;
    ctx.beginPath();
    ctx.ellipse(fScr.x, fScr.y, 26 * pScale, 9 * pScale, 0.3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(fScr.x, fScr.y, 18 * pScale, 6 * pScale, -0.2, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting data nodes
    const nodeX1 = fScr.x + Math.cos(ringAngle1) * 26 * pScale;
    const nodeY1 = fScr.y + Math.sin(ringAngle1) * 9 * pScale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nodeX1, nodeY1, 2.5 * pScale, 0, Math.PI * 2);
    ctx.fill();

    const nodeX2 = fScr.x + Math.sin(ringAngle1 * 1.5) * 18 * pScale;
    const nodeY2 = fScr.y + Math.cos(ringAngle1 * 1.5) * 6 * pScale;
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(nodeX2, nodeY2, 2.0 * pScale, 0, Math.PI * 2);
    ctx.fill();

    // Cybernetic metadata overlay
    ctx.fillStyle = sprintColor;
    ctx.font = `600 ${6.5 * zoomVal}px monospace`;
    ctx.fillText("CORE SYNERGY ACTIVE", fScr.x + 18 * pScale, fScr.y - 10 * pScale);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `400 ${5.5 * zoomVal}px monospace`;
    ctx.fillText("DATA LINK: 100.0%", fScr.x + 18 * pScale, fScr.y + 12 * pScale);

    // Draw the 3 South-East conference chairs last (overlaying the table properly)
    const seChairs = [
      { x: 5.8, z: -5.6 },
      { x: 7.0, z: -5.6 },
      { x: 8.2, z: -5.6 }
    ];
    seChairs.forEach(c => {
      drawConferenceChair(c.x, c.z, 'south');
    });

    // Boardroom presentation wall display — bezel + live clinic feed
    drawMeetingWallDisplay(ctx, width, height, zoomVal, panXVal, panYVal);

    // 3. Cosmic Lounge sofa, coffee table, and ALL NEW amenities
    const loungeCenter = { x: -7.5, z: 7.5 };
    
    // Elegant geometric textured rug (patterned)
    drawIsoPolygon(ctx, [
      { x: loungeCenter.x - 2.8, y: 0.005, z: loungeCenter.z - 2.8 },
      { x: loungeCenter.x + 2.8, y: 0.005, z: loungeCenter.z - 2.8 },
      { x: loungeCenter.x + 2.8, y: 0.005, z: loungeCenter.z + 2.8 },
      { x: loungeCenter.x - 2.8, y: 0.005, z: loungeCenter.z + 2.8 }
    ], 'rgba(15, 23, 42, 0.3)', 'rgba(236, 72, 153, 0.15)', 1.5, width, height, zoomVal, panXVal, panYVal);

    // Sofa 1 (West/Left, x = -9.5, z = 5.5)
    // Wood base plinth
    drawIsoBox(ctx, -9.5, 0, 5.5, 1.4, 0.06, 1.4, '#1e293b', '#0f172a', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Base seat cushion
    drawIsoBox(ctx, -9.5, 0.06, 5.5, 1.3, 0.3, 1.3, '#ec4899', '#db2777', '#be185d', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    // Backrest along NW wall
    drawIsoBox(ctx, -9.5, 0.36, 5.5, 1.3, 0.35, 0.25, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Left armrest
    drawIsoBox(ctx, -9.5, 0.36, 5.75, 0.25, 0.25, 1.05, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Accent throw pillow (glowing orange)
    drawIsoBox(ctx, -9.2, 0.36, 5.6, 0.25, 0.25, 0.1, '#f97316', '#ea580c', '#c2410c', undefined, width, height, zoomVal, panXVal, panYVal);

    // Sofa 2 (East/Right, x = -5.5, z = 5.5)
    // Wood base plinth
    drawIsoBox(ctx, -5.5, 0, 5.5, 1.4, 0.06, 1.4, '#1e293b', '#0f172a', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Base seat cushion
    drawIsoBox(ctx, -5.5, 0.06, 5.5, 1.3, 0.3, 1.3, '#ec4899', '#db2777', '#be185d', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    // Backrest along NW wall
    drawIsoBox(ctx, -5.5, 0.36, 5.5, 1.3, 0.35, 0.25, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Right armrest
    drawIsoBox(ctx, -4.45, 0.36, 5.75, 0.25, 0.25, 1.05, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Accent throw pillow (cyan)
    drawIsoBox(ctx, -4.9, 0.36, 5.6, 0.25, 0.25, 0.1, '#06b6d4', '#0891b2', '#0e7490', undefined, width, height, zoomVal, panXVal, panYVal);

    // Sofa 3 (South/Front, x = -9.5, z = 9.5)
    // Wood base plinth
    drawIsoBox(ctx, -9.5, 0, 9.5, 1.4, 0.06, 1.4, '#1e293b', '#0f172a', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Base seat cushion
    drawIsoBox(ctx, -9.5, 0.06, 9.5, 1.3, 0.3, 1.3, '#ec4899', '#db2777', '#be185d', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    // SW backrest along SW perimeter
    drawIsoBox(ctx, -9.5, 0.36, 10.55, 1.3, 0.35, 0.25, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Left armrest
    drawIsoBox(ctx, -9.5, 0.36, 9.5, 0.25, 0.25, 1.05, '#be185d', '#9d174d', '#9d174d', undefined, width, height, zoomVal, panXVal, panYVal);
    // Accent throw pillow (purple)
    drawIsoBox(ctx, -9.2, 0.36, 10.4, 0.25, 0.25, 0.1, '#a855f7', '#9333ea', '#7e22ce', undefined, width, height, zoomVal, panXVal, panYVal);

    // Luxury Double-Tier Coffee Table (Glass + Walnut + Gold)
    // Bottom wood shelf (walnut)
    drawIsoCylinder(ctx, loungeCenter.x, 0.02, loungeCenter.z, 0.68, 0.04, '#7c2d12', '#451a03', 'rgba(0,0,0,0.12)', width, height, zoomVal, panXVal, panYVal);
    // Gold supporting legs (3 pillars)
    drawIsoCylinder(ctx, loungeCenter.x - 0.4, 0.06, loungeCenter.z - 0.4, 0.025, 0.34, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, loungeCenter.x + 0.4, 0.06, loungeCenter.z - 0.4, 0.025, 0.34, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, loungeCenter.x, 0.06, loungeCenter.z + 0.5, 0.025, 0.34, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    // Cyan tinted polished glass top
    drawIsoCylinder(ctx, loungeCenter.x, 0.40, loungeCenter.z, 0.72, 0.03, 'rgba(103, 232, 249, 0.35)', 'rgba(6, 182, 212, 0.6)', 'rgba(0,0,0,0.08)', width, height, zoomVal, panXVal, panYVal);

    // Diagonal polished reflection line across glass table top
    const tableScr = getScreenCoords(loungeCenter.x, 0.43, loungeCenter.z, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.8 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(tableScr.x - 18 * zoomVal, tableScr.y - 6 * zoomVal);
    ctx.lineTo(tableScr.x + 18 * zoomVal, tableScr.y + 6 * zoomVal);
    ctx.stroke();

    // Centerpiece ceramic white vase
    drawIsoCylinder(ctx, loungeCenter.x, 0.43, loungeCenter.z, 0.07, 0.11, '#f8fafc', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);
    // Succulent green leaves
    const vaseTopScr = getScreenCoords(loungeCenter.x, 0.54, loungeCenter.z, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(vaseTopScr.x - 2 * zoomVal, vaseTopScr.y - 3 * zoomVal, 2.2 * zoomVal, 0, Math.PI * 2);
    ctx.arc(vaseTopScr.x + 3 * zoomVal, vaseTopScr.y - 2 * zoomVal, 2.0 * zoomVal, 0, Math.PI * 2);
    ctx.arc(vaseTopScr.x - 2 * zoomVal, vaseTopScr.y + 1 * zoomVal, 1.8 * zoomVal, 0, Math.PI * 2);
    ctx.fill();

    // Mini open catalog/magazine lying on glass
    drawIsoBox(ctx, loungeCenter.x + 0.3, 0.43, loungeCenter.z + 0.1, 0.16, 0.01, 0.20, '#f1f5f9', '#cbd5e1', '#e2e8f0', undefined, width, height, zoomVal, panXVal, panYVal);

    // Espresso bar cabinet at (-11.0, 3.0) with detailed walnut slats
    drawIsoBox(ctx, -11.0, 0, 3.0, 1.6, 0.85, 1.4, '#1e293b', '#0f172a', '#0f172a', '#f472b6', width, height, zoomVal, panXVal, panYVal);
    // Draw horizontal slatted gold panel trim across cabinet's SW face
    for (let hy = 0.15; hy < 0.8; hy += 0.15) {
      const pS = getScreenCoords(-9.4, hy, 3.05, zoomVal, panXVal, panYVal, width, height);
      const pE = getScreenCoords(-9.4, hy, 4.35, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.40)'; // Rose-gold trim
      ctx.lineWidth = 1.2 * zoomVal;
      ctx.beginPath(); ctx.moveTo(pS.x, pS.y); ctx.lineTo(pE.x, pE.y); ctx.stroke();
    }

    // High-Fidelity Professional Espresso Machine
    // Main polished steel body
    drawIsoBox(ctx, -10.6, 0.85, 3.3, 0.55, 0.42, 0.52, '#f8fafc', '#94a3b8', '#cbd5e1', 'rgba(6, 182, 212, 0.35)', width, height, zoomVal, panXVal, panYVal);
    // Polished gold cup warming rail on top
    drawIsoBox(ctx, -10.6, 1.27, 3.3, 0.55, 0.02, 0.52, '#ca8a04', '#ca8a04', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    // Twin chrome portafilters extending forward
    drawIsoCylinder(ctx, -10.05, 0.98, 3.46, 0.02, 0.12, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, -10.05, 0.98, 3.66, 0.02, 0.12, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);

    // Glowing digital LED status display
    drawIsoBox(ctx, -10.04, 1.12, 3.52, 0.01, 0.08, 0.18, '#0f172a', '#1e293b', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    const dispScr = getScreenCoords(-10.03, 1.16, 3.61, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#22d3ee'; // cyan neon text
    ctx.font = `bold ${4.5 * zoomVal}px monospace`;
    ctx.fillText("95°C OK", dispScr.x, dispScr.y);

    // Two active coffee cups
    drawIsoCylinder(ctx, -10.15, 0.85, 3.46, 0.05, 0.08, '#06b6d4', '#0891b2', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, -10.15, 0.85, 3.66, 0.05, 0.08, '#06b6d4', '#0891b2', undefined, width, height, zoomVal, panXVal, panYVal);

    // Professional Coffee Bean Grinder next to espresso machine
    // Grinder Base
    drawIsoBox(ctx, -10.7, 0.85, 4.0, 0.35, 0.28, 0.35, '#0f172a', '#1e293b', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    // Amber transparent bean hopper filled with coffee beans
    drawIsoCylinder(ctx, -10.7, 1.13, 4.0, 0.11, 0.24, 'rgba(180, 83, 9, 0.7)', 'rgba(120, 53, 15, 0.9)', undefined, width, height, zoomVal, panXVal, panYVal);
    // Chrome top lid
    drawIsoCylinder(ctx, -10.7, 1.37, 4.0, 0.12, 0.03, '#cbd5e1', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);

    // ☕ NEW: Cozy Coffee Drinking Bar Counter (喝咖啡的高脚吧台)
    // Base counter wall with fluted wood texture
    drawIsoBox(ctx, -4.0, 0, 2.5, 1.8, 1.0, 0.5, '#7c2d12', '#451a03', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    // White marble bar surface
    drawIsoBox(ctx, -4.1, 1.0, 2.4, 2.0, 0.08, 0.7, '#f8fafc', '#e2e8f0', '#cbd5e1', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
    
    // Two luxurious high-back designer stools
    const stoolSpots = [{ x: -3.6, z: 3.3 }, { x: -2.6, z: 3.3 }];
    stoolSpots.forEach(s => {
      // Brass foot disc base
      drawIsoCylinder(ctx, s.x, 0, s.z, 0.22, 0.02, '#eab308', '#a16207', undefined, width, height, zoomVal, panXVal, panYVal);
      // Gold columns
      drawIsoCylinder(ctx, s.x, 0.02, s.z, 0.03, 0.63, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
      // Upholstered soft black leather seat
      drawIsoCylinder(ctx, s.x, 0.65, s.z, 0.25, 0.08, '#1e293b', '#0f172a', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
      // Gold backrest ring structure around seat
      const stoolBackScr = getScreenCoords(s.x, 0.73, s.z, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.2 * zoomVal;
      ctx.beginPath();
      ctx.arc(stoolBackScr.x, stoolBackScr.y - 2 * zoomVal, 9 * zoomVal, Math.PI, 0);
      ctx.stroke();
    });

    // Elegant retro table lamp on the counter casting warm downward glow
    drawIsoCylinder(ctx, -4.6, 1.08, 2.7, 0.05, 0.02, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, -4.6, 1.10, 2.7, 0.015, 0.26, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, -4.5, 1.32, 2.7, 0.08, 0.06, '#0f5257', '#0b3c40', undefined, width, height, zoomVal, panXVal, panYVal);
    // Yellow light cone on the counter top
    const lampScr = getScreenCoords(-4.5, 1.32, 2.7, zoomVal, panXVal, panYVal, width, height);
    const counterGlow = ctx.createRadialGradient(lampScr.x, lampScr.y + 4 * zoomVal, 1 * zoomVal, lampScr.x, lampScr.y + 8 * zoomVal, 24 * zoomVal);
    counterGlow.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
    counterGlow.addColorStop(1, 'rgba(254, 240, 138, 0.0)');
    ctx.fillStyle = counterGlow;
    ctx.beginPath(); ctx.arc(lampScr.x, lampScr.y + 4 * zoomVal, 24 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Steaming cups on the bar counter
    const cupSpots = [{ x: -3.5, z: 2.7 }, { x: -2.5, z: 2.7 }];
    cupSpots.forEach(c => {
      drawIsoCylinder(ctx, c.x, 1.08, c.z, 0.08, 0.08, '#ffffff', '#e2e8f0', undefined, width, height, zoomVal, panXVal, panYVal);
      // Steam line
      const cupScr = getScreenCoords(c.x, 1.16, c.z, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.6)';
      ctx.lineWidth = 1 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(cupScr.x, cupScr.y);
      ctx.quadraticCurveTo(cupScr.x + 2 * zoomVal, cupScr.y - 4 * zoomVal, cupScr.x, cupScr.y - 8 * zoomVal);
      ctx.stroke();
    });

    // 🎱 NEW: Deluxe High-Fidelity Billiard Table (高质感美式落袋台球桌)
    // 0. Premium woven Persian Rug under the Billiard Table
    drawIsoPolygon(ctx, [
      { x: -5.6, y: 0.005, z: 9.5 },
      { x: -2.4, y: 0.005, z: 9.5 },
      { x: -2.4, y: 0.005, z: 12.3 },
      { x: -5.6, y: 0.005, z: 12.3 }
    ], '#991b1b', '#facc15', 1.5 * zoomVal, width, height, zoomVal, panXVal, panYVal);
    
    // Fringe details on Rug ends
    for (let rx = -5.5; rx <= -2.5; rx += 0.15) {
      const frS1 = getScreenCoords(rx, 0.01, 9.5, zoomVal, panXVal, panYVal, width, height);
      const frE1 = getScreenCoords(rx, 0.01, 9.42, zoomVal, panXVal, panYVal, width, height);
      const frS2 = getScreenCoords(rx, 0.01, 12.3, zoomVal, panXVal, panYVal, width, height);
      const frE2 = getScreenCoords(rx, 0.01, 12.38, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(frS1.x, frS1.y); ctx.lineTo(frE1.x, frE1.y);
      ctx.moveTo(frS2.x, frS2.y); ctx.lineTo(frE2.x, frE2.y);
      ctx.stroke();
    }
    
    // Rich border pattern on the Rug
    drawIsoPolygon(ctx, [
      { x: -5.3, y: 0.008, z: 9.8 },
      { x: -2.7, y: 0.008, z: 9.8 },
      { x: -2.7, y: 0.008, z: 12.0 },
      { x: -5.3, y: 0.008, z: 12.0 }
    ], 'transparent', '#ea580c', 1.2 * zoomVal, width, height, zoomVal, panXVal, panYVal);

    // 0.5 Luxury Wooden Cue Stand Rack next to the Billiard Table on the floor
    // Base saucer of cue stand
    drawIsoCylinder(ctx, -2.4, 0, 9.8, 0.18, 0.04, '#3e2723', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
    // Gold supporting central shaft
    drawIsoCylinder(ctx, -2.4, 0.04, 9.8, 0.02, 0.72, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    // Upper circular gold cue support holder plate
    drawIsoCylinder(ctx, -2.4, 0.76, 9.8, 0.16, 0.03, '#3e2723', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
    // Two vertical pool cues resting in the stand
    const cueStandSpots = [
      { sx: -2.45, sz: 9.72, h: 0.90 },
      { sx: -2.35, sz: 9.88, h: 0.90 }
    ];
    cueStandSpots.forEach(s => {
      // Wood cue body
      drawIsoCylinder(ctx, s.sx, 0.04, s.sz, 0.015, s.h, '#fed7aa', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);
      // Dark grip handle
      drawIsoCylinder(ctx, s.sx, 0.04, s.sz, 0.018, 0.28, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
      // Chalked tip on top
      drawIsoCylinder(ctx, s.sx, 0.04 + s.h, s.sz, 0.012, 0.02, '#0284c7', '#0369a1', undefined, width, height, zoomVal, panXVal, panYVal);
    });

    // 1. Premium Carved Mahogany Wood Legs with polished gold base rings
    const legSpots = [
      { x: -4.95, z: 10.15 },
      { x: -3.05, z: 10.15 },
      { x: -4.95, z: 11.65 },
      { x: -3.05, z: 11.65 }
    ];
    legSpots.forEach(leg => {
      // Brass foot base
      drawIsoCylinder(ctx, leg.x, 0, leg.z, 0.11, 0.08, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
      // Main wooden carved pillar
      drawIsoCylinder(ctx, leg.x, 0.08, leg.z, 0.08, 0.62, '#3e2723', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
      // Gold neck accent ring
      drawIsoCylinder(ctx, leg.x, 0.68, leg.z, 0.095, 0.02, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);
    });

    // 2. Thick Mahogany Table Cabinet Base (Apron)
    drawIsoBox(ctx, -5.2, 0.70, 9.8, 2.4, 0.16, 2.0, '#3e2723', '#271714', '#1c0f0e', 'rgba(0,0,0,0.22)', width, height, zoomVal, panXVal, panYVal);

    // 3. Luxurious Emerald Green Felt Playing Bed (recessed slightly)
    drawIsoBox(ctx, -5.08, 0.86, 9.92, 2.16, 0.02, 1.76, '#047857', '#065f46', '#064e3b', undefined, width, height, zoomVal, panXVal, panYVal);

    // 4. Solid Wood Rails & Perimeter Cushions (around the playing bed)
    // Rail NW (top-left along X)
    drawIsoBox(ctx, -5.2, 0.88, 9.8, 2.4, 0.05, 0.12, '#451a03', '#271714', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
    // Rail SE (bottom-right along X)
    drawIsoBox(ctx, -5.2, 0.88, 11.68, 2.4, 0.05, 0.12, '#451a03', '#271714', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
    // Rail NE (top-right along Z)
    drawIsoBox(ctx, -5.2, 0.88, 9.92, 0.12, 0.05, 1.76, '#451a03', '#271714', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);
    // Rail SW (bottom-left along Z)
    drawIsoBox(ctx, -2.92, 0.88, 9.92, 0.12, 0.05, 1.76, '#451a03', '#271714', '#1c0f0e', undefined, width, height, zoomVal, panXVal, panYVal);

    // 5. Classic Leather Pockets with Brass Trim Rings (6 pockets)
    const pockets = [
      { x: -5.02, z: 9.98 },
      { x: -5.02, z: 11.62 },
      { x: -2.98, z: 9.98 },
      { x: -2.98, z: 11.62 },
      { x: -4.0, z: 9.94 },
      { x: -4.0, z: 11.66 }
    ];
    pockets.forEach(p => {
      const pScr = getScreenCoords(p.x, 0.88, p.z, zoomVal, panXVal, panYVal, width, height);
      // Outer brass/gold rim ring
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.arc(pScr.x, pScr.y, 5 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
      // Inner deep leather hole
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(pScr.x, pScr.y, 3 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // 6. Mother of Pearl Rail Inlay Diamonds (Sights)
    const railDiamonds = [
      { x: -4.6, z: 9.86 }, { x: -4.0, z: 9.86 }, { x: -3.4, z: 9.86 },
      { x: -4.6, z: 11.74 }, { x: -4.0, z: 11.74 }, { x: -3.4, z: 11.74 },
      { x: -5.14, z: 10.36 }, { x: -5.14, z: 10.8 }, { x: -5.14, z: 11.24 },
      { x: -2.86, z: 10.36 }, { x: -2.86, z: 10.8 }, { x: -2.86, z: 11.24 }
    ];
    railDiamonds.forEach(d => {
      const dScr = getScreenCoords(d.x, 0.93, d.z, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(dScr.x, dScr.y, 1.2 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // 7. Full 15-Ball Triangle Rack (Wooden rack + individual colored balls)
    // Wood triangle frame
    const apexScr = getScreenCoords(-4.42, 0.88, 10.8, zoomVal, panXVal, panYVal, width, height);
    const leftScr = getScreenCoords(-4.84, 0.88, 10.51, zoomVal, panXVal, panYVal, width, height);
    const rightScr = getScreenCoords(-4.84, 0.88, 11.09, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#5c3a21'; // Solid walnut rack frame
    ctx.lineWidth = 1.8 * zoomVal;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(apexScr.x, apexScr.y);
    ctx.lineTo(leftScr.x, leftScr.y);
    ctx.lineTo(rightScr.x, rightScr.y);
    ctx.closePath();
    ctx.stroke();

    // Individual colored billiard balls inside the wooden rack
    const rackBalls = [
      // Row 1 (Apex)
      { x: -4.48, z: 10.8, col: '#facc15' }, // 1-Ball (Yellow)
      // Row 2
      { x: -4.55, z: 10.74, col: '#2563eb' }, // 2-Ball (Blue)
      { x: -4.55, z: 10.86, col: '#dc2626' }, // 3-Ball (Red)
      // Row 3
      { x: -4.62, z: 10.68, col: '#7c3aed' }, // 4-Ball (Purple)
      { x: -4.62, z: 10.80, col: '#1e293b' }, // 8-Ball (Black)
      { x: -4.62, z: 10.92, col: '#f97316' }, // 6-Ball (Orange)
      // Row 4
      { x: -4.69, z: 10.62, col: '#16a34a' }, // 7-Ball (Green)
      { x: -4.69, z: 10.74, col: '#991b1b' }, // 15-Ball (Maroon Stripe)
      { x: -4.69, z: 10.86, col: '#1e3a8a' }, // 10-Ball (Blue Stripe)
      { x: -4.69, z: 10.98, col: '#fbbf24' }, // 9-Ball (Yellow Stripe)
      // Row 5
      { x: -4.76, z: 10.56, col: '#dc2626' }, // Red
      { x: -4.76, z: 10.68, col: '#2563eb' }, // Blue
      { x: -4.76, z: 10.80, col: '#f97316' }, // Orange
      { x: -4.76, z: 10.92, col: '#7c3aed' }, // Purple
      { x: -4.76, z: 11.04, col: '#16a34a' }  // Green
    ];
    rackBalls.forEach(b => {
      const bScr = getScreenCoords(b.x, 0.88, b.z, zoomVal, panXVal, panYVal, width, height);
      // Realistic sphere with a tiny white reflection glint
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.arc(bScr.x, bScr.y, 2.5 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 0.5 * zoomVal;
      ctx.stroke();

      // Mini high-contrast glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(bScr.x - 0.8 * zoomVal, bScr.y - 0.8 * zoomVal, 0.7 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // Scattered active game balls on the felt
    const scatteredBalls = [
      { x: -3.5, z: 10.4, col: '#ffffff', isCue: true }, // White Cue Ball
      { x: -3.8, z: 11.2, col: '#dc2626' }, // Solid Red Ball
      { x: -3.2, z: 11.0, col: '#2563eb' }, // Solid Blue Ball
      { x: -4.1, z: 11.4, col: '#ea580c' }  // Solid Orange Ball
    ];
    scatteredBalls.forEach(b => {
      const bScr = getScreenCoords(b.x, 0.88, b.z, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.arc(bScr.x, bScr.y, 2.6 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 0.5 * zoomVal;
      ctx.stroke();

      // Glow/glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(bScr.x - 0.8 * zoomVal, bScr.y - 0.8 * zoomVal, 0.7 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // 8. Tapered Wooden Pool Cue Stick pointing towards the Cue Ball
    const cueB = getScreenCoords(-2.8, 0.88, 10.1, zoomVal, panXVal, panYVal, width, height); // Cue Butt (handle)
    const cueT = getScreenCoords(-3.42, 0.88, 10.36, zoomVal, panXVal, panYVal, width, height); // Cue Tip
    
    // Natural Ash Wood Shaft
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 2 * zoomVal;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cueB.x, cueB.y); ctx.lineTo(cueT.x, cueT.y); ctx.stroke();

    // Dark-wrapped Grip Butt (bottom 35% of cue)
    const gripX = cueB.x + (cueT.x - cueB.x) * 0.35;
    const gripY = cueB.y + (cueT.y - cueB.y) * 0.35;
    ctx.strokeStyle = '#1e293b'; // Black linen grip wrap
    ctx.lineWidth = 2.4 * zoomVal;
    ctx.beginPath(); ctx.moveTo(cueB.x, cueB.y); ctx.lineTo(gripX, gripY); ctx.stroke();

    // Ivory ferrule & blue cue tip (chalked tip)
    const tipX = cueB.x + (cueT.x - cueB.x) * 0.95;
    const tipY = cueB.y + (cueT.y - cueB.y) * 0.95;
    ctx.strokeStyle = '#0284c7'; // Chalk blue tip
    ctx.lineWidth = 1.6 * zoomVal;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(cueT.x, cueT.y); ctx.stroke();
    ctx.lineCap = 'butt'; // reset

    // Second Cue Stick laid parallel along the side rail
    const cue2B = getScreenCoords(-3.0, 0.88, 11.55, zoomVal, panXVal, panYVal, width, height);
    const cue2T = getScreenCoords(-4.2, 0.88, 11.55, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 1.8 * zoomVal;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cue2B.x, cue2B.y); ctx.lineTo(cue2T.x, cue2T.y); ctx.stroke();

    const grip2X = cue2B.x + (cue2T.x - cue2B.x) * 0.32;
    const grip2Y = cue2B.y + (cue2T.y - cue2B.y) * 0.32;
    ctx.strokeStyle = '#7c2d12'; // Burgundy wood grip
    ctx.lineWidth = 2.2 * zoomVal;
    ctx.beginPath(); ctx.moveTo(cue2B.x, cue2B.y); ctx.lineTo(grip2X, grip2Y); ctx.stroke();
    ctx.lineCap = 'butt';

    // 9. Retro Glass & Brass Triple Pendant Billiard Lamps hanging overhead
    const lampXCoords = [-4.6, -4.0, -3.4];
    lampXCoords.forEach(lx => {
      const ceilingScr = getScreenCoords(lx, 2.3, 10.8, zoomVal, panXVal, panYVal, width, height);
      const shadeScr = getScreenCoords(lx, 1.65, 10.8, zoomVal, panXVal, panYVal, width, height);
      
      // Hanging black metal chain/cord
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2 * zoomVal;
      ctx.beginPath();
      ctx.moveTo(ceilingScr.x, ceilingScr.y);
      ctx.lineTo(shadeScr.x, shadeScr.y);
      ctx.stroke();

      // Deep green vintage dome shade
      drawIsoCylinder(ctx, lx, 1.55, 10.8, 0.15, 0.09, '#065f46', '#044e3b', undefined, width, height, zoomVal, panXVal, panYVal);
      // Polished brass cap fixture on top
      drawIsoCylinder(ctx, lx, 1.64, 10.8, 0.07, 0.03, '#eab308', '#ca8a04', undefined, width, height, zoomVal, panXVal, panYVal);

      // Warm yellow ambient glow cone projecting downwards to highlight table felt
      const feltFloorScr = getScreenCoords(lx, 0.88, 10.8, zoomVal, panXVal, panYVal, width, height);
      const lightGrad = ctx.createLinearGradient(shadeScr.x, shadeScr.y + 4 * zoomVal, feltFloorScr.x, feltFloorScr.y);
      lightGrad.addColorStop(0, 'rgba(254, 240, 138, 0.32)'); // Bright warm glow at source
      lightGrad.addColorStop(0.7, 'rgba(254, 240, 138, 0.12)');
      lightGrad.addColorStop(1, 'rgba(254, 240, 138, 0.0)'); // Fades out at table felt level
      
      ctx.fillStyle = lightGrad;
      ctx.beginPath();
      ctx.moveTo(shadeScr.x - 11 * zoomVal, shadeScr.y + 4 * zoomVal);
      ctx.lineTo(feltFloorScr.x - 36 * zoomVal, feltFloorScr.y);
      ctx.lineTo(feltFloorScr.x + 36 * zoomVal, feltFloorScr.y);
      ctx.lineTo(shadeScr.x + 11 * zoomVal, shadeScr.y + 4 * zoomVal);
      ctx.closePath();
      ctx.fill();
    });

    // 👾 NEW: Retro Geek Arcade Machine (娱乐街机)
    // 1. Cabinet base body with neon side decal graphics
    drawIsoBox(ctx, -11.5, 0, 11.5, 0.8, 1.1, 0.8, '#10172a', '#0f172a', '#020617', 'rgba(236, 72, 153, 0.2)', width, height, zoomVal, panXVal, panYVal);
    
    // Draw neon pink side decal stripes on cabinet side
    for (let sy = 0.2; sy < 1.0; sy += 0.25) {
      const pS = getScreenCoords(-11.51, sy, 11.52, zoomVal, panXVal, panYVal, width, height);
      const pE = getScreenCoords(-11.51, sy + 0.1, 12.28, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 1.8 * zoomVal;
      ctx.beginPath(); ctx.moveTo(pS.x, pS.y); ctx.lineTo(pE.x, pE.y); ctx.stroke();
    }

    // 2. Realistic Dual Metal Coin Doors with Glowing Orange Coin Slots
    drawIsoBox(ctx, -11.12, 0.32, 11.51, 0.24, 0.42, 0.02, '#334155', '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Left glowing coin insert slot
    drawIsoBox(ctx, -11.08, 0.62, 11.53, 0.04, 0.06, 0.01, '#ea580c', '#f97316', '#ea580c', 'rgba(249, 115, 22, 0.6)', width, height, zoomVal, panXVal, panYVal);
    // Right glowing coin insert slot
    drawIsoBox(ctx, -10.94, 0.62, 11.53, 0.04, 0.06, 0.01, '#ea580c', '#f97316', '#ea580c', 'rgba(249, 115, 22, 0.6)', width, height, zoomVal, panXVal, panYVal);

    // 3. Ergonomic Tilted Control Panel with arcade joysticks and action buttons
    drawIsoBox(ctx, -11.5, 1.1, 11.8, 0.8, 0.15, 0.4, '#1e1b4b', '#312e81', '#312e81', '#ec4899', width, height, zoomVal, panXVal, panYVal);
    
    // Joystick 1 (Red)
    const ctrlScr1 = getScreenCoords(-11.25, 1.25, 12.02, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2 * zoomVal;
    ctx.beginPath(); ctx.moveTo(ctrlScr1.x, ctrlScr1.y); ctx.lineTo(ctrlScr1.x, ctrlScr1.y - 6 * zoomVal); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(ctrlScr1.x, ctrlScr1.y - 7 * zoomVal, 2.5 * zoomVal, 0, Math.PI * 2); ctx.fill();
    
    // Joystick 2 (Blue)
    const ctrlScr2 = getScreenCoords(-11.05, 1.25, 12.02, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2 * zoomVal;
    ctx.beginPath(); ctx.moveTo(ctrlScr2.x, ctrlScr2.y); ctx.lineTo(ctrlScr2.x, ctrlScr2.y - 6 * zoomVal); ctx.stroke();
    ctx.fillStyle = '#3b82f6'; ctx.beginPath(); ctx.arc(ctrlScr2.x, ctrlScr2.y - 7 * zoomVal, 2.5 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Multi-colored action buttons arranged in authentic arcs on control panel
    const buttonSpots = [
      { x: -11.35, z: 12.08, col: '#f43f5e' }, // Red Button
      { x: -11.31, z: 12.04, col: '#10b981' }, // Green Button
      { x: -11.15, z: 12.08, col: '#3b82f6' }, // Blue Button
      { x: -11.11, z: 12.04, col: '#fbbf24' }  // Yellow Button
    ];
    buttonSpots.forEach(btn => {
      const btnScr = getScreenCoords(btn.x, 1.25, btn.z, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = btn.col;
      ctx.beginPath();
      ctx.arc(btnScr.x, btnScr.y, 1.4 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 0.5 * zoomVal;
      ctx.stroke();
    });

    // 4. Screen enclosure
    drawIsoBox(ctx, -11.5, 1.25, 11.5, 0.8, 0.8, 0.5, '#090d16', '#1e293b', '#0f172a', '#a78bfa', width, height, zoomVal, panXVal, panYVal);
    
    // Glowing retro game screen graphics with invader spaceship details
    drawIsoPolygon(ctx, [
      { x: -11.45, y: 1.35, z: 11.9 },
      { x: -11.45, y: 1.95, z: 11.9 },
      { x: -11.45, y: 1.95, z: 11.52 },
      { x: -11.45, y: 1.35, z: 11.52 }
    ], 'rgba(15, 23, 42, 0.98)', '#f43f5e', 1 * zoomVal, width, height, zoomVal, panXVal, panYVal);
    
    // Retro starry starfield & laser streams on screen
    for (let i = 0; i < 4; i++) {
      const sx = -11.43;
      const sy = 1.4 + i * 0.16;
      const sz = 11.6 + i * 0.08;
      const starScr = getScreenCoords(sx, sy, sz, zoomVal, panXVal, panYVal, width, height);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillRect(starScr.x, starScr.y, 1.2 * zoomVal, 1.2 * zoomVal);
    }
    
    // Drawing a laser line
    const laserS = getScreenCoords(-11.43, 1.45, 11.75, zoomVal, panXVal, panYVal, width, height);
    const laserE = getScreenCoords(-11.43, 1.85, 11.75, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1 * zoomVal;
    ctx.beginPath(); ctx.moveTo(laserS.x, laserS.y); ctx.lineTo(laserE.x, laserE.y); ctx.stroke();

    const invaderScr = getScreenCoords(-11.43, 1.65, 11.7, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `bold ${7 * zoomVal}px monospace`;
    ctx.fillText("👾 🚀", invaderScr.x, invaderScr.y);

    // Diagonal curved gloss glare across the CRT screen glass
    const scrTL = getScreenCoords(-11.44, 1.90, 11.88, zoomVal, panXVal, panYVal, width, height);
    const scrBR = getScreenCoords(-11.44, 1.40, 11.54, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 2.5 * zoomVal;
    ctx.beginPath(); ctx.moveTo(scrTL.x, scrTL.y); ctx.lineTo(scrBR.x, scrBR.y); ctx.stroke();

    // 5. High-fidelity Lit Marquee Header on top
    drawIsoBox(ctx, -11.5, 2.05, 11.5, 0.8, 0.16, 0.5, '#090d16', '#1e293b', '#0f172a', '#ec4899', width, height, zoomVal, panXVal, panYVal);
    const marqueeScr = getScreenCoords(-11.05, 2.13, 11.51, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#ec4899'; // Pink neon glow marquee text
    ctx.font = `bold ${6 * zoomVal}px "Courier New"`;
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 4 * zoomVal;
    ctx.fillText("NEO•CLASH", marqueeScr.x, marqueeScr.y);
    ctx.shadowBlur = 0; // reset shadow

    // 🚽 NEW: High-Tech Smart Restroom Pod (智能生态洗手间)
    const restroomOccupied = workersRef.current.some(w => isInRestroomArea(w.x, w.z));

    // 1. Solid Floor base with premium tile pattern and physical grout lines
    drawIsoPolygon(ctx, [
      { x: -13.0, y: 0, z: -2.5 },
      { x: -10.0, y: 0, z: -2.5 },
      { x: -10.0, y: 0, z: 0.5 },
      { x: -13.0, y: 0, z: 0.5 }
    ], 'rgba(15, 23, 42, 0.1)', 'rgba(148, 163, 184, 0.25)', 2, width, height, zoomVal, panXVal, panYVal);

    // Realistic physical tile modeling: 3D Slate floor slabs with gaps
    for (let tx = -13.0; tx < -10.0; tx += 0.6) {
      for (let tz = -2.5; tz < 0.5; tz += 0.6) {
        // Subtle offset for premium real layout
        drawIsoBox(ctx, tx + 0.02, 0, tz + 0.02, 0.56, 0.02, 0.56, '#334155', '#1e293b', '#111827', 'rgba(15, 23, 42, 0.3)', width, height, zoomVal, panXVal, panYVal);
      }
    }

    // 2. High-Tech Smart Bidet Toilet (智能壁挂坐便器)
    // Ceramic Bowl with sleek ergonomic profile
    drawIsoBox(ctx, -12.4, 0.02, -1.8, 0.48, 0.38, 0.52, '#f8fafc', '#cbd5e1', '#94a3b8', 'rgba(0,0,0,0.06)', width, height, zoomVal, panXVal, panYVal);
    // Ultra-thin high-tech smart seat & heated lid cover
    drawIsoBox(ctx, -12.42, 0.40, -1.82, 0.52, 0.05, 0.56, '#ffffff', '#e2e8f0', '#cbd5e1', 'rgba(6, 182, 212, 0.2)', width, height, zoomVal, panXVal, panYVal);
    
    // Dynamic interactive neon indicator rim inside bowl
    const toiletScr = getScreenCoords(-12.18, 0.45, -1.54, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = restroomOccupied ? 'rgba(239, 68, 68, 0.8)' : 'rgba(34, 211, 238, 0.8)';
    ctx.lineWidth = 1.5 * zoomVal;
    ctx.beginPath();
    ctx.ellipse(toiletScr.x, toiletScr.y, 7 * zoomVal, 3.5 * zoomVal, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Integrated smart wall-mounted flush console and chrome panel
    drawIsoBox(ctx, -12.4, 0.75, -2.1, 0.12, 0.35, 0.45, '#0f172a', '#1e293b', '#111827', undefined, width, height, zoomVal, panXVal, panYVal);
    // Glowing touch-less sensor plate (Dual buttons)
    const btnScr = getScreenCoords(-12.28, 0.92, -1.88, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath(); ctx.arc(btnScr.x - 3 * zoomVal, btnScr.y, 1.5 * zoomVal, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(btnScr.x + 3 * zoomVal, btnScr.y, 1.5 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Luxury Toilet Paper Roll & Dispenser hanging physically from Wall
    // Polished gold dispenser rack
    drawIsoBox(ctx, -12.7, 0.60, -1.15, 0.08, 0.08, 0.15, '#b45309', '#78350f', '#78350f', undefined, width, height, zoomVal, panXVal, panYVal);
    // Rolling paper white body
    drawIsoCylinder(ctx, -12.65, 0.60, -1.08, 0.05, 0.10, '#ffffff', '#e2e8f0', undefined, width, height, zoomVal, panXVal, panYVal);
    // Hanging sheet of paper
    drawIsoBox(ctx, -12.61, 0.40, -1.08, 0.01, 0.20, 0.10, '#f1f5f9', '#cbd5e1', '#f1f5f9', undefined, width, height, zoomVal, panXVal, panYVal);

    // 3. Floating Double Vanity Washbasin & Italian Marble Countertop
    // Sleek dark-wood vanity drawer base floating 15cm off the ground
    drawIsoBox(ctx, -10.8, 0.15, -1.0, 0.68, 0.50, 1.4, '#1e293b', '#0f172a', '#10141e', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    // Luxurious Polished Carrara Marble Slab Countertop (Thick 6cm)
    drawIsoBox(ctx, -10.9, 0.65, -1.1, 0.76, 0.06, 1.6, '#f8fafc', '#e2e8f0', '#cbd5e1', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
    
    // Polished Rose-Gold handles for drawers
    const handleScr1 = getScreenCoords(-10.12, 0.38, -0.65, zoomVal, panXVal, panYVal, width, height);
    const handleScr2 = getScreenCoords(-10.12, 0.38, -0.05, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2 * zoomVal;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handleScr1.x - 8 * zoomVal, handleScr1.y); ctx.lineTo(handleScr1.x + 8 * zoomVal, handleScr1.y);
    ctx.moveTo(handleScr2.x - 8 * zoomVal, handleScr2.y); ctx.lineTo(handleScr2.x + 8 * zoomVal, handleScr2.y);
    ctx.stroke();
    ctx.lineCap = 'butt'; // reset

    // Draw Two Undermount Ceramic Basin recesses
    // Basin 1 (Left)
    drawIsoBox(ctx, -10.7, 0.66, -0.85, 0.44, 0.05, 0.44, '#e2e8f0', '#cbd5e1', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);
    // Basin 2 (Right)
    drawIsoBox(ctx, -10.7, 0.66, -0.25, 0.44, 0.05, 0.44, '#e2e8f0', '#cbd5e1', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);

    // Designer Chrome Curved High-Rise Faucets & active water splash
    // Faucet 1
    drawIsoCylinder(ctx, -10.5, 0.71, -0.63, 0.025, 0.20, '#cbd5e1', '#64748b', undefined, width, height, zoomVal, panXVal, panYVal);
    // Water stream
    const waterScr1_start = getScreenCoords(-10.45, 0.91, -0.63, zoomVal, panXVal, panYVal, width, height);
    const waterScr1_end = getScreenCoords(-10.48, 0.72, -0.63, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
    ctx.lineWidth = 1.5 * zoomVal;
    ctx.beginPath(); ctx.moveTo(waterScr1_start.x, waterScr1_start.y); ctx.lineTo(waterScr1_end.x, waterScr1_end.y); ctx.stroke();
    // splash
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(waterScr1_end.x, waterScr1_end.y, 2 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Faucet 2
    drawIsoCylinder(ctx, -10.5, 0.71, -0.03, 0.025, 0.20, '#cbd5e1', '#64748b', undefined, width, height, zoomVal, panXVal, panYVal);
    // Water stream
    const waterScr2_start = getScreenCoords(-10.45, 0.91, -0.03, zoomVal, panXVal, panYVal, width, height);
    const waterScr2_end = getScreenCoords(-10.48, 0.72, -0.03, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
    ctx.lineWidth = 1.5 * zoomVal;
    ctx.beginPath(); ctx.moveTo(waterScr2_start.x, waterScr2_start.y); ctx.lineTo(waterScr2_end.x, waterScr2_end.y); ctx.stroke();
    // splash
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(waterScr2_end.x, waterScr2_end.y, 2 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Amber Glass Hand Soap Bottle
    drawIsoCylinder(ctx, -10.8, 0.71, -0.36, 0.035, 0.09, '#b45309', '#78350f', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, -10.8, 0.80, -0.36, 0.015, 0.03, '#cbd5e1', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);

    // Decorative Terracotta succulent plant
    drawIsoCylinder(ctx, -10.8, 0.71, 0.25, 0.05, 0.07, '#f97316', '#c2410c', undefined, width, height, zoomVal, panXVal, panYVal);
    // Succulent bright green leaves
    const plantScr = getScreenCoords(-10.8, 0.81, 0.25, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(plantScr.x - 3 * zoomVal, plantScr.y, 3.5 * zoomVal, 0, Math.PI * 2);
    ctx.arc(plantScr.x + 3 * zoomVal, plantScr.y, 3.5 * zoomVal, 0, Math.PI * 2);
    ctx.arc(plantScr.x, plantScr.y - 3 * zoomVal, 3.5 * zoomVal, 0, Math.PI * 2);
    ctx.fill();

    // 4. Backlit smart capsule LED mirror on NW wall
    // Ambient soft backlight glow behind mirror
    const backGlowScr = getScreenCoords(-10.88, 1.30, -0.3, zoomVal, panXVal, panYVal, width, height);
    const glowGrad = ctx.createRadialGradient(backGlowScr.x, backGlowScr.y, 5 * zoomVal, backGlowScr.x, backGlowScr.y, 45 * zoomVal);
    glowGrad.addColorStop(0, 'rgba(6, 182, 212, 0.35)');
    glowGrad.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath(); ctx.arc(backGlowScr.x, backGlowScr.y, 45 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Capsule mirror silver glass pane
    drawIsoBox(ctx, -10.89, 0.95, -1.0, 0.01, 0.65, 1.4, '#f1f5f9', '#cbd5e1', '#94a3b8', 'rgba(6, 182, 212, 0.45)', width, height, zoomVal, panXVal, panYVal);
    
    // High-gloss diagonal reflecting glare band
    const mirTL = getScreenCoords(-10.89, 1.60, -0.9, zoomVal, panXVal, panYVal, width, height);
    const mirBR = getScreenCoords(-10.89, 0.95, 0.3, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    ctx.moveTo(mirTL.x - 10 * zoomVal, mirTL.y);
    ctx.lineTo(mirTL.x + 10 * zoomVal, mirTL.y);
    ctx.lineTo(mirBR.x + 10 * zoomVal, mirBR.y);
    ctx.lineTo(mirBR.x - 10 * zoomVal, mirBR.y);
    ctx.closePath();
    ctx.fill();

    // Interactive glowing holographic touch UI displays (time and temp) on mirror corner
    const mirrorUIScr = getScreenCoords(-10.88, 1.48, -0.7, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#22d3ee';
    ctx.font = `bold ${5.5 * zoomVal}px monospace`;
    ctx.fillText("09:00 AM", mirrorUIScr.x, mirrorUIScr.y);
    ctx.fillStyle = '#10b981';
    ctx.fillText("24°C • 自洁中", mirrorUIScr.x, mirrorUIScr.y + 7 * zoomVal);
    
    // Microscopic touch button sensors on the glass
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(mirrorUIScr.x + 35 * zoomVal, mirrorUIScr.y + 3 * zoomVal, 1.8 * zoomVal, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.8)'; ctx.lineWidth = 0.5 * zoomVal; ctx.stroke();

    // 5. Deluxe wall-hung aromatic reed diffuser shelf
    drawIsoBox(ctx, -12.8, 1.05, -0.7, 0.15, 0.03, 0.4, '#7c2d12', '#451a03', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    // Diffuser Glass Jar (blue tint)
    drawIsoCylinder(ctx, -12.72, 1.08, -0.55, 0.03, 0.08, '#38bdf8', '#0284c7', undefined, width, height, zoomVal, panXVal, panYVal);
    // Thin fragrant wooden reeds projecting out of jar
    const reedBase = getScreenCoords(-12.72, 1.16, -0.55, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 0.8 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(reedBase.x, reedBase.y); ctx.lineTo(reedBase.x - 4 * zoomVal, reedBase.y - 14 * zoomVal);
    ctx.moveTo(reedBase.x, reedBase.y); ctx.lineTo(reedBase.x + 2 * zoomVal, reedBase.y - 16 * zoomVal);
    ctx.moveTo(reedBase.x, reedBase.y); ctx.lineTo(reedBase.x - 1 * zoomVal, reedBase.y - 18 * zoomVal);
    ctx.stroke();

    // 6. Stainless Steel Automatic Hand Dryer
    drawIsoBox(ctx, -11.5, 0.90, -2.4, 0.08, 0.28, 0.22, '#cbd5e1', '#94a3b8', '#475569', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
    // Eco blue downward LED sensor glow
    const dryerBase = getScreenCoords(-11.46, 0.88, -2.29, zoomVal, panXVal, panYVal, width, height);
    const dryerGlow = ctx.createLinearGradient(dryerBase.x, dryerBase.y, dryerBase.x, dryerBase.y + 8 * zoomVal);
    dryerGlow.addColorStop(0, 'rgba(59, 130, 246, 0.45)');
    dryerGlow.addColorStop(1, 'rgba(59, 130, 246, 0.0)');
    ctx.fillStyle = dryerGlow;
    ctx.beginPath();
    ctx.moveTo(dryerBase.x - 4 * zoomVal, dryerBase.y);
    ctx.lineTo(dryerBase.x + 4 * zoomVal, dryerBase.y);
    ctx.lineTo(dryerBase.x + 6 * zoomVal, dryerBase.y + 8 * zoomVal);
    ctx.lineTo(dryerBase.x - 6 * zoomVal, dryerBase.y + 8 * zoomVal);
    ctx.closePath();
    ctx.fill();

    // 7. Brushed Chrome Pedal Waste Bin on floor
    drawIsoCylinder(ctx, -11.2, 0.02, -1.6, 0.12, 0.32, '#cbd5e1', '#94a3b8', 'rgba(0,0,0,0.1)', width, height, zoomVal, panXVal, panYVal);
    // Black inner lid rim & chrome foot pedal
    drawIsoCylinder(ctx, -11.2, 0.34, -1.6, 0.11, 0.015, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, -11.1, 0.02, -1.5, 0.03, 0.02, 0.05, '#cbd5e1', '#64748b', '#64748b', undefined, width, height, zoomVal, panXVal, panYVal);

    // 7.2 [Plush Detail] Luxurious Soft-Pile Designer Bath Mat
    drawIsoBox(ctx, -11.5, 0.02, -0.7, 0.55, 0.015, 0.95, '#475569', '#334155', '#1e293b', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    // Draw micro woven ridges on the mat for hyper-realistic fiber texture
    for (let mz = -1.1; mz < -0.3; mz += 0.08) {
      const ridgeS = getScreenCoords(-11.75, 0.036, mz, zoomVal, panXVal, panYVal, width, height);
      const ridgeE = getScreenCoords(-11.25, 0.036, mz, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.2 * zoomVal;
      ctx.beginPath(); ctx.moveTo(ridgeS.x, ridgeS.y); ctx.lineTo(ridgeE.x, ridgeE.y); ctx.stroke();
    }

    // 7.4 [Wall Detail] Glowing Circular LED Exhaust Ventilation Fan
    // Backlit ring glow
    const fanWallScr = getScreenCoords(-12.98, 1.45, -2.0, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
    ctx.beginPath(); ctx.arc(fanWallScr.x, fanWallScr.y, 16 * zoomVal, 0, Math.PI * 2); ctx.fill();
    // Circular chassis
    drawIsoCylinder(ctx, -12.96, 1.45, -2.0, 0.03, 0.15, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Spinning fan blades visual
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(fanWallScr.x - 8 * zoomVal, fanWallScr.y - 4 * zoomVal); ctx.lineTo(fanWallScr.x + 8 * zoomVal, fanWallScr.y + 4 * zoomVal);
    ctx.moveTo(fanWallScr.x - 4 * zoomVal, fanWallScr.y + 8 * zoomVal); ctx.lineTo(fanWallScr.x + 4 * zoomVal, fanWallScr.y - 8 * zoomVal);
    ctx.stroke();

    // 7.6 [Metal Detail] Polished Towel Rail & Folded Charcoal-Grey Towel
    // Chrome rail brackets
    drawIsoBox(ctx, -12.3, 1.05, -2.48, 0.06, 0.04, 0.04, '#cbd5e1', '#94a3b8', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, -11.7, 1.05, -2.48, 0.06, 0.04, 0.04, '#cbd5e1', '#94a3b8', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);
    // Chrome rod
    drawIsoBox(ctx, -12.32, 1.06, -2.46, 0.64, 0.02, 0.02, '#e2e8f0', '#cbd5e1', '#94a3b8', undefined, width, height, zoomVal, panXVal, panYVal);
    // Folded charcoal towel draped over rod
    drawIsoBox(ctx, -12.18, 0.65, -2.45, 0.36, 0.40, 0.04, '#334155', '#1e293b', '#0f172a', 'rgba(0,0,0,0.12)', width, height, zoomVal, panXVal, panYVal);
    // Gold stripe design on the folded towel hem
    drawIsoBox(ctx, -12.18, 0.68, -2.43, 0.36, 0.02, 0.01, '#fbbf24', '#d97706', '#fbbf24', undefined, width, height, zoomVal, panXVal, panYVal);

    // 7.8 [Nature Detail] Hanging Copper Pot with Dynamic Ivy Vines
    // Hanging copper ring
    drawIsoBox(ctx, -12.92, 1.62, 0.32, 0.03, 0.08, 0.08, '#ea580c', '#c2410c', '#9a3412', undefined, width, height, zoomVal, panXVal, panYVal);
    // Small copper bowl pot
    drawIsoCylinder(ctx, -12.90, 1.50, 0.32, 0.06, 0.08, '#f97316', '#c2410c', undefined, width, height, zoomVal, panXVal, panYVal);
    // Draping green leafy vines trailing down the glass wall
    const ivyBaseScr = getScreenCoords(-12.90, 1.50, 0.32, zoomVal, panXVal, panYVal, width, height);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.4 * zoomVal;
    ctx.beginPath();
    ctx.moveTo(ivyBaseScr.x, ivyBaseScr.y);
    ctx.bezierCurveTo(ivyBaseScr.x - 12 * zoomVal, ivyBaseScr.y + 15 * zoomVal, ivyBaseScr.x + 8 * zoomVal, ivyBaseScr.y + 35 * zoomVal, ivyBaseScr.x - 2 * zoomVal, ivyBaseScr.y + 55 * zoomVal);
    ctx.stroke();
    // Draw individual green leafy dots along the ivy path
    ctx.fillStyle = '#22c55e';
    const leafOffsets = [
      { dx: -4, dy: 10 }, { dx: 2, dy: 18 }, { dx: -6, dy: 28 }, 
      { dx: 4, dy: 36 }, { dx: -3, dy: 46 }, { dx: 1, dy: 54 }
    ];
    leafOffsets.forEach(lo => {
      ctx.beginPath();
      ctx.arc(ivyBaseScr.x + lo.dx * zoomVal, ivyBaseScr.y + lo.dy * zoomVal, 2.5 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // 8. Pod Structure & Luxury Fluted-Glass Walls with Chrome hardware clips
    // High-contrast corner column supports
    drawIsoBox(ctx, -13.0, 0, -2.5, 0.1, 1.8, 0.1, '#334155', '#1e293b', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, -10.0, 0, -2.5, 0.1, 1.8, 0.1, '#334155', '#1e293b', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, -10.0, 0, 0.5, 0.1, 1.8, 0.1, '#334155', '#1e293b', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);

    // Front frosted glass face (z = 0.5)
    drawIsoPolygon(ctx, [
      { x: -13.0, y: 0, z: 0.5 },
      { x: -10.0, y: 0, z: 0.5 },
      { x: -10.0, y: 1.8, z: 0.5 },
      { x: -13.0, y: 1.8, z: 0.5 }
    ], 'rgba(224, 242, 254, 0.10)', 'rgba(14, 165, 233, 0.20)', 1, width, height, zoomVal, panXVal, panYVal);
    
    // Deluxe Front fluting texture lines
    for (let fx = -12.92; fx < -10.0; fx += 0.08) {
      const gBot = getScreenCoords(fx, 0.01, 0.5, zoomVal, panXVal, panYVal, width, height);
      const gTop = getScreenCoords(fx, 1.79, 0.5, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1 * zoomVal;
      ctx.beginPath(); ctx.moveTo(gBot.x, gBot.y); ctx.lineTo(gTop.x, gTop.y); ctx.stroke();
    }

    // Side frosted glass face (x = -10.0)
    drawIsoPolygon(ctx, [
      { x: -10.0, y: 0, z: -2.5 },
      { x: -10.0, y: 0, z: 0.5 },
      { x: -10.0, y: 1.8, z: 0.5 },
      { x: -10.0, y: 1.8, z: -2.5 }
    ], 'rgba(224, 242, 254, 0.10)', 'rgba(14, 165, 233, 0.20)', 1, width, height, zoomVal, panXVal, panYVal);
    
    // Deluxe Side fluting texture lines
    for (let fz = -2.42; fz < 0.5; fz += 0.08) {
      const gBot = getScreenCoords(-10.0, 0.01, fz, zoomVal, panXVal, panYVal, width, height);
      const gTop = getScreenCoords(-10.0, 1.79, fz, zoomVal, panXVal, panYVal, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1 * zoomVal;
      ctx.beginPath(); ctx.moveTo(gBot.x, gBot.y); ctx.lineTo(gTop.x, gTop.y); ctx.stroke();
    }

    // Solid dark-metal architectural hardware clips/clamps on floor
    const clipSpots = [
      { x: -12.5, z: 0.5 },
      { x: -11.0, z: 0.5 },
      { x: -10.0, z: -0.5 },
      { x: -10.0, z: -1.8 }
    ];
    clipSpots.forEach(clip => {
      drawIsoBox(ctx, clip.x - 0.05, 0, clip.z - 0.05, 0.10, 0.08, 0.10, '#475569', '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    });

    // Occupied detection light indicator
    const indColor = restroomOccupied ? '#ef4444' : '#10b981';
    const restroomText = restroomOccupied ? '有人 • OCCUPIED' : '无人 • VACANT';
    drawIsoBox(ctx, -10.0, 1.2, -1.0, 0.05, 0.15, 0.4, indColor, indColor, indColor, undefined, width, height, zoomVal, panXVal, panYVal);
    const indScr = getScreenCoords(-9.9, 1.25, -0.8, zoomVal, panXVal, panYVal, width, height);
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${7 * zoomVal}px monospace`;
    ctx.fillText(restroomText, indScr.x, indScr.y);

    // 4. Botanical Sanctuary Planters & fountain
    // Planter 1 (Horizontal along X) in premium dark slate concrete
    drawIsoBox(ctx, 2.0, 0, 11.0, 4.0, 0.4, 1.2, '#334155', '#1e293b', '#0f172a', 'rgba(15, 23, 42, 0.2)', width, height, zoomVal, panXVal, panYVal);
    // Dark nutrient soil layer inside Planter 1
    drawIsoBox(ctx, 2.05, 0.38, 11.05, 3.9, 0.02, 1.1, '#451a03', '#451a03', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    
    // Plant spot coordinate markers in Planter 1
    const plantSpots1 = [
      { x: 2.5, z: 11.6, r: 1.0 },
      { x: 3.5, z: 11.6, r: 1.2 },
      { x: 4.5, z: 11.6, r: 1.1 },
      { x: 5.5, z: 11.6, r: 1.0 }
    ];
    plantSpots1.forEach(p => {
      const leafScr = getScreenCoords(p.x, 0.4, p.z, zoomVal, panXVal, panYVal, width, height);
      // Layered organic leaves in multiple shades of green
      ctx.fillStyle = '#047857';
      ctx.beginPath(); ctx.arc(leafScr.x - 5 * zoomVal, leafScr.y, 7 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath(); ctx.arc(leafScr.x + 5 * zoomVal, leafScr.y, 6 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath(); ctx.arc(leafScr.x, leafScr.y - 6 * zoomVal, 6 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      // Little red flower buds
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(leafScr.x, leafScr.y - 1 * zoomVal, 1.8 * zoomVal, 0, Math.PI * 2); ctx.fill();
    });

    // Planter 2 (Vertical along Z) in premium dark slate concrete
    drawIsoBox(ctx, 11.0, 0, 2.0, 1.2, 0.4, 4.0, '#334155', '#1e293b', '#0f172a', 'rgba(15, 23, 42, 0.2)', width, height, zoomVal, panXVal, panYVal);
    // Dark nutrient soil layer inside Planter 2
    drawIsoBox(ctx, 11.05, 0.38, 2.05, 1.1, 0.02, 3.9, '#451a03', '#451a03', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    
    // Plant spot coordinate markers in Planter 2
    const plantSpots2 = [
      { x: 11.6, z: 2.5, r: 1.1 },
      { x: 11.6, z: 3.5, r: 1.0 },
      { x: 11.6, z: 4.5, r: 1.2 },
      { x: 11.6, z: 5.5, r: 1.0 }
    ];
    plantSpots2.forEach(p => {
      const leafScr = getScreenCoords(p.x, 0.4, p.z, zoomVal, panXVal, panYVal, width, height);
      // Layered tropical fan-palm leaves
      ctx.fillStyle = '#065f46';
      ctx.beginPath(); ctx.arc(leafScr.x - 4 * zoomVal, leafScr.y, 7 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.beginPath(); ctx.arc(leafScr.x + 4 * zoomVal, leafScr.y, 6 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath(); ctx.arc(leafScr.x, leafScr.y - 5 * zoomVal, 5 * zoomVal * p.r, 0, Math.PI * 2); ctx.fill();
      // Little yellow flower highlights
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(leafScr.x + 1 * zoomVal, leafScr.y - 1 * zoomVal, 1.8 * zoomVal, 0, Math.PI * 2); ctx.fill();
    });

    // Luxury 3-Tier Cascading Granite Zen Fountain
    // Tier 1: Grand Bottom Water Basin
    drawIsoCylinder(ctx, 10.0, 0, 10.0, 1.3, 0.25, '#334155', '#1e293b', 'rgba(0,0,0,0.18)', width, height, zoomVal, panXVal, panYVal);
    // Base pool transparent water
    drawIsoCylinder(ctx, 10.0, 0.18, 10.0, 1.25, 0.05, 'rgba(34, 211, 238, 0.42)', 'rgba(14, 165, 233, 0.65)', undefined, width, height, zoomVal, panXVal, panYVal);
    
    // Tier 2: Middle Column Stand & Fluted elevated water bowl
    drawIsoCylinder(ctx, 10.0, 0.22, 10.0, 0.42, 0.42, '#334155', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 10.0, 0.64, 10.0, 0.85, 0.15, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);
    // Tier 2 water basin overflow level
    drawIsoCylinder(ctx, 10.0, 0.77, 10.0, 0.82, 0.02, 'rgba(34, 211, 238, 0.55)', 'rgba(14, 165, 233, 0.75)', undefined, width, height, zoomVal, panXVal, panYVal);

    // Tier 3: Top Nozzle Stand & Bubbling spring head
    drawIsoCylinder(ctx, 10.0, 0.79, 10.0, 0.22, 0.35, '#334155', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 10.0, 1.14, 10.0, 0.42, 0.10, '#1e293b', '#0f172a', undefined, width, height, zoomVal, panXVal, panYVal);

    // Dynamic water spouts cascading along parabolic curves from spring to bottom
    const waterAngles = [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4, Math.PI, Math.PI * 5 / 4, Math.PI * 3 / 2, Math.PI * 7 / 4];
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.3 * zoomVal;
    waterAngles.forEach(a => {
      // Cascading streams: Top nozzle to elevated Tier 2 bowl
      const startC = getScreenCoords(10.0 + Math.sin(a) * 0.18, 1.22, 10.0 + Math.cos(a) * 0.18, zoomVal, panXVal, panYVal, width, height);
      const endC = getScreenCoords(10.0 + Math.sin(a) * 0.78, 0.80, 10.0 + Math.cos(a) * 0.78, zoomVal, panXVal, panYVal, width, height);
      ctx.beginPath();
      ctx.moveTo(startC.x, startC.y);
      ctx.quadraticCurveTo((startC.x + endC.x) / 2, (startC.y + endC.y) / 2 - 5 * zoomVal, endC.x, endC.y);
      ctx.stroke();

      // Cascading streams: Elevated Tier 2 bowl to lower base basin
      const startC2 = getScreenCoords(10.0 + Math.sin(a) * 0.82, 0.78, 10.0 + Math.cos(a) * 0.82, zoomVal, panXVal, panYVal, width, height);
      const endC2 = getScreenCoords(10.0 + Math.sin(a) * 1.22, 0.24, 10.0 + Math.cos(a) * 1.22, zoomVal, panXVal, panYVal, width, height);
      ctx.beginPath();
      ctx.moveTo(startC2.x, startC2.y);
      ctx.quadraticCurveTo((startC2.x + endC2.x) / 2, (startC2.y + endC2.y) / 2 - 8 * zoomVal, endC2.x, endC2.y);
      ctx.stroke();

      // Bubbling splash particles at base water level
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(endC2.x, endC2.y, 2.2 * zoomVal, 0, Math.PI * 2);
      ctx.fill();
    });

    // Sub-aquatic cyan LED spotlights casting underwater glow up onto water
    const fCenterScr = getScreenCoords(10.0, 0.25, 10.0, zoomVal, panXVal, panYVal, width, height);
    const fGlow = ctx.createRadialGradient(fCenterScr.x, fCenterScr.y, 5 * zoomVal, fCenterScr.x, fCenterScr.y, 35 * zoomVal);
    fGlow.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
    fGlow.addColorStop(1, 'rgba(34, 211, 238, 0.0)');
    ctx.fillStyle = fGlow;
    ctx.beginPath(); ctx.arc(fCenterScr.x, fCenterScr.y, 35 * zoomVal, 0, Math.PI * 2); ctx.fill();

    // Ambient synthetic green turf patch base
    drawIsoCylinder(ctx, 5.5, 0, 5.5, 0.9, 0.05, '#10b981', '#047857', 'rgba(16, 185, 129, 0.2)', width, height, zoomVal, panXVal, panYVal);

    // ================= 9. BOSS OFFICE (east wing, upper) =================
    // Warm wood floor accent rug
    drawIsoPolygon(ctx, [
      { x: 15.5, y: 0.01, z: -11.2 },
      { x: 22.5, y: 0.01, z: -11.2 },
      { x: 22.5, y: 0.01, z: -4.2 },
      { x: 15.5, y: 0.01, z: -4.2 }
    ], 'rgba(120, 53, 15, 0.18)', 'rgba(180, 83, 9, 0.2)', 1, width, height, zoomVal, panXVal, panYVal);

    // Bookshelf (north wall)
    drawIsoBox(ctx, 14.3, 0, -12.3, 2.4, 1.55, 0.55, '#78350f', '#451a03', '#92400e', 'rgba(0,0,0,0.2)', width, height, zoomVal, panXVal, panYVal);
    for (let shelfY = 0.35; shelfY < 1.5; shelfY += 0.38) {
      drawIsoBox(ctx, 14.4, shelfY, -12.2, 2.2, 0.04, 0.42, '#fbbf24', '#d97706', '#b45309', undefined, width, height, zoomVal, panXVal, panYVal);
    }
    // Side credenza
    drawIsoBox(ctx, 21.4, 0, -12.0, 2.0, 0.72, 0.7, '#92400e', '#78350f', '#b45309', 'rgba(0,0,0,0.15)', width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 21.55, 0.72, -11.85, 0.35, 0.28, 0.35, '#0f172a', '#020617', '#1e293b', undefined, width, height, zoomVal, panXVal, panYVal);

    // Executive desk
    drawIsoBox(ctx, 17.5, 0, -9.2, 3.0, 0.08, 1.4, '#451a03', '#1c0a00', '#78350f', 'rgba(0,0,0,0.2)', width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 17.55, 0.08, -9.15, 2.9, 0.72, 1.3, '#92400e', '#78350f', '#b45309', 'rgba(0,0,0,0.12)', width, height, zoomVal, panXVal, panYVal);
    // Desk blotter + monitor
    drawIsoBox(ctx, 18.2, 0.82, -8.55, 1.4, 0.02, 0.7, '#1e293b', '#0f172a', '#334155', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 18.55, 0.84, -8.75, 0.9, 0.55, 0.08, '#0f172a', '#020617', '#1e293b', 'rgba(56,189,248,0.35)', width, height, zoomVal, panXVal, panYVal);
    // Desk lamp
    drawIsoCylinder(ctx, 20.1, 0.82, -8.2, 0.08, 0.35, '#fbbf24', '#d97706', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 20.1, 1.17, -8.2, 0.18, 0.04, '#fef3c7', '#fbbf24', undefined, width, height, zoomVal, panXVal, panYVal);

    // Leather boss chair
    drawIsoBox(ctx, 18.55, 0, -7.55, 0.9, 0.42, 0.85, '#1c1917', '#0c0a09', '#292524', 'rgba(0,0,0,0.2)', width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 18.55, 0.42, -7.05, 0.9, 0.85, 0.18, '#292524', '#1c1917', '#44403c', undefined, width, height, zoomVal, panXVal, panYVal);

    // Guest chairs
    drawIsoBox(ctx, 17.1, 0, -6.15, 0.7, 0.38, 0.7, '#78716c', '#57534e', '#a8a29e', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 20.2, 0, -6.15, 0.7, 0.38, 0.7, '#78716c', '#57534e', '#a8a29e', undefined, width, height, zoomVal, panXVal, panYVal);

    // Floor plant
    drawIsoCylinder(ctx, 23.8, 0, -4.8, 0.22, 0.35, '#78350f', '#451a03', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 23.8, 0.35, -4.8, 0.45, 0.55, '#15803d', '#166534', undefined, width, height, zoomVal, panXVal, panYVal);

    // ================= 10. PRIVATE BEDROOM (east wing, lower) =================
    // Soft carpet
    drawIsoPolygon(ctx, [
      { x: 15.2, y: 0.01, z: 3.5 },
      { x: 22.8, y: 0.01, z: 3.5 },
      { x: 22.8, y: 0.01, z: 11.5 },
      { x: 15.2, y: 0.01, z: 11.5 }
    ], 'rgba(99, 102, 241, 0.12)', 'rgba(129, 140, 248, 0.22)', 1, width, height, zoomVal, panXVal, panYVal);

    // Bed frame + mattress
    drawIsoBox(ctx, 17.3, 0, 7.3, 3.4, 0.28, 2.8, '#312e81', '#1e1b4b', '#4338ca', 'rgba(0,0,0,0.18)', width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 17.4, 0.28, 7.4, 3.2, 0.32, 2.6, '#e0e7ff', '#c7d2fe', '#a5b4fc', undefined, width, height, zoomVal, panXVal, panYVal);
    // Pillows
    drawIsoBox(ctx, 17.6, 0.6, 9.4, 1.2, 0.18, 0.45, '#f8fafc', '#e2e8f0', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 19.2, 0.6, 9.4, 1.2, 0.18, 0.45, '#f8fafc', '#e2e8f0', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);
    // Blanket fold
    drawIsoBox(ctx, 17.5, 0.55, 7.5, 3.0, 0.12, 1.1, '#818cf8', '#6366f1', '#4f46e5', undefined, width, height, zoomVal, panXVal, panYVal);

    // Nightstands + lamps
    drawIsoBox(ctx, 16.0, 0, 9.5, 0.7, 0.45, 0.7, '#334155', '#1e293b', '#475569', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 16.35, 0.45, 9.85, 0.1, 0.28, '#fbbf24', '#d97706', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoCylinder(ctx, 16.35, 0.73, 9.85, 0.2, 0.05, '#fef9c3', '#fde68a', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 21.0, 0, 9.5, 0.7, 0.45, 0.7, '#334155', '#1e293b', '#475569', undefined, width, height, zoomVal, panXVal, panYVal);

    // Wardrobe
    drawIsoBox(ctx, 22.4, 0, 3.4, 1.7, 1.7, 3.2, '#312e81', '#1e1b4b', '#4338ca', 'rgba(0,0,0,0.2)', width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 22.55, 0.2, 3.55, 0.08, 1.3, 1.35, '#94a3b8', '#64748b', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 22.55, 0.2, 5.05, 0.08, 1.3, 1.35, '#94a3b8', '#64748b', '#cbd5e1', undefined, width, height, zoomVal, panXVal, panYVal);

    // Reading chair
    drawIsoBox(ctx, 15.0, 0, 3.8, 0.85, 0.4, 0.85, '#6366f1', '#4f46e5', '#818cf8', undefined, width, height, zoomVal, panXVal, panYVal);
    drawIsoBox(ctx, 15.0, 0.4, 4.45, 0.85, 0.7, 0.18, '#4f46e5', '#3730a3', '#6366f1', undefined, width, height, zoomVal, panXVal, panYVal);

    // Soft night glow
    const bedGlowScr = getScreenCoords(19.0, 0.4, 8.5, zoomVal, panXVal, panYVal, width, height);
    const bedGlow = ctx.createRadialGradient(bedGlowScr.x, bedGlowScr.y, 4 * zoomVal, bedGlowScr.x, bedGlowScr.y, 40 * zoomVal);
    bedGlow.addColorStop(0, 'rgba(251, 191, 36, 0.18)');
    bedGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = bedGlow;
    ctx.beginPath();
    ctx.arc(bedGlowScr.x, bedGlowScr.y, 40 * zoomVal, 0, Math.PI * 2);
    ctx.fill();

    // ================= WORKERS (Always layered on top) =================
    const sortedWorkers = [...workersRef.current].sort((a, b) => (a.x + a.z) - (b.x + b.z));
    sortedWorkers.forEach((w) => {
      drawCuteWorker(ctx, w, width, height);
    });

    // ================= SPEECH BUBBLES LAYER (Drawn on the absolute top of everything) =================
    sortedWorkers.forEach((w) => {
      if (w.speechBubble) {
        const scale = 32 * zoomRef.current;
        const pScale = scale / 32;
        const scr = getScreenCoords(w.x, w.bobOffset || 0, w.z, zoomRef.current, panXRef.current, panYRef.current, width, height);
        // Since characters are drawn 1.5x larger, offset the speech bubble's top position accordingly (30 * pScale * 1.5 = 45 * pScale)
        const hx = scr.x;
        const hy = scr.y - 45 * pScale;
        // Draw the speech bubble slightly larger (1.15x) so it's perfectly balanced with the larger workers
        drawCanvasSpeechBubble(ctx, hx, hy, w.name, w.speechBubble, w.color, pScale * 1.15);
      }
    });
  };

  // Simulation Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const time = now * 0.001;

      // 1. Move and animate workers
      workersRef.current.forEach((w) => {
        // Speech Bubble Timers — text only from backend SSE (no random / hardcoded lines)
        if (w.speechTimer > 0) {
          w.speechTimer -= delta * 1000;
          if (w.speechTimer <= 0) {
            w.speechBubble = null;
          }
        }

        // Move to target using path waypoints to avoid walking through walls
        const overallDist = Math.hypot(w.targetX - w.x, w.targetZ - w.z);
        if (overallDist > 0.08 && (!w.pathWaypoints || w.pathWaypoints.length === 0)) {
          w.pathWaypoints = calculatePath(w.x, w.z, w.targetX, w.targetZ);
        }

        if (w.pathWaypoints && w.pathWaypoints.length > 0) {
          const nextWp = w.pathWaypoints[0];
          const dx = nextWp.x - w.x;
          const dz = nextWp.z - w.z;
          const dist = Math.hypot(dx, dz);

          if (dist > 0.08) {
            const moveSpeed = w.speed * 1.5 * (delta / 0.016);
            const angle = Math.atan2(dx, dz);
            w.x += Math.sin(angle) * Math.min(dist, moveSpeed);
            w.z += Math.cos(angle) * Math.min(dist, moveSpeed);
            w.action = 'WALKING';
            w.limbAngle += 0.25;
            w.bobOffset = Math.abs(Math.sin(w.limbAngle)) * 0.15;
          } else {
            w.x = nextWp.x;
            w.z = nextWp.z;
            w.pathWaypoints.shift();
          }
        } else {
          w.x = w.targetX;
          w.z = w.targetZ;
          w.limbAngle = 0;

          if (w.action === 'WALKING') {
            const slotData = ZONE_SLOTS[w.currentZone];
            if (slotData) {
              const matchedSlot = slotData.find(s => Math.hypot(s.x - w.targetX, s.z - w.targetZ) < 0.2);
              if (matchedSlot) {
                w.action = matchedSlot.type === 'sit' ? 'TYPING' : 'STANDING';
              } else {
                w.action = 'IDLE';
              }
            } else {
              w.action = 'IDLE';
            }
          }
          // Soft breathing idle animation
          w.bobOffset = Math.sin(time * 3 + w.nodeIndex) * 0.03;

          if (!w.pipelineLocked && isInRestroomArea(w.x, w.z)) {
            w.speechBubble = '拉屎中！请勿偷看！';
            w.speechTimer = 4500;
            w.action = 'STANDING';
          }

          // ================= DYNAMIC SCHEDULE / ROUTINE SYSTEM =================
          if (w.pipelineLocked) {
            // Pipeline-driven: stay put until SSE unlocks
            w.nextActivityTimer = 8 + Math.random() * 6;
            if (!w.speechBubble || w.speechTimer <= 0) {
              w.speechBubble = w.currentZone === 'meeting'
                ? '哼！抛弃我，那我去会议室'
                : '干活中，不要打扰我';
              w.speechTimer = 4500;
            }
          } else if (w.nextActivityTimer === undefined) {
            w.nextActivityTimer = 1.5 + Math.random() * 3;
          }
          if (!w.pipelineLocked) {
          w.nextActivityTimer -= delta;

          if (w.nextActivityTimer <= 0) {
            let targetZone = w.currentZone;

            if (currentSprint === 'focus') {
              // Workstation preferred, small break chance
              if (Math.random() < 0.25) {
                targetZone = Math.random() < 0.6 ? 'lounge' : 'zen';
              } else {
                targetZone = 'workstations';
              }
            } else if (currentSprint === 'meeting') {
              targetZone = 'meeting';
            } else if (currentSprint === 'coffee') {
              targetZone = 'lounge';
            } else {
              // Free roam across the entire office — no preferred home corner lock-in
              const zones = ['workstations', 'meeting', 'lounge', 'zen', 'boss', 'bedroom'];
              targetZone = zones[Math.floor(Math.random() * zones.length)];
            }

            const slots = ZONE_SLOTS[targetZone];
            if (slots && slots.length > 0) {
              // Find all slots that are not currently chosen as target by other workers
              const freeSlots = slots.filter(s => !workersRef.current.some(otherW => otherW.id !== w.id && Math.hypot(otherW.targetX - s.x, otherW.targetZ - s.z) < 0.1));
              
              const chosenSlot = freeSlots.length > 0 
                ? freeSlots[Math.floor(Math.random() * freeSlots.length)]
                : slots[Math.floor(Math.random() * slots.length)];

              w.targetX = chosenSlot.x;
              w.targetZ = chosenSlot.z;
              w.currentZone = targetZone;
              w.pathWaypoints = calculatePath(w.x, w.z, w.targetX, w.targetZ);
              
              // Reset timer — idle agents keep circulating the whole office
              w.nextActivityTimer = 6 + Math.random() * 10;
              const usingRestroom = targetZone === 'lounge' && isRestroomSlot(chosenSlot);

              // Peer chat / status line from real agent identity + last pipeline detail
              if (usingRestroom) {
                w.speechBubble = '拉屎中！请勿偷看！';
                w.speechTimer = 4500;
                w.action = 'STANDING';
              } else if (!w.speechBubble || w.speechTimer <= 0) {
                const peers = workersRef.current.filter(
                  (o) =>
                    o.id !== w.id &&
                    !o.pipelineLocked &&
                    Math.hypot(o.x - w.x, o.z - w.z) < 3.2
                );
                if (peers.length > 0 && Math.random() < 0.65) {
                  const peer = peers[Math.floor(Math.random() * peers.length)];
                  const topic =
                    truncateBubble(w.lastDetail, 48) ||
                    truncateBubble(peer.lastDetail, 48) ||
                    `${w.role} ↔ ${peer.role}`;
                  w.speechBubble = truncateBubble(`${w.name} → ${peer.name}: ${topic}`, 64);
                  w.speechTimer = 4500;
                  w.action = 'DISCUSSING';
                  if (!peer.speechBubble || peer.speechTimer <= 0) {
                    peer.speechBubble = truncateBubble(
                      `${peer.name} → ${w.name}: ${truncateBubble(peer.lastDetail, 48) || peer.role}`,
                      64
                    );
                    peer.speechTimer = 4500;
                    peer.action = 'DISCUSSING';
                  }
                } else {
                  const statusLine = w.lastDetail
                    ? truncateBubble(`${w.name} · ${w.lastDetail}`, 64)
                    : truncateBubble(`${w.name} · ${w.role}`, 48);
                  w.speechBubble = statusLine;
                  w.speechTimer = 3500;
                  if (targetZone === 'meeting') w.action = 'MEETING';
                  else if (targetZone === 'lounge') w.action = 'LOUNGING';
                  else if (targetZone === 'zen') w.action = 'STANDING';
                  else if (targetZone === 'boss') w.action = 'DISCUSSING';
                  else if (targetZone === 'bedroom') w.action = 'LOUNGING';
                  else w.action = 'TYPING';
                }
              }
            }
          }
          } // end !pipelineLocked

          // While idle and standing still, occasionally seek a nearby peer to chat
          if (
            !w.pipelineLocked &&
            (!w.pathWaypoints || w.pathWaypoints.length === 0) &&
            w.speechTimer <= 0 &&
            Math.random() < 0.002
          ) {
            const peer = workersRef.current.find(
              (o) =>
                o.id !== w.id &&
                !o.pipelineLocked &&
                Math.hypot(o.x - w.x, o.z - w.z) < 4.5
            );
            if (peer) {
              w.targetX = peer.x + (Math.random() - 0.5) * 1.2;
              w.targetZ = peer.z + (Math.random() - 0.5) * 1.2;
              w.pathWaypoints = calculatePath(w.x, w.z, w.targetX, w.targetZ);
              w.action = 'WALKING';
              w.nextActivityTimer = 4 + Math.random() * 4;
            }
          }
        }
      });

      // 2. Smoothly lerp camera zoom and pan
      zoomRef.current += (targetZoomRef.current - zoomRef.current) * 0.08;
      panXRef.current += (targetPanXRef.current - panXRef.current) * 0.08;
      panYRef.current += (targetPanYRef.current - panYRef.current) * 0.08;

      // 3. Render Canvas
      renderScene();

      // 4. Update overlay positions
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const w = rect.width;
        const h = rect.height;

        // Overlay Speech Bubbles
        const projected = workersRef.current.map((worker) => {
          const scr = getScreenCoords(worker.x, worker.bobOffset || 0, worker.z, zoomRef.current, panXRef.current, panYRef.current, w, h);
          return {
            ...worker,
            screenX: scr.x,
            screenY: scr.y - 28 * (32 * zoomRef.current / 32),
            visibleOnScreen: scr.x >= 0 && scr.x <= w && scr.y >= 0 && scr.y <= h
          };
        });
        setWorkersOverlay(projected);

        // Overlay Zone labels (elevated to y = 2.4 to hover beautifully at the top-center above the department)
        const posWork = getScreenCoords(-6.0, 2.4, -6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);
        const posMeet = getScreenCoords(6.0, 2.4, -6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);
        const posLounge = getScreenCoords(-6.0, 2.4, 6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);
        const posZen = getScreenCoords(6.0, 2.4, 6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);
        const posBoss = getScreenCoords(19.0, 2.4, -6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);
        const posBed = getScreenCoords(19.0, 2.4, 6.0, zoomRef.current, panXRef.current, panYRef.current, w, h);

        setZonePositions({
          workstations: { left: posWork.x, top: posWork.y },
          meeting: { left: posMeet.x, top: posMeet.y },
          lounge: { left: posLounge.x, top: posLounge.y },
          zen: { left: posZen.x, top: posZen.y },
          boss: { left: posBoss.x, top: posBoss.y },
          bedroom: { left: posBed.x, top: posBed.y }
        });
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  // Handle high-DPI canvas resizing
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = container.clientWidth;
      const h = container.clientHeight || 560;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.resetTransform();
        ctx.scale(dpr, dpr);
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Soft-focus selected zone; do not lock the camera — user can still pan/zoom around
  useEffect(() => {
    if (!selectedZoneId) {
      targetZoomRef.current = 0.95;
      targetPanXRef.current = -182;
      targetPanYRef.current = -30;
      return;
    }
    const zone = OFFICE_ZONES.find((z) => z.id === selectedZoneId);
    if (!zone) return;
    const zx = zone.bounds.x;
    const zz = zone.bounds.z;
    const scale = 32 * targetZoomRef.current;
    targetPanXRef.current = Math.max(-720, Math.min(720, -zx * scale));
    targetPanYRef.current = Math.max(-480, Math.min(480, -zz * scale * 0.55 - 20));
    targetZoomRef.current = Math.max(0.5, Math.min(1.35, targetZoomRef.current));
  }, [selectedZoneId]);

  // Handle dynamic worker positions and routine shifts
  useEffect(() => {
    const workers = workersRef.current;
    if (currentSprint === 'focus') {
      workers.forEach((w, idx) => {
        if (w.pipelineLocked) return;
        // Prefer workstations for focus; occasional lounge by index
        sendWorkerToZone(w, idx % 4 === 3 ? 'lounge' : 'workstations', idx);
      });
    } else if (currentSprint === 'meeting') {
      workers.forEach((w, idx) => {
        if (w.pipelineLocked) return;
        sendWorkerToZone(w, 'meeting', idx);
      });
    } else if (currentSprint === 'coffee') {
      workers.forEach((w, idx) => {
        if (w.pipelineLocked) return;
        sendWorkerToZone(w, 'lounge', idx);
      });
    } else {
      workers.forEach((w, idx) => {
        if (w.pipelineLocked) return;
        const zones = ['workstations', 'meeting', 'lounge', 'zen', 'boss', 'bedroom'] as const;
        sendWorkerToZone(w, zones[idx % zones.length], idx);
      });
    }
  }, [currentSprint]);

  const sendWorkerToZone = (worker: MiniatureWorker, zoneId: string, slotIdx: number) => {
    const slots = ZONE_SLOTS[zoneId];
    if (slots && slots.length > 0) {
      const slot = slots[slotIdx % slots.length];
      worker.targetX = slot.x;
      worker.targetZ = slot.z;
      worker.currentZone = zoneId;
      worker.pathWaypoints = []; // Clear previous path to force recalculation
    }
  };

  // Mouse pan (drag) and zoom (wheel) — explore the office in all directions
  const clampPan = (x: number, y: number) => ({
    x: Math.max(-720, Math.min(720, x)),
    y: Math.max(-480, Math.min(480, y)),
  });

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: targetPanXRef.current,
      panY: targetPanYRef.current,
    };
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 4) dragMovedRef.current = true;
      const next = clampPan(dragStartRef.current.panX + dx, dragStartRef.current.panY + dy);
      targetPanXRef.current = next.x;
      targetPanYRef.current = next.y;
      return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Worker hover check (since characters are 1.5x larger, adjust hover offset and detection radius dynamically)
    let foundWorker: string | null = null;
    let minDist = 99999;
    workersRef.current.forEach((w) => {
      const scr = getScreenCoords(w.x, w.bobOffset || 0, w.z, zoomRef.current, panXRef.current, panYRef.current, rect.width, rect.height);
      const scaleFactor = 1.5;
      const verticalOffset = 25 * zoomRef.current * scaleFactor;
      const detectionRadius = Math.max(30, 28 * zoomRef.current * scaleFactor);
      const dist = Math.hypot(mx - scr.x, my - (scr.y - verticalOffset));
      if (dist < detectionRadius && dist < minDist) {
        foundWorker = w.name;
        minDist = dist;
      }
    });

    if (foundWorker) {
      onWorkerHover(foundWorker);
      setHoveredZoneId(null);
      return;
    } else {
      onWorkerHover(null);
    }

    const iso = getIsometricCoords(mx, my, zoomRef.current, panXRef.current, panYRef.current, rect.width, rect.height);
    // Zone hover
    let foundZoneId: string | null = null;
    if (iso.x >= -11 && iso.x <= -1 && iso.z >= -11 && iso.z <= -1) foundZoneId = 'workstations';
    else if (iso.x >= 1 && iso.x <= 11 && iso.z >= -11 && iso.z <= -1) foundZoneId = 'meeting';
    else if (iso.x >= -11 && iso.x <= -1 && iso.z >= 1 && iso.z <= 11) foundZoneId = 'lounge';
    else if (iso.x >= 1 && iso.x <= 11 && iso.z >= 1 && iso.z <= 11) foundZoneId = 'zen';
    else if (iso.x >= 13 && iso.x <= 25 && iso.z >= -11 && iso.z <= -1) foundZoneId = 'boss';
    else if (iso.x >= 13 && iso.x <= 25 && iso.z >= 1 && iso.z <= 11) foundZoneId = 'bedroom';

    setHoveredZoneId(foundZoneId);
  };

  const endDrag = () => {
    isDraggingRef.current = false;
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasDragging = dragMovedRef.current;
    endDrag();
    if (wasDragging) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const iso = getIsometricCoords(mx, my, zoomRef.current, panXRef.current, panYRef.current, rect.width, rect.height);
    let clickedZoneId: string | null = null;
    if (iso.x >= -11 && iso.x <= -1 && iso.z >= -11 && iso.z <= -1) clickedZoneId = 'workstations';
    else if (iso.x >= 1 && iso.x <= 11 && iso.z >= -11 && iso.z <= -1) clickedZoneId = 'meeting';
    else if (iso.x >= -11 && iso.x <= -1 && iso.z >= 1 && iso.z <= 11) clickedZoneId = 'lounge';
    else if (iso.x >= 1 && iso.x <= 11 && iso.z >= 1 && iso.z <= 11) clickedZoneId = 'zen';
    else if (iso.x >= 13 && iso.x <= 25 && iso.z >= -11 && iso.z <= -1) clickedZoneId = 'boss';
    else if (iso.x >= 13 && iso.x <= 25 && iso.z >= 1 && iso.z <= 11) clickedZoneId = 'bedroom';

    onZoneSelect(clickedZoneId);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    const next = Math.max(0.4, Math.min(1.85, targetZoomRef.current + delta));
    targetZoomRef.current = next;
  };

  return (
    <div className="relative w-full h-full select-none" ref={containerRef}>
      
      {/* 2. THE HIGH PERFORMANCE 2D INTERACTIVE CANVAS */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={endDrag}
        onWheel={handleWheel}
        className="absolute inset-0 w-full h-full block cursor-grab active:cursor-grabbing"
      />

      {/* 3. LIVE SPEECH BUBBLES PORTAL (Rendered beautifully & synchronously inside canvas to prevent lag/separation) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-30" />

      {/* 4. IN-WORLD STATUS FOOTER */}
      <div className="absolute bottom-4 left-4 right-4 flex justify-between items-center z-20 pointer-events-none">
        <div />
        
        <div className="glassmorphism rounded-xl px-3 py-1.5 flex items-center gap-1.5 border border-slate-200/25 bg-white/85 backdrop-blur-md pointer-events-auto text-[10px] font-mono text-slate-500 shadow-md">
          <span>点击分区 · 悬停成员</span>
        </div>
      </div>

    </div>
  );
};
