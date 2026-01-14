// Session: The core identity for every agent instance
// This is THE spine - everything displayed later hangs off this identity

/**
 * Session status - the lifecycle state of an agent
 * 
 * - spawning: Being created, worktree setup in progress
 * - running: Actively executing, producing output
 * - idle: Alive but not currently active
 * - blocked: Waiting for external input or approval
 * - errored: Crashed or in error state
 * - ready: Work complete, ready for integration
 * - stopped: Intentionally terminated
 */
export type SessionStatus = 
  | 'spawning'
  | 'running' 
  | 'idle'
  | 'blocked'
  | 'errored'
  | 'ready'
  | 'stopped';

/**
 * Agent type - what kind of agent this is
 */
export type AgentType = 'claude-code' | 'cursor' | 'custom';

/**
 * Session identity - the unique identifier for an agent session
 * Human-readable name + UUID ensures both usability and uniqueness
 */
export interface SessionIdentity {
  /** UUID for guaranteed uniqueness */
  id: string;
  /** Human-readable name (e.g., "auth-refactor", "add-tests") */
  name: string;
  /** When the session was created */
  createdAt: string; // ISO 8601
}

/**
 * Session workspace - where the agent is operating
 * This is what makes attribution possible
 */
export interface SessionWorkspace {
  /** Absolute path to the original repository root */
  repoRoot: string;
  /** Absolute path to the worktree directory */
  worktreePath: string;
  /** Branch name this session is working on */
  branch: string;
  /** Current working directory within the worktree */
  cwd: string;
  /** Whether this is the main worktree or a created one */
  isMainWorktree: boolean;
}

/**
 * Session metrics - observable facts about the session
 */
export interface SessionMetrics {
  /** Last activity timestamp */
  lastActivityAt: string;
  /** Files currently modified (from git status) */
  filesChanged: number;
  /** Lines added */
  insertions: number;
  /** Lines deleted */
  deletions: number;
  /** Key paths that were touched */
  keyPaths: string[];
  /** Number of commits ahead of base branch */
  commitsAhead: number;
  /** Number of commits behind base branch */
  commitsBehind: number;
}

/**
 * Session process - the actual running agent process
 */
export interface SessionProcess {
  /** OS process ID, if applicable */
  pid?: number;
  /** Agent type */
  agentType: AgentType;
  /** Command used to start the agent */
  command?: string;
  /** Arguments passed to the agent */
  args?: string[];
}

/**
 * Session - the complete state of an agent instance
 * This is the primary data structure for the entire system
 */
export interface Session {
  identity: SessionIdentity;
  workspace: SessionWorkspace;
  status: SessionStatus;
  metrics: SessionMetrics;
  process: SessionProcess;
  
  /** The task this session is working on */
  task: string;
  
  /** Parent session ID if this was forked */
  parentSessionId?: string;
  
  /** Tags for filtering/grouping */
  tags: string[];
  
  /** Session-specific configuration overrides */
  config?: SessionConfig;
}

/**
 * Session configuration - per-session overrides
 */
export interface SessionConfig {
  /** Whether to auto-approve certain command categories */
  autoApprove?: {
    readonly: boolean;
    tests: boolean;
    builds: boolean;
  };
  /** Files this session should avoid touching */
  avoidPaths?: string[];
  /** Custom environment variables */
  env?: Record<string, string>;
}

/**
 * Session summary - compact representation for dashboard
 */
export interface SessionSummary {
  id: string;
  name: string;
  status: SessionStatus;
  branch: string;
  lastActivityAt: string;
  filesChanged: number;
  insertions: number;
  deletions: number;
  task: string;
  hasOverlaps: boolean;
  isReadyToIntegrate: boolean;
}
