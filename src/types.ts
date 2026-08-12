/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type WorkerAction = 
  | 'WALKING' 
  | 'TYPING' 
  | 'DISCUSSING' 
  | 'MEETING' 
  | 'LOUNGING' 
  | 'WAVING' 
  | 'NODDING' 
  | 'STANDING' 
  | 'IDLE';

export interface WorkerActivity {
  action: WorkerAction;
  zoneId: string;
  duration: number; // in ms
  animationSpeed?: number;
  speechBubbleText?: string;
}

export interface MiniatureWorker {
  id: string;
  name: string;
  role: string;
  color: string;
  action: WorkerAction;
  currentZone: string;
  
  // Positional logic
  x: number;
  y: number;
  z: number;
  
  targetX: number;
  targetZ: number;
  speed: number;
  
  // Animation state
  limbAngle: number;
  bobOffset: number;
  nodeIndex: number;
  
  // Visual states
  speechBubble: string | null;
  speechTimer: number;

  // Navigation path nodes to avoid walking through walls
  pathWaypoints?: { x: number; z: number }[];
  nextActivityTimer?: number;

  // NEW: Dynamic Data Volume and Custom Skins
  dataVolume?: number; 
  skin?: 'default' | 'cyberpunk' | 'mecha' | 'catEar' | 'academic' | 'sorcerer' | 'steampunk';

  /** Registry heartbeat — false dims the character */
  healthy?: boolean;
  /** Last real pipeline detail — used for idle peer chat (not invented copy) */
  lastDetail?: string | null;
  /** When true, idle wander must not override pipeline-driven zone */
  pipelineLocked?: boolean;
  /** Bumps when SSE applies a new directive so VirtualOffice can re-path */
  pipelineRevision?: number;
}

export interface ZoneMetric {
  label: string;
  value: string | number;
  unit?: string;
  trend?: 'up' | 'down' | 'neutral';
}

export interface OfficeZone {
  id: string;
  name: string;
  description: string;
  color: string;
  accentColor: string;
  bounds: {
    x: number;
    z: number;
    width: number;
    depth: number;
  };
  metrics: ZoneMetric[];
  status: 'active' | 'break' | 'standby' | 'synergy';
}

export interface OfficeTelemetry {
  overallEfficiency: number;
  coffeeConsumed: number;
  oxygenProduction: number;
  networkLatency: number;
  activeCollaborations: number;
}
