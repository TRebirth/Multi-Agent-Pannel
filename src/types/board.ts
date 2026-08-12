export type AgentBoardTaskStatus = 'active' | 'completed' | 'failed';

/** Real pipeline work item derived from orchestrator SSE / session snapshot — no invented copy. */
export type AgentBoardTask = {
  id: string;
  sessionId: string;
  agentId: string;
  /** Raw STEP action or session status fragment from backend */
  action: string;
  /** Short title from backend detail / msg / result */
  text: string;
  /** Longer backend payload (detail, artifact, result, error) */
  description: string;
  status: AgentBoardTaskStatus;
  /** Derived from STEP action only (not simulated) */
  progress: number;
  ts: number;
  prompt?: string;
};

export type ClinicBoardMeta = {
  activeSessionId: string | null;
  prompt: string | null;
  clinicState: string | null;
  sessionStatus: string | null;
};
