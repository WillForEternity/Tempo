// API types - communication between portal and agentd

import type { Session, SessionSummary, SessionConfig, SessionStatus } from './session.js';
import type { TempoEvent, EventFilter } from './events.js';
import type { GitStatus, DiffStat, Worktree, MergePreview } from './git.js';
import type { OrchestrationPlan, UserIntent, PlanModification, ExecutionState } from './orchestration.js';
import type { Overlap, OverlapConfig } from './overlap.js';
import type { IntegrationReadiness, IntegrationPlan, IntegrationResult, PROptions, IntegrationCommands } from './integration.js';

/**
 * API response wrapper
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

// =============================================================================
// Session API
// =============================================================================

export interface CreateSessionRequest {
  name: string;
  task: string;
  repoPath: string;
  /** Create a new worktree (default: true) */
  createWorktree?: boolean;
  /** Base branch for the worktree */
  baseBranch?: string;
  /** Custom branch name (auto-generated if not provided) */
  branchName?: string;
  /** Agent type */
  agentType?: 'claude-code' | 'cursor' | 'custom';
  /** Tags */
  tags?: string[];
  /** Configuration overrides */
  config?: SessionConfig;
}

export interface CreateSessionResponse {
  session: Session;
  worktreePath: string;
  branch: string;
}

export interface ListSessionsRequest {
  /** Filter by status */
  status?: SessionStatus[];
  /** Filter by repo */
  repoPath?: string;
  /** Filter by tags */
  tags?: string[];
  /** Include stopped sessions */
  includeStoped?: boolean;
}

export interface ListSessionsResponse {
  sessions: SessionSummary[];
  total: number;
}

export interface GetSessionResponse {
  session: Session;
  events: TempoEvent[];
  gitStatus: GitStatus;
  diffStat: DiffStat;
  overlaps: Overlap[];
  integrationReadiness: IntegrationReadiness;
}

export interface UpdateSessionRequest {
  status?: SessionStatus;
  task?: string;
  tags?: string[];
  config?: Partial<SessionConfig>;
}

// =============================================================================
// Event API
// =============================================================================

export interface GetEventsRequest extends EventFilter {}

export interface GetEventsResponse {
  events: TempoEvent[];
  total: number;
  hasMore: boolean;
}

export interface StreamEventsRequest {
  sessionIds?: string[];
  types?: string[];
}

// =============================================================================
// Git API
// =============================================================================

export interface GetGitStatusRequest {
  sessionId: string;
}

export interface GetGitStatusResponse {
  status: GitStatus;
  diffStat: DiffStat;
}

export interface GetDiffRequest {
  sessionId: string;
  /** Specific file path, or all if not provided */
  path?: string;
  /** Diff against this ref (default: HEAD) */
  base?: string;
}

export interface GetDiffResponse {
  diff: string;
  stat: DiffStat;
}

export interface ListWorktreesRequest {
  repoPath: string;
}

export interface ListWorktreesResponse {
  worktrees: Worktree[];
}

export interface GetMergePreviewRequest {
  sessionId: string;
  targetBranch: string;
}

export interface GetMergePreviewResponse {
  preview: MergePreview;
}

// =============================================================================
// Orchestration API
// =============================================================================

export interface CreatePlanRequest {
  intent: UserIntent;
}

export interface CreatePlanResponse {
  plan: OrchestrationPlan;
}

export interface ModifyPlanRequest {
  planId: string;
  modification: PlanModification;
}

export interface ModifyPlanResponse {
  plan: OrchestrationPlan;
  changes: string[];
}

export interface ExecutePlanRequest {
  planId: string;
  /** Start immediately (default: true) */
  startImmediately?: boolean;
}

export interface ExecutePlanResponse {
  state: ExecutionState;
  sessions: Session[];
}

export interface GetExecutionStateRequest {
  planId: string;
}

export interface GetExecutionStateResponse {
  state: ExecutionState;
}

// =============================================================================
// Overlap API
// =============================================================================

export interface GetOverlapsRequest {
  sessionId?: string;
  severity?: 'info' | 'warning' | 'critical';
  acknowledged?: boolean;
}

export interface GetOverlapsResponse {
  overlaps: Overlap[];
}

export interface AcknowledgeOverlapRequest {
  overlapId: string;
  resolution?: {
    type: 'merged_first' | 'split' | 'deferred' | 'dismissed' | 'assigned_owner';
    owner?: string;
    notes?: string;
  };
}

export interface UpdateOverlapConfigRequest {
  repoPath: string;
  config: Partial<OverlapConfig>;
}

// =============================================================================
// Integration API
// =============================================================================

export interface GetIntegrationReadinessRequest {
  sessionId: string;
}

export interface GetIntegrationReadinessResponse {
  readiness: IntegrationReadiness;
}

export interface CreateIntegrationPlanRequest {
  sessionId: string;
  targetBranch: string;
  method?: 'merge' | 'squash' | 'rebase' | 'cherry-pick';
}

export interface CreateIntegrationPlanResponse {
  plan: IntegrationPlan;
}

export interface ExecuteIntegrationRequest {
  sessionId: string;
  planId?: string;
  targetBranch: string;
  method: 'merge' | 'squash' | 'rebase' | 'cherry-pick';
}

export interface ExecuteIntegrationResponse {
  result: IntegrationResult;
}

export interface GeneratePRRequest {
  sessionId: string;
  options: PROptions;
}

export interface GeneratePRResponse {
  /** Git commands to create the PR */
  commands: IntegrationCommands;
  /** URL if auto-created */
  url?: string;
}

export interface GetIntegrationCommandsRequest {
  sessionId: string;
  targetBranch: string;
  method: 'merge' | 'squash' | 'rebase' | 'cherry-pick';
}

export interface GetIntegrationCommandsResponse {
  commands: IntegrationCommands;
}

// =============================================================================
// Daemon Status API
// =============================================================================

export interface DaemonStatus {
  version: string;
  uptime: number;
  activeSessions: number;
  totalEvents: number;
  watchedRepos: string[];
}

export interface HealthCheckResponse {
  healthy: boolean;
  status: DaemonStatus;
}
