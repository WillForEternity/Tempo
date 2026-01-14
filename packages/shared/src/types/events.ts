// Events: The append-only event stream
// Everything that happens is recorded here with full attribution

import type { SessionStatus } from './session.js';
import type { GitStatus, DiffStat } from './git.js';
import type { Overlap, OverlapResolution } from './overlap.js';

/**
 * Base event - all events have these fields
 */
export interface BaseEvent {
  /** Unique event ID */
  id: string;
  /** Session this event belongs to */
  sessionId: string;
  /** When the event occurred */
  timestamp: string; // ISO 8601
  /** Event type discriminator */
  type: string;
}

/**
 * Session lifecycle events
 */
export interface SessionCreatedEvent extends BaseEvent {
  type: 'session.created';
  payload: {
    name: string;
    task: string;
    branch: string;
    worktreePath: string;
  };
}

export interface SessionStatusChangedEvent extends BaseEvent {
  type: 'session.status_changed';
  payload: {
    previousStatus: SessionStatus;
    newStatus: SessionStatus;
    reason?: string;
  };
}

export interface SessionStoppedEvent extends BaseEvent {
  type: 'session.stopped';
  payload: {
    reason: 'user_stopped' | 'completed' | 'error' | 'timeout';
    exitCode?: number;
  };
}

/**
 * Worktree events
 */
export interface WorktreeCreatedEvent extends BaseEvent {
  type: 'worktree.created';
  payload: {
    path: string;
    branch: string;
    baseBranch: string;
  };
}

export interface WorktreeDeletedEvent extends BaseEvent {
  type: 'worktree.deleted';
  payload: {
    path: string;
    branch: string;
  };
}

/**
 * Git events
 */
export interface BranchCreatedEvent extends BaseEvent {
  type: 'git.branch_created';
  payload: {
    branch: string;
    baseBranch: string;
    baseCommit: string;
  };
}

export interface FilesChangedEvent extends BaseEvent {
  type: 'git.files_changed';
  payload: {
    status: GitStatus;
    diffStat: DiffStat;
  };
}

export interface CommitCreatedEvent extends BaseEvent {
  type: 'git.commit_created';
  payload: {
    hash: string;
    message: string;
    filesChanged: number;
    insertions: number;
    deletions: number;
  };
}

/**
 * File system events
 */
export interface FileModifiedEvent extends BaseEvent {
  type: 'fs.file_modified';
  payload: {
    path: string;
    changeType: 'created' | 'modified' | 'deleted' | 'renamed';
    oldPath?: string; // For renames
  };
}

/**
 * Process events
 */
export interface CommandExecutedEvent extends BaseEvent {
  type: 'process.command_executed';
  payload: {
    command: string;
    args: string[];
    cwd: string;
    exitCode?: number;
    durationMs?: number;
  };
}

export interface OutputReceivedEvent extends BaseEvent {
  type: 'process.output';
  payload: {
    stream: 'stdout' | 'stderr';
    content: string;
  };
}

/**
 * Snapshot events - progress summaries
 */
export interface SnapshotEvent extends BaseEvent {
  type: 'snapshot';
  payload: {
    /** What changed */
    changes: {
      filesAdded: string[];
      filesModified: string[];
      filesDeleted: string[];
      diffStat: DiffStat;
    };
    /** Why (inferred from context) */
    inferredIntent?: string;
    /** What's next */
    suggestedNextStep?: string;
    /** Trigger for this snapshot */
    trigger: 'file_threshold' | 'time_interval' | 'commit' | 'tests' | 'stall' | 'manual';
  };
}

/**
 * Overlap events
 */
export interface OverlapDetectedEvent extends BaseEvent {
  type: 'overlap.detected';
  payload: {
    overlap: Overlap;
  };
}

export interface OverlapResolvedEvent extends BaseEvent {
  type: 'overlap.resolved';
  payload: {
    overlapId: string;
    resolution: OverlapResolution['type'];
  };
}

/**
 * Integration events
 */
export interface IntegrationReadyEvent extends BaseEvent {
  type: 'integration.ready';
  payload: {
    branch: string;
    commitsAhead: number;
    commitsBehind: number;
    hasConflicts: boolean;
  };
}

export interface IntegrationCompletedEvent extends BaseEvent {
  type: 'integration.completed';
  payload: {
    branch: string;
    targetBranch: string;
    method: 'merge' | 'squash' | 'rebase' | 'cherry-pick';
    commitHash: string;
  };
}

/**
 * Union of all event types
 */
export type TempoEvent =
  | SessionCreatedEvent
  | SessionStatusChangedEvent
  | SessionStoppedEvent
  | WorktreeCreatedEvent
  | WorktreeDeletedEvent
  | BranchCreatedEvent
  | FilesChangedEvent
  | CommitCreatedEvent
  | FileModifiedEvent
  | CommandExecutedEvent
  | OutputReceivedEvent
  | SnapshotEvent
  | OverlapDetectedEvent
  | OverlapResolvedEvent
  | IntegrationReadyEvent
  | IntegrationCompletedEvent;

/**
 * Event filter for querying
 */
export interface EventFilter {
  sessionId?: string;
  types?: string[];
  since?: string;
  until?: string;
  limit?: number;
}
