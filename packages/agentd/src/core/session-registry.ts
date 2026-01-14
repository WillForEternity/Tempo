// SessionRegistry - manages all active agent sessions
// This is the source of truth for session lifecycle and state

import { nanoid } from 'nanoid';
import type {
  Session,
  SessionIdentity,
  SessionWorkspace,
  SessionMetrics,
  SessionProcess,
  SessionStatus,
  SessionConfig,
  SessionSummary,
  AgentType,
} from '@tempo/shared';
import type { EventStore } from './event-store.js';

export interface CreateSessionParams {
  name: string;
  task: string;
  repoRoot: string;
  worktreePath: string;
  branch: string;
  cwd: string;
  isMainWorktree: boolean;
  agentType: AgentType;
  tags?: string[];
  config?: SessionConfig;
  parentSessionId?: string;
}

export class SessionRegistry {
  private sessions: Map<string, Session> = new Map();
  private events: EventStore;

  constructor(events: EventStore) {
    this.events = events;
  }

  /**
   * Create a new session
   */
  createSession(params: CreateSessionParams): Session {
    const id = nanoid();
    const now = new Date().toISOString();

    const identity: SessionIdentity = {
      id,
      name: params.name,
      createdAt: now,
    };

    const workspace: SessionWorkspace = {
      repoRoot: params.repoRoot,
      worktreePath: params.worktreePath,
      branch: params.branch,
      cwd: params.cwd,
      isMainWorktree: params.isMainWorktree,
    };

    const metrics: SessionMetrics = {
      lastActivityAt: now,
      filesChanged: 0,
      insertions: 0,
      deletions: 0,
      keyPaths: [],
      commitsAhead: 0,
      commitsBehind: 0,
    };

    const process: SessionProcess = {
      agentType: params.agentType,
    };

    const session: Session = {
      identity,
      workspace,
      status: 'spawning',
      metrics,
      process,
      task: params.task,
      parentSessionId: params.parentSessionId,
      tags: params.tags || [],
      config: params.config,
    };

    this.sessions.set(id, session);

    // Emit creation event
    this.events.append({
      type: 'session.created',
      sessionId: id,
      payload: {
        name: params.name,
        task: params.task,
        branch: params.branch,
        worktreePath: params.worktreePath,
      },
    });

    return session;
  }

  /**
   * Get a session by ID
   */
  getSession(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  /**
   * Get all sessions
   */
  getAllSessions(): Session[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Get active sessions (not stopped)
   */
  getActiveSessions(): Session[] {
    return this.getAllSessions().filter(s => s.status !== 'stopped');
  }

  /**
   * Get sessions by repo
   */
  getSessionsByRepo(repoRoot: string): Session[] {
    return this.getAllSessions().filter(s => s.workspace.repoRoot === repoRoot);
  }

  /**
   * Get sessions by status
   */
  getSessionsByStatus(status: SessionStatus[]): Session[] {
    return this.getAllSessions().filter(s => status.includes(s.status));
  }

  /**
   * Get session summaries for dashboard
   */
  getSessionSummaries(): SessionSummary[] {
    return this.getAllSessions().map(s => this.toSummary(s));
  }

  /**
   * Update session status
   */
  updateStatus(id: string, status: SessionStatus, reason?: string): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    const previousStatus = session.status;
    session.status = status;
    session.metrics.lastActivityAt = new Date().toISOString();

    // Emit status change event
    this.events.append({
      type: 'session.status_changed',
      sessionId: id,
      payload: {
        previousStatus,
        newStatus: status,
        reason,
      },
    });

    return session;
  }

  /**
   * Update session metrics
   */
  updateMetrics(id: string, metrics: Partial<SessionMetrics>): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    session.metrics = {
      ...session.metrics,
      ...metrics,
      lastActivityAt: new Date().toISOString(),
    };

    return session;
  }

  /**
   * Update session process info
   */
  updateProcess(id: string, process: Partial<SessionProcess>): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    session.process = {
      ...session.process,
      ...process,
    };

    return session;
  }

  /**
   * Stop a session
   */
  stopSession(id: string, reason: 'user_stopped' | 'completed' | 'error' | 'timeout', exitCode?: number): Session | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    session.status = 'stopped';
    session.metrics.lastActivityAt = new Date().toISOString();

    // Emit stopped event
    this.events.append({
      type: 'session.stopped',
      sessionId: id,
      payload: {
        reason,
        exitCode,
      },
    });

    return session;
  }

  /**
   * Delete a session (removes from registry)
   */
  deleteSession(id: string): boolean {
    return this.sessions.delete(id);
  }

  /**
   * Record activity for a session
   */
  recordActivity(id: string): void {
    const session = this.sessions.get(id);
    if (session) {
      session.metrics.lastActivityAt = new Date().toISOString();
      
      // If session was idle or blocked, mark as running
      if (session.status === 'idle' || session.status === 'spawning') {
        this.updateStatus(id, 'running');
      }
    }
  }

  /**
   * Check for stalled sessions (no activity for a while)
   */
  checkForStalledSessions(stallThresholdMs: number = 5 * 60 * 1000): Session[] {
    const now = Date.now();
    const stalled: Session[] = [];

    for (const session of this.sessions.values()) {
      if (session.status === 'running') {
        const lastActivity = new Date(session.metrics.lastActivityAt).getTime();
        if (now - lastActivity > stallThresholdMs) {
          stalled.push(session);
        }
      }
    }

    return stalled;
  }

  /**
   * Convert session to summary
   */
  private toSummary(session: Session): SessionSummary {
    return {
      id: session.identity.id,
      name: session.identity.name,
      status: session.status,
      branch: session.workspace.branch,
      lastActivityAt: session.metrics.lastActivityAt,
      filesChanged: session.metrics.filesChanged,
      insertions: session.metrics.insertions,
      deletions: session.metrics.deletions,
      task: session.task,
      hasOverlaps: false, // Will be computed by overlap detector
      isReadyToIntegrate: session.status === 'ready',
    };
  }
}
