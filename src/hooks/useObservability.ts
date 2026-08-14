import { useCallback, useEffect, useState } from 'react';
import {
  getSession,
  listMonitorAgents,
  listSessions,
  listToolStats,
  type AgentMonitorRow,
  type ClinicSession,
  type ToolMonitorRow,
} from '../api/clinic';

const POLL_MS = 5000;

export function useObservability(token: string | null) {
  const [agents, setAgents] = useState<AgentMonitorRow[]>([]);
  const [tools, setTools] = useState<ToolMonitorRow[]>([]);
  const [sessions, setSessions] = useState<ClinicSession[]>([]);
  const [stuckOnly, setStuckOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClinicSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [agentRows, toolRows, sessionRows] = await Promise.all([
        listMonitorAgents(token),
        listToolStats(token).catch(() => [] as ToolMonitorRow[]),
        listSessions(token, { stuck: stuckOnly }),
      ]);
      setAgents(agentRows);
      setTools(toolRows);
      setSessions(sessionRows);
      setError(null);

      let id = selectedId;
      if (!id && sessionRows[0]?.sessionId) {
        id = String(sessionRows[0].sessionId);
        setSelectedId(id);
      }
      const stillThere = id ? sessionRows.some((s) => s.sessionId === id) : false;
      if (id && stillThere) {
        const snap = await getSession(token, id);
        setDetail(snap);
      } else if (id && !stillThere) {
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '监控数据加载失败');
    }
  }, [token, stuckOnly, selectedId]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      if (!token) return;
      setSelectedId(sessionId);
      setLoading(true);
      try {
        const snap = await getSession(token, sessionId);
        setDetail(snap);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : '会话详情加载失败');
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return {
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
  };
}
